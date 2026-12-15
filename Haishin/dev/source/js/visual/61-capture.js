/* 動画の収録（MediaRecorder）の開始・終了・後片付け
   収録中のデータは、届くたびにブラウザ内（IndexedDB）へ書き足す（途中保存）。止めるときは目録を書くだけなので、
   長い収録でもメモリにためこまず、画面が閉じても途中までを次の起動で取り戻せる。置き場所の決まりは 62-videos.js */

  // ---- 途中保存：1回の収録ぶんの控え
  const cap={id:'',seq:0,parts:[],q:Promise.resolve(),warned:false,lock:null};
  function capBegin(mime){
    cap.id=Math.random().toString(36).slice(2,10);
    cap.seq=0;cap.parts=[];cap.warned=false;
    cap.q=vidPersistent()?putAsset(VREC+cap.id,{id:cap.id,type:mime,at:new Date().toISOString(),v:1}).catch(()=>{}):Promise.resolve()
  }
  function capChunk(blob){
    const part={mem:blob,key:'',size:blob.size};
    cap.parts.push(part);
    if(!vidPersistent())return;
    const key=partKey(cap.id,cap.seq++);
    cap.q=cap.q.then(()=>putAsset(key,blob)).then(()=>{part.key=key;part.mem=null},()=>{
      if(cap.warned)return;
      cap.warned=true;
      toast('ブラウザ内への途中保存ができませんでした（空き容量をご確認ください）。収録は続けています。止めたあと「ファイルに保存」で書き出してください',9000)
    })
  }
  // 収録中は画面が消えないようにする（対応しているブラウザだけ）
  async function capWake(on){
    try{
      if(on){if(!cap.lock&&navigator.wakeLock)cap.lock=await navigator.wakeLock.request('screen')}
      else if(cap.lock){const l=cap.lock;cap.lock=null;await l.release()}
    }catch(_){cap.lock=null}
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&studioCapturing&&cap.lock?.released!==false){cap.lock=null;capWake(true)}});
  // 収録の前に、保存先の空きを見て、少ないときだけ知らせる（止めはしない）
  async function capSpaceCheck(){
    if(!vidPersistent())return;
    try{navigator.storage?.persist?.()}catch(_){}
    try{
      const s=await navigator.storage?.estimate?.();
      if(s&&s.quota&&s.quota-s.usage<300*1048576)toast('ブラウザ内の空きが少なくなっています（残り約'+Math.max(0,Math.round((s.quota-s.usage)/1048576))+' MB）。長い収録の前に、「収録・接続」の一覧で古い動画を書き出して削除しておくと安心です',9000)
    }catch(_){}
  }

  function cleanupCapture(){
    if(micGain)updateGains();
    captureStarting=false;
    mediaRecorder=null;
    cap.id='';
    E('studioAspect').disabled=false;
    E('studioFps').disabled=false;
    E('vidFormat').disabled=false;E('vidQuality').disabled=false;{const v=E('vidEngine');if(v)v.disabled=false}
    document.body.removeAttribute('data-capturing');
    capWake(false);
    if(studioCapturing){
      studioCapturing=false;
      applyMonitor();
      setTimeout(releaseBoostHoldIfQuiet,0)
    }
    if(videoDest&&limOut)try{
      limOut.disconnect(videoDest)
    }catch(_){}
    videoStream?.getTracks().forEach(t=>t.stop());
    videoStream=null;
    videoDest=null;
    E('studioRec').disabled=false;
    E('studioStop').disabled=true;
    for(const id of ['studioRetake','studioDiscard']){const b=E(id);b.disabled=true;b.dataset.armed='';b.classList.remove('armed');if(b.dataset.orig)b.textContent=b.dataset.orig}
    E('studioRec').classList.remove('recording');
    E('studioRecTime').textContent='未収録'
  }

  E('studioRec').onclick=async()=>{
    if(captureStarting||studioCapturing)return;
    if(!ready){
      toast('準備中です');
      return
    }
    captureStarting=true;studioCapturing=true;
    E('studioRec').disabled=true;
    try{
      if(!window.MediaRecorder||!canvas.captureStream)throw Error('このブラウザは動画収録に対応していません');
      await ensureRunning();
      // 0.13.8：3d.html はマイクを使わない（映像と、アプリで鳴らした効果音・BGM だけを録る）
      if(OTONOHA_TARGET!=='3d'){
        if(!micLive())await enableMic();
        if(!micLive())throw Error('マイクが接続されていません')
      }
      const MP4=['video/mp4;codecs="avc1.640028,mp4a.40.2"','video/mp4;codecs=avc1,mp4a.40.2','video/mp4'],WEBM=['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'];
      const want=state.vidFormat==='webm'?[...WEBM,...MP4]:[...MP4,...WEBM];
      // 0.11.14：Android（または設定で選んだとき）は、1コマずつ圧縮する収録（61v-webcodecs.js）にする。
      // Android の Chrome の MediaRecorder は、描いた絵を動画にすると画質の設定を上げても崩れることがあるため
      // 0.11.17：使えるときは、X にそのまま載せられる MP4（H.264・AAC）で録る（61w-mp4.js）。
      // 「自動」の Android は、端末の圧縮の部品を避け、ソフトウェアで圧縮できるときだけ
      const eng=state.vidEngine||'auto',fps=state.fps||30,vbr=Math.round((state.vidQuality||8)*1e6);
      const m4=eng==='auto'||eng==='xmp4'?await m4Probe(canvas.width,canvas.height,vbr,fps,eng==='xmp4'||!vcIsAndroid()):null;
      if(eng==='xmp4'&&!m4)toast('このブラウザでは X 向け MP4（H.264・AAC）で録れないため、ほかの方法で収録します（デスクトップの Linux や Firefox では AAC で圧縮できません）',8000);
      const useVc=!m4&&vcWant();
      let type=m4?'video/mp4':useVc?'video/webm':want.find(t=>MediaRecorder.isTypeSupported(t));
      if(!type)throw Error('利用できる動画形式がありません');
      if(!m4&&!useVc&&state.vidFormat==='mp4'&&!type.startsWith('video/mp4'))toast('このブラウザはMP4で収録できないため、WebMで収録します',5000);
      videoDest=ctx.createMediaStreamDestination();
      limOut.connect(videoDest);
      if(m4){
        videoStream=new MediaStream(videoDest.stream.getAudioTracks());
        mediaRecorder=new Mp4Recorder({canvas,fps,bitrate:vbr,audioTrack:videoDest.stream.getAudioTracks()[0]||null},m4);
        toast('X にそのまま載せられる MP4（H.264・AAC）で収録します',4500)
      }else if(useVc){
        videoStream=new MediaStream(videoDest.stream.getAudioTracks());
        mediaRecorder=new VcRecorder({canvas,fps:state.fps||30,bitrate:Math.round((state.vidQuality||8)*1e6),abitrate:192000,audioTrack:videoDest.stream.getAudioTracks()[0]||null});
        toast('絵が崩れにくい方法（1コマずつ圧縮・WebM）で収録します',4500)
      }else{
        videoStream=canvas.captureStream(state.fps||30);
        videoDest.stream.getAudioTracks().forEach(t=>videoStream.addTrack(t));
        mediaRecorder=new MediaRecorder(videoStream,{mimeType:type,videoBitsPerSecond:Math.round((state.vidQuality||8)*1e6),audioBitsPerSecond:192000})
      }
      const rec=mediaRecorder;
      capBegin(type.split(';')[0]);
      capSpaceCheck();
      let failed=false,finished=false;
      rec.ondataavailable=e=>{
        if(e.data&&e.data.size)capChunk(e.data)
      };
      rec.onerror=e=>{
        failed=true;
        toast('収録エラー。取得できた部分を保存します：'+(e.error?.message||'不明'),6000);
        try{if(rec.state!=='inactive')rec.stop()}catch(_){finish()}
      };

      const finish=async()=>{
        if(finished)return;
        finished=true;
        clearTimeout(stopWatch);
        const id=cap.id,parts=cap.parts;
        // 書き足しが終わるのを待つ（長くても20秒）
        await Promise.race([cap.q,new Promise(r=>setTimeout(r,20000))]);
        if(rec.__discard){
          cleanupCapture();
          vidDropParts(id);
          rec.__after?.();
          return
        }
        const mime=(rec.mimeType||type).split(';')[0],
          size=parts.reduce((n,p)=>n+p.size,0),
          ext=mime==='video/mp4'?'mp4':'webm',
          name='otonoha_'+new Date().toISOString().replace(/[:.]/g,'-')+(failed?'_partial':'')+'.'+ext;
        cleanupCapture();
        if(!size){toast('動画データを取得できませんでした',5000);vidDropParts(id);return}
        try{
          const dur=rec.durMs?Math.round(rec.durMs):0;
          if(vidPersistent()&&parts.every(p=>p.key))await addVideoParts({id,name,size,type:mime,parts:parts.length,at:new Date().toISOString(),...(dur?{dur}:{})});
          else{
            // 途中保存できなかった分がある：手元の分と合わせて1本にまとめる
            const list=[];
            for(const p of parts){const b=p.mem||await getAsset(p.key).catch(()=>null);if(b)list.push(b)}
            let one=new Blob(list,{type:mime});if(mime==='video/mp4'&&typeof mp4Faststart==='function')one=await mp4Faststart(one);else if(dur&&typeof vcPatchDur==='function')one=await vcPatchDur(one,dur);
            const res=await addVideoRow(one,name);
            if(res==='stored')vidDropParts(id)
          }
        }catch(e){toast('動画の保存処理でエラーが起きました：'+(e?.message||'不明')+'。「収録・接続」の一覧をご確認ください',9000)}
      };
      let stopWatch=0;
      rec.onstop=finish;
      rec.__finishSoon=()=>{stopWatch=setTimeout(finish,6000)};
      mediaRecorder.start(2000);
      captureStarting=false;
      {const pb=progBgm();if(curProgram()?.autoBgm&&pb&&!bgmPlaying&&!bgmLoadingId)playBgm(pb,{restart:true})}
      E('studioAspect').disabled=true;
      E('studioFps').disabled=true;
      E('vidFormat').disabled=true;E('vidQuality').disabled=true;{const v=E('vidEngine');if(v)v.disabled=true}
      studioCapturing=true;
      document.body.setAttribute('data-capturing','');
      capWake(true);
      boostHold=true;
      applyMonitor();
      if(monitorMuted()&&!monitorManualOff)toast('収録中はモニター音を自動で消しています（設定「録音中のモニター音」で変更できます）。動画には効果音・BGMも入ります',6000);
      recordStart=performance.now();
      E('studioStop').disabled=false;
      E('studioRetake').disabled=false;
      E('studioDiscard').disabled=false;
      rec.__bgm=bgmPlaying?.trackId||bgmPendingId||null;
      E('studioRec').classList.add('recording');
      E('studioRecTime').textContent='● 収録中 0:00'
    }catch(err){
      const dead=cap.id;
      cleanupCapture();
      if(dead)vidDropParts(dead);
      toast(err.message||'動画収録を開始できませんでした',6000)
    }
  };

  E('studioStop').onclick=async()=>{
    const rec=mediaRecorder;
    if(!rec||rec.state==='inactive'||rec.__ending)return;
    rec.__ending=true;
    E('studioStop').disabled=true;

    const insts=[...active];
    if(bgmPlaying)insts.push(bgmPlaying);
    if(cfg.rec.fadeOnStop&&(insts.length||micLive())){
      const fs=Number(cfg.rec.fadeSec)||3;
      E('studioRecTime').textContent='フェードアウト中…（'+fs+'秒）';
      if(micGain){const t0=ctx.currentTime;micGain.gain.cancelScheduledValues(t0);micGain.gain.setValueAtTime(micGain.gain.value,t0);micGain.gain.linearRampToValueAtTime(0,t0+fs)}
      bgmSerial++;
      await Promise.all(insts.map(x=>fadeStop(x,fs)));
      await new Promise(r=>setTimeout(r,500))
    }
    E('studioRecTime').textContent='動画を保存中…';
    try{rec.requestData()}catch(_){}
    try{rec.stop()}catch(_){}
    rec.__finishSoon?.()
  };

  function dropCapture(after){
    const rec=mediaRecorder;
    if(!rec||rec.state==='inactive'||rec.__ending)return false;
    rec.__ending=true;
    rec.__discard=true;
    rec.__after=after;
    E('studioStop').disabled=true;
    E('studioRecTime').textContent='止めています…';
    try{rec.stop()}catch(_){}
    rec.__finishSoon?.();
    return true
  }
  E('studioDiscard').onclick=e=>{
    if(!mediaRecorder||mediaRecorder.__ending)return;
    if(!armButton(e.currentTarget,'もう一度押すと破棄'))return;
    const insts=[...active];
    if(bgmPlaying)insts.push(bgmPlaying);
    bgmSerial++;
    insts.forEach(x=>fadeStop(x,.5));
    if(dropCapture(()=>toast('収録を止めて破棄しました（保存していません）',3500)))return
  };
  E('studioRetake').onclick=e=>{
    const rec=mediaRecorder;
    if(!rec||rec.__ending)return;
    if(!armButton(e.currentTarget,'もう一度押すと録り直し'))return;
    const again=cfg.bgms.find(b=>b.id===rec.__bgm&&b.assetId)||null;
    const insts=[...active];
    if(bgmPlaying)insts.push(bgmPlaying);
    bgmSerial++;
    insts.forEach(x=>fadeStop(x,.25));
    dropCapture(()=>setTimeout(async()=>{
      await E('studioRec').onclick();
      if(again&&!bgmPlaying&&!bgmLoadingId&&studioCapturing)playBgm(again,{restart:true});
      toast('録り直しを始めました',2500)
    },350))
  };
