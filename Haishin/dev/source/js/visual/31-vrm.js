/* 3D の立ち絵（VRM）。3d.html だけに入る（build.py の ONLY_3D）。0.12.0
   - three.js と three-vrm は Haishin/vendor/ の写し（3d.html の importmap で読む）。VRM を使うときだけ読み込む。
   - 描き方：見えない WebGL の画面に、背景を透明にして VRM を描き、毎フレームの「立ち絵」の段（30-drawing.js の drawAvatar の頭）で、
     その絵を配信画面へ写す。縦横の比は配信画面と同じ（W:H）。背景・テロップ・セトリ・配信用ウインドウ・収録は、いつもの立ち絵と同じ流れ。
   - 顔の読み取り：MediaPipe Tasks Vision の Face Landmarker（使うときに jsdelivr と Google の配信元から読み込む）。
     頭の向きは顔の変換行列から、まばたき・口・目線は blendshape（ARKit と同じ52の名前）から。
   - 画像は反転しない。「鏡のように動かす」は、読み取った動きの値（左右の向き・傾き・左右の目）だけを入れ替える。
   - VRM 0.x は向きが逆なので、three-vrm の rotateVRM0 で回し、骨の回転の x と z の符号を反対にする（three-vrm-animation と同じ扱い）。
   - VRM の実体は IndexedDB の assets の 'vrm:<id>'。設定は state.vrm（点検は 01-sanitize.js の vrmClean）。.live には入れない。 */

  const VRM_MP='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35',
    VRM_MP_MODEL='https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
    VRM_FOV=20,VRM_D=4,VRM_MAX=40,VRM_BYTES=300*1024*1024,
    VRM_EXPR_JA={happy:'喜',angry:'怒',sad:'哀',relaxed:'楽',surprised:'驚'},
    VRM_NOT_BUTTON=/^(aa|ih|ou|ee|oh|blink|blinkLeft|blinkRight|lookUp|lookDown|lookLeft|lookRight|neutral)$/;

  const V={lib:null,libP:null,r:null,scene:null,cam:null,light:null,amb:null,root:null,gaze:null,
    vrm:null,id:'',loadingId:'',failId:'',err:'',m:null,t:0,expr:'',w:{},exprNames:[],
    sm:{yaw:0,pitch:0,roll:0,gx:0,gy:0},raw:null,
    face:{lm:null,lmP:null,lmGpu:null,stream:null,starting:false,err:'',errAt:0,last:0,ms:0,cur:null,seen:0,devs:null,n:0}};

  function vrmCfg(){return state.vrm||(state.vrm=vrmClean(null))}
  function vrmModel(id){return vrmCfg().models.find(x=>x.id===id)||null}
  function vrmWanted(){const c=vrmCfg();return OTONOHA_TARGET==='3d'&&c.on&&vrmModel(c.sel)?c.sel:''}
  function vrmId(){let id;do id=Math.random().toString(36).slice(2,10);while(vrmModel(id));return id}
  const vrmClamp=(v,lo,hi)=>v<lo?lo:v>hi?hi:v;

  // ---- 部品を読む（three.js・three-vrm）
  function vrmLib(){
    if(V.lib)return Promise.resolve(V.lib);
    return V.libP||(V.libP=Promise.all([import('three'),import('three/addons/loaders/GLTFLoader.js'),import('@pixiv/three-vrm')])
      .then(([THREE,G,R])=>(V.lib={THREE,GLTFLoader:G.GLTFLoader,VRMLoaderPlugin:R.VRMLoaderPlugin,VRMUtils:R.VRMUtils}))
      .catch(e=>{V.libP=null;throw Error('3D の部品を読み込めませんでした（'+(e&&e.message||e)+'）。3d.html を公開場所（GitHub Pages）から開いているか、ご確認ください')}))
  }
  function vrmStage(){
    if(V.r)return;
    const {THREE}=V.lib,cv=document.createElement('canvas');
    V.r=new THREE.WebGLRenderer({canvas:cv,alpha:true,antialias:false,premultipliedAlpha:true,powerPreference:'default'});
    V.r.setClearColor(0x000000,0);
    V.scene=new THREE.Scene();
    V.cam=new THREE.PerspectiveCamera(VRM_FOV,W/H,.1,50);
    V.cam.position.set(0,0,VRM_D);V.cam.lookAt(0,0,0);
    V.light=new THREE.DirectionalLight(0xffffff,Math.PI);V.light.position.set(.6,1.2,2);V.scene.add(V.light);
    V.amb=new THREE.AmbientLight(0xffffff,.35);V.scene.add(V.amb);
    V.root=new THREE.Group();V.scene.add(V.root);
    V.gaze=new THREE.Object3D();V.scene.add(V.gaze);
    cv.addEventListener('webglcontextlost',e=>{e.preventDefault();V.err='3D の描画が止まりました（グラフィックの資源が足りないのかもしれません）。「3D の描画の細かさ」を下げるか、ページを開き直してください';vrmStatus()});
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
      if(vrm.lookAt){vrm.lookAt.target=V.gaze;vrm.lookAt.autoUpdate=true}
      const old=V.vrm;
      V.vrm=vrm;V.id=id;V.root.add(vrm.scene);
      if(old){V.root.remove(old.scene);VRMUtils.deepDispose(old.scene)}
      V.m=vrmMetrics(vrm);V.w={};V.t=0;
      V.exprNames=vrm.expressionManager?vrm.expressionManager.expressions.map(x=>x.expressionName).filter(n=>!VRM_NOT_BUTTON.test(n)):[];
      if(V.expr&&!V.exprNames.includes(V.expr))V.expr='';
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
    save()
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
    return {x:0,y:vrmClamp(r((yw+vh/2)/vh*100),-600,100),size:vrmClamp(r(s/base*100),20,800),turn:0}
  }
  function vrmPos(){
    const c=vrmCfg(),a=state.aspect;
    if(!c.pos[a]&&V.m)c.pos[a]=vrmPresetPos(a==='landscape'?'waist':'waist');
    return c.pos[a]||{x:0,y:0,size:100,turn:0}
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
      const s=await navigator.mediaDevices.getUserMedia({audio:false,video:{...(c.dev?{deviceId:{exact:c.dev}}:{}),width:{ideal:640},height:{ideal:480},frameRate:{ideal:30}}});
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
    if((fake||F.lm&&v&&v.readyState>=2&&F.stream)&&now-F.last>=1000/c.fps){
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
    const g=k=>b[k]||0,eye=v=>vrmClamp((v-.12)/.5,0,1);
    // アバターの左目（画面では右）：鏡なら本人の右目、鏡でなければ本人の左目
    let bl=eye(g(mir?'eyeBlinkRight':'eyeBlinkLeft')),br=eye(g(mir?'eyeBlinkLeft':'eyeBlinkRight'));
    if(c.eyeLink&&Math.abs(bl-br)<.35)bl=br=(bl+br)/2;
    const jaw=g('jawOpen'),fun=g('mouthFunnel'),puck=g('mouthPucker'),smile=(g('mouthSmileLeft')+g('mouthSmileRight'))/2,str=(g('mouthStretchLeft')+g('mouthStretchRight'))/2;
    const mouth={
      aa:vrmClamp(jaw*1.7-fun*.6-puck*.4,0,1),
      oh:vrmClamp(fun*1.5,0,1)*vrmClamp(jaw*3,0,1),
      ou:vrmClamp(puck*1.5-jaw*.5,0,1),
      ee:vrmClamp(str*2+smile*.4-fun,0,1)*vrmClamp(.3+jaw*3,0,1),
      ih:vrmClamp(smile*.8-jaw,0,1)*.6};
    // 目線：本人から見て右を見ているとき gy>0。鏡なら画面の右（+x）、鏡でなければアバター自身の右（画面の左）
    const gy=(g('eyeLookInLeft')-g('eyeLookOutLeft')+g('eyeLookOutRight')-g('eyeLookInRight'))/2,
      gp=(g('eyeLookUpLeft')+g('eyeLookUpRight')-g('eyeLookDownLeft')-g('eyeLookDownRight'))/2;
    return {yaw,pitch,roll,bl,br,mouth,gx:mir?gy:-gy,gy:gp}
  }
  // 声だけで口を動かす（カメラを使わないとき・カメラの口が小さいとき）
  function vrmMicMouth(now,lv){
    if(lv<.02)return {aa:0,ih:0,ou:0,ee:0,oh:0};
    const ph=now/150;
    return {aa:lv*(.75+.25*Math.sin(ph)),oh:lv*Math.max(0,Math.sin(ph*.7+1))*.35,ih:lv*Math.max(0,Math.sin(ph*1.3+2))*.25,ou:0,ee:0}
  }

  // ---- 1フレームぶん（drawAvatar から呼ぶ）。描いた（または読み込み中で、わざと描かない）ときは true
  function vrmFrame(now,talking,blink){
    const want=vrmWanted();
    if(!want){if(V.face.stream)vrmCamStop();return false}
    if(V.id!==want&&V.loadingId!==want&&V.failId!==want)vrmLoad(want);
    if(!V.vrm)return !(V.failId===want&&!V.loadingId);
    const c=vrmCfg(),dt=V.t?vrmClamp((now-V.t)/1000,0,.25):1/30;V.t=now;
    const q=c.quality/100,h=Math.max(2,Math.round(H*q)),w=Math.max(2,Math.round(h*W/H)),cv=V.r.domElement;
    if(cv.width!==w||cv.height!==h)V.r.setSize(w,h,false);
    if(V.cam.aspect!==W/H){V.cam.aspect=W/H;V.cam.updateProjectionMatrix()}
    const {vh,vw}=vrmVis(),p=vrmPos(),s=vrmBase()*p.size/100;
    V.root.scale.setScalar(s);
    V.root.position.set(p.x/100*vw,-vh/2+p.y/100*vh,0);
    V.root.rotation.y=p.turn*Math.PI/180;
    V.light.intensity=Math.PI*c.light/100;V.amb.intensity=.35*c.light/100;
    vrmPose(now,dt,blink);
    vrmUpdate(dt);
    V.r.render(V.scene,V.cam);
    g.save();
    {const a=switchAlpha(now);if(a<1)g.globalAlpha=a}
    g.imageSmoothingEnabled=true;g.imageSmoothingQuality=q<1?'medium':'low';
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
    // 目線：読み取っていればその向き、なければカメラ
    const eyes=tr&&c.cam.eyes,cp=V.cam.position;
    V.gaze.position.set(cp.x+(eyes?sm.gx*2.2:0),cp.y+(eyes?sm.gy*1.4:0),cp.z);
    const em=vrm.expressionManager;if(!em)return;
    const w={};
    if(V.expr)w[V.expr]=c.exprAmt/100;
    const lv=selfSpeak()?talkEnv:0;
    let mo=tr&&c.cam.mouth!=='mic'?tr.mouth:null;
    if(!mo||c.cam.mouth==='both'&&lv*.8>mo.aa+mo.oh)mo=vrmMicMouth(now,lv);
    Object.assign(w,mo);
    if(tr){w.blinkLeft=tr.bl;w.blinkRight=tr.br}else w.blink=blinkOn?1:0;
    const ke=1-Math.exp(-dt*20);
    for(const n of new Set([...Object.keys(V.w),...Object.keys(w)])){
      const t=w[n]||0,cur=V.w[n]||0,v=n.startsWith('blink')&&!tr?t:cur+(t-cur)*ke;
      V.w[n]=v;em.setValue(n,v)
    }
  }
  function vrmUpdate(dt){
    const vrm=V.vrm,c=vrmCfg();
    vrm.humanoid.update();
    if(vrm.lookAt)vrm.lookAt.update(dt);
    if(vrm.expressionManager)vrm.expressionManager.update();
    if(vrm.nodeConstraintManager)vrm.nodeConstraintManager.update();
    if(c.spring&&vrm.springBoneManager)vrm.springBoneManager.update(dt);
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
    avHead={x:t.x,y:t.y,h,w:h*.3,rot:0}
  }

  // ---- 画面
  function vrmStatus(){
    const el=E('vrmStatus');if(!el)return;
    const c=vrmCfg(),m=vrmModel(c.sel);
    el.textContent=OTONOHA_TARGET!=='3d'?'':!c.models.length?'まだ VRM がありません。「＋ VRM を足す」から入れてください。':!c.on?'いまは、いつもの立ち絵です。':
      V.loadingId?'「'+(vrmModel(V.loadingId)?.name||'VRM')+'」を読み込んでいます…（大きいファイルは数秒かかります）':V.err?V.err:V.vrm&&m?'「'+m.name+'」を着ています。':''
  }
  function renderVrmInfo(){
    const F=V.face,c=vrmCfg().cam,t=E('vrmQuickInfo'),ci=E('vrmCamInfo');
    let s='';
    if(c.on)s=F.err?F.err:F.starting?'カメラを開いています…':F.lmP?'顔の読み取りの部品を読み込んでいます…（はじめては少し時間がかかります）':F.cur&&performance.now()-F.seen<700?'顔を読み取っています（1回 '+Math.round(F.ms)+'ミリ秒'+(F.lmCpu?'・パソコンの力で':'')+'）':F.stream||window.__vrmFakeFace?'顔が見つかりません（カメラに顔が映っているか、明るさをご確認ください）':'';
    if(t)t.textContent=s;
    if(ci)ci.textContent=s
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
    const c=vrmCfg(),bar=E('vrmBar');
    if(bar)bar.hidden=!c.on||!c.models.length;
    E('vrmOn').checked=c.on;
    // 衣装の一覧（設定）
    const list=E('vrmList');
    list.replaceChildren(...c.models.map((m,i)=>{
      const li=document.createElement('li');li.className='vrm-item'+(m.id===c.sel?' selected':'');
      const nm=document.createElement('input');nm.type='text';nm.maxLength=40;nm.value=m.name;nm.setAttribute('aria-label','衣装の名前');
      nm.onchange=()=>{m.name=nm.value.trim().slice(0,40)||'VRM';save();renderVrmBar();vrmStatus()};
      const wear=vrmChip(m.id===c.sel?'着ています':'着る',m.id===c.sel,()=>{c.sel=m.id;V.failId='';saveNow();renderVrm()});
      const up=document.createElement('button');up.type='button';up.textContent='◀ 前へ';up.disabled=i===0;up.onclick=()=>{c.models.splice(i,1);c.models.splice(i-1,0,m);save();renderVrm()};
      const del=document.createElement('button');del.type='button';del.textContent='削除';
      del.onclick=e=>armed(e.currentTarget,'もう一度押すと削除',async()=>{
        c.models=c.models.filter(x=>x!==m);if(c.sel===m.id)c.sel=c.models[0]?.id||'';
        try{await deleteAsset('vrm:'+m.id)}catch(_){}
        saveNow();renderVrm()});
      const info=document.createElement('small');info.className='studio-mini';
      info.textContent=[m.meta&&m.meta.t?'モデル名：'+m.meta.t:'',m.meta&&m.meta.a?'作者：'+m.meta.a:'',m.meta?'VRM '+(m.meta.v==='0'?'0.x':'1.0'):'',m.size?Math.round(m.size/1048576*10)/10+'MB':''].filter(Boolean).join('　');
      const row=document.createElement('div');row.className='studio-row';row.append(nm,wear,up,del);
      li.append(row,info);
      if(m.meta&&m.meta.p&&m.meta.p.length){const d=document.createElement('details');const s=document.createElement('summary');s.textContent='このモデルの利用条件（VRM に書かれているもの）';const p=document.createElement('p');p.className='studio-mini';p.textContent=m.meta.p.join('　／　');d.append(s,p);li.append(d)}
      return li
    }));
    renderVrmBar();vrmStatus();renderVrmPos();renderVrmCam()
  }
  function renderVrmBar(){
    const c=vrmCfg(),d=E('vrmDress'),x=E('vrmExpr');if(!d)return;
    d.replaceChildren(...c.models.map(m=>vrmChip(m.name,m.id===c.sel,()=>{if(c.sel===m.id)return;c.sel=m.id;V.failId='';saveNow();renderVrm()})));
    const names=['',...V.exprNames];
    x.replaceChildren(...names.map(n=>vrmChip(n?VRM_EXPR_JA[n]||n:'ふつう',V.expr===n,()=>{V.expr=n;renderVrmBar()},n&&VRM_EXPR_JA[n]?n:'')))
  }
  function renderVrmPos(){
    const c=vrmCfg(),p=c.pos[state.aspect]||(V.m?vrmPos():{x:0,y:0,size:100,turn:0});
    const put=(id,v,txt)=>{const i=E(id);if(i&&document.activeElement!==i)i.value=v;const o=E(id+'Val');if(o)o.textContent=txt};
    put('vrmX',p.x,p.x+'%');put('vrmY',p.y,p.y+'%');put('vrmSize',p.size,Math.round(p.size)+'%');put('vrmTurn',p.turn,p.turn+'°');
    put('vrmSmooth',c.cam.smooth,c.cam.smooth+'');put('vrmHead',c.cam.head,c.cam.head+'%');
    put('vrmLight',c.light,c.light+'%');put('vrmArm',c.arm,c.arm+'°');put('vrmExprAmt',c.exprAmt,c.exprAmt+'%');
    for(const [id,k] of [['vrmMirror','mirror'],['vrmEyes','eyes'],['vrmEyeLink','eyeLink'],['vrmGpu','gpu'],['vrmFlipV','flipV'],['vrmPrev','prev'],['vrmCam','on']])E(id).checked=c.cam[k];
    E('vrmMouth').value=c.cam.mouth;E('vrmFps').value=String(c.cam.fps);E('vrmQuality').value=String(c.quality);E('vrmSpring').checked=c.spring
  }

  if(OTONOHA_TARGET==='3d'){
    const c=()=>vrmCfg();
    E('vrmOn').onchange=e=>{c().on=e.target.checked;V.failId='';saveNow();renderVrm()};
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
      if(n){if(first){c().on=true;c().sel=c().models[0].id}toast('VRM を'+n+'個足しました',2500)}
      V.failId='';saveNow();renderVrm()
    };
    for(const b of document.querySelectorAll('[data-vrm-preset]'))b.onclick=()=>{
      if(!V.m){toast('VRM を読み込んでから押してください',3000);return}
      c().pos[state.aspect]=vrmPresetPos(b.dataset.vrmPreset);save();renderVrmPos()};
    for(const [id,k] of [['vrmX','x'],['vrmY','y'],['vrmSize','size'],['vrmTurn','turn']])E(id).oninput=e=>{const p=vrmPos();p[k]=Number(e.target.value);c().pos[state.aspect]={...p};save();renderVrmPos()};
    for(const [id,k] of [['vrmSmooth','smooth'],['vrmHead','head']])E(id).oninput=e=>{c().cam[k]=Number(e.target.value);save();renderVrmPos()};
    for(const [id,k] of [['vrmLight','light'],['vrmArm','arm'],['vrmExprAmt','exprAmt']])E(id).oninput=e=>{c()[k]=Number(e.target.value);save();renderVrmPos()};
    for(const [id,k] of [['vrmMirror','mirror'],['vrmEyes','eyes'],['vrmEyeLink','eyeLink'],['vrmGpu','gpu'],['vrmFlipV','flipV'],['vrmPrev','prev']])E(id).onchange=e=>{c().cam[k]=e.target.checked;save();renderVrmCam()};
    const camSet=on=>{c().cam.on=on;V.face.err='';if(!on)vrmCamStop();saveNow();renderVrmPos();renderVrmCam()};
    E('vrmCam').onchange=e=>camSet(e.target.checked);
    E('vrmCamQuick').onclick=()=>camSet(!c().cam.on);
    E('vrmCamDev').onchange=e=>{c().cam.dev=e.target.value;save();if(V.face.stream){vrmCamStop()}};
    E('vrmMouth').onchange=e=>{c().cam.mouth=e.target.value;save()};
    E('vrmFps').onchange=e=>{c().cam.fps=Number(e.target.value);save()};
    E('vrmQuality').onchange=e=>{c().quality=Number(e.target.value);save()};
    E('vrmSpring').onchange=e=>{c().spring=e.target.checked;save()};
    const zero=()=>{if(!V.raw||!V.face.cur){toast('顔を読み取っているときに押してください',3000);return}c().cam.zero={...V.raw};save();toast('いまの顔の向きを正面にしました',2000)};
    E('vrmZero').onclick=zero;E('vrmZeroQuick').onclick=zero;
    E('vrmZeroClear').onclick=()=>{c().cam.zero={yaw:0,pitch:0,roll:0};save();toast('正面を元に戻しました',2000)};
    E('vrmCamBox').addEventListener('toggle',()=>{if(E('vrmCamBox').open)vrmCamDevices()});
    // 映像の向きを変えたら、その向きの位置を出し直す
    E('studioAspect').addEventListener('change',()=>setTimeout(renderVrmPos,0));
    window.addEventListener('pagehide',vrmCamStop);
    renderVrm()
  }

  // 試験・確かめ用（見るだけ）
  window.__otonohaVrm=()=>({want:vrmWanted(),id:V.id,loading:V.loadingId,err:V.err,ready:!!V.vrm,meta:V.vrm?vrmModel(V.id)?.meta||null:null,expr:V.expr,exprNames:V.exprNames.slice(),
    w:{...V.w},pos:vrmCfg().pos[state.aspect]||null,face:{on:vrmCfg().cam.on,seen:!!V.face.cur&&performance.now()-V.face.seen<700,n:V.face.n,err:V.face.err},
    head:V.vrm?(b=>b?{x:+b.rotation.x.toFixed(3),y:+b.rotation.y.toFixed(3),z:+b.rotation.z.toFixed(3)}:null)(V.vrm.humanoid.getNormalizedBoneNode('head')):null,
    canvas:V.r?{w:V.r.domElement.width,h:V.r.domElement.height}:null});
