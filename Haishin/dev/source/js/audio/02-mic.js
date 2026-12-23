/* マイク・メーター・ダッキング */

let micStream=null,
  micSource=null,
  ducked=false,
  forceDuck=false,
  lastVoiceAt=0;

const micBuf=new Float32Array(2048),
  mixBuf=new Float32Array(2048);

const peakHold={mic:{v:-99,t:0},mix:{v:-99,t:0}};
let clipUntil=0;

async function enableMic(auto=false){
  // 0.13.15：3d.html は、動画（収録）のときだけマイクを開く（配信のときは開かない。口はカメラで動かす）。
  // 0.13.8 で外していたが、スマホ・タブレットで声入りの動画が撮れなくなっていた
  if(OTONOHA_TARGET==='3d'&&document.body.dataset.view!=='video')return false;
  // 0.13.16：システムだけ（sys.html）は立ち絵がないので、口パクのためのマイクを開かない
  if(OTONOHA_SYS)return false;
  try{
    audioEngine();
    if(auto)ctx.resume().catch(()=>{});else await ctx.resume();

    if(micStream)micStream.getTracks().forEach(t=>t.stop());
    if(micSource)micSource.disconnect();

    const r=cfg.rec;

    micStream=await navigator.mediaDevices.getUserMedia({audio:{deviceId:r.micId?{exact:r.micId}:undefined,echoCancellation:r.ec,noiseSuppression:r.ns,autoGainControl:r.agc,channelCount:{ideal:1}}});

    micSource=ctx.createMediaStreamSource(micStream);

    if(!micGain){
      micGain=ctx.createGain();
      micGain.connect(voiceBus)
    }

    micSource.connect(micGain);
    updateGains();

    const track=micStream.getAudioTracks()[0];
    track.addEventListener('ended',()=>{
      toast('マイクが切断されました。つなぎ直しています…',4000);
      setTimeout(()=>{
        if(!micLive())enableMic(true)
      },600);
      renderRecState()
    });

    await listMics();
    detectOutput();
    $('#micInfo').textContent=(track.label||'マイク')+' · '+ctx.sampleRate/1000+'kHz';

    $('#micBtn').textContent='接続し直す';
    renderRecState();
    toast('マイクを有効にしました');
  }catch(e){
    console.error(e);

    if(e.name==='OverconstrainedError'&&cfg.rec.micId){
      cfg.rec.micId='';
      persist();
      return enableMic()
    }

    toast(e.name==='NotAllowedError'?'マイクの使用が許可されませんでした。アドレスバーの設定から許可できます':'マイクを開けませんでした',4000)
  }
}

async function listMics(){
  try{
    const list=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='audioinput');

    const sel=$('#micSelect');
    sel.innerHTML='<option value="">既定のマイク</option>'+list.filter(d=>d.deviceId&&d.deviceId!=='default').map((d,i)=>`<option value="${esc(d.deviceId)}">${esc(d.label||'マイク '+(i+1))}</option>`).join('');

    sel.value=list.some(d=>d.deviceId===cfg.rec.micId)?cfg.rec.micId:'';
  }catch(e){
    console.error(e)
  }
}

function peakDb(an,buf){
  an.getFloatTimeDomainData(buf);
  let p=0;
  for(let i=0;i<buf.length;i++){
    const a=Math.abs(buf[i]);
    if(a>p)p=a
  }
  return p>0?20*Math.log10(p):-99
}

function rmsDb(an,buf){
  let s=0;
  for(let i=0;i<buf.length;i++)s+=buf[i]*buf[i];
  const r=Math.sqrt(s/buf.length);
  return r>0?20*Math.log10(r):-99
}

function drawMeter(name,db){
  const now=performance.now(),
    h=peakHold[name];
  if(db>=h.v||now-h.t>1200){
    h.v=db;
    h.t=now
  }

  const pct=v=>Math.round(Math.max(0,Math.min(100,(v+60)/60*100))*2)/2;

  // 0.11.9：値が変わったときだけ書き換える（無音のあいだは画面を描き直さない。低スペックPCでの負荷を減らす）
  const m=meterLast[name]||(meterLast[name]={});
  const a=pct(db),b=pct(h.v);
  if(m.a!==a){m.a=a;$('#'+name+'Meter').style.clipPath=`inset(0 ${100-a}% 0 0)`}
  if(m.b!==b){m.b=b;$('#'+name+'Peak').style.left=`calc(${b}% - 2px)`}

  if(name==='mix'&&db>-0.5)clipUntil=now+1500;

  const clip=name==='mix'&&now<clipUntil;
  const txt=clip?'過大':(h.v<=-60?'-∞ dB':h.v.toFixed(1)+' dB');
  if(m.c!==clip||m.t!==txt){
    const out=$('#'+name+'Db');
    m.c=clip;m.t=txt;
    out.classList.toggle('clip',clip);
    out.textContent=txt
  }
}
const meterLast={};

function meterLoop(){
  if(ctx&&document.body.dataset.app==='radio'){
    drawMeter('mic',micStream?peakDb(micAnalyser,micBuf):-99);
    drawMeter('mix',peakDb(mixAnalyser,mixBuf))
  }

  if(rec.state!=='idle')renderTimer();

  if(miniOn)syncMini();

  tickBgmNow();
  checkVoice();

  if(window.__otoLight)setTimeout(()=>requestAnimationFrame(meterLoop),70);else requestAnimationFrame(meterLoop);
}

function duckLoop(){
  if(!ctx||!cfg.rec.duck||rec.state==='ending')return;
  const now=performance.now();

  if(micStream){
    micAnalyser.getFloatTimeDomainData(micBuf);
    const level=rmsDb(micAnalyser,micBuf);
    if(level>cfg.rec.duckThresh)lastVoiceAt=now
  }

  for(const a of active)if(a.soundType==='voice'&&!a.fading){
    lastVoiceAt=now;
    break
  }

  const want=now-lastVoiceAt<500;

  if(want!==ducked||forceDuck){
    ducked=want;
    forceDuck=false;
    const t=ctx.currentTime;
    duckGain.gain.cancelScheduledValues(t);
    duckGain.gain.setTargetAtTime(want?Math.pow(10,-cfg.rec.duckDepth/20):1,t,want?.06:.35);
    renderDuck()
  }
}
