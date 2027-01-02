/* 3D の立ち絵（VRM）。3d.html だけに入る（build.py の ONLY_3D）。0.12.0
   - three.js と three-vrm は Haishin/vendor/ の写し（3d.html の importmap で読む）。VRM を使うときだけ読み込む。
   - 描き方：見えない WebGL の画面に、背景を透明にして VRM を描き、毎フレームの「立ち絵」の段（30-drawing.js の drawAvatar の頭）で、
     その絵を配信画面へ写す。縦横の比は配信画面と同じ（W:H）。背景・テロップ・セトリ・配信用ウインドウ・収録は、いつもの立ち絵と同じ流れ。
   - 顔の読み取り：MediaPipe Tasks Vision の Face Landmarker（使うときに jsdelivr と Google の配信元から読み込む）。
     頭の向きは顔の変換行列から、まばたき・口・目線は blendshape（ARKit と同じ52の名前）から。
   - 画像は反転しない。「鏡のように動かす」は、読み取った動きの値（左右の向き・傾き・左右の目）だけを入れ替える。
   - VRM 0.x は向きが逆なので、three-vrm の rotateVRM0 で回し、骨の回転の x と z の符号を反対にする（three-vrm-animation と同じ扱い）。
   - VRM の実体は IndexedDB の assets の 'vrm:<id>'。設定は localStorage の VRM_LS（0.12.1。点検は 01-sanitize.js の vrmClean）。0.13.10 から .live に入れる（10-files.js の kind 'vrm' と head.vrm）。
   - 3d.html は VRM とマスコットだけ（0.12.1）。いつもの立ち絵（PNG）は出さず、PNG の設定・表情・動きのボタンは隠す（data-not="3d"）。 */

  const VRM_MP='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35',
    VRM_MP_MODEL='https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
    VRM_FOV=20,VRM_D=4,VRM_MAX=40,VRM_BYTES=300*1024*1024,
    VRM_EXPR_JA={happy:'喜',angry:'怒',sad:'哀',relaxed:'楽',surprised:'驚'},
    VRM_NOT_BUTTON=/^(aa|ih|ou|ee|oh|blink|blinkLeft|blinkRight|lookUp|lookDown|lookLeft|lookRight|neutral)$/;

  const V={lib:null,libP:null,r:null,scene:null,cam:null,light:null,amb:null,root:null,gaze:null,
    vrm:null,id:'',loadingId:'',failId:'',err:'',m:null,t:0,expr:'',w:{},exprNames:[],exprAll:[],
    alib:null,alibP:null,anims:new Map(),mixer:null,mixerOf:null,mo:null,moInfo:null,
    sm:{yaw:0,pitch:0,roll:0,gx:0,gy:0},raw:null,
    face:{lm:null,lmP:null,lmGpu:null,stream:null,starting:false,err:'',errAt:0,last:0,ms:0,cur:null,seen:0,devs:null,n:0}};

  // 0.12.1：3D の設定は、オトノハ全体の設定とは別の保存場所（localStorage の VRM_LS）に置く。
  // 同じ設定を index.html などの別のタブが開いていると、そのタブの古い写しで上書きされ、位置が戻ってしまっていたため。
  // 0.12.0 で全体の設定（state.vrm）に入れたものは、はじめの一度だけ読み込む
  const VRM_LS='otonoha-vrm-v1';
  let vrmC=null,vrmSaveTm=0;
  function vrmCfg(){
    if(!vrmC){let raw=null;try{raw=JSON.parse(localStorage.getItem(VRM_LS)||'null')}catch(_){}vrmC=vrmClean(raw||state.vrm)}
    return vrmC
  }
  function vrmSave(now){
    clearTimeout(vrmSaveTm);
    const w=()=>{try{localStorage.setItem(VRM_LS,JSON.stringify(vrmCfg()))}catch(_){toast('3D の設定を保存できませんでした（ブラウザの保存の空きが足りないのかもしれません）',5000)}};
    if(now)w();else vrmSaveTm=setTimeout(w,300)
  }
  // 0.13.10：.live の読み込みなどで、別のタブが 3D の設定を書き換えたら、こちらの古い写しを捨てる（古い写しで上書きしないため）
  window.addEventListener('storage',e=>{
    if(e.key!==VRM_LS||e.storageArea!==localStorage)return;
    clearTimeout(vrmSaveTm);vrmC=null;
    if(OTONOHA_TARGET==='3d')toast('3D の設定が別のタブで書き換えられました（.live の読み込みなど）。ページを開き直すと、モデルと動きも入れ替わります',8000)
  });
  window.__otonohaVrmForget=()=>{clearTimeout(vrmSaveTm);vrmC=null};
  // 試験用：WebGL の文脈を失わせる・戻す（WEBGL_lose_context）
  window.__otonohaVrmLoseTest=on=>{try{const x=V.r.getContext().getExtension('WEBGL_lose_context');if(on){V.__lx=x;x.loseContext()}else (V.__lx||x).restoreContext()}catch(e){return String(e)}};
  function vrmModel(id){return vrmCfg().models.find(x=>x.id===id)||null}
  // 3d.html は VRM とマスコットだけ（0.12.1）。いつもの立ち絵（PNG）には戻さない
  function vrmWanted(){const c=vrmCfg();return OTONOHA_TARGET==='3d'&&vrmModel(c.sel)?c.sel:''}
  function vrmId(){let id;do id=Math.random().toString(36).slice(2,10);while(vrmModel(id));return id}
  const vrmClamp=(v,lo,hi)=>v<lo?lo:v>hi?hi:v;

  // ---- 部品を読む（three.js・three-vrm）
  function vrmLib(){
    if(V.lib)return Promise.resolve(V.lib);
    return V.libP||(V.libP=Promise.all([import('three'),import('three/addons/loaders/GLTFLoader.js'),import('@pixiv/three-vrm')])
      .then(([THREE,G,R])=>(V.lib={THREE,GLTFLoader:G.GLTFLoader,VRMLoaderPlugin:R.VRMLoaderPlugin,VRMUtils:R.VRMUtils}))
      .catch(e=>{V.libP=null;throw Error('3D の部品を読み込めませんでした（'+(e&&e.message||e)+'）。3d.html を公開場所（GitHub Pages）から開いているか、ご確認ください')}))
  }
  // 描く部品。ふちのギザギザをなめらかにする（アンチエイリアス）は、作るときにしか決められないので、切り替えたら作り直す
  // 0.13.11：自動の軽量化で一度ギザギザ対策を止めたら、ページを開き直すまで止めたままにする（重い・軽いの行き来で作り直し続けないため）
  const vrmAaEff=()=>{if(perfCap().aa===false)V.aaAutoOff=true;return vrmCfg().aa&&!V.aaAutoOff};
  function vrmMakeR(cv){
    const {THREE}=V.lib,aa=vrmAaEff();
    // 前の部品は、グラフィックの資源（WebGL の文脈）を手放してから捨てる。dispose だけでは手放されず、作り直すたびに残って、
    // ブラウザの上限（iPhone の Safari は少ない）に達すると、いちばん古い＝いま使っているものまで止められていた（0.13.11）
    if(V.r){const old=V.r;old.domElement.__otonohaOld=true;try{old.forceContextLoss()}catch(_){}try{old.dispose()}catch(_){}cv=null}
    cv=cv||document.createElement('canvas');
    V.r=new THREE.WebGLRenderer({canvas:cv,alpha:true,antialias:aa,premultipliedAlpha:true,powerPreference:'default'});
    V.r.setClearColor(0x000000,0);V.rAa=aa;V.outOf=null;
    // 3D を描いている部品の名前。llvmpipe・SwiftShader などは、グラフィックの部品ではなくパソコンの計算（CPU）で描いている＝とても重い
    try{const gl=V.r.getContext(),x=gl.getExtension('WEBGL_debug_renderer_info');V.gpuName=String(x?gl.getParameter(x.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER)||'');V.soft=/swiftshader|llvmpipe|softpipe|software|basic render/i.test(V.gpuName)}catch(_){V.gpuName='';V.soft=false}
    renderVrmGpu();
    cv.addEventListener('webglcontextlost',e=>{e.preventDefault();if(cv.__otonohaOld||!V.r||cv!==V.r.domElement)return;vrmLost()});
    cv.addEventListener('webglcontextrestored',()=>{if(!V.r||cv!==V.r.domElement)return;if(V.errLost){V.err='';V.errLost=false}V.outOf=null;vrmStatus()});
    if(V.errLost){V.err='';V.errLost=false;vrmStatus()}
  }
  // 3D の描画が止まったとき：立て直す。2分のうちに2回止まったら、この端末では一段軽くする（ギザギザ対策 → 映像の大きさ 720 → 細かさ 75%）
  function vrmLost(){
    const now=performance.now();
    V.lostAt=(V.lostAt||[]).filter(t=>now-t<120000);V.lostAt.push(now);
    V.err='3D の描画が一度止まりました（グラフィックの資源が足りなくなったようです）。立て直しています…';V.errLost=true;vrmStatus();
    if(V.lostAt.length>=2){
      const c=vrmCfg();let msg='';
      if(c.aa){c.aa=false;msg='ふちのギザギザ対策を切りました'}
      else if(state.res3d!==720){state.res3d=720;applyAspect();save();msg='映像の大きさを 1280×720 にしました'}
      else if(c.quality>75){c.quality=75;msg='3D の描画の細かさを 75% にしました'}
      vrmSave(true);V.lostAt=[];
      if(msg)toast('3D の描画が続けて止まったので、この端末では'+msg+'（設定の「軽さ」で戻せます）',9000)
    }
    // ブラウザが自分で戻さなければ、3秒後に作り直す
    setTimeout(()=>{try{if(V.r&&V.r.getContext().isContextLost())vrmMakeR()}catch(_){}},3000)
  }
  function renderVrmGpu(){
    const el=E('vrmGpuInfo');if(!el)return;
    el.textContent=!V.gpuName?'':V.soft?'3D を描いている部品：'+V.gpuName+'。これはグラフィックの部品ではなく、パソコンの計算（CPU）だけで描くしくみで、とても重くなります。ブラウザの設定の「グラフィック アクセラレーションが使用可能な場合は使用する」が入っているか、アドレス欄に chrome://gpu と入れて開いた画面で、確かめられます。':'3D を描いている部品：'+V.gpuName+'（グラフィックの部品で描いています）'
  }
  // 0.13.11：スマホ・タブレットで初めて 3D のページを開いたときは、端末に合わせた軽めの始まりにする（一度だけ。あとは設定どおり）
  // 映像の大きさ 1280×720（縦は 720×1280。スマホの画面の幅とほぼ同じ）、ギザギザ対策なし、顔の読み取り 1秒に15回。細かさは 100% のまま
  setTimeout(function vrmDeviceInit(){
    if(OTONOHA_TARGET!=='3d')return;
    const K='otonoha-device-init-3d';try{if(localStorage.getItem(K))return;localStorage.setItem(K,String(Date.now()))}catch(_){return}
    if(typeof otonohaMobile!=='function'||!otonohaMobile())return;
    const c=vrmCfg();c.aa=false;c.cam.fps=Math.min(c.cam.fps,15);vrmSave(true);
    if(state.res3d!==720){state.res3d=720;applyAspect();save()}
    toast('スマホ・タブレットなので、3D は軽めの設定で始めます（映像 720・ギザギザ対策なし）。設定の「軽さ」で変えられます',8000)
  },1800);
  function vrmStage(){
    if(V.r)return;
    const {THREE}=V.lib,cv=document.createElement('canvas');
    vrmMakeR(cv);
    V.scene=new THREE.Scene();
    V.cam=new THREE.PerspectiveCamera(VRM_FOV,W/H,.1,50);
    V.cam.position.set(0,0,VRM_D);V.cam.lookAt(0,0,0);
    V.light=new THREE.DirectionalLight(0xffffff,Math.PI);V.light.position.set(.6,1.2,2);V.scene.add(V.light);
    V.amb=new THREE.AmbientLight(0xffffff,.35);V.scene.add(V.amb);
    V.root=new THREE.Group();V.scene.add(V.root);
    V.gaze=new THREE.Object3D();V.scene.add(V.gaze);
  }

  // ---- VRM を読む（着替えのあいだは、前の衣装を出したまま）
  async function vrmLoad(id){
    V.loadingId=id;V.err='';vrmStatus();
    try{
      await vrmLib();vrmStage();
      const blob=await getAsset('vrm:'+id);
      if(!blob)throw Error('VRM ファイルがこのブラウザに見つかりません。「＋ VRM を足す」から入れ直してください');
      const {THREE,GLTFLoader,VRMLoaderPlugin,VRMUtils}=V.lib,ld=new GLTFLoader();
      ld.register(p=>new VRMLoaderPlugin(p));
      const gltf=await ld.parseAsync(await blob.arrayBuffer(),'');
      const vrm=gltf.userData.vrm;
      if(V.loadingId!==id){VRMUtils.deepDispose(gltf.scene);return}
      if(!vrm)throw Error('VRM として読めませんでした（.vrm のファイルか、ご確認ください）');
      VRMUtils.removeUnnecessaryVertices(gltf.scene);
      VRMUtils.combineSkeletons(gltf.scene);
      if(vrm.meta&&vrm.meta.metaVersion==='0')VRMUtils.rotateVRM0(vrm);
      vrm.scene.traverse(o=>{if(o.isMesh)o.frustumCulled=false});
      // 0.13.8：画像の美しさ。斜めから見える面（髪・服・頬など）の模様がにじまないよう、テクスチャを斜め方向にもくっきり読む（異方性フィルタ）。
      // グラフィックの部品が対応している範囲で、8 まで。重さはほとんど増えない
      try{const an=Math.min(8,V.r&&V.r.capabilities.getMaxAnisotropy?V.r.capabilities.getMaxAnisotropy():1)||1;
        if(an>1)vrm.scene.traverse(o=>{for(const m of [].concat(o.material||[]))for(const k in m){const t=m[k];if(t&&t.isTexture&&t.anisotropy!==an){t.anisotropy=an;t.needsUpdate=true}}});
        V.aniso=an}catch(_){}
      if(vrm.lookAt){vrm.lookAt.target=V.gaze;vrm.lookAt.autoUpdate=true}
      // 着替えたら、動きは止める（動きは VRM ごとに作り直す）
      if(V.mo){try{V.mo.act.stop()}catch(_){}V.mo=null}
      V.mixer=null;V.mixerOf=null;
      const old=V.vrm;
      V.vrm=vrm;V.id=id;V.root.add(vrm.scene);
      if(old){V.root.remove(old.scene);VRMUtils.deepDispose(old.scene)}
      V.m=vrmMetrics(vrm);V.w={};V.t=0;
      V.exprAll=vrm.expressionManager?vrm.expressionManager.expressions.map(x=>x.expressionName):[];
      V.exprNames=V.exprAll.filter(n=>!VRM_NOT_BUTTON.test(n));
      if(V.expr.startsWith('r:')&&!V.exprAll.includes(V.expr.slice(2)))V.expr='';
      vrmMetaSave(id,vrm.meta);
      V.loadingId='';V.failId='';
    }catch(e){
      if(V.loadingId===id){V.loadingId='';V.failId=id;V.err=String(e&&e.message||e)}
    }
    renderVrm()
  }
  function vrmMetrics(vrm){
    const {THREE}=V.lib;
    vrm.humanoid.resetNormalizedPose();vrm.humanoid.update();vrm.scene.updateMatrixWorld(true);
    const box=new THREE.Box3().setFromObject(vrm.scene),
      y=n=>{const b=vrm.humanoid.getNormalizedBoneNode(n);return b?b.getWorldPosition(new THREE.Vector3()).y:null};
    const top=box.max.y,bot=Math.min(0,box.min.y),head=y('head')??top*.88,hips=y('hips')??top*.53;
    return {top,bot,head,hips,chest:y('upperChest')??y('chest')??hips+(head-hips)*.55}
  }
  // VRM の中の利用条件を、画面に出す短い言葉にして控える（作者が決めた条件。判断はしない）
  function vrmMetaSave(id,m){
    const x=vrmModel(id);if(!x||!m)return;
    const p=[],yn=b=>b===true||b==='Allow'?'可':b===false||b==='Disallow'?'不可':'記載なし';
    if(m.metaVersion==='0'){
      p.push('使える人：'+({OnlyAuthor:'作者だけ',ExplicitlyLicensedPerson:'許可を受けた人',Everyone:'誰でも'}[m.allowedUserName]||'記載なし'));
      p.push('暴力表現：'+yn(m.violentUssageName),'性的表現：'+yn(m.sexualUssageName),'商用利用：'+yn(m.commercialUssageName));
      if(m.licenseName)p.push('ライセンス：'+m.licenseName);
    }else{
      p.push('使える人：'+({onlyAuthor:'作者だけ',onlySeparatelyLicensedPerson:'許可を受けた人',everyone:'誰でも'}[m.avatarPermission]||'記載なし'));
      p.push('商用利用：'+({personalNonProfit:'個人の非営利',personalProfit:'個人の営利まで',corporation:'法人も可'}[m.commercialUsage]||'記載なし'));
      p.push('過度な暴力表現：'+yn(m.allowExcessivelyViolentUsage),'過度な性的表現：'+yn(m.allowExcessivelySexualUsage),'政治・宗教：'+yn(m.allowPoliticalOrReligiousUsage),'反社会・憎悪：'+yn(m.allowAntisocialOrHateUsage));
      p.push('クレジット表記：'+({required:'必要',unnecessary:'不要'}[m.creditNotation]||'記載なし'),'再配布：'+yn(m.allowRedistribution),'改変：'+({prohibited:'不可',allowModification:'可',allowModificationRedistribution:'可（改変したものの再配布も可）'}[m.modification]||'記載なし'));
    }
    x.meta={t:String((m.metaVersion==='0'?m.title:m.name)||'').slice(0,80),a:String((m.metaVersion==='0'?m.author:(m.authors||[]).join('、'))||'').slice(0,80),v:m.metaVersion==='0'?'0':'1',p};
    vrmSave()
  }

  // ---- 位置（いまの映像の向きごと）
  function vrmVis(){const vh=2*VRM_D*Math.tan(VRM_FOV*Math.PI/360);return {vh,vw:vh*W/H}}
  function vrmBase(){return V.m?.9*vrmVis().vh/Math.max(.3,V.m.top-V.m.bot):1}
  function vrmPresetPos(kind){
    const m=V.m;if(!m)return null;
    // 高さで合わせ、縦長の画面では横幅にも収める（腕を下ろした体の幅を、手の先まで入るよう、身長の約0.5と見る）
    const {vh,vw}=vrmVis(),base=vrmBase(),
      lo=kind==='full'?m.bot:kind==='waist'?m.hips-(m.head-m.hips)*.1:m.chest-(m.head-m.chest)*.45,
      s=Math.min((kind==='full'?.9:.84)*vh/Math.max(.1,m.top-lo),.92*vw/Math.max(.1,(m.top-m.bot)*.5)),
      yw=kind==='full'?-vh/2+vh*.03-m.bot*s:vh/2-vh*.07-m.top*s,
      r=v=>Math.round(v*10)/10;
    // y：頭のてっぺんの位置（画面の上から％）
    return {v:2,x:0,y:vrmClamp(r((vh/2-(yw+m.top*s))/vh*100),-60,120),size:vrmClamp(r(s/base*100),20,800),turn:0}
  }
  function vrmPos(){
    const c=vrmCfg(),a=state.aspect;
    if(!c.pos[a]&&V.m)c.pos[a]=vrmPresetPos(a==='landscape'?'waist':'waist');
    return c.pos[a]||{v:2,x:0,y:8,size:100,turn:0}
  }

  // ---- カメラと顔の読み取り
  // カメラの映像の入れ物。読み取りのために画面のどこかに置いておく必要があるので、ページの隅に小さく（見えないほど薄く）置く。
  // 「カメラの映像をここに小さく出す」のときだけ、右下に見える大きさで出す（左右はそのまま）
  function vrmVideo(){
    let v=document.getElementById('vrmVideo');
    if(!v){v=document.createElement('video');v.id='vrmVideo';v.muted=true;v.playsInline=true;v.setAttribute('playsinline','');v.className='vrm-video';document.body.append(v)}
    return v
  }
  function vrmCamStop(){
    const F=V.face;
    if(F.stream){for(const t of F.stream.getTracks())t.stop();F.stream=null}
    const v=document.getElementById('vrmVideo');if(v)v.srcObject=null;
    F.cur=null
  }
  async function vrmCamStart(){
    const F=V.face,c=vrmCfg().cam;
    F.starting=true;F.err='';
    try{
      const s=await navigator.mediaDevices.getUserMedia({audio:false,video:{...(c.dev?{deviceId:{exact:c.dev}}:{}),width:{ideal:480},height:{ideal:360},frameRate:{ideal:Math.min(30,Math.max(15,c.fps))}}});
      if(!vrmCfg().cam.on||!vrmWanted()){for(const t of s.getTracks())t.stop();return}
      F.stream=s;
      const v=vrmVideo();v.srcObject=s;await v.play().catch(()=>{});
      vrmCamDevices()
    }catch(e){
      F.err=e&&e.name==='NotAllowedError'?'カメラの使用が許可されていません（アドレス欄の左のマークから許可できます）':e&&e.name==='NotFoundError'?'カメラが見つかりません':'カメラを開けませんでした（'+(e&&e.message||e)+'）';
      F.errAt=performance.now()
    }finally{F.starting=false;renderVrmCam()}
  }
  async function vrmCamDevices(){
    try{
      const d=(await navigator.mediaDevices.enumerateDevices()).filter(x=>x.kind==='videoinput');
      const sel=E('vrmCamDev'),cur=vrmCfg().cam.dev;
      sel.replaceChildren(new Option('いつものカメラ',''),...d.map((x,i)=>new Option(x.label||'カメラ'+(i+1),x.deviceId)));
      sel.value=d.some(x=>x.deviceId===cur)?cur:''
    }catch(_){}
  }
  function vrmLm(){
    const F=V.face,gpu=vrmCfg().cam.gpu;
    if(F.lm&&F.lmGpu===gpu)return;
    if(F.lmP)return;
    if(F.lm){try{F.lm.close()}catch(_){}F.lm=null}
    F.lmP=(async()=>{
      const mp=await import(VRM_MP+'/vision_bundle.mjs'),fs=await mp.FilesetResolver.forVisionTasks(VRM_MP+'/wasm'),
        opt=d=>({baseOptions:{modelAssetPath:VRM_MP_MODEL,delegate:d},runningMode:'VIDEO',numFaces:1,outputFaceBlendshapes:true,outputFacialTransformationMatrixes:true});
      let lm,used=gpu;
      try{lm=await mp.FaceLandmarker.createFromOptions(fs,opt(gpu?'GPU':'CPU'))}
      catch(e){if(!gpu)throw e;lm=await mp.FaceLandmarker.createFromOptions(fs,opt('CPU'));used=false}
      F.lm=lm;F.lmGpu=gpu;F.lmCpu=!used
    })().catch(e=>{F.err='顔の読み取りの部品を読み込めませんでした（'+(e&&e.message||e)+'）。ネットにつながっているか、ご確認ください';F.errAt=performance.now()}).finally(()=>{F.lmP=null;renderVrmCam()})
  }
  // 1回ぶんの読み取り（決めた回数ごと）。読めた顔を V.face.cur に置く
  function vrmTrack(now){
    const F=V.face,c=vrmCfg().cam,fake=window.__vrmFakeFace;
    if(!c.on){if(F.stream)vrmCamStop();return null}
    if(!fake){
      if(F.err&&now-F.errAt<8000)return null;
      if(!F.stream&&!F.starting){vrmCamStart();return null}
      if(!F.lm||F.lmGpu!==c.gpu)vrmLm();
    }
    const v=document.getElementById('vrmVideo');
    if((fake||F.lm&&v&&v.readyState>=2&&F.stream)&&now-F.last>=1000/Math.min(c.fps,perfCap().face||30)){
      F.last=now;const t0=performance.now();
      let res=null;
      try{res=fake?fake(now):F.lm.detectForVideo(v,t0)}catch(e){F.err='顔の読み取りで問題が起きました（'+(e&&e.message||e)+'）';F.errAt=now}
      F.ms=F.ms?F.ms*.85+(performance.now()-t0)*.15:performance.now()-t0;F.n++;
      const r=vrmFaceRead(res);
      if(r){F.cur=r;F.seen=now}
    }
    return F.cur&&now-F.seen<700?F.cur:null
  }
  // 読み取りの結果を、アバターの動きの値へ。鏡のときは、左右の向き・傾き・左右の目・目線の左右を入れ替える
  function vrmFaceRead(res){
    const bs=res&&res.faceBlendshapes&&res.faceBlendshapes[0]&&res.faceBlendshapes[0].categories,
      mx=res&&res.facialTransformationMatrixes&&res.facialTransformationMatrixes[0]&&res.facialTransformationMatrixes[0].data;
    if(!bs||!mx||!V.lib)return null;
    const c=vrmCfg().cam,{THREE}=V.lib,b={};
    for(const x of bs)b[x.categoryName]=x.score;
    const q=new THREE.Quaternion();new THREE.Matrix4().fromArray(mx).decompose(new THREE.Vector3(),q,new THREE.Vector3());
    const e=new THREE.Euler().setFromQuaternion(q,'YXZ'),mir=c.mirror;
    let yaw=e.y,pitch=c.flipV?-e.x:e.x,roll=e.z;
    if(mir){yaw=-yaw;roll=-roll}
    V.raw={yaw,pitch,roll};
    yaw=vrmClamp(yaw-c.zero.yaw,-.9,.9);pitch=vrmClamp(pitch-c.zero.pitch,-.7,.7);roll=vrmClamp(roll-c.zero.roll,-.6,.6);
    // まばたきの感度：高いほど、少し目を細めただけで閉じる
    const g=k=>b[k]||0,lo=.5-c.blinkSens/100*.4,eye=v=>vrmClamp((v-lo)/.3,0,1);
    // アバターの左目（画面では右）：鏡なら本人の右目、鏡でなければ本人の左目
    let bl=eye(g(mir?'eyeBlinkRight':'eyeBlinkLeft')),br=eye(g(mir?'eyeBlinkLeft':'eyeBlinkRight'));
    if(c.eyeLink&&Math.abs(bl-br)<.35)bl=br=(bl+br)/2;
    const jaw=g('jawOpen'),fun=g('mouthFunnel'),puck=g('mouthPucker'),smile=(g('mouthSmileLeft')+g('mouthSmileRight'))/2,str=(g('mouthStretchLeft')+g('mouthStretchRight'))/2;
    V.sens={jaw,fun,puck,smile,str,bl:g('eyeBlinkLeft'),br:g('eyeBlinkRight')};
    const mouth=vrmMouthFrom(jaw,fun,puck,smile,str,c);
    // 目線：本人から見て右を見ているとき gy>0。鏡なら画面の右（+x）、鏡でなければアバター自身の右（画面の左）
    const gy=(g('eyeLookInLeft')-g('eyeLookOutLeft')+g('eyeLookOutRight')-g('eyeLookInRight'))/2,
      gp=(g('eyeLookUpLeft')+g('eyeLookUpRight')-g('eyeLookDownLeft')-g('eyeLookDownRight'))/2;
    return {yaw,pitch,roll,bl,br,mouth,gx:mir?gy:-gy,gy:gp}
  }
  // 0.12.1：口は「どれだけ開くか」を先に決め（遊びを引いて、大きさを掛ける）、その量を あ・い・う・え・お に分ける。
  // 合わせて開きの量を超えないので、母音が重なって口の形が崩れることがない。口を閉じているときの小さな揺れは、遊びで消す
  function vrmMouthFrom(jaw,fun,puck,smile,str,c){
    const dead=c.mouthDead/100,gain=c.mouthGain/100,
      open=vrmClamp((jaw-dead)/Math.max(.1,.55-dead),0,1),
      round=vrmClamp((puck-Math.max(.3,dead+.2))/.4,0,1),
      amt=vrmClamp(Math.max(open,round*.55)*gain,0,1),
      z={aa:0,ih:0,ou:0,ee:0,oh:0};
    if(amt<.01)return z;
    if(!c.vowel){z.aa=amt;return z}
    const rO=vrmClamp((fun-.15)/.4,0,1),rE=vrmClamp((str*1.5+smile*.5-.15)/.4,0,1)*(1-rO),rU=round*(1-open);
    const wa=Math.max(.15,1-Math.max(rO,rE,rU)),sum=wa+rO+rE+rU;
    z.aa=amt*wa/sum;z.oh=amt*rO/sum;z.ou=amt*rU/sum;
    const e=amt*rE/sum;z.ee=e*open;z.ih=e*(1-open);
    return z
  }
  // ---- 1フレームぶん（drawAvatar から呼ぶ）。描いた（または読み込み中で、わざと描かない）ときは true
  function vrmFrame(now,talking,blink){
    const want=vrmWanted();
    if(OTONOHA_TARGET!=='3d')return false;
    if(!want){if(V.face.stream)vrmCamStop();avHead=null;V.box=null;return true}
    if(V.id!==want&&V.loadingId!==want&&V.failId!==want)vrmLoad(want);
    if(!V.vrm){avHead=null;V.box=null;return true}
    const c=vrmCfg(),dt=V.t?vrmClamp((now-V.t)/1000,0,.25):1/30;V.t=now;
    if(V.rAa!==vrmAaEff())vrmMakeR();
    const q=c.quality/100,cv=V.r.domElement;
    if(V.cam.aspect!==W/H){V.cam.aspect=W/H;V.cam.updateProjectionMatrix()}
    const {vh,vw}=vrmVis(),p=vrmPos(),s=vrmBase()*p.size/100;
    V.root.scale.setScalar(s);
    V.root.position.set(p.x/100*vw,vh/2-p.y/100*vh-V.m.top*s,0);
    V.root.rotation.y=p.turn*Math.PI/180;
    {const h=Math.max(2,Math.round(H*q)),w=Math.max(2,Math.round(h*W/H));if(cv.width!==w||cv.height!==h)V.r.setSize(w,h,false)}
    V.light.intensity=Math.PI*c.light/100;V.amb.intensity=.35*c.light/100;
    // 輪郭線（VRoid のモデルは、体をもう一度描いて線にしている）。切ると、3D を描く手間が3割ほど減る（試験の環境で 43→31ms）
    {const on=c.outline&&perfCap().outline!==false;if(V.outOn!==on||V.outOf!==V.vrm){V.outOn=on;V.outOf=V.vrm;V.vrm.scene.traverse(o=>{for(const m of [].concat(o.material||[]))if(m.isOutline)m.visible=on})}}
    vrmPose(now,dt,blink);
    vrmUpdate(dt);
    V.r.render(V.scene,V.cam);
    g.save();
    {const a=switchAlpha(now);if(a<1)g.globalAlpha=a}
    g.imageSmoothingEnabled=true;g.imageSmoothingQuality=q>1?'high':q<1?'medium':'low';
    g.drawImage(cv,0,0,W,H);
    g.restore();
    vrmHead();
    if(now-(V.infoAt||0)>1000){V.infoAt=now;renderVrmInfo()}
    return true
  }
  function vrmPose(now,dt,blinkOn){
    const vrm=V.vrm,c=vrmCfg(),flip=vrm.meta&&vrm.meta.metaVersion==='0'?-1:1,
      tr=vrmTrack(now),sm=V.sm,k=1-Math.exp(-dt*(2+28*(1-c.cam.smooth/100))),
      tg=tr||{yaw:Math.sin(now/2600)*.05,pitch:Math.sin(now/3400)*.03,roll:Math.sin(now/3100)*.025,gx:0,gy:0};
    for(const n of ['yaw','pitch','roll','gx','gy'])sm[n]+=(tg[n]-sm[n])*k;
    const amp=tr?c.cam.head/100:1,br=Math.sin(now/1000*Math.PI*.5)*.012,
      B=n=>vrm.humanoid.getNormalizedBoneNode(n),
      set=(n,x,y,z)=>{const b=B(n);if(b)b.rotation.set(x*flip,y,z*flip)};
    set('spine',br,sm.yaw*.1*amp,sm.roll*.1*amp);
    set('chest',br*.6,sm.yaw*.12*amp,sm.roll*.1*amp);
    set('neck',sm.pitch*.35*amp,sm.yaw*.35*amp,sm.roll*.35*amp);
    set('head',sm.pitch*.55*amp,sm.yaw*.5*amp,sm.roll*.5*amp);
    const ar=c.arm*Math.PI/180;
    set('leftUpperArm',0,0,-ar);set('rightUpperArm',0,0,ar);
    set('leftLowerArm',0,-.12,0);set('rightLowerArm',0,.12,0);
    vrmMotionStep(dt,flip,amp,sm);
    // 目線：読み取っていればその向き、なければカメラ
    const eyes=tr&&c.cam.eyes,cp=V.cam.position,ga=c.cam.gaze/100;
    V.gaze.position.set(cp.x+(eyes?sm.gx*2.2*ga:0),cp.y+(eyes?sm.gy*1.4*ga:0),cp.z);
    const em=vrm.expressionManager;if(!em)return;
    const w={},amt=c.exprAmt/100,mx=(k,v)=>{w[k]=Math.max(w[k]||0,v)};
    if(V.expr.startsWith('r:'))w[V.expr.slice(2)]=amt;
    else if(V.expr.startsWith('m:')){const x=c.exprs.find(e=>e.id===V.expr.slice(2));if(x)for(const [k,v] of Object.entries(x.w))if(v>0)w[k]=v/100*amt}
    // 0.13.6：3D の口はカメラだけで動かす（マイクの声では動かさない）。顔が見えないときは閉じる
    const mo=tr?tr.mouth:{aa:0,ih:0,ou:0,ee:0,oh:0};
    for(const k in mo)mx(k,mo[k]);
    if(tr){mx('blinkLeft',tr.bl);mx('blinkRight',tr.br)}else mx('blink',blinkOn?1:0);
    const ke=1-Math.exp(-dt*16);
    for(const n of new Set([...Object.keys(V.w),...Object.keys(w)])){
      const t=w[n]||0,cur=V.w[n]||0,v=n.startsWith('blink')&&!tr?t:cur+(t-cur)*ke;
      V.w[n]=v;em.setValue(n,v)
    }
  }
  // ---- 動き（VRMA）。いつもの姿勢（idle）を作ったあとで動きを当て、その強さ（V.mo.w）で混ぜる。
  // 動いているあいだも、首と頭にはカメラの向きを重ねる
  function vrmAnimLib(){
    if(V.alib)return Promise.resolve(V.alib);
    return V.alibP||(V.alibP=import('@pixiv/three-vrm-animation').then(m=>(V.alib=m)).catch(e=>{V.alibP=null;throw Error('動きの部品を読み込めませんでした（'+(e&&e.message||e)+'）')}))
  }
  async function vrmMotionGet(id){
    if(V.anims.has(id))return V.anims.get(id);
    await vrmLib();await vrmAnimLib();
    const blob=await getAsset('vrma:'+id);
    if(!blob)throw Error('動きのファイルがこのブラウザに見つかりません。もう一度足してください');
    const ld=new V.lib.GLTFLoader();ld.register(p=>new V.alib.VRMAnimationLoaderPlugin(p));
    const gltf=await ld.parseAsync(await blob.arrayBuffer(),''),a=gltf.userData.vrmAnimations&&gltf.userData.vrmAnimations[0];
    if(!a)throw Error('VRMA（VRM の動き）として読めませんでした');
    V.anims.set(id,a);return a
  }
  async function vrmMotionPlay(id){
    if(!V.vrm)return;
    if(V.mo&&V.mo.id===id&&V.mo.dir>0){vrmMotionStop();return}
    const m=vrmCfg().motions.find(x=>x.id===id);if(!m)return;
    try{
      const a=await vrmMotionGet(id),{THREE}=V.lib,vrm=V.vrm;
      if(!vrm)return;
      if(!vrm.scene.getObjectByName('lookAtQuaternionProxy')&&vrm.lookAt&&V.alib.VRMLookAtQuaternionProxy){const px=new V.alib.VRMLookAtQuaternionProxy(vrm.lookAt);px.name='lookAtQuaternionProxy';vrm.scene.add(px)}
      // 0.13.3：動きは骨の「名前」で当てはめる（three.js の AnimationMixer）。モデルの中に同じ名前の部品が2つあると、
      // 先に見つかったほうに当たり、その骨だけ動かないことがある。そこで、当てはめに使う骨（正規化した骨）の名前を、
      // 重ならない名前（otnh_ボーン名）に付け直してから動きを作る。腕が動かない件の原因と確かめたわけではない（作者のモデルで未確認）
      vrmBoneNames(vrm);
      const clip=V.alib.createVRMAnimationClip(a,vrm);
      vrmMotionReport(a,clip,vrm,m);
      if(!V.mixer||V.mixerOf!==vrm){V.mixer=new THREE.AnimationMixer(vrm.scene);V.mixerOf=vrm}
      V.mixer.stopAllAction();
      const act=V.mixer.clipAction(clip);
      act.reset();act.setLoop(m.loop?THREE.LoopRepeat:THREE.LoopOnce,Infinity);act.clampWhenFinished=true;act.play();
      // 0.13.4：1コマだけ（または1秒に満たない）の動きは「ポーズ」として、止めるまで続ける。
      // 前は、終わりの0.3秒前から戻し始めていたので、短いポーズは入りきる前に戻り、腕がガタっと動いて元の角度に固まって見えた
      const pose=clip.duration<1||!!m.hold;
      // 0.13.4：骨の向きは、この動きから毎回じかに読み取って当てる。three.js の当てはめ（AnimationMixer）は、
      // 前の回と値が同じなら書き込まない作りで、こちらは毎回いつもの姿勢（腕の角度など）へ戻してから重ねるため、
      // 動きが止まっている所（ポーズ・最後の形）では骨がいつもの姿勢のまま固まっていた。手ハートで腕が動かなかった原因
      const bones=[];
      for(const t of clip.tracks){const k=t.name.lastIndexOf('.'),nm=t.name.slice(0,k),pr=t.name.slice(k+1);
        if(!/^otnh_/.test(nm)||(pr!=='quaternion'&&pr!=='position'))continue;const o=vrm.scene.getObjectByName(nm);if(o)bones.push({o,pr,it:t.createInterpolant()})}
      V.mo={id,act,bones,w:V.mo?V.mo.w:0,dir:1,loop:m.loop,pose,dur:clip.duration}
    }catch(e){toast(String(e&&e.message||e),5000)}
    renderVrmBar()
  }
  function vrmBoneNames(vrm){
    const h=vrm.humanoid;
    for(const n of Object.keys(h.humanBones||{})){const b=h.getNormalizedBoneNode(n);if(b)b.name='otnh_'+n}
  }
  // その動きが動かす骨と、モデルに当てはまった骨を数えて知らせる（腕が動かないときに、ファイルとモデルのどちらかを見分けるため）
  function vrmMotionReport(a,clip,vrm,m){
    const inFile=[...a.humanoidTracks.rotation.keys()],
      bound=clip.tracks.filter(t=>/\.quaternion$/.test(t.name)).map(t=>t.name.replace(/\.quaternion$/,'')).filter(nm=>/^otnh_/.test(nm)&&!!vrm.scene.getObjectByName(nm)).map(nm=>nm.replace(/^otnh_/,'')),
      arms=['leftUpperArm','rightUpperArm','leftLowerArm','rightLowerArm','leftHand','rightHand'],
      armFile=arms.filter(x=>inFile.includes(x)).length,armBound=arms.filter(x=>bound.includes(x)).length,
      miss=inFile.filter(x=>!bound.includes(x));
    V.moInfo={file:inFile.length,bound:bound.length,armFile,armBound,miss};
    const el=E('vrmaInfo');
    if(el)el.textContent='「'+m.name+'」：このファイルが動かす骨 '+inFile.length+'本のうち、モデルに当てはまったのは '+bound.length+'本'+
      (armFile?'（腕・手：'+armBound+'／'+armFile+'）':'（このファイルには腕・手の動きが入っていません）')+
      (miss.length?'。当てはまらなかった骨：'+miss.slice(0,8).join('、')+(miss.length>8?' ほか':'')+'（このモデルにない骨です）':'');
  }
  function vrmMotionStop(){if(V.mo){V.mo.dir=-1;renderVrmBar()}}
  function vrmMotionStep(dt,flip,amp,sm){
    const M=V.mo;if(!M||!V.mixer)return;
    const vrm=V.vrm,{THREE}=V.lib,h=vrm.humanoid,names=Object.keys(h.humanBones||{}),idle=[];
    for(const n of names){const b=h.getNormalizedBoneNode(n);if(b)idle.push([b,b.quaternion.clone(),n==='hips'?b.position.clone():null])}
    V.mixer.update(dt);
    for(const x of M.bones){const r=x.it.evaluate(M.act.time);x.o[x.pr].fromArray(r)}
    if(!M.loop&&!M.pose&&M.dir>0&&M.act.time>=M.dur-.3)M.dir=-1;
    M.w=vrmClamp(M.w+M.dir*dt/.3,0,1);
    const w=M.w;
    for(const [b,q,p] of idle){const aq=b.quaternion.clone();b.quaternion.copy(q).slerp(aq,w);if(p){const ap=b.position.clone();b.position.copy(p).lerp(ap,w)}}
    // 首・頭：動きの上に、カメラの向きを重ねる
    if(w>0)for(const [n,f] of [['neck',.35],['head',.55]]){
      const b=h.getNormalizedBoneNode(n);if(!b)continue;
      const tq=new THREE.Quaternion().setFromEuler(new THREE.Euler(sm.pitch*f*amp*flip,sm.yaw*f*amp,sm.roll*f*amp*flip));
      b.quaternion.multiply(new THREE.Quaternion().slerp(tq,w))
    }
    if(M.w<=0&&M.dir<0){try{M.act.stop()}catch(_){}V.mo=null;renderVrmBar()}
  }
  function vrmUpdate(dt){
    const vrm=V.vrm,c=vrmCfg();
    vrm.humanoid.update();
    if(vrm.lookAt)vrm.lookAt.update(dt);
    if(vrm.expressionManager)vrm.expressionManager.update();
    if(vrm.nodeConstraintManager)vrm.nodeConstraintManager.update();
    if(c.spring&&perfCap().spring!==false&&vrm.springBoneManager)vrm.springBoneManager.update(dt);
    if(vrm.materials)for(const m of vrm.materials)if(m.update)m.update(dt)
  }
  // 漫符の位置（avHead）：頭のてっぺんと足もとを画面に写した点から
  function vrmHead(){
    if(!V.m)return;
    const {THREE}=V.lib,hb=V.vrm.humanoid.getNormalizedBoneNode('head'),hp=hb?hb.getWorldPosition(new THREE.Vector3()):new THREE.Vector3();
    const top=V.root.localToWorld(new THREE.Vector3(0,V.m.top,0)),bot=V.root.localToWorld(new THREE.Vector3(0,V.m.bot,0));
    top.x=hp.x;
    const sc=v=>{v.project(V.cam);return {x:(v.x+1)/2*W,y:(1-v.y)/2*H}},t=sc(top),b=sc(bot);
    const h=Math.hypot(t.x-b.x,t.y-b.y);
    avHead={x:t.x,y:t.y,h,w:h*.3,rot:0};
    // つかめる範囲（頭のてっぺんから足もとまで、身長の 0.45 の幅）
    const cxp=sc(V.root.localToWorld(new THREE.Vector3(0,V.m.top*.5,0))).x;
    V.box={x:cxp-h*.225,y:t.y,w:h*.45,h:Math.max(20,b.y-t.y)}
  }

  // ---- 画面
  function vrmStatus(){
    const el=E('vrmStatus');if(!el)return;
    const c=vrmCfg(),m=vrmModel(c.sel);
    el.textContent=OTONOHA_TARGET!=='3d'?'':!c.models.length?'まだ VRM がありません。「＋ VRM を足す」から入れてください（3d.html は VRM とマスコットだけで、いつもの立ち絵は出しません）。':
      V.loadingId?'「'+(vrmModel(V.loadingId)?.name||'VRM')+'」を読み込んでいます…（大きいファイルは数秒かかります）':V.err?V.err:V.vrm&&m?'「'+m.name+'」を着ています。':''
  }
  function renderVrmInfo(){
    const F=V.face,c=vrmCfg().cam,t=E('vrmQuickInfo'),ci=E('vrmCamInfo');
    let s='';
    if(c.on)s=F.err?F.err:F.starting?'カメラを開いています…':F.lmP?'顔の読み取りの部品を読み込んでいます…（はじめては少し時間がかかります）':F.cur&&performance.now()-F.seen<700?'顔を読み取っています（1回 '+Math.round(F.ms)+'ミリ秒'+(F.lmCpu?'・パソコンの力で':'')+'）':F.stream||window.__vrmFakeFace?'顔が見つかりません（カメラに顔が映っているか、明るさをご確認ください）':'';
    if(t)t.textContent=s;
    if(ci)ci.textContent=s;
    const sn=E('vrmSensNow'),x=V.sens;
    if(sn)sn.textContent=c.on&&x&&F.cur?'いま読み取った値（0〜100）：あごの開き '+Math.round(x.jaw*100)+'　口すぼめ '+Math.round(x.puck*100)+'　口をとがらせる '+Math.round(x.fun*100)+'　まばたき 左'+Math.round(x.bl*100)+'・右'+Math.round(x.br*100)+'（口を閉じているときの「あごの開き」より、遊びを少し大きくすると、口の揺れが止まります）':''
  }
  function renderVrmCam(){
    const c=vrmCfg().cam,b=E('vrmCamQuick');
    if(b){b.setAttribute('aria-pressed',String(c.on));b.textContent='📷 顔の読み取り：'+(c.on?'オン':'オフ')}
    const v=document.getElementById('vrmVideo');if(v)v.classList.toggle('show',c.prev&&c.on);
    renderVrmInfo()
  }
  function vrmChip(label,on,fn,title){
    const b=document.createElement('button');b.type='button';b.className='chip'+(on?' active':'');b.textContent=label;b.setAttribute('aria-pressed',String(on));if(title)b.title=title;b.onclick=fn;return b
  }
  function renderVrm(){
    if(OTONOHA_TARGET!=='3d')return;
    renderFxLay();
    const c=vrmCfg(),bar=E('vrmBar');
    if(bar)bar.hidden=!c.models.length;
    // 衣装の一覧（設定）
    const list=E('vrmList');
    list.replaceChildren(...c.models.map((m,i)=>{
      const li=document.createElement('li');li.className='vrm-item'+(m.id===c.sel?' selected':'');
      const nm=document.createElement('input');nm.type='text';nm.maxLength=40;nm.value=m.name;nm.setAttribute('aria-label','衣装の名前');
      nm.onchange=()=>{m.name=nm.value.trim().slice(0,40)||'VRM';vrmSave();renderVrmBar();vrmStatus()};
      const wear=vrmChip(m.id===c.sel?'着ています':'着る',m.id===c.sel,()=>{c.sel=m.id;V.failId='';vrmSave(true);renderVrm()});
      const up=document.createElement('button');up.type='button';up.textContent='◀ 前へ';up.disabled=i===0;up.onclick=()=>{c.models.splice(i,1);c.models.splice(i-1,0,m);vrmSave();renderVrm()};
      const del=document.createElement('button');del.type='button';del.textContent='削除';
      del.onclick=e=>armed(e.currentTarget,'もう一度押すと削除',async()=>{
        c.models=c.models.filter(x=>x!==m);if(c.sel===m.id)c.sel=c.models[0]?.id||'';
        try{await deleteAsset('vrm:'+m.id)}catch(_){}
        vrmSave(true);renderVrm()});
      const info=document.createElement('small');info.className='studio-mini';
      info.textContent=[m.meta&&m.meta.t?'モデル名：'+m.meta.t:'',m.meta&&m.meta.a?'作者：'+m.meta.a:'',m.meta?'VRM '+(m.meta.v==='0'?'0.x':'1.0'):'',m.size?Math.round(m.size/1048576*10)/10+'MB':''].filter(Boolean).join('　');
      const row=document.createElement('div');row.className='studio-row';row.append(nm,wear,up,del);
      li.append(row,info);
      if(m.meta&&m.meta.p&&m.meta.p.length){const d=document.createElement('details');const s=document.createElement('summary');s.textContent='このモデルの利用条件（VRM に書かれているもの）';const p=document.createElement('p');p.className='studio-mini';p.textContent=m.meta.p.join('　／　');d.append(s,p);li.append(d)}
      return li
    }));
    renderVrmBar();vrmStatus();renderVrmPos();renderVrmCam();renderVrmLabels();renderVrmMix();renderVrmMotions()
  }
  function renderVrmBar(){
    const c=vrmCfg(),d=E('vrmDress'),x=E('vrmExpr');if(!d)return;
    d.replaceChildren(...c.models.map(m=>vrmChip(m.name,m.id===c.sel,()=>{if(c.sel===m.id)return;c.sel=m.id;V.failId='';vrmSave(true);renderVrm()})));
    const keys=['',...V.exprNames.filter(n=>!c.hide.includes(n)).map(n=>'r:'+n),...c.exprs.map(e=>'m:'+e.id)];
    x.replaceChildren(...keys.map(k=>vrmChip(vrmExprLabel(k),V.expr===k,()=>{V.expr=k;renderVrmBar();renderVrmMix()})));
    const mr=E('vrmMotionRow'),mo=E('vrmMotion');
    if(mr){
      mr.hidden=!c.motions.length;
      mo.replaceChildren(...c.motions.map(m=>vrmChip(m.name+(m.loop?'（くり返す）':V.mo&&V.mo.id===m.id&&V.mo.pose?'（止めるまで）':''),!!(V.mo&&V.mo.id===m.id&&V.mo.dir>0),()=>vrmMotionPlay(m.id))),
        ...(V.mo?[vrmChip('■ 止める',false,vrmMotionStop)]:[]))
    }
  }
  function vrmExprLabel(k){
    if(!k)return 'ふつう';
    const c=vrmCfg();
    if(k.startsWith('m:')){const e=c.exprs.find(x=>x.id===k.slice(2));return e?e.name:'？'}
    const n=k.slice(2);return c.labels[n]||VRM_EXPR_JA[n]||n
  }
  // 表情の名前・ボタンに出すか
  function renderVrmLabels(){
    const box=E('vrmLabelList');if(!box)return;
    const c=vrmCfg();
    if(!V.exprNames.length){box.replaceChildren(Object.assign(document.createElement('p'),{className:'studio-mini',textContent:'VRM を読み込むと、ここに表情が並びます。'}));return}
    box.replaceChildren(...V.exprNames.map(n=>{
      const row=document.createElement('div');row.className='vrm-expr-row';
      const o=document.createElement('span');o.className='vrm-orig';o.textContent=(VRM_EXPR_JA[n]?VRM_EXPR_JA[n]+'（'+n+'）':n);
      const i=document.createElement('input');i.type='text';i.maxLength=20;i.value=c.labels[n]||'';i.placeholder=VRM_EXPR_JA[n]||n;i.setAttribute('aria-label',n+' の名前');
      i.oninput=()=>{const v=i.value.trim().slice(0,20);if(v)c.labels[n]=v;else delete c.labels[n];vrmSave();renderVrmBar()};
      const l=document.createElement('label');const cb=document.createElement('input');cb.type='checkbox';cb.checked=!c.hide.includes(n);
      cb.onchange=()=>{c.hide=cb.checked?c.hide.filter(x=>x!==n):[...c.hide,n];vrmSave();renderVrmBar()};
      l.append(cb,' ボタンに出す');
      row.append(o,i,l);return row
    }))
  }
  // 組み合わせの表情（名前と、表情ごとの強さ）
  function renderVrmMix(){
    const box=E('vrmMixList');if(!box)return;
    const c=vrmCfg(),all=V.exprAll.length?V.exprAll:[...new Set(c.exprs.flatMap(e=>Object.keys(e.w)))];
    box.replaceChildren(...c.exprs.map(e=>{
      const d=document.createElement('div');d.className='vrm-mix';
      const nm=document.createElement('input');nm.type='text';nm.maxLength=20;nm.value=e.name;nm.setAttribute('aria-label','組み合わせの表情の名前');
      nm.oninput=()=>{e.name=nm.value.trim().slice(0,20)||'表情';vrmSave();renderVrmBar()};
      const on=V.expr==='m:'+e.id;
      const tryb=vrmChip(on?'いま出しています':'試す（画面に出す）',on,()=>{V.expr=on?'':'m:'+e.id;renderVrmBar();renderVrmMix()});
      const del=document.createElement('button');del.type='button';del.textContent='削除';
      del.onclick=ev=>armed(ev.currentTarget,'もう一度押すと削除',()=>{c.exprs=c.exprs.filter(x=>x!==e);if(V.expr==='m:'+e.id)V.expr='';vrmSave();renderVrmBar();renderVrmMix()});
      const top=document.createElement('div');top.className='studio-row';top.append(nm,tryb,del);
      const grid=document.createElement('div');grid.className='vrm-mix-grid';
      for(const n of all){
        const l=document.createElement('label');const out=document.createElement('output');const r=document.createElement('input');
        r.type='range';r.min=0;r.max=100;r.step=5;r.value=e.w[n]||0;out.textContent=(e.w[n]||0)+'%';
        r.oninput=()=>{const v=Number(r.value);if(v>0)e.w[n]=v;else delete e.w[n];out.textContent=v+'%';vrmSave()};
        l.append(vrmExprLabel('r:'+n)+' ',out,r);grid.append(l)
      }
      d.append(top,grid);return d
    }))
  }
  function renderVrmMotions(){
    const list=E('vrmaList');if(!list)return;
    const c=vrmCfg();
    list.replaceChildren(...c.motions.map((m,i)=>{
      const li=document.createElement('li');li.className='vrm-item';
      const nm=document.createElement('input');nm.type='text';nm.maxLength=30;nm.value=m.name;nm.setAttribute('aria-label','動きの名前');
      nm.oninput=()=>{m.name=nm.value.trim().slice(0,30)||'動き';vrmSave();renderVrmBar()};
      const l=document.createElement('label');const cb=document.createElement('input');cb.type='checkbox';cb.checked=m.loop;cb.onchange=()=>{m.loop=cb.checked;vrmSave();renderVrmBar()};l.append(cb,' くり返す');
      const lh=document.createElement('label');const hb=document.createElement('input');hb.type='checkbox';hb.checked=!!m.hold;hb.onchange=()=>{m.hold=hb.checked;if(V.mo&&V.mo.id===m.id)V.mo.pose=hb.checked||V.mo.dur<1;vrmSave();renderVrmBar()};lh.append(hb,' 終わりの形のまま止める');
      const play=vrmChip('再生',false,()=>vrmMotionPlay(m.id));
      const up=document.createElement('button');up.type='button';up.textContent='◀ 前へ';up.disabled=i===0;up.onclick=()=>{c.motions.splice(i,1);c.motions.splice(i-1,0,m);vrmSave();renderVrmMotions();renderVrmBar()};
      const del=document.createElement('button');del.type='button';del.textContent='削除';
      del.onclick=ev=>armed(ev.currentTarget,'もう一度押すと削除',async()=>{if(V.mo&&V.mo.id===m.id)vrmMotionStop();c.motions=c.motions.filter(x=>x!==m);V.anims.delete(m.id);try{await deleteAsset('vrma:'+m.id)}catch(_){}vrmSave();renderVrmMotions();renderVrmBar()});
      const row=document.createElement('div');row.className='studio-row';row.append(nm,l,lh,play,up,del);li.append(row);return li
    }))
  }
  function renderVrmPos(){
    const c=vrmCfg(),p=c.pos[state.aspect]||(V.m?vrmPos():{v:2,x:0,y:8,size:100,turn:0});
    const put=(id,v,txt)=>{const i=E(id);if(i&&document.activeElement!==i)i.value=v;const o=E(id+'Val');if(o)o.textContent=txt};
    put('vrmX',p.x,p.x+'%');put('vrmY',p.y,p.y+'%');put('vrmSize',p.size,Math.round(p.size)+'%');put('vrmTurn',p.turn,p.turn+'°');
    put('vrmSmooth',c.cam.smooth,c.cam.smooth+'');put('vrmHead',c.cam.head,c.cam.head+'%');
    put('vrmMouthGain',c.cam.mouthGain,c.cam.mouthGain+'%');put('vrmMouthDead',c.cam.mouthDead,c.cam.mouthDead+'');put('vrmBlinkSens',c.cam.blinkSens,c.cam.blinkSens+'');put('vrmGaze',c.cam.gaze,c.cam.gaze+'%');
    put('vrmLight',c.light,c.light+'%');put('vrmArm',c.arm,c.arm+'°');put('vrmExprAmt',c.exprAmt,c.exprAmt+'%');
    for(const [id,k] of [['vrmMirror','mirror'],['vrmEyes','eyes'],['vrmEyeLink','eyeLink'],['vrmGpu','gpu'],['vrmFlipV','flipV'],['vrmPrev','prev'],['vrmCam','on'],['vrmVowel','vowel']])E(id).checked=c.cam[k];
    E('vrmFps').value=String(c.cam.fps);E('vrmQuality').value=String(c.quality);E('vrmSpring').checked=c.spring;E('vrmOutline').checked=c.outline;E('vrmAa').checked=c.aa;if(E('vrmRes'))E('vrmRes').value=String(state.res3d===720?720:1080)
  }

  // 位置を変えて、保存して、表示を合わせる（drag＝つかんでいるあいだは保存をまとめる）
  function vrmPosSet(o,drag){
    const p={...vrmPos(),...o,v:2};
    p.x=vrmClamp(p.x,-60,60);p.y=vrmClamp(p.y,-60,120);p.size=vrmClamp(p.size,20,800);p.turn=vrmClamp(p.turn,-60,60);
    vrmCfg().pos[state.aspect]=p;
    if(!drag)vrmSave();
    renderVrmPos()
  }
  // 配信画面（ステージ）でのドラッグ（83-tuning-drag.js から）
  function vrmHit(p){const b=V.box;return !!(V.vrm&&b&&p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h)}

  if(OTONOHA_TARGET==='3d'){
    const c=()=>vrmCfg();
    // 人形座（3d.html）は PNG の立ち絵を使わないので、「PNGTuber」の表記を「3D」にする
    E('navLive').textContent='動画（3D）';
    {const n=E('setNoteVideo');if(n)n.textContent='いま表示しているのは「動画（3D）」の設定です。'}
    E('vrmFile').onchange=async e=>{
      const files=[...e.target.files];e.target.value='';
      const first=!c().models.length;let n=0;
      for(const f of files){
        if(!/\.vrm$/i.test(f.name)){toast('「'+f.name+'」は VRM ではありません（.vrm のファイルを選んでください）',5000);continue}
        if(f.size>VRM_BYTES){toast('「'+f.name+'」は大きすぎます（300MB まで）',5000);continue}
        if(c().models.length>=VRM_MAX){toast('VRM は'+VRM_MAX+'個までです',5000);break}
        const id=vrmId();
        try{await putAsset('vrm:'+id,new Blob([await f.arrayBuffer()],{type:'model/gltf-binary'}))}catch(_){toast('「'+f.name+'」を保存できませんでした（ブラウザの保存の空きが足りないのかもしれません）',6000);continue}
        c().models.push({id,name:f.name.replace(/\.vrm$/i,'').slice(0,40)||'VRM',size:f.size,at:new Date().toISOString().slice(0,10)});n++;
        if(!c().sel)c().sel=id
      }
      if(n){if(first)c().sel=c().models[0].id;toast('VRM を'+n+'個足しました',2500)}
      V.failId='';vrmSave(true);renderVrm()
    };
    for(const b of document.querySelectorAll('[data-vrm-preset]'))b.onclick=()=>{
      if(!V.m){toast('VRM を読み込んでから押してください',3000);return}
      c().pos[state.aspect]=vrmPresetPos(b.dataset.vrmPreset);vrmSave();renderVrmPos()};
    for(const [id,k] of [['vrmX','x'],['vrmY','y'],['vrmSize','size'],['vrmTurn','turn']])E(id).oninput=e=>{vrmPosSet({[k]:Number(e.target.value)})};
    for(const [id,k] of [['vrmSmooth','smooth'],['vrmHead','head'],['vrmMouthGain','mouthGain'],['vrmMouthDead','mouthDead'],['vrmBlinkSens','blinkSens'],['vrmGaze','gaze']])E(id).oninput=e=>{c().cam[k]=Number(e.target.value);vrmSave();renderVrmPos()};
    for(const [id,k] of [['vrmLight','light'],['vrmArm','arm'],['vrmExprAmt','exprAmt']])E(id).oninput=e=>{c()[k]=Number(e.target.value);vrmSave();renderVrmPos()};
    for(const [id,k] of [['vrmMirror','mirror'],['vrmEyes','eyes'],['vrmEyeLink','eyeLink'],['vrmGpu','gpu'],['vrmFlipV','flipV'],['vrmPrev','prev'],['vrmVowel','vowel']])E(id).onchange=e=>{c().cam[k]=e.target.checked;vrmSave();renderVrmCam()};
    // 設定のプレビューの上で、VRM をつかんで動かす・ホイール（2本指の上下）で大きさを変える
    const pv=E('settingsPreview');let pd=null;
    E('vrmPvDrag').onchange=e=>pv.classList.toggle('vrm-pv-drag',e.target.checked);
    const pvPt=e=>{const r=pv.getBoundingClientRect(),s=Math.min(r.width/W,r.height/H),ox=(r.width-W*s)/2,oy=(r.height-H*s)/2;return {x:(e.clientX-r.left-ox)/s,y:(e.clientY-r.top-oy)/s}};
    pv.addEventListener('pointerdown',e=>{if(e.button!==0||!V.vrm||pd||!E('vrmPvDrag').checked)return;const p=pvPt(e),q=vrmPos();pd={id:e.pointerId,p,x:q.x,y:q.y};pv.setPointerCapture(e.pointerId);e.preventDefault()});
    pv.addEventListener('pointermove',e=>{if(!pd||e.pointerId!==pd.id)return;const p=pvPt(e);vrmPosSet({x:Math.round((pd.x+(p.x-pd.p.x)/W*100)*2)/2,y:Math.round((pd.y+(p.y-pd.p.y)/H*100)*2)/2},true)});
    const pvEnd=e=>{if(!pd||e&&e.pointerId!==pd.id)return;if(pv.hasPointerCapture(pd.id))pv.releasePointerCapture(pd.id);pd=null;vrmSave()};
    pv.addEventListener('pointerup',pvEnd);pv.addEventListener('pointercancel',pvEnd);
    pv.addEventListener('wheel',e=>{if(!V.vrm||!E('vrmPvDrag').checked)return;e.preventDefault();const q=vrmPos();vrmPosSet({size:Math.round(q.size*Math.exp(-e.deltaY*.0015))})},{passive:false});
    const camSet=on=>{c().cam.on=on;V.face.err='';if(!on)vrmCamStop();vrmSave(true);renderVrmPos();renderVrmCam()};
    E('vrmCam').onchange=e=>camSet(e.target.checked);
    E('vrmCamQuick').onclick=()=>camSet(!c().cam.on);
    E('vrmCamDev').onchange=e=>{c().cam.dev=e.target.value;vrmSave();if(V.face.stream){vrmCamStop()}};
    E('vrmFps').onchange=e=>{c().cam.fps=Number(e.target.value);vrmSave()};
    E('vrmQuality').onchange=e=>{c().quality=Number(e.target.value);vrmSave()};
    E('vrmSpring').onchange=e=>{c().spring=e.target.checked;vrmSave()};
    E('vrmOutline').onchange=e=>{c().outline=e.target.checked;vrmSave()};
    E('vrmAa').onchange=e=>{c().aa=e.target.checked;vrmSave()};
    E('vrmRes').onchange=e=>{
      if(mediaRecorder&&mediaRecorder.state!=='inactive'){toast('収録中は映像の大きさを変えられません',4000);e.target.value=String(state.res3d===720?720:1080);return}
      state.res3d=e.target.value==='720'?720:1080;applyAspect();save()
    };
    const zero=()=>{if(!V.raw||!V.face.cur){toast('顔を読み取っているときに押してください',3000);return}c().cam.zero={...V.raw};vrmSave();toast('いまの顔の向きを正面にしました',2000)};
    E('vrmZero').onclick=zero;E('vrmZeroQuick').onclick=zero;
    E('vrmMixAdd').onclick=()=>{
      const c2=c();if(c2.exprs.length>=40){toast('組み合わせの表情は40個までです',4000);return}
      const e={id:vrmId(),name:'表情'+(c2.exprs.length+1),w:{}};c2.exprs.push(e);V.expr='m:'+e.id;vrmSave();renderVrmBar();renderVrmMix()
    };
    E('vrmaFile').onchange=async e=>{
      const files=[...e.target.files];e.target.value='';let n=0;
      for(const f of files){
        if(!/\.vrma$/i.test(f.name)){toast('「'+f.name+'」は VRMA（.vrma）ではありません',5000);continue}
        if(f.size>50*1024*1024){toast('「'+f.name+'」は大きすぎます（50MB まで）',5000);continue}
        if(c().motions.length>=40){toast('動きは40個までです',5000);break}
        const id=vrmId();
        try{await putAsset('vrma:'+id,new Blob([await f.arrayBuffer()],{type:'model/gltf-binary'}))}catch(_){toast('「'+f.name+'」を保存できませんでした',5000);continue}
        c().motions.push({id,name:f.name.replace(/\.vrma$/i,'').slice(0,30)||'動き',loop:false});n++
      }
      if(n)toast('動きを'+n+'個足しました',2500);
      vrmSave();renderVrmMotions();renderVrmBar()
    };
    E('vrmZeroClear').onclick=()=>{c().cam.zero={yaw:0,pitch:0,roll:0};vrmSave();toast('正面を元に戻しました',2000)};
    E('vrmCamBox').addEventListener('toggle',()=>{if(E('vrmCamBox').open)vrmCamDevices()});
    // 映像の向きを変えたら、その向きの位置を出し直す
    E('studioAspect').addEventListener('change',()=>setTimeout(renderVrmPos,0));
    window.addEventListener('pagehide',()=>{vrmCamStop();if(vrmSaveTm)vrmSave(true)});
    // ほかの 3d.html のタブで変えたら、こちらも合わせる
    window.addEventListener('storage',e=>{if(e.key===VRM_LS&&e.newValue&&e.storageArea===localStorage){try{vrmC=vrmClean(JSON.parse(e.newValue));renderVrm()}catch(_){}}});
    renderVrm()
  }

  // 試験・確かめ用（見るだけ）
  window.__otonohaVrmCfg=()=>vrmCfg();
  // 試験用：腕の骨と同じ名前の部品を、モデルの先頭に足す（同じ名前が2つあるモデルのまね）
  window.__otonohaVrmDup=n=>{const b=V.vrm&&V.vrm.humanoid.getNormalizedBoneNode(n);if(!b)return false;const d=new V.lib.THREE.Object3D();d.name=b.name;V.vrm.scene.add(d);V.vrm.scene.children.unshift(V.vrm.scene.children.pop());return true};
  window.__otonohaVrm=()=>({gl:V.r?{lost:V.r.getContext().isContextLost(),aa:V.rAa}:null,aniso:V.aniso||1,outline:V.outOn,cv:V.r?[V.r.domElement.width,V.r.domElement.height]:null,want:vrmWanted(),id:V.id,loading:V.loadingId,err:V.err,ready:!!V.vrm,meta:V.vrm?vrmModel(V.id)?.meta||null:null,expr:V.expr,exprNames:V.exprNames.slice(),
    motion:V.mo?{id:V.mo.id,w:+V.mo.w.toFixed(2),dir:V.mo.dir,pose:V.mo.pose,dur:+V.mo.dur.toFixed(3)}:null,moInfo:V.moInfo||null,
    arm:V.vrm?(b=>b?+b.quaternion.z.toFixed(3):null)(V.vrm.humanoid.getNormalizedBoneNode('rightUpperArm')):null,
    w:{...V.w},pos:vrmCfg().pos[state.aspect]||null,face:{on:vrmCfg().cam.on,seen:!!V.face.cur&&performance.now()-V.face.seen<700,n:V.face.n,err:V.face.err},
    head:V.vrm?(b=>b?{x:+b.rotation.x.toFixed(3),y:+b.rotation.y.toFixed(3),z:+b.rotation.z.toFixed(3)}:null)(V.vrm.humanoid.getNormalizedBoneNode('head')):null,
    canvas:V.r?{w:V.r.domElement.width,h:V.r.domElement.height}:null});
