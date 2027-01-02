/* 降らせるものの前後と顔よけ（0.13.19）。設定は state.fxLay（すべての演出に共通）。
   ・後ろの割合：particles の奥行き depth のうち、どこまでを立ち絵・マスコットの後ろに描くか
   ・顔よけ：前を降るものが顔とマスコットに近づいたら、輪郭に沿って左右へ流す。顔の場所は avHead（立ち絵の頭のてっぺん）から見積もる。
     画像の中の顔を見分けているわけではないので、ずれるときは「顔の範囲」の大きさ・上下で合わせる
   ・sys.html には立ち絵がないので、顔の場所を手で置く（mOn・mx・my・ms） */

  const fxLay=()=>state.fxLay||(state.fxLay={...defaults.fxLay});
  const fxBackCut=()=>.25+.75*fxLay().back/100;
  // よける場所（だ円）の一覧
  function fxZones(){
    const L=fxLay(),out=[];
    if(!L.face)return out;
    if(OTONOHA_SYS){if(L.mOn){const r=Math.min(W,H)*.2*L.ms/100;out.push({id:'hand',x:W*L.mx/100,y:H*L.my/100,rx:r,ry:r*1.15})}}
    else if(avHead){
      const q=avHead,s=L.size/100,d3=OTONOHA_TARGET==='3d',fw=d3?q.h*.2:Math.min(q.w*.7,q.h*.42),fh=q.h*(d3?.2:.36),dy=fh/2+q.h*L.dy/100;
      // 立ち絵が傾いているときは、頭のてっぺんから首のほうへ、傾きに沿って下ろす
      out.push({x:q.x-Math.sin(q.rot)*dy,y:q.y+Math.cos(q.rot)*dy,rx:fw/2*s,ry:fh/2*s,face:1,id:'face'})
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
  let fxShowUntil=0;
  function fxZonePreview(cx,pw,now){
    if(now>fxShowUntil)return;
    const k=pw/W;
    cx.save();cx.scale(k,k);cx.lineWidth=3/k;cx.setLineDash([12/k,8/k]);cx.strokeStyle='#d6336c';
    for(const z of fxZones()){cx.beginPath();cx.ellipse(z.x,z.y,z.rx,z.ry,0,0,Math.PI*2);cx.stroke()}
    cx.restore()
  }
  const FXL=[['fxBack','back'],['fxFaceSize','size'],['fxFaceDy','dy'],['fxMx','mx'],['fxMy','my'],['fxMs','ms']],FXLC=[['fxFace','face'],['fxMote','mote'],['fxMOn','mOn']];
  function fxLayOut(){for(const [id] of FXL)E(id+'Out').textContent=E(id).value+'%'}
  function renderFxLay(){
    const L=fxLay();
    for(const [id,k] of FXL)E(id).value=L[k];
    for(const [id,k] of FXLC)E(id).checked=L[k];
    fxLayOut()
  }
  for(const [id,k] of FXL)E(id).addEventListener('input',()=>{fxLay()[k]=Number(E(id).value);if(k!=='back')fxShowUntil=performance.now()+4000;fxLayOut();save()});
  for(const [id,k] of FXLC)E(id).addEventListener('change',()=>{fxLay()[k]=E(id).checked;if(k!=='mote')fxShowUntil=performance.now()+4000;save()});
  window.__otonohaFx={zones:fxZones,parts:()=>particles.map(p=>({x:p.x+p.ox,y:p.y,depth:p.depth,ox:p.ox,i:p.i})),drawn:()=>fxDrawn};
