/* 毎フレームの描画：背景→演出→マスコット・立ち絵→場面の画像→文字→コメント→各ウインドウへ写す */

  let frameToken=0,
    lastFrameAt=0,
    tickWorker=null,
    pendingTick=null;

  function popupVisible(){
    try{
      return !!(outputWindow&&!outputWindow.closed&&!outputWindow.document.hidden)
    }catch(_){
      return false
    }
  }

  function ticker(){
    if(tickWorker===null){
      try{
        const u=URL.createObjectURL(new Blob(['let t=0;onmessage=e=>{clearInterval(t);t=0;if(e.data>0)t=setInterval(()=>postMessage(0),e.data)}'],{type:'text/javascript'}));
        tickWorker=new Worker(u);
        URL.revokeObjectURL(u);
        tickWorker.onmessage=()=>{
          const f=pendingTick;
          pendingTick=null;
          if(f)f();else if(performance.now()-lastFrameAt>400)scheduleFrame()
        }
      }catch(_){
        tickWorker=false
      }
    }
    return tickWorker
  }

  function scheduleFrame(){
    const t=++frameToken,
      run=()=>{
      if(t===frameToken)frame()
    };
    pendingTick=null;
    if(!document.hidden){
      requestAnimationFrame(run);
      return
    }
    if(popupVisible()){
      try{
        outputWindow.requestAnimationFrame(run)
      }catch(_){}
    }else if(appWinOpen())try{if(!appWindow.document.hidden)appWindow.requestAnimationFrame(run)}catch(_){}
    if(ticker())pendingTick=run;else setTimeout(run,33)
  }

  document.addEventListener('visibilitychange',()=>{
    const w=ticker();
    if(w)w.postMessage(document.hidden?Math.max(33,Math.round(1000/fpsEff())):0);
    scheduleFrame()
  });

  setInterval(()=>{
    if(performance.now()-lastFrameAt>400)scheduleFrame()
  },1000);

  // 映像を見る人がいないとき（音声モードで、配信用ウインドウも収録も設定画面のプレビューもない）は描かない
  function renderNeeded(){
    if(outputWindow&&!outputWindow.closed)return true;
    if(appWinOpen())return true;
    if(OTONOHA_SYS&&sysLinkActive())return true;
    if(studioCapturing||captureStarting)return true;
    const b=document.body.dataset;
    if(b.app!=='live')return false;
    return !document.hidden
  }

  let previous=0,
    uiTick=0;
  // ---- 低いフレームレートでも滑らかに見せるための物差し（0.11.22）
  // fpsNow：いま実際に描けているコマ数（設定の fps と、描くのが追いつかないときの実際の速さの、低いほう）
  let fpsNow=30;
  // 現れる・消えるなどの短い動きは、少なくとも4コマぶんの長さにする（10fps で 120ms の動きは1コマで終わってしまい、ぱっと切り替わって見えるため）
  function animMs(ms){return Math.max(ms,4000/fpsNow)}
  // 揺れ・跳ねの速さは、1回の揺れに4コマ以上使える速さまでにする（速すぎる揺れは、低いコマ数ではがたついて見えるため）
  function hzCap(hz){return Math.min(hz,Math.max(1.5,fpsNow/4))}
  const uiLast={};
  function flapLen(){
    const lo=state.flapMin,hi=Math.max(lo,state.flapMax);
    // 口の開け閉めが1コマより短いと、開いた（閉じた）絵が一度も出ずに飛ぶ。少なくとも約1.5コマぶん続ける
    return Math.max(lo+Math.random()*(hi-lo),1500/fpsNow)
  }
  function frame(){
    const now=performance.now();
    lastFrameAt=now;
    if(previous&&now-previous<1000/fpsEff()-4){
      scheduleFrame();
      return
    }
    // 0.11.22：10fps（1コマ0.1秒）でも演出の進み方が遅れないよう、上限を0.08秒から0.25秒に（止まっていたあとの大きな飛びだけを防ぐ）
    const dt=Math.min(.25,(now-previous)/1000||.016);
    if(previous&&now-previous<500)fpsNow+=(Math.min(fpsEff(),1000/(now-previous))-fpsNow)*.1;
    previous=now;
    {
      const out=!!(outputWindow&&!outputWindow.closed);
      if(document.body.hasAttribute('data-outwin')!==out)document.body.toggleAttribute('data-outwin',out)
    }
    if(!renderNeeded()){
      setTimeout(scheduleFrame,250);
      return
    }
    let dbLevel=-99;
    if(ready&&ctx&&micLive()&&micAnalyser){
      micAnalyser.getFloatTimeDomainData(levelData);
      let sum=0;
      for(const s of levelData)sum+=s*s;
      dbLevel=20*Math.log10(Math.max(1e-8,Math.sqrt(sum/levelData.length)))
    }
    const testing=now<testUntil;
    micDbNow=dbLevel;
    const th=mouthTh();
    talkRaw=micMuted||dbLevel<th?0:Math.min(1,(dbLevel-th)/22);
    talkEnv+=(talkRaw-talkEnv)*Math.min(1,dt*5);
    const signal=testing?Math.sin(now/110)>-.1:!micMuted&&dbLevel>th+(talking?-3:0);
    if(signal)lastTalk=now;
    const was=talking;
    talking=(!micMuted||testing)&&(signal||now-lastTalk<state.hold);
    if(talking!==was)bridgeEmit('talk',{talking});
    if(talking&&!was){flapOpen=true;flapNext=now+flapLen()}
    else if(talking&&now>=flapNext){flapOpen=!flapOpen;flapNext=now+flapLen()}
    mouth=talking&&(state.mouthMode!=='flap'||flapOpen);
    if(now>nextBlink){
      // まばたきも、低いコマ数で抜け落ちないよう、少なくとも約1.2コマ
      blinkUntil=now+Math.max(130,1200/fpsNow);
      nextBlink=now+3000+Math.random()*3000
    }
    const blink=(state.blink&&now<blinkUntil)||(testing&&Math.sin(now/370)>.9);
    updateSeasonParticles(dt,now);
    background();
    effects(dt,now,'back');
    drawCutin(now,'back');
    avHead=null;
    // システムだけ（sys.html）：立ち絵（と、立ち絵に付く漫符）は描かない。マスコット・ミニキャラは、出すと決めたときだけ
    if(OTONOHA_SYS){
      if(sceneAvatar()&&sysShowMascot())drawMascots(now);
      appLayerEmpty=true
    }else if(sceneAvatar()){
      drawMascots(now);
      // アプリ表示で「キャラクターだけ」を使うときは、立ち絵を透過のレイヤーに描いてから配信画面へ写す（同じ動きをアプリ表示にも使う）
      const av=drawAvatar(now,mouth&&selfSpeak(),blink);
      drawManpu(now);
      // アプリ表示の「キャラクターだけ」：同じ動きのまま、全身が入る大きさで透過のレイヤーにも描く
      const al=appCharLayer();
      if(al&&av)appLayerDraw(al,now,mouth&&selfSpeak(),blink,av)
    }else appLayerEmpty=true;
    drawSceneImage(now);
    effects(dt,now,'front');
    drawCutin(now,'front');
    if(scene==='live'){caption();drawPlays(now);drawTelops(now);drawDeco(now);drawSetlist();drawLive(now)}else sceneCaption();
    drawCutin(now,'top');
    drawAudience(now);
    if(outputWindow&&!outputWindow.closed&&outContext){
      try{
        if(outContext.canvas.width!==W||outContext.canvas.height!==H){
          outContext.canvas.width=W;
          outContext.canvas.height=H
        }
        outContext.clearRect(0,0,W,H);
        outContext.drawImage(canvas,0,0)
      }catch{
        outContext=null
      }
    }
    if(OTONOHA_SYS)sysFrame();
    previewMirror(now);
    liteMirror(now);
    if(typeof vcFrame==='function')vcFrame(now);
    appCopy(now);
    if(now-uiTick>120){
      uiTick=now;
      // 0.11.9：同じ値なら書き換えない（書き換えるたびに、ページの描き直しが起きるため）
      const mw=Math.round(Math.max(0,Math.min(100,(dbLevel+70)/70*100)))+'%',ui=uiLast;
      if(ui.mw!==mw){ui.mw=mw;E('studioMeter').style.width=mw}
      const st=testing?'口パクをテスト中':!ready?'準備中':micLive()?(micMuted?(streamMode()?'口パク停止中':'ミュート中'):`${talking?'発話中':'待機中'} / ${dbLevel<-90?'−∞':dbLevel.toFixed(0)} dB`):'マイク未接続';
      if(ui.st!==st){ui.st=st;E('studioState').textContent=st}
      const mc=ready&&micLive()?'マイクを再接続':'マイクを接続';
      if(ui.mc!==mc){ui.mc=mc;E('studioMic').textContent=mc}
      if(mediaRecorder&&mediaRecorder.state==='recording'&&!mediaRecorder.__ending){const rt='● 収録中 '+Math.floor((now-recordStart)/60000)+':'+String(Math.floor((now-recordStart)/1000)%60).padStart(2,'0');if(ui.rt!==rt){ui.rt=rt;E('studioRecTime').textContent=rt}}else ui.rt=''
    }
    {const c=performance.now()-now;perfStat.n++;perfStat.sum+=c;if(c>perfStat.max)perfStat.max=c;perfWatch(c)}
    scheduleFrame()
  }

  // ---- 0.13.6：重くなったら、自動で軽くする（state.autoPerf。はじめから入）
  // 段階（perfLv）は保存しない。設定の値はそのままにして、上から「上限」をかけるだけ（軽くなれば、少しずつ元へ戻す）。
  // 重さは、1コマを描くのにかかった時間と、実際に描けているコマ数で見る。収録中は、なめらかさ（fps）だけは変えない
  // 0.13.9：自動では、絵の細かさ（縮めるときのなめらかさ）と、1秒あたりのコマ数（立ち絵の画面）は下げない。
  // 立ち絵の画面で下げるのは、降らせるもの・漫符・紙吹雪などの数だけ（fx）。前は軽量モード・15／10fps まで下げていて、立ち絵が粗く、降るものがカクついて見えた
  const PERF_2D=[{},{fx:true}],
    PERF_3D=[{},{aa:false,face:15},{aa:false,face:10,spring:false},{aa:false,face:10,spring:false,outline:false},{aa:false,face:10,spring:false,outline:false,fx:true,fps:15},{aa:false,face:10,spring:false,outline:false,fx:true,fps:10}];
  // 0.13.7：3D の細かさ（解像度）は、自動では下げない（作者の判断：解像度が低いと使えない）
  let perfLv=0;
  const perfSteps=()=>OTONOHA_TARGET==='3d'?PERF_3D:PERF_2D,perfCap=()=>perfSteps()[perfLv]||{};
  function fpsEff(){const f=state.fps||30,c=perfCap().fps;return c&&!studioCapturing&&!captureStarting?Math.min(f,c):f}
  function lightEff(){return !!state.light}
  // 数を減らす（降らせるもの・漫符など）：軽量モードか、自動で軽くしているとき
  function fxEff(){return !!state.light||!!perfCap().fx}
  function perfDesc(lv){
    const c=perfSteps()[lv]||{},p=[];
    if(c.aa===false)p.push('ふちのギザギザ対策を止める');if(c.face)p.push('顔の読み取り 1秒に'+c.face+'回まで');
    if(c.outline===false)p.push('輪郭線を描かない');if(c.spring===false)p.push('髪・服の揺れを止める');if(c.fx)p.push('降らせるもの・漫符などの数を減らす');if(c.fps)p.push(c.fps+'fps');
    return p.join('・')
  }
  function perfSet(lv,down){
    perfLv=Math.max(0,Math.min(perfSteps().length-1,lv));
    applyPerf();
    if(down)toast('動きが重くなってきたので、自動で軽くしました（'+perfDesc(perfLv)+'）。軽くなれば、少しずつ元に戻します',6000)
  }
  // 描くのが追いつかない状態が数秒つづいたら：自動のときは1段ずつ軽くし、切っているときは軽くする方法を一度だけ知らせる
  let slowMs=0,slowLast=0,slowTold=false,fastMs=0,downAt=0,upAt=0,upBlock=0;
  // 1コマを描くのにかかった時間の集計（重さを確かめる用。読むと0に戻る）
  const perfStat={n:0,sum:0,max:0};
  window.__otonohaPerf=()=>{const r={n:perfStat.n,avg:perfStat.n?perfStat.sum/perfStat.n:0,max:perfStat.max,lv:perfLv,fpsNow};perfStat.n=0;perfStat.sum=0;perfStat.max=0;return r};
  window.__otonohaPerfSet=lv=>perfSet(lv,false);
  function perfWatch(cost){
    const t=performance.now(),dt=slowLast?Math.min(1000,t-slowLast):0;
    slowLast=t;
    if(document.hidden)return;
    const fe=fpsEff(),budget=1000/fe,slow=cost>budget*.8||fpsNow<fe*.7,fast=cost<budget*.35&&fpsNow>fe*.9;
    slowMs=slow?slowMs+dt:Math.max(0,slowMs-dt*2);
    fastMs=fast?fastMs+dt:0;
    // 試験の自動操作（navigator.webdriver）では、試験で頼んだときだけ自動で変える（遅い試験用の環境で、ほかの試験の見た目が変わらないように）
    const auto=state.autoPerf!==false&&(!navigator.webdriver||window.__otonohaAutoPerfTest);
    if(!auto){
      if(slowTold||(lightEff()&&fe<=15)||slowMs<6000)return;
      slowTold=true;E('perfHint').hidden=false;return
    }
    if(slowMs>=4000&&perfLv<perfSteps().length-1){
      // 戻してすぐ（30秒以内）にまた重くなったときは、5分のあいだ戻さない
      if(t-upAt<30000)upBlock=t+300000;
      slowMs=0;fastMs=0;downAt=t;perfSet(perfLv+1,true)
    }else if(perfLv>0&&fastMs>=20000&&t-downAt>30000&&t>upBlock){fastMs=0;upAt=t;perfSet(perfLv-1,false)}
  }
  E('perfHintNo').onclick=()=>{E('perfHint').hidden=true};
  E('perfHintGo').onclick=()=>{
    E('perfHint').hidden=true;
    state.light=true;
    // 収録中は、なめらかさ（fps）を変えない
    if(!studioCapturing&&!captureStarting&&(state.fps||30)>15)state.fps=15;
    applyPerf();save();
    toast('軽量モードにしました'+(state.fps===15?'（映像は15fps）':'')+'。「設定」の「映像のなめらかさ」「軽量モード」で戻せます',6000)
  };
