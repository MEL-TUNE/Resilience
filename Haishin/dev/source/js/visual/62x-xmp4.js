/* 収録した動画を、X（旧Twitter）に載せられる MP4 に作り直す（0.11.16）
   ブラウザの収録（MediaRecorder）の動画は、長さの情報が入っていなかったり、中身が WebM だったり、
   MP4 でも細切れの形（fragmented MP4）だったりして、X に載せると数秒で途切れることがある。
   ここでは ffmpeg.wasm（ブラウザの中で動く FFmpeg）で、映像 H.264（libx264）・音 AAC・yuv420p・
   先頭に目次（-movflags +faststart）の MP4 に作り直す。
   ・変換の道具（@ffmpeg/core 0.12.10・1スレッド版。約30MB）は、変換するときに初めて CDN から読み込む（ふだんの画面は重くしない）。
     2回目からはブラウザのキャッシュに残っていれば、それを使う。
   ・変換は別の作業場（Worker）で行うので、画面は止まらない。元の動画は、ブラウザ内にそのまま残す（X用MP4は手元に持つだけ）。
   ・収録を始めたら、変換はいったん止め、収録が終わってから最初からやり直す（収録のコマ落ちを防ぐ）。
   ほかのファイルから先に呼ばれることがあるので、関数宣言だけにする（定数は関数の中） */

  function xmBases(){
    const v='0.12.10';
    return ['https://cdn.jsdelivr.net/npm/@ffmpeg/core@'+v+'/dist/umd/','https://unpkg.com/@ffmpeg/core@'+v+'/dist/umd/']
  }
  function xmAvailable(){return typeof Worker==='function'&&typeof WebAssembly==='object'&&typeof Blob==='function'}
  // 'veryfast'＝変換する（ふつう）／'ultrafast'＝変換する（速さ優先）／'off'＝変換しない
  function xmMode(){const m=state.vidX;return m==='off'||m==='ultrafast'?m:'veryfast'}
  function xmName(name){return String(name||'otonoha').replace(/\.(mp4|webm|mkv|mov)$/i,'')+'_X.mp4'}
  // FFmpeg に渡す指示。X の条件：H.264・AAC LC・yuv420p・60fps 以下・画素の縦横比 1:1・目次は先頭。
  // 色の範囲は動画ふつうの「制限付き（tv）」に直す（canvas の収録は「フル（pc）」で、そのままだと yuvj420p になる）。
  // 大きさは X の上限（横長 1920×1200・縦長 1200×1900）に収まるように縮める（小さいものは広げない）。コマ数は収録の設定（一定にする）
  function xmArgs(fps,preset){
    const r=[10,15,30].includes(Number(fps))?Number(fps):30;
    const vf='fps='+r+",scale='min(iw,if(gte(iw,ih),1920,1200))':'min(ih,if(gte(iw,ih),1200,1900))':force_original_aspect_ratio=decrease:force_divisible_by=2:out_range=tv,setsar=1";
    return ['-hide_banner','-nostdin','-y','-i','/in/src','-map','0:v:0','-map','0:a:0?','-vf',vf,
      '-c:v','libx264','-preset',preset==='ultrafast'?'ultrafast':'veryfast','-crf','21','-maxrate','10M','-bufsize','20M',
      '-profile:v','high','-level:v','4.1','-pix_fmt','yuv420p','-color_range','tv','-g',String(r*2),
      '-c:a','aac','-b:a','160k','-ac','2','-ar','48000',
      '-movflags','+faststart','-f','mp4','/out.mp4']
  }
  // Worker の中身（文字列から作る。CDN の道具は importScripts で読む）
  function xmWorkerSrc(){
    return `let core=null;
const say=(m,t)=>self.postMessage(m,t||[]);
async function load(bases){
  let err=null;
  for(const b of bases){
    try{
      importScripts(b+'ffmpeg-core.js');
      const c=await self.createFFmpegCore({mainScriptUrlOrBlob:b+'ffmpeg-core.js#'+btoa(JSON.stringify({wasmURL:b+'ffmpeg-core.wasm'}))});
      c.setLogger(l=>say({t:'log',m:String(l&&l.message!=null?l.message:l)}));
      c.setProgress(p=>say({t:'prog',p:p&&p.progress}));
      say({t:'loaded',b});return c
    }catch(e){err=e}
  }
  throw err||new Error('load')
}
self.onmessage=async e=>{
  const d=e.data;
  try{
    if(!core){say({t:'loading'});core=await load(d.bases)}
    try{core.FS.mkdir('/in')}catch(_){}
    // 元の動画は WORKERFS で、読み込まずにそのまま読ませる（メモリを使わない）。使えない版なら、作業場の中に書き写す
    let mounted=false;
    try{core.FS.mount(core.FS.filesystems.WORKERFS,{blobs:[{name:'src',data:d.blob}]},'/in');mounted=true}
    catch(_){core.FS.writeFile('/in/src',new Uint8Array(new FileReaderSync().readAsArrayBuffer(d.blob)))}
    let ret;
    try{if(core.setTimeout)core.setTimeout(-1);core.exec(...d.args);ret=core.ret;core.reset()}
    finally{try{if(mounted)core.FS.unmount('/in');else core.FS.unlink('/in/src')}catch(_){}}
    if(ret!==0)throw new Error('ffmpeg の終了コード '+ret);
    const out=core.FS.readFile('/out.mp4');
    try{core.FS.unlink('/out.mp4')}catch(_){}
    say({t:'done',buf:out.buffer},[out.buffer])
  }catch(x){say({t:'err',m:String(x&&x.message||x)})}
};`
  }

  // ---- 順番待ち。1本ずつ変換する
  let xmQ=[],xmCur=null,xmW=null,xmWurl='';
  function xmWorker(){
    if(xmW)return xmW;
    if(!xmWurl)xmWurl=URL.createObjectURL(new Blob([xmWorkerSrc()],{type:'text/javascript'}));
    return xmW=new Worker(xmWurl)
  }
  function xmKill(){if(xmW){try{xmW.terminate()}catch(_){}xmW=null}}
  function xmBusy(){return !!(studioCapturing||(typeof captureStarting!=='undefined'&&captureStarting))}
  // 変換を頼む。auto＝収録の直後（終わったら自動でダウンロードする）
  function xmEnqueue(v,auto){
    if(!xmAvailable()||v.x||xmQ.includes(v)||xmCur?.v===v)return false;
    v.xs='wait';v.xp=0;v.xe='';v.xauto=!!auto;
    xmQ.push(v);vidPaint(v);xmPump();
    return true
  }
  // 収録の直後に呼ぶ。変換するなら true（このときは元の動画の自動ダウンロードはしない）
  function xmAuto(v){return xmMode()!=='off'&&xmEnqueue(v,true)}
  function xmCancel(v){
    const i=xmQ.indexOf(v);if(i>=0)xmQ.splice(i,1);
    if(xmCur?.v===v){xmCur.cancel();xmCur=null;xmKill()}
    v.xs='';v.xp=0;
    if(v.el)vidPaint(v);
    setTimeout(xmPump,0)
  }
  function xmText(v){
    if(v.xs==='wait')return 'X用MP4：順番待ち';
    if(v.xs==='pause')return 'X用MP4：収録中は止めています（終わったら最初から）';
    if(v.xs==='load')return 'X用MP4：変換の道具を読み込み中…（初回は約30MB）';
    if(v.xs==='run')return 'X用MP4に変換中… '+(v.xp>0?Math.min(99,Math.floor(v.xp*100))+'%':'')+(v.xt?'（'+Math.round(v.xt)+'秒）':'');
    return ''
  }
  function xmShow(v){if(v.xEl){const t=xmText(v);if(v.xEl.textContent!==t)v.xEl.textContent=t}}
  async function xmPump(){
    if(xmCur||xmBusy())return;
    const v=xmQ.shift();
    if(!v){xmKill();return}
    let blob;
    try{blob=await videoBlob(v)}catch(e){xmFail(v,e.message||'動画のデータを読めませんでした');setTimeout(xmPump,0);return}
    if(xmBusy()){v.xs='pause';xmQ.unshift(v);vidPaint(v);return}
    const w=xmWorker(),t0=performance.now();
    let total=(v.m.dur||v.m.rt||0)/1000,done=false,loadTm=0;
    v.xs=xmW&&xmW.__ready?'run':'load';v.xp=0;v.xt=0;vidPaint(v);
    const cur=xmCur={v,cancel:()=>{done=true;clearTimeout(loadTm);w.onmessage=w.onerror=null}};
    const finish=()=>{done=true;clearTimeout(loadTm);w.onmessage=w.onerror=null;if(xmCur===cur)xmCur=null};
    loadTm=setTimeout(()=>{if(done||w.__ready)return;finish();xmKill();xmFail(v,'変換の道具を5分たっても読み込めませんでした（インターネット接続をご確認ください）');xmPump()},300000);
    w.onerror=e=>{if(done)return;e.preventDefault?.();finish();xmKill();xmFail(v,'変換の途中で止まりました（端末のメモリが足りない可能性があります。「速さ優先」や短い収録でお試しください）');xmPump()};
    w.onmessage=e=>{
      if(done)return;
      const d=e.data||{};
      if(d.t==='loaded'){w.__ready=true;clearTimeout(loadTm);v.xs='run';vidPaint(v)}
      else if(d.t==='log'){
        const m=d.m||'';
        const du=m.match(/Duration:\s*(\d+):(\d+):([\d.]+)/);if(du){const s=du[1]*3600+du[2]*60+Number(du[3]);if(s>0)total=s}
        const tm=m.match(/time=\s*(\d+):(\d+):([\d.]+)/);
        if(tm&&total>0){v.xp=Math.max(v.xp,(tm[1]*3600+tm[2]*60+Number(tm[3]))/total);v.xt=(performance.now()-t0)/1000;xmShow(v)}
      }
      else if(d.t==='prog'){const p=Number(d.p);if(p>0&&p<=1&&!(total>0)){v.xp=Math.max(v.xp,p);xmShow(v)}}
      else if(d.t==='done'){
        finish();
        v.x=new Blob([d.buf],{type:'video/mp4'});v.xs='';v.shareFile=null;vidPaint(v);
        const sec=Math.round((performance.now()-t0)/1000);
        if(v.xauto&&!isIOS){xmSave(v);toast('X用のMP4ができました（'+sec+'秒）。ダウンロードを開始しました',7000)}
        else toast('X用のMP4ができました（'+sec+'秒）。「X用MP4を保存」で書き出せます',7000);
        xmPump()
      }
      else if(d.t==='err'){finish();xmKill();xmFail(v,/load|importScripts|NetworkError|Failed to fetch|failed to load/i.test(d.m||'')?'変換の道具（ffmpeg.wasm）を読み込めませんでした（インターネット接続をご確認ください）':'変換できませんでした（'+String(d.m||'').slice(0,120)+'）');xmPump()}
    };
    w.postMessage({bases:xmBases(),blob,args:xmArgs(state.fps,xmMode()==='off'?'veryfast':xmMode())})
  }
  function xmFail(v,msg){
    v.xs='fail';v.xe=msg;vidPaint(v);
    // 収録の直後なら、元の動画をそのままダウンロードする（何も手元に来ない、をなくす）
    if(v.xauto&&!isIOS){vidDownload(v).then(()=>toast(msg+'。元の動画をダウンロードしました（元の動画はブラウザ内にも残っています）',10000),()=>toast(msg,9000))}
    else toast(msg,9000);
    v.xauto=false
  }
  function xmSave(v){
    if(!v.x)return;
    const u=URL.createObjectURL(v.x),a=document.createElement('a');
    a.href=u;a.download=xmName(v.m.name);document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)
  }
  // 一覧の行に付けるもの（62-videos.js の vidPaint から）
  function xmRowKids(v){
    if(!xmAvailable())return [];
    if(v.x)return [vidButton('X用MP4を保存','primary','X（旧Twitter）に載せられる形（H.264・AAC・先頭に目次）の MP4 です。画面を閉じると消えます（元の動画から、いつでも作り直せます）',()=>{xmSave(v);toast('X用MP4のダウンロードを開始しました',5000)})];
    if(v.xs&&v.xs!=='fail'){
      const s=document.createElement('span');s.className='vxm';s.textContent=xmText(v);v.xEl=s;
      return [s,vidButton('変換を中止','','',()=>{xmCancel(v);toast('変換を中止しました（元の動画はそのままです）',4000)})]
    }
    return [vidButton(v.xs==='fail'?'X用MP4に変換（やり直す）':'X用MP4に変換','','X（旧Twitter）に載せると数秒で途切れるときに。H.264・AAC の MP4 に作り直します。元の動画はそのまま残ります',()=>xmEnqueue(v,false))]
  }
  // 収録が始まったら止め、終わったら再開する
  setInterval(()=>{
    if(xmBusy()){
      if(xmCur){const v=xmCur.v;xmCur.cancel();xmCur=null;xmKill();v.xs='pause';v.xp=0;xmQ.unshift(v);vidPaint(v)}
    }else if(xmQ.length&&!xmCur)xmPump()
  },1000);
  {const s=E('vidX');if(s){s.value=xmMode();s.onchange=e=>{state.vidX=['off','ultrafast'].includes(e.target.value)?e.target.value:'veryfast';save()};if(!xmAvailable()){s.value='off';s.disabled=true}}}
