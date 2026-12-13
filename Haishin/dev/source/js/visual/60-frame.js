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
    if(w)w.postMessage(document.hidden?Math.max(33,Math.round(1000/(state.fps||30))):0);
    scheduleFrame()
  });

  setInterval(()=>{
    if(performance.now()-lastFrameAt>400)scheduleFrame()
  },1000);

  // 映像を見る人がいないとき（音声モードで、配信用ウインドウも収録も設定画面のプレビューもない）は描かない
  function renderNeeded(){
    if(outputWindow&&!outputWindow.closed)return true;
    if(appWinOpen())return true;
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
    if(previous&&now-previous<1000/(state.fps||30)-4){
      scheduleFrame();
      return
    }
    // 0.11.22：10fps（1コマ0.1秒）でも演出の進み方が遅れないよう、上限を0.08秒から0.25秒に（止まっていたあとの大きな飛びだけを防ぐ）
    const dt=Math.min(.25,(now-previous)/1000||.016);
    if(previous&&now-previous<500)fpsNow+=(Math.min(state.fps||30,1000/(now-previous))-fpsNow)*.1;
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
    talkEnv+=((micMuted||dbLevel<th?0:Math.min(1,(dbLevel-th)/22))-talkEnv)*Math.min(1,dt*5);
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
    avHead=null;
    if(sceneAvatar()){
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
    if(scene==='live'){caption();drawPlays(now);drawTelops(now);drawDeco(now);drawSetlist();drawLive(now)}else sceneCaption();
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

  // 描くのが追いつかない状態が数秒つづいたら、軽くする方法を一度だけ知らせる（勝手には変えない）
  // 重さは「遅いコマが続いた時間」で数える（コマ数で数えると、遅い端末ほど知らせが遅れる）
  let slowMs=0,slowLast=0,slowTold=false;
  // 1コマを描くのにかかった時間の集計（重さを確かめる用。読むと0に戻る）
  const perfStat={n:0,sum:0,max:0};
  window.__otonohaPerf=()=>{const r={n:perfStat.n,avg:perfStat.n?perfStat.sum/perfStat.n:0,max:perfStat.max};perfStat.n=0;perfStat.sum=0;perfStat.max=0;return r};
  function perfWatch(cost){
    if(slowTold||(state.light&&(state.fps||30)<=15))return;
    const t=performance.now(),dt=slowLast?Math.min(1000,t-slowLast):0;
    slowLast=t;
    slowMs=cost>800/(state.fps||30)?slowMs+dt:Math.max(0,slowMs-dt*2);
    if(slowMs<6000)return;
    slowTold=true;
    E('perfHint').hidden=false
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
