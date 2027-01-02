/* 降らせるものの前後と顔よけ（0.13.19）。設定は state.fxLay（すべての演出に共通）。
   ・後ろの割合：particles の奥行き depth のうち、どこまでを立ち絵・マスコットの後ろに描くか
   ・顔よけ：前を降るものが顔とマスコットに近づいたら、輪郭に沿って左右へ流す。顔の場所は avHead（立ち絵の頭のてっぺん）から見積もる。
     画像の中の顔を見分けているわけではないので、ずれるときは「顔の範囲」の大きさ・上下で合わせる
   ・0.13.21：顔の場所は立ち絵ごと（2D はキャラクターの face、3D はモデルの face）。まだ決めていない立ち絵は、0.13.20 までの共通の値（size・dy）から始める
   ・sys.html には立ち絵がないので、顔の場所を手で置く（キャラクターごと・映像の向きごとの hand） */

  const fxLay=()=>state.fxLay||(state.fxLay={...defaults.fxLay});
  const fxBackCut=()=>.25+.75*fxLay().back/100;
  // いまの立ち絵の、顔の場所の控え。set で書くと、その立ち絵だけに残る
  function faceNow(){
    const L=fxLay(),c=curChar();
    if(OTONOHA_SYS)return {key:'hand-'+state.charId+state.aspect,name:c?.name||'',v:c?.hand?.[state.aspect]||{mx:L.mx,my:L.my,ms:L.ms},
      set(x){if(c){(c.hand||(c.hand={}))[state.aspect]={...this.v,...x};save()}},reset(){if(c?.hand){delete c.hand[state.aspect];save()}}};
    const base={size:L.size,dx:0,dy:L.dy},m=OTONOHA_TARGET==='3d'&&vrmModel(vrmWanted()),o=m||c;
    return {key:m?'m-'+m.id:'c-'+state.charId,name:o?.name||'',v:o?.face||base,
      set(x){if(!o)return;o.face={...this.v,...x};if(m)vrmSave();else save()},reset(){if(!o)return;o.face={size:100,dx:0,dy:0};if(m)vrmSave();else save()}}
  }
  // 顔の大きさ 100% のときの半径と、頭のてっぺんから中心までの長さ
  function faceBase(){
    const q=avHead,d3=OTONOHA_TARGET==='3d',fw=d3?q.h*.2:Math.min(q.w*.7,q.h*.42),fh=q.h*(d3?.2:.36);
    return {rx:fw/2,ry:fh/2}
  }
  // よける場所（だ円）の一覧
  function fxZones(){
    const L=fxLay(),out=[];
    if(!L.face)return out;
    if(OTONOHA_SYS){if(L.mOn){const {key,v}=faceNow(),r=Math.min(W,H)*.2*v.ms/100;out.push({id:key,x:W*v.mx/100,y:H*v.my/100,rx:r,ry:r*1.15,face:1})}}
    else if(avHead){
      const q=avHead,{key,v}=faceNow(),b=faceBase(),dx=q.h*v.dx/100,dy=b.ry+q.h*v.dy/100,c=Math.cos(q.rot),n=Math.sin(q.rot);
      // 立ち絵が傾いているときは、傾きに沿わせる
      out.push({x:q.x+dx*c-dy*n,y:q.y+dx*n+dy*c,rx:b.rx*v.size/100,ry:b.ry*v.size/100,face:1,id:key})
    }
    // 走り回るマスコットは、よけると降るものが引きずられて見えるので、よけない
    if(!OTONOHA_SYS||sysShowMascot())for(const m of myMascots()){const b=m.show&&m.motion!=='run'&&m._box;if(b)out.push({id:m.id,x:b.x+b.w/2,y:b.y+b.h/2,rx:b.w*.42,ry:b.h*.45})}
    return out
  }
  // 0.13.20：よける場所は、ゆっくり追いかける。立ち絵の弾み・ゆれをそのまま使うと、降るものまで一緒に震えるため
  const fxSlow=new Map();
  function fxZonesCalm(dt){
    const k=1-Math.exp(-dt/1.6),z=fxZones(),ids=new Set();
    for(const q of z){
      const id=q.id||'face';ids.add(id);
      const o=fxSlow.get(id);
      if(o)for(const n of ['x','y','rx','ry'])q[n]=o[n]+=(q[n]-o[n])*k;
      else fxSlow.set(id,{x:q.x,y:q.y,rx:q.rx,ry:q.ry});
      q.id=id
    }
    for(const id of fxSlow.keys())if(!ids.has(id))fxSlow.delete(id);
    return z
  }
  // 顔よけ：川の水が石をよけるように、手前から少しずつ左右へ広がり、通り過ぎたら元の道へ戻る。
  // 輪郭の線に集めず、もとの間隔を保ったまま外側へずらす。half は絵の半分の大きさ。戻り値は濃さの倍率
  function fxAvoid(p,zones,y,half,dt){
    let off=0,a=1;
    for(const z of zones){
      const rx=z.rx+half,ry=z.ry+half,ny=(y-z.y)/ry,d=p.x-z.x;
      if(Math.abs(ny)>=2.1){delete p.sd[z.id];continue}
      const s=p.sd[z.id]||(p.sd[z.id]=d>=0?1:-1),
        c=Math.cos(Math.PI*ny/4.2),b=1.12*c*c*rx,reach=rx*2.8,e=s*d;
      // e<0 は、よけているあいだに風で反対側へ流れたもの。その分も足して、顔の前へ戻さない
      if(e<reach)off+=s*(e<0?b-e*c*c:b*(1-e/reach))
    }
    // 出てきたばかりのものは、はじめからよけた所に置く
    p.ox=p.fresh?off:p.ox+(off-p.ox)*(1-Math.exp(-dt*3));
    p.fresh=false;
    for(const z of zones){
      const r=Math.hypot((p.x+p.ox-z.x)/(z.rx+half),(y-z.y)/(z.ry+half));
      if(r<1){const t=Math.max(0,Math.min(1,(r-.55)/.45));a*=t*t*(3-2*t)}
    }
    return a
  }
  // 設定画面のプレビューだけに、よける範囲を線で示す（配信画面には描かない）
  let fxShowUntil=0,facePick=false;
  function fxZonePreview(cx,pw,now){
    if(now>fxShowUntil&&!facePick)return;
    const k=pw/W;
    cx.save();cx.scale(k,k);cx.lineWidth=3/k;
    for(const z of fxZones()){
      cx.setLineDash(z.face&&facePick?[]:[12/k,8/k]);cx.strokeStyle=z.face?'#d6336c':'#7a5cc0';
      cx.beginPath();cx.ellipse(z.x,z.y,z.rx,z.ry,0,0,Math.PI*2);cx.stroke()
    }
    cx.restore()
  }
  // プレビューの上で、顔の真ん中を押す・なぞると、その場所にする
  function facePickSet(on){
    facePick=on;
    const b=E('fxFacePick'),pv=E('settingsPreview');
    b.setAttribute('aria-pressed',on);b.textContent=on?'✔ 決める':'✋ プレビューで顔の場所を決める';
    pv.classList.toggle('face-pick',on);
    if(on){
      const L=fxLay();
      if(!L.face||(OTONOHA_SYS&&!L.mOn)){L.face=true;if(OTONOHA_SYS)L.mOn=true;save();renderFxLay()}
      pv.scrollIntoView?.({block:'center',behavior:'smooth'})
    }
  }
  function faceAt(e){
    const r=E('settingsPreview').getBoundingClientRect(),k=Math.min(r.width/W,r.height/H);
    const x=(e.clientX-r.left-(r.width-W*k)/2)/k,y=(e.clientY-r.top-(r.height-H*k)/2)/k,f=faceNow(),cl=(v,a,b)=>Math.max(a,Math.min(b,Math.round(v*10)/10));
    if(OTONOHA_SYS)f.set({mx:cl(x/W*100,0,100),my:cl(y/H*100,0,100)});
    else if(avHead){
      const q=avHead,c=Math.cos(q.rot),n=Math.sin(q.rot),X=x-q.x,Y=y-q.y;
      f.set({dx:cl((X*c+Y*n)/q.h*100,-60,60),dy:cl((Y*c-X*n-faceBase().ry)/q.h*100,-40,100)})
    }
    renderFxLay()
  }
  {
    const pv=E('settingsPreview');let on=false;
    const h={pointerdown(e){on=true;try{pv.setPointerCapture(e.pointerId)}catch(_){}faceAt(e)},pointermove(e){if(on)faceAt(e)},pointerup(){on=false},pointercancel(){on=false}};
    // 3D のページの「プレビューで立ち絵を動かす」より先に受け取り、止める
    for(const k in h)pv.addEventListener(k,e=>{if(!facePick)return;e.preventDefault();e.stopImmediatePropagation();h[k](e)},true);
    E('fxFacePick').onclick=()=>facePickSet(!facePick);
    E('fxFaceReset').onclick=()=>{faceNow().reset();fxShowUntil=performance.now()+4000;renderFxLay()};
  }
  const FXF=[['fxFaceSize','size'],['fxFaceDx','dx'],['fxFaceDy','dy'],['fxMs','ms'],['fxMx','mx'],['fxMy','my']],FXLC=[['fxFace','face'],['fxMOn','mOn']];
  function fxLayOut(){for(const id of ['fxBack',...FXF.map(x=>x[0])])E(id+'Out').textContent=Math.round(E(id).value)+'%'}
  function renderFxLay(){
    const L=fxLay(),f=faceNow();
    E('fxBack').value=L.back;
    for(const [id,k] of FXF)if(k in f.v)E(id).value=f.v[k];
    for(const [id,k] of FXLC)E(id).checked=L[k];
    E('fxFaceWho').textContent=f.name?'「'+f.name+'」':'いまの立ち絵';
    fxLayOut()
  }
  E('fxBack').addEventListener('input',()=>{fxLay().back=Number(E('fxBack').value);fxLayOut();save()});
  for(const [id,k] of FXF)E(id).addEventListener('input',()=>{faceNow().set({[k]:Number(E(id).value)});fxShowUntil=performance.now()+4000;fxLayOut()});
  for(const [id,k] of FXLC)E(id).addEventListener('change',()=>{fxLay()[k]=E(id).checked;fxShowUntil=performance.now()+4000;save()});
  window.__otonohaFx={zones:fxZones,parts:()=>particles.map(p=>({x:p.x+p.ox,y:p.y,depth:p.depth,ox:p.ox,i:p.i,part:p.part,beh:p.beh})),drawn:()=>fxDrawn};
