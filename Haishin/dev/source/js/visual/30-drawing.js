/* 描画：立ち絵の位置と動き、降らせる演出、背景 */

  let W=1280,
    H=720;

  function alphaBox(im){
    if(trimCache.has(im))return trimCache.get(im);
    let box={x:0,y:0,w:im.width,h:im.height};
    try{
      const k=Math.min(1,512/Math.max(im.width,im.height)),
        cw=Math.max(1,Math.round(im.width*k)),
        ch=Math.max(1,Math.round(im.height*k)),
        cv=document.createElement('canvas');
      cv.width=cw;
      cv.height=ch;
      const cg=cv.getContext('2d',{willReadFrequently:true});
      cg.drawImage(im,0,0,cw,ch);
      const d=cg.getImageData(0,0,cw,ch).data;
      let x0=cw,
        y0=ch,
        x1=-1,
        y1=-1;
      for(let y=0;y<ch;y++)for(let x=0;x<cw;x++)if(d[(y*cw+x)*4+3]>8){
        if(x<x0)x0=x;
        if(x>x1)x1=x;
        if(y<y0)y0=y;
        if(y>y1)y1=y
      }
      if(x1>=0){
        const sx=im.width/cw,
          sy=im.height/ch;
        const bx=Math.max(0,Math.floor((x0-1)*sx)),
          by=Math.max(0,Math.floor((y0-1)*sy));
        box={x:bx,y:by,w:Math.min(im.width,Math.ceil((x1+2)*sx))-bx,h:Math.min(im.height,Math.ceil((y1+2)*sy))-by}
      }
    }catch(_){}
    trimCache.set(im,box);
    return box
  }

  function charRect(ref){
    const c=curChar();
    if(!ref||(c&&c.trim===false))return {x:0,y:0,w:ref?ref.width:0,h:ref?ref.height:0};
    const ims=(c&&c.mode==='single')?[images.png0]:[images.png0,images.png1,images.png2,images.png3];
    let x0=Infinity,
      y0=Infinity,
      x1=-Infinity,
      y1=-Infinity;
    for(const im of ims){
      if(!im||im.width!==ref.width||im.height!==ref.height)continue;
      const b=alphaBox(im);
      x0=Math.min(x0,b.x);
      y0=Math.min(y0,b.y);
      x1=Math.max(x1,b.x+b.w);
      y1=Math.max(y1,b.y+b.h)
    }
    if(!isFinite(x0))return {x:0,y:0,w:ref.width,h:ref.height};
    return {x:x0,y:y0,w:x1-x0,h:y1-y0}
  }

  function avatarGeom(){
    const ref=images.png0||images.png1||images.png2||images.png3;
    const ox=state.x*W/100,
      oy=state.y*H/100;
    if(ref){
      const r=charRect(ref),
        f=Math.min(W/r.w,H/r.h)*state.scale/100,
        w=r.w*f,
        h=r.h*f;
      return {cx:W/2+ox,bottom:H+oy,w,h,faceY:H+oy-h*.86}
    }
    const s=state.scale/85;
    return {cx:W/2+ox,bottom:H*.548+oy+243*s,w:216*s,h:450*s,faceY:H*.548+oy-43*s}
  }

  let motion='still',
    talkEnv=0,
    // 声の強さ（なめらかにしない、いまの値）。音節の出だしを拾うのに使う
    talkRaw=0;
  const MOTION_LABEL={still:'直立',sing:'歌うゆらぎ',hop:'ぴょんぴょん',shake:'ガタガタ',wander:'右往左往',iya:'いやいや'};

  const rnd=n=>{
    const v=Math.sin(n*127.1+311.7)*43758.5453;
    return v-Math.floor(v)
  };

  let poseLast=0,
    envS=0,
    singPh=0,
    hopPh=0,
    iyaPh=0,
    shakeT=0,
    hopRun=false;
  // 0.13.8：声に合わせた動き。決まった速さの往復（sin）や、口の開け閉めのたびに跳ね上がる動きをやめ、
  // 音の出だし（口が開くたび）に小さく「とん」と押して、ばねのように戻す。話す速さ・強さに合わせて自然に揺れる。
  // y・v＝上下（弾む）、r・rv＝傾き（揺れる）、p・pv＝発話時に少し弾む（口の絵があるキャラクター）
  const tk={y:0,v:0,r:0,rv:0,p:0,pv:0,was:false,quiet:9,dir:1,lean:0,n:0,base:0,armed:true,kH:0,kP:0,gap:9};
  const mw={sing:0,hop:0,shake:0,wander:0,iya:0};
  // 動きごとの大きさ・速さ。表情に連動した動きは、その表情の値（e.amt・e.spd）を使う。
  // 表情を切り替えたときに大きさが急に変わらないよう、値もなめらかに寄せる（mk・ms）
  const MKEY={sing:'Sing',hop:'Hop',shake:'Shake',wander:'Wander',iya:'Iya'};
  const mk={sing:1,hop:1,shake:1,wander:1,iya:1},ms={sing:1,hop:1,shake:1,wander:1,iya:1};
  function motionParam(m){
    const e=curExprObj();
    if(e&&e.motion===m)return [(Number.isFinite(e.amt)?e.amt:100)/100,(Number.isFinite(e.spd)?e.spd:100)/100];
    const a=state['motion'+MKEY[m]],sp=state['motion'+MKEY[m]+'Speed'];
    return [(Number.isFinite(a)?a:100)/100,(Number.isFinite(sp)?sp:100)/100]
  }
  // 右往左往の状態：x＝いまの位置（-1〜1。1で歩く幅いっぱい）、v＝速さ、tx＝行き先、lean＝傾き
  const wan={x:0,v:0,tx:0,next:0,t:0,n:0,step:0,lean:0,dir:1};

  function vnoise(x,seed){
    const i=Math.floor(x),
      f=x-i,
      s=f*f*(3-2*f);
    return (rnd(i+seed)*(1-s)+rnd(i+1+seed)*s)*2-1
  }

  function avatarPose(now,talking){
    const t=now/1000,
      TAU=Math.PI*2,
      geo=avatarGeom(),
      pv=Math.min(geo.bottom,H*1.04),
      arm=Math.max(H*.3,pv-geo.faceY),
      // 動きの大きさの物差し：画面に見えている立ち絵の高さ（大きく拡大した立ち絵は画面の高さで頭打ち）。
      // 立ち絵の大きさを変えても、同じ％なら同じくらいに見える。q＝高さ600pxの立ち絵のときを1とした倍率
      S=Math.max(H*.2,Math.min(geo.h,H*1.15)),
      q=S/600;

    // 0.11.22：10fps より遅いときも動きが遅れないよう、上限を0.1秒から0.25秒に
    const dtp=poseLast?Math.min(.25,Math.max(0,(now-poseLast)/1000)):0;
    poseLast=now;

    const ease=(v,to,tc)=>v+(to-v)*(1-Math.exp(-dtp/tc));

    {const te=selfSpeak()?talkEnv:0;envS=ease(envS,te,te>envS?.16:.6)}
    // 声に合わせた動き（ばね）。音の出だし＝話し始め・口が開いた瞬間に、小さく押す
    {
      const c0=curChar(),single=!!(c0&&c0.mode==='single'),tm=single?(c0.talk||'hop'):'',spk=talking&&selfSpeak();
      // 音の出だし：口が開いた瞬間か、声の強さがすっと上がった瞬間（「開けたまま」の口でも、音節ごとに拾う）
      const te=selfSpeak()?talkRaw:0;
      tk.base+=(te-tk.base)*(1-Math.exp(-dtp/.18));
      let onset=spk&&!tk.was;tk.was=spk;
      // 同じ音節で何度も押さないよう、0.12秒は間をあける
      tk.gap+=dtp;
      if(tk.armed&&tk.gap>.12&&te-tk.base>.2&&te>.25){onset=true;tk.armed=false}
      else if(!tk.armed&&(te<tk.base+.03||te<.12))tk.armed=true;
      if(onset)tk.gap=0;
      const wasQuiet=tk.quiet;
      tk.quiet=spk||te>.12?0:tk.quiet+dtp;
      if(onset){
        const f=.55+.45*Math.min(1,envS*1.4);tk.n++;
        if(tm==='hop')tk.kH=Math.max(tk.kH,f);
        if(tm==='sway'){
          // 間（0.4秒以上）のあとの話し始めでは、傾く向きを決め直す（おおむね交互に、ときどき同じ向き）
          if(wasQuiet>=.4||tk.n===1)tk.dir=rnd(tk.n*1.37+.2)<.75?-tk.dir:tk.dir;
          tk.rv+=tk.dir*f*TAU*hzCap(1.1)*.35
        }
        if(!single&&state.bounce)tk.kP=Math.max(tk.kP,f)
      }
      // 傾きの「戻り先」：話しているあいだは、決めた向きへ声の強さぶんだけ寄せる（止まると、まっすぐへ戻る）
      tk.lean=ease(tk.lean,tm==='sway'?tk.dir*Math.min(1,envS*1.3)*.55:0,.35);
      const step=(x,v,w,z,tgt,st)=>{const a=-w*w*(x-tgt)-2*z*w*v;v+=a*st;return [x+v*st,v]};
      const wH=TAU*hzCap(2.4),wR=TAU*hzCap(1.1),wP=TAU*hzCap(3);

      let left=dtp;
      while(left>1e-6){
        const st=Math.min(1/240,left);left-=st;
        // 弾む・少し弾む：音の出だしで「持ち上げ先」を一瞬上げ（すぐ下がる）、そこへばねで寄せる。跳ね上がらず、ふわっと上がって戻る
        tk.kH*=Math.exp(-st/.09);tk.kP*=Math.exp(-st/.08);
        [tk.y,tk.v]=step(tk.y,tk.v,wH,.62,tk.kH*1.9,st);
        [tk.r,tk.rv]=step(tk.r,tk.rv,wR,.75,tk.lean,st);
        [tk.p,tk.pv]=step(tk.p,tk.pv,wP,.65,tk.kP*1.7,st)
      }
      // 「動かない」や、使わない動きのときは、残った揺れも静かに止める
      if(tm!=='hop'){tk.y*=Math.exp(-dtp*8);tk.v*=Math.exp(-dtp*8)}
      if(tm!=='sway'){tk.r*=Math.exp(-dtp*6);tk.rv*=Math.exp(-dtp*6)}
      if(single||!state.bounce){tk.p*=Math.exp(-dtp*8);tk.pv*=Math.exp(-dtp*8)}
    }

    const em=effMotion();
    // ぴょんぴょんは、止めても宙に浮いたまま消えないよう、いまの一跳びを着地まで続けてから止める。始めるときは、しゃがむところから
    if(em==='hop'){if(!hopRun){hopRun=true;if(mw.hop<.05)hopPh=Math.ceil(hopPh)}}
    else if(hopRun&&hopPh%1>=.82)hopRun=false;
    for(const m in mw){
      mw[m]=ease(mw[m],(m==='hop'?hopRun:em===m)?1:0,m==='hop'?.08:.28);
      const [a,sp]=motionParam(m);mk[m]=ease(mk[m],a,.25);ms[m]=ease(ms[m],sp,.25)
    }

    const k=state.motionAmt/100;
    let dx=0,
      dy=0,
      rot=0;

    // 発話時に少し弾む（口の絵があるキャラクターだけ。1枚絵は「話すときの動き」で決める）
    dy-=Math.max(0,tk.p)*7*q;

    if(mw.sing>.001){
      const kS=mk.sing*mw.sing,
        sp=ms.sing;
      singPh+=dtp*TAU/5.6*sp*(.9+.25*envS);

      const lean=Math.sin(singPh)*.8+Math.sin(singPh*.47+1.9)*.2;

      const head=lean*11*q*(.75+.45*envS)+Math.sin(singPh*1.63+.6)*1.6*q;

      rot+=head/arm*kS;
      dx+=Math.sin(singPh-.5)*5*q*kS*(.8+.3*envS);

      dy-=((Math.cos(singPh*2)*.5+.5)*2.2*q+envS*4*q)*kS
    }

    // ぴょんぴょん：しゃがむ→跳ぶ（放物線）→着地で沈む→少し止まる、をくり返す。縦横比は変えず、位置だけで動かす
    if(mw.hop>.001){
      const kH=mk.hop*mw.hop;
      hopPh+=dtp/.74*ms.hop;
      const ph=hopPh%1,
        J=S*.055,
        D=J*.2;
      let y=0;
      if(ph<.16)y=D*Math.sin(ph/.16*Math.PI);
      else if(ph<.66){const x=(ph-.16)/.5;y=-4*x*(1-x)*J}
      else if(ph<.82)y=D*1.15*Math.sin((ph-.66)/.16*Math.PI);
      dy+=y*kH
    }

    // 右往左往：行き先を決めて歩いて向かい、着くか着かないかのうちに逆へ向きを変える（あたふた）。ときどき、その場で小さくおろおろする。
    // 歩くあいだは一歩ごとに少し上下し、進む向きへ少し傾く。止めたとき・表情を戻したときは、まん中まで歩いて戻る（すべって戻らない）
    {
      const on=em==='wander',sW=on?ms.wander:1,R=W*.13*mk.wander;
      wan.t+=dtp*sW;
      if(on){
        if(wan.t>=wan.next){
          const n=++wan.n,r1=rnd(n*1.73+.31),r2=rnd(n*2.31+.97),r3=rnd(n*3.11+.53);
          if(r2<.22&&Math.abs(wan.x)<.85)wan.tx=Math.max(-1,Math.min(1,wan.x+(r1-.5)*.36));
          else{wan.dir=wan.x>.15?-1:wan.x<-.15?1:-wan.dir;wan.tx=wan.dir*(.35+.65*r1)}
          wan.next=wan.t+.75+.85*r3
        }
      }else{wan.tx=0;wan.next=0}
      const h=1/120;let left=dtp*sW;
      const w0=4.4,vmax=1.7;
      while(left>1e-6){
        const st=Math.min(h,left);left-=st;
        const acc=w0*w0*(wan.tx-wan.x)-2*w0*wan.v;
        wan.v=Math.max(-vmax,Math.min(vmax,wan.v+acc*st));
        wan.x+=wan.v*st
      }
      if(!on&&Math.abs(wan.x)<.002&&Math.abs(wan.v)<.01){wan.x=0;wan.v=0}
      const vpx=wan.v*sW*R,
        g=Math.min(1,Math.abs(vpx)/(S*.4));
      wan.step+=Math.abs(vpx)*dtp/(S*.12);
      wan.lean=ease(wan.lean,Math.max(-1,Math.min(1,vpx/(S*.6)))*.05,.18);
      dx+=wan.x*R;
      dy-=Math.abs(Math.sin(wan.step*Math.PI))*S*.014*g;
      rot+=wan.lean
    }

    // いやいや：足もとを軸に、上半身を左右へ振る。左右の端で少しためてから戻る（規則的に見えないよう、速さと大きさをゆっくりずらす）
    if(mw.iya>.001){
      const kI=mk.iya*mw.iya;
      iyaPh+=dtp*TAU*hzCap(2.1)*ms.iya*(1+.15*vnoise(t*1.3,.23));
      const env=.82+.18*vnoise(t*.9,.91),
        s=(Math.sin(iyaPh)+.16*Math.sin(3*iyaPh))/1.03;
      rot+=s*.042*env*kI;
      dx+=Math.sin(iyaPh-.4)*S*.007*env*kI;
      dy-=Math.abs(Math.sin(iyaPh))*S*.004*env*kI
    }

    // ガタガタ：細かくふるえる
    if(mw.shake>.001){
      const kX=mk.shake*mw.shake;
      shakeT+=dtp*13*ms.shake;
      const f=shakeT;
      dx+=vnoise(f,.1)*6*q*kX;
      dy+=vnoise(f,.37)*2.6*q*kX;
      rot+=vnoise(f*.8,.71)*3*q/arm*kX
    }

    const c=curChar();
    if(c){
      if(c.breath)dy-=(Math.sin(t*TAU/3.8)*.5+.5)*3*q*k;

      if(c.mode==='single'){
        // 弾む：音の出だしごとに小さく上がって、ばねで戻る（上だけ。沈み込みは浅く）＋話しているあいだ少し持ち上がる
        if(c.talk!=='none'&&c.talk!=='sway')dy-=(Math.max(0,tk.y)+Math.min(0,tk.y)*.25)*9*q*k+envS*2.5*q*k;
        // 揺れる：話すまとまりごとに、ゆっくり左右どちらかへ傾き、音の出だしで少し揺れる
        rot+=tk.r*9*q/arm*k;
        dx+=tk.r*4*q*k
      }
    }

    return {dx,dy,rot,sx:1,sy:1,pv};
  }

  // 試験用：いちばん新しい立ち絵の動き（dx・dy・rot）と、声の強さ・ばねの状態
  let poseOut=null;
  window.__otonohaPose=()=>poseOut&&{dx:poseOut.dx,dy:poseOut.dy,rot:poseOut.rot,env:envS,talkEnv,tk:{...tk}};
  const avCache=new Map();

  function avSprite(im,r,f){
    const dw=r.w*f,
      dh=r.h*f,
      w=Math.ceil(dw),
      h=Math.ceil(dh);
    if(w*h>4200000||w>4096||h>4096)return null;
    const list=avCache.get(im)||[];
    const e=list.find(x=>x.f===f&&x.rx===r.x&&x.ry===r.y&&x.rw===r.w&&x.rh===r.h);
    if(e){if(list[0]!==e){list.splice(list.indexOf(e),1);list.unshift(e)}return e}
    // 1枚の画像につき2つまで（配信画面とアプリ表示）。古いほうの描き先を使い回す
    const old=list.length>=2?list.pop():null;
    const c=old&&old.c.width===w&&old.c.height===h?old.c:document.createElement('canvas');
    c.width=w;
    c.height=h;
    const cg=c.getContext('2d');
    cg.clearRect(0,0,w,h);
    cg.imageSmoothingEnabled=true;
    cg.imageSmoothingQuality='high';
    cg.drawImage(im,r.x,r.y,r.w,r.h,0,0,dw,dh);
    const n={c,f,rx:r.x,ry:r.y,rw:r.w,rh:r.h,dw,dh};
    list.unshift(n);avCache.set(im,list);
    return n
  }

  // cx：描く先（ふだんは配信画面。アプリ表示でキャラクターだけを使うときは、透過のレイヤー）
  // cx：描く先。view を渡すと、同じ動き（pose）のまま、別の場所・倍率 k で描く（アプリ表示のキャラクターだけ用）。
  // 倍率は縦横同じ。戻り値の pose を view に渡すと、動きの計算を1フレームに1回で済ませられる
  // 漫符の位置の元：いま描いた立ち絵のいちばん上（頭の上）の真ん中と、立ち絵の高さ（画面の座標）
  let avHead=null;
  function avHeadSet(cx,h,w){
    const m=cx.getTransform(),t=m.transformPoint(new DOMPoint(0,-h)),b=m.transformPoint(new DOMPoint(0,0));
    avHead={x:t.x,y:t.y,h:Math.hypot(t.x-b.x,t.y-b.y),w:w*Math.hypot(m.a,m.b),rot:Math.atan2(m.b,m.a)}
  }
  function drawAvatar(now,talking,blink,cx=g,view=null){
    // 3d.html で 3D の立ち絵（VRM）を使っているときは、31-vrm.js が描く（読み込み中は何も描かない。読めなかったときは、いつもの立ち絵）
    if(!view&&cx===g&&typeof vrmFrame==='function'&&vrmFrame(now,talking,blink))return null;
    const __c=curChar(),
      __single=!!(__c&&__c.mode==='single'),
      idx=__single?0:(blink?2:0)+(talking?1:0),
      im=exprImage(talking)||(__single?images.png0:images['png'+idx]||images['png'+(talking?1:0)]||images.png0),
      pose=view?view.pose:(poseOut=avatarPose(now,talking)),
      geo=avatarGeom(),
      k=view?view.k:1,
      ax=view?view.cx:geo.cx,
      pivot=view?view.bottom-(geo.bottom-pose.pv)*k:pose.pv;

    cx.save();
    {
      const __a=switchAlpha(now);
      if(__a<1)cx.globalAlpha=__a
    }
    cx.translate(ax+pose.dx*k,pivot+pose.dy*k);
    cx.rotate(pose.rot);
    cx.translate(0,(geo.bottom-pose.pv)*k);
    cx.imageSmoothingEnabled=true;
    cx.imageSmoothingQuality=lightEff()?'medium':'high';

    if(im){
      const ref=images.png0||im;
      if(im.width===ref.width&&im.height===ref.height){
        const r=charRect(ref),
          f=Math.min(W/r.w,H/r.h)*state.scale/100*k;
        const sp=avSprite(im,r,f);
        if(cx===g&&!view)avHeadSet(cx,sp?sp.dh:r.h*f,sp?sp.dw:r.w*f);
        if(sp)cx.drawImage(sp.c,-sp.dw/2,-sp.dh);else cx.drawImage(im,r.x,r.y,r.w,r.h,-r.w*f/2,-r.h*f,r.w*f,r.h*f)
      }else{
        const factor=Math.min(W/ref.width,H/ref.height)*state.scale/100*k;
        const w=im.width*factor,
          h=im.height*factor;
        if(cx===g&&!view)avHeadSet(cx,h,w);
        cx.drawImage(im,-w/2,-h,w,h)
      }
      cx.restore();
      return {pose,geo}
    }

    const s=state.scale/85*k;
    cx.scale(s,s);
    cx.translate(0,-243);
    if(cx===g&&!view){const m=cx.getTransform(),t=m.transformPoint(new DOMPoint(0,-146)),b=m.transformPoint(new DOMPoint(0,243));avHead={x:t.x,y:t.y,h:Math.hypot(t.x-b.x,t.y-b.y),w:216*Math.hypot(m.a,m.b),rot:Math.atan2(m.b,m.a)}}
    cx.fillStyle='#6b8b79';
    cx.beginPath();
    cx.roundRect(-108,38,216,205,[60,60,18,18]);
    cx.fill();
    cx.fillStyle='#f9f1df';
    cx.beginPath();
    cx.ellipse(0,-43,91,103,0,0,Math.PI*2);
    cx.fill();
    cx.strokeStyle='#385748';
    cx.lineWidth=6;
    for(const ex of [-32,32]){
      cx.beginPath();
      if(blink){
        cx.moveTo(ex-12,-55);
        cx.lineTo(ex+12,-55)
      }else cx.ellipse(ex,-55,5,10,0,0,Math.PI*2);
      cx.stroke()
    }
    cx.beginPath();
    if(talking){
      cx.ellipse(0,-5,14,20,0,0,Math.PI*2);
      cx.fillStyle='#c47977';
      cx.fill()
    }else{
      cx.moveTo(-14,-6);
      cx.quadraticCurveTo(0,5,14,-6);
      cx.stroke()
    }
    cx.restore();

    cx.fillStyle=state.bg==='green'||state.bg==='blue'?'#111':'#6b7a6d';
    cx.textAlign='center';
    cx.font='18px sans-serif';
    if(!view)cx.fillText('動作確認用 / 4枚のPNGを登録してください',W/2,H-40);
    return {pose,geo}
  }

  // 0.13.20：大きさ・速さ・奥行きは、黄金比のずらしで割り当てる（偶然に任せると偏るため。何個にしても、まんべんなく散る）
  const even=(i,a)=>{const v=(i+.5)*a;return v-Math.floor(v)};
  const particles=Array.from({length:100},(_,i)=>({
    i,
    beh:'',
    x:0,
    y:0,
    bx:0,
    r:0,
    size:8+even(i,.5497004779)*12,
    depth:.25+even(i,.6180339887)*.75,
    vel:.85+even(i,.7548776662)*.3,
    variant:i%3,
    dir:1,
    dist:0,
    ox:0,
    sd:{}
  }));
  let fxDrawn={back:0,front:0};

  function behaviourOf(p,fx){
    if(isP(fx))return fxSet().imageMotion;
    const ps=fxParts(fx);
    if(!ps)return 'flutter';
    const k=p.part=fxPartOf(p,ps);
    return k?ps[k].mo||fxPartDefs()[fx][k].mo:''
  }

  // ゆっくり変わる、くり返しの見えない揺らぎ（-1〜1）。q は時間や落ちた距離、k は種
  function wob(q,k){
    const i=Math.floor(q),f=q-i,e=f*f*(3-2*f);
    return (rnd(i*1.31+k*7.13)*(1-e)+rnd((i+1)*1.31+k*7.13)*e)*2-1
  }
  // 風：画面の左から右へ渡っていく、強さの変わる流れ。同じ風をみんなが受けるが、場所によって届く時が違う（だいたい -.5〜.7）
  const wind=(t,x)=>.1+wob(t*.16-x/W*.9,3)*.42+wob(t*.43-x/W*1.7,8)*.18;

  // 出す場所：いくつか候補を出して、ほかから一番離れた所にする（偶然に任せると、固まりと空きができる）
  function fxPlace(p,anywhere,y0,y1){
    let best=null,bd=-1;
    // 横は、画面の少し外まで含めて出す（風で流れ込む分。含めないと、風上の端が空く）
    const N=fxSet().count,e=110*H/720,ww=W+2*e;
    for(let k=0;k<7;k++){
      const x=Math.random()*ww-e,y=y0+Math.random()*(y1-y0);
      let d=1e9;
      for(let n=0;n<N;n++){
        const q=particles[n];
        if(q===p||q.beh!==p.beh||q.beh==='roll'||!q.placed)continue;
        let dx=Math.abs(q.x-x);dx=Math.min(dx,ww-dx);
        d=Math.min(d,Math.hypot(dx,(q.y-y)*(anywhere?1:.7)))
      }
      if(d>bd){bd=d;best={x,y}}
    }
    return best
  }

  function respawn(p,anywhere){
    const u=H/720,m=70*u,R=Math.random;
    p.dist=0;
    p.ox=0;
    p.sd={};
    p.fresh=true;

    if(p.beh==='roll'){
      p.dir=R()<.5?1:-1;
      p.x=anywhere?R()*W:(p.dir>0?-m:W+m);
      p.y=0;
      p.seed=R()*900;
      p.hop=R();
      return
    }
    // 降り直すたびに、揺れかた・回りかた・向きを決め直す（同じものが同じ動きをくり返さないように）
    p.seed=R()*900;
    p.a=R()*Math.PI*2;
    p.len=.72+R()*.66;
    p.amp=.55+R()*.75;
    // 羽は、ほぼ横になって漂う（根もとが左のものと右のものが半々）
    p.r=p.r0=p.beh==='feather'?(R()-.5)*1+(R()<.5?Math.PI:0):R()*Math.PI*2;
    p.spin=(R()<.5?-1:1)*(.3+R()*.9);
    p.tumble=R()<.22;
    const rise=p.beh==='rise',
      q=fxPlace(p,anywhere,anywhere?-m:rise?H+m:-m-80*u,anywhere?H+m:rise?H+m+80*u:-m);
    p.bx=p.x=q.x;
    p.y=q.y;
    p.placed=true
  }

  // 0.13.20：揺れは、時間ではなく「落ちた距離」で進める。速さのつまみを変えても、1回揺れるあいだに落ちる高さが変わらず、動きの形が崩れない。
  // 大きい（手前の）ものほど速く、揺れも大きい。横の動きは、各自の揺れ＋みんなで受ける風＋揺らぎ
  function updateSeasonParticles(dt,now){
    const fx=curEffect();
    if(fx==='none')return;
    if(fx==='autumn'||fx==='winter')autumnNeed();
    const S=fxSet(),
      N=fxEff()?Math.min(S.count,40):S.count;
    const t=now/1000,
      u=H/720,
      m=70*u,
      side=110*u,
      TAU=Math.PI*2;

    for(let i=0;i<N;i++){
      const p=particles[i],
        beh=behaviourOf(p,fx);
      if(p.beh!==beh){
        p.beh=beh;
        if(beh)respawn(p,true)
      }
      if(!beh)continue;

      const near=.42+p.depth*.58,
        v=S.speed*2*near*p.vel*u,
        air=wind(t,p.x);
      let vx=0,vy=0;

      if(beh==='flutter'){
        // 花びら：左右へすべりながら落ちる。すべっているあいだは浮き、向きを変えるときに落ちる。ときどき、くるくる回りながら落ちるものが混じる
        const L=170*u*near*p.len,base=v*.6,tb=p.tumble?1:0;
        p.a+=dt*base/L*TAU*(1+.45*wob(p.dist/(L*1.3),p.seed));
        const c=Math.cos(p.a),sw=p.amp*(.75+.45*wob(p.dist/(L*2.1),p.seed+40))*(tb?.45:1);
        vx=base*(c*1.35*sw+air*1.1+.3*wob(t*.3,p.seed+80));
        vy=base*(1+(tb?.25:0)-.42*sw*Math.cos(2*p.a)+.18*wob(p.dist/(L*.9),p.seed+20));
        // 進む向きへ傾き、向きそのものも少しずつ変わる
        p.r0+=dt*base/L*p.spin*(tb?5:.9*(1+wob(p.dist/L,p.seed+60)));
        p.r=p.r0+c*.5*sw
      }
  else if(beh==='leaf'){
        // 葉：大きく弧を描いて振れる。滑り落ちて勢いがつき、振れの終わりでふわっと浮く
        const L=300*u*near*p.len,base=v*.58,tb=p.tumble?1:0;
        p.a+=dt*base/L*TAU*(1+.4*wob(p.dist/(L*1.2),p.seed));
        const c=Math.cos(p.a),sw=p.amp*(.8+.4*wob(p.dist/(L*1.9),p.seed+40))*(tb?.35:1);
        vx=base*(c*1.6*sw+air*1.1);
        vy=base*(tb?1.2:1-.55*Math.min(1.1,sw)*Math.sin(2*p.a)+.12*Math.cos(2*p.a));
        p.r0+=dt*base/L*p.spin*(tb?6:.7);
        p.r=p.r0+Math.sin(p.a)*.62*sw
      }
  else if(beh==='feather'){
        // 羽：とても軽い。すべり降りてはふわりと浮く、大きくゆったりした弧を描く。ときどき、輪を描きながら降りるものが混じる
        const L=430*u*near*p.len,base=v*.5,tb=p.tumble?1:0;
        p.a+=dt*base/L*TAU*(tb?1.5:1)*(1+.4*wob(p.dist/(L*1.1),p.seed));
        const c=Math.cos(p.a),sw=p.amp*(.85+.4*wob(p.dist/(L*1.7),p.seed+40));
        vx=base*(c*(tb?1.5:2.3)*sw+air*1.5+.3*wob(t*.25,p.seed+80));
        vy=base*(1-(tb?.15:.72*Math.min(1.15,sw))*Math.sin(2*p.a)+.1*Math.cos(2*p.a)-.35*Math.max(0,wob(t*.21-p.x/W,p.seed+20)));
        p.r0+=dt*base/L*p.spin*(tb?4.5:.35);
        // 進むほうへ傾く。振れの端で先が持ち上がる
        p.r=p.r0+Math.sin(p.a)*.55*sw+c*.18
      }
  else if(beh==='snow'){
        // 雪：ほぼまっすぐ、風に流されて斜めに。揺れは小さく、不規則
        const L=240*u*near*p.len,base=v*.5;
        vx=base*(air*1.15+.55*p.amp*wob(p.dist/L,p.seed)+.25*wob(p.dist/(L*.37),p.seed+30));
        vy=base*(1+.14*wob(p.dist/(L*.8),p.seed+60));
        p.r+=dt*base/L*p.spin*.5
      }
  else if(beh==='rise'){
        // 泡・光：大きいものほど速く、細かくよろけながら昇る
        const L=120*u*near*p.len,base=v*.62;
        p.a+=dt*base/L*TAU*(1+.5*wob(p.dist/(L*1.4),p.seed));
        vx=base*(Math.cos(p.a)*.5*p.amp+air*.5+.45*wob(p.dist/(L*2.3),p.seed+40));
        vy=-base*(1+.16*wob(p.dist/L,p.seed+20));
        p.r=p.r0+Math.sin(p.a)*.12
      }
  else if(beh==='roll'){
        const k=v*1.1*(1+.25*wob(p.dist/(260*u),p.seed));
        p.dist+=dt*k;
        p.x+=p.dir*dt*k;
        if(p.x<-m*1.5||p.x>W+m*1.5)respawn(p,false);
        continue
      }

      p.x+=dt*vx;
      p.y+=dt*vy;
      p.dist+=dt*Math.abs(vy);
      // 風で横へ出たものは、反対側から入れる（片側だけが空かないように）
      if(p.x>W+side){p.x-=W+2*side;p.sd={};p.fresh=true}else if(p.x<-side){p.x+=W+2*side;p.sd={};p.fresh=true}
      if(beh==='rise'?p.y<-m:p.y>H+m)respawn(p,false)
    }
  }

  function particleImages(){
    const p=presetOf(curEffect());
    if(!p)return [];
    // 0.13.19：「多め」の画像は3枚ぶん入れて、出る割合を増やす
    const a=[];
    for(let n=0;n<6;n++){const im=images[pimg(p.id,n)],o=p.img?.[n]||{s:100,n:1,b:false};if(im)for(let k=0;k<o.n;k++)a.push({im,s:o.s/100,b:o.b})}
    return a
}

  function effects(dt,now,layer='front'){
    const fx=curEffect();
    if(fx==='none')return;
    const S=fxSet(),
      N=fxEff()?Math.min(S.count,40):S.count;
    const t=now/1000,
      geo=avatarGeom(),
      faceR=Math.max(.6,Math.min(1.6,geo.h/612)),
      pics=isP(fx)?particleImages():null,
      cut=fxBackCut(),
      parts=pics?null:fxParts(fx),
      own={},
      // 前を降るものは、顔とマスコットをよける（sys.html は全部が1枚の映像として立ち絵に重なるので、後ろのものもよける）
      zones=layer==='front'||OTONOHA_SYS?fxZonesCalm(layer==='front'?dt:0):[];
    if(parts)for(const k in parts)own[k]=fxPartPics(fx,k);
    fxDrawn[layer]=0;

    for(let i=0;i<N;i++){
      const p=particles[i];
      if(!p.beh)continue;
      const P=parts&&parts[p.part];
      if(parts&&!P)continue;
      // pic：プリセットの画像、または四季・羽の部品に登録した画像（null なら、はじめの絵）
      const mine=P?fxPartPic(p,P,own[p.part]):null,
        pic=pics?(pics.length?pics[p.i%pics.length]:null):mine&&{im:mine,s:1,b:false};
      if((p.depth<cut||pic?.b||P?.b?'back':'front')!==layer)continue;
      const beh=p.beh;
      fxDrawn[layer]++;

      let size=p.size*(.5+p.depth*.9)*S.fxSize/100*(H>W?1.1:1)*(pic?pic.s:1)*(P?P.s/100*(p.part==='small'?.54:p.part==='roll'?.95:1):1),
        x=p.x+p.ox,
        y=p.y,
        rot=p.r;

      if(beh==='roll'){
        const step=size*(4.4+rnd(p.i+.6)*2.2),
          q=p.dist/step+p.hop,n=Math.floor(q),hop=q-n;
        // はねる高さは1回ごとに変わる（ほとんど転がるだけの回もある）
        y=H*(.885+p.depth*.08)-size*.9-size*1.3*rnd(n*1.7+p.seed)**1.6*4*hop*(1-hop);
        rot=p.dir*p.dist/(size*.95)
      }

      const faceMask=Math.exp(-(((x-geo.cx)/(185*faceR))**2+((y-geo.faceY)/(170*faceR))**2));

      const op=S.fxOpacity/100,
        alpha=op>=1?1:isP(fx)?op*(.55+p.depth*.45):op*(.35+p.depth*.65)*(layer==='front'?1-faceMask*.65:1);

      let clear=1;
      if(layer==='front'||OTONOHA_SYS){clear=fxAvoid(p,zones,y,size*(pic?1.5:fx==='feather'&&p.part==='big'?1.8:1.1),dt);x=p.x+p.ox;if(clear<=0)continue}

      g.save();
      g.translate(x,y);
      g.rotate(rot);
      g.globalAlpha=alpha*clear;

      if(pic){
        const im=pic.im,
          fit=size*(p.part==='roll'&&P?2.4:3.4)/Math.max(im.width,im.height);
        // 縦長の画像を羽の動きで使うときは、寝かせる
        if(beh==='feather'&&im.height>im.width*1.2)g.rotate(Math.PI/2);
        g.drawImage(im,-im.width*fit/2,-im.height*fit/2,im.width*fit,im.height*fit)
      }else if(P)drawFxDefault(g,fx,p.part,p,size);

      g.restore();
    }
  }

  let bgC=null,
    bgKey='',
    imgSeq=0;
  const imgIds=new WeakMap();
  const imgId=im=>{
    if(!imgIds.has(im))imgIds.set(im,++imgSeq);
    return imgIds.get(im)
  };

  function bgCached(key,paint){
    if(bgKey!==key||!bgC){
      bgC=bgC||document.createElement('canvas');
      bgC.width=W;
      bgC.height=H;
      const cg=bgC.getContext('2d');
      cg.clearRect(0,0,W,H);
      paint(cg);
      bgKey=key
    }
    g.clearRect(0,0,W,H);
    g.drawImage(bgC,0,0)
  }

  function coverImg(cg,im){
    const f=Math.max(W/im.width,H/im.height);
    cg.imageSmoothingEnabled=true;
    cg.imageSmoothingQuality='high';
    cg.drawImage(im,(W-im.width*f)/2,(H-im.height*f)/2,im.width*f,im.height*f)
  }

  function backgroundFill(bk){
    if(bk==='transparent'){
      g.clearRect(0,0,W,H);
      return
    }
    if(bk==='cafe'){
      bgCached('cafe'+W+'x'+H,cg=>{
        const grad=cg.createLinearGradient(0,0,W,H);
        grad.addColorStop(0,'#ecf0df');
        grad.addColorStop(.5,'#d2dfce');
        grad.addColorStop(1,'#a9c7b5');
        cg.fillStyle=grad;
        cg.fillRect(0,0,W,H);
        cg.strokeStyle='#ffffff65';
        cg.lineWidth=1;
        cg.strokeRect(32,32,W-64,H-64)
      });
      return
    }
    if(bk==='image'){
      const b=bgCur(),im=b&&bgImage(b);
      if(im){bgCached('bgi'+b.id+'_'+W+'x'+H+'_'+(b.x??50)+'_'+(b.y??50)+'_'+(b.z||100),cg=>coverImgAt(cg,im,b));return}
    }
    if(bk==='image'&&images.background&&!bgCur()){
      const im=images.background;
      bgCached('img'+imgId(im)+'_'+W+'x'+H,cg=>coverImg(cg,im));
      return
    }
    g.clearRect(0,0,W,H);
    g.fillStyle=({green:'#00ff00',blue:'#0000ff',black:'#000000',image:'#19241e'})[bk]||'#000';
    g.fillRect(0,0,W,H)
  }

  function background(){
    if(OTONOHA_SYS){backgroundFill(sysBgNow());return}
    const c=curChar();
    if(c&&c.bgMode==='own'){
      const im=charImgs[charKey(state.charId,'bg')];
      if(im){
        bgCached('own'+imgId(im)+'_'+W+'x'+H,cg=>coverImg(cg,im));
        return
      }
    }
    backgroundFill(c&&c.bgMode&&c.bgMode!=='inherit'&&c.bgMode!=='own'?c.bgMode:state.bg)
  }

  function caption(){
    if(!state.show)return;
    const text=paragraphs()[paragraph];
    if(!text)return;
    g.font='26px sans-serif';
    const chars=[...text],
      lines=[];
    let line='';
    for(const c of chars){
      if(c==='\n'||g.measureText(line+c).width>W-190){
        lines.push(line);
        line=c==='\n'?'':c
      }else line+=c
    }
    if(line)lines.push(line);
    const visible=lines.slice(0,5),
      h=visible.length*38+30;
    g.fillStyle='#15231ddd';
    g.fillRect(60,H-60-h,W-120,h);
    g.fillStyle='white';
    g.textAlign='left';
    visible.forEach((s,i)=>g.fillText(s+(i===4&&lines.length>5?'…':''),85,H-60-h+42+i*38))
  }
