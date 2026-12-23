/* システムだけ（sys.html）：立ち絵を描かず、降らせる演出・テロップ・セトリなどだけを出すページの設定と、OBS へ透過で送る仕組み（0.13.16）
   - 背景：緑・青（配信用ウインドウをウインドウキャプチャで取り、OBS のクロマキーで抜く）か、透過（OBS のブラウザソースへ送る）。
   - 透過で送る：OBS の WebSocket サーバー（OBS 28 から本体に入っている）を、連絡の取り次ぎにだけ使う。
     映像そのものは WebRTC でこのページから sysview.html（OBS のブラウザソースで開く）へ直接送る。
     WebRTC の映像は透明を運べないので、色（黒の上に描いたもの）と、透明の度合い（白黒）を一枚に並べて送り、受け取る側で透明に戻す。
   - 設定は、このページだけの保存（localStorage の otonoha-sys）。立ち絵のページの設定（背景など）は書き換えない。 */

  const SYS_LS='otonoha-sys',SYS_PROTO='otonoha-sys1';
  function sysCfgLoad(){
    let v={};
    try{v=JSON.parse(localStorage.getItem(SYS_LS)||'{}')||{}}catch(_){}
    return {
      bg:['green','blue','transparent'].includes(v.bg)?v.bg:'green',
      mascot:!!v.mascot,
      port:Math.max(1,Math.min(65535,parseInt(v.port,10)||4455)),
      pw:typeof v.pw==='string'?v.pw.slice(0,200):'',
      auto:!!v.auto
    }
  }
  let sysCfg=sysCfgLoad();
  function sysCfgSave(){try{localStorage.setItem(SYS_LS,JSON.stringify(sysCfg))}catch(_){}}

  // 背景：透過で送っているあいだは、背景の設定にかかわらず透過で描く（緑の上に描いた色を送ると、ふちが緑になるため）
  function sysBgNow(){return sysLinkActive()?'transparent':sysCfg.bg}
  function sysShowMascot(){return !!sysCfg.mascot}

  // ---- OBS の WebSocket（版5）につなぐ
  let sysWs=null,sysWsState='off',sysWsTimer=0,sysWsWant=false,sysReqN=0;
  const sysId='s'+Math.random().toString(36).slice(2,10),sysPeers=new Map();
  async function sysSha(s){
    const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));
    let bin='';
    for(const x of new Uint8Array(b))bin+=String.fromCharCode(x);
    return btoa(bin)
  }
  function sysStatus(t,kind){
    const el=E('sysLinkState');
    if(el){el.textContent=t;el.dataset.kind=kind||''}
    const b=E('sysLinkBtn');
    if(b)b.textContent=sysWsWant?'■ 送るのをやめる':'▶ OBS へ透過で送る'
  }
  function sysSend(data){
    if(!sysWs||sysWs.readyState!==1||sysWsState!=='ready')return;
    sysWs.send(JSON.stringify({op:6,d:{requestType:'BroadcastCustomEvent',requestId:'o'+(++sysReqN),requestData:{eventData:{otonoha:SYS_PROTO,from:sysId,...data}}}}))
  }
  function sysConnect(){
    clearTimeout(sysWsTimer);
    if(!sysWsWant)return;
    if(sysWs){try{sysWs.onclose=null;sysWs.close()}catch(_){}sysWs=null}
    sysWsState='connecting';
    sysStatus('OBS につないでいます…（ポート '+sysCfg.port+'）');
    let ws;
    try{ws=new WebSocket('ws://127.0.0.1:'+sysCfg.port)}catch(e){sysWsState='off';sysStatus('つなげませんでした：'+(e.message||e),'ng');return}
    sysWs=ws;
    let authNg=false;
    ws.onmessage=async ev=>{
      let m;
      try{m=JSON.parse(ev.data)}catch(_){return}
      if(m.op===0){
        const d={rpcVersion:1,eventSubscriptions:1};
        const a=m.d&&m.d.authentication;
        if(a){
          if(!sysCfg.pw){authNg=true;sysStatus('OBS の WebSocket に合言葉（パスワード）がかかっています。下の欄に入れてください','ng');sysWsWant=false;ws.close();return}
          d.authentication=await sysSha((await sysSha(sysCfg.pw+a.salt))+a.challenge)
        }
        ws.send(JSON.stringify({op:1,d}))
      }else if(m.op===2){
        sysWsState='ready';
        sysStatus('OBS につながりました。ブラウザソース（sysview.html）が開くのを待っています','ok');
        sysSend({k:'here'})
      }else if(m.op===5&&m.d&&m.d.eventType==='CustomEvent'){
        const e=m.d.eventData||{};
        if(e.otonoha===SYS_PROTO&&e.from!==sysId)sysOnSignal(e)
      }
    };
    ws.onclose=ev=>{
      const was=sysWsState;
      sysWsState='off';
      if(sysWs===ws)sysWs=null;
      if(authNg)return;
      if(ev.code===4009){sysWsWant=false;sysStatus('合言葉（パスワード）が違うようです。OBS の「WebSocket サーバー設定」の「接続情報を表示」で確かめてください','ng');return}
      if(!sysWsWant){sysStatus('止めています');return}
      // 映像を送っている途中で WebSocket だけが切れても、映像はそのまま流れ続ける（WebRTC は直接つながっているため）
      sysStatus((was==='ready'?'OBS との取り次ぎが切れました。':'OBS につながりません。OBS が起動していて、WebSocket サーバーが有効か確かめてください。')+'5秒ごとに、つなぎ直します'+(sysPeerCount()?'（映像は送り続けています）':''),'ng');
      sysWsTimer=setTimeout(sysConnect,5000)
    };
    ws.onerror=()=>{}
  }

  // ---- 映像を並べる：色（黒の上）と、透明の度合い（白黒）
  // 横長の映像は上下に、縦長の映像は左右に並べる（長いほうの辺を伸ばさないため）。受け取る側は、届いた映像の縦横で並べ方を見分ける
  let sysPack=null,sysPackG=null,sysMask=null,sysMaskG=null,sysTrack=null,sysStream=null;
  function sysPackSize(){return W>=H?[W,H*2,0,H]:[W*2,H,W,0]}
  function sysPackEnsure(){
    const [pw,ph]=sysPackSize();
    if(!sysPack){
      sysPack=document.createElement('canvas');
      sysPackG=sysPack.getContext('2d',{alpha:false});
      sysMask=document.createElement('canvas');
      sysMaskG=sysMask.getContext('2d')
    }
    if(sysPack.width!==pw||sysPack.height!==ph){sysPack.width=pw;sysPack.height=ph}
    if(sysMask.width!==W||sysMask.height!==H){sysMask.width=W;sysMask.height=H}
  }
  function sysFrame(){
    if(!sysPeerCount())return;
    sysPackEnsure();
    const [,,ox,oy]=sysPackSize(),p=sysPackG,m=sysMaskG;
    p.globalCompositeOperation='source-over';
    p.fillStyle='#000';
    p.fillRect(0,0,sysPack.width,sysPack.height);
    p.drawImage(canvas,0,0);
    m.globalCompositeOperation='source-over';
    m.clearRect(0,0,W,H);
    m.drawImage(canvas,0,0);
    m.globalCompositeOperation='source-in';
    m.fillStyle='#fff';
    m.fillRect(0,0,W,H);
    p.drawImage(sysMask,ox,oy);
    if(sysTrack&&sysTrack.requestFrame)try{sysTrack.requestFrame()}catch(_){}
  }
  function sysStreamGet(){
    sysPackEnsure();
    if(!sysStream||sysTrack.readyState==='ended'){
      sysStream=sysPack.captureStream(0);
      sysTrack=sysStream.getVideoTracks()[0];
      try{sysTrack.contentHint='detail'}catch(_){}
    }
    return sysStream
  }

  // ---- WebRTC：受け取る側（sysview.html）ごとに一つ。取り次ぎ（OBS の WebSocket）は、つなぐときだけ使う
  function sysPeerCount(){let n=0;for(const p of sysPeers.values())if(p.pc.connectionState==='connected'||p.pc.connectionState==='connecting'||p.pc.connectionState==='new')n++;return n}
  function sysLinkActive(){return sysWsWant||sysPeerCount()>0}
  function sysIceDone(pc){
    return new Promise(res=>{
      if(pc.iceGatheringState==='complete')return res();
      const t=setTimeout(res,2500);
      pc.addEventListener('icegatheringstatechange',()=>{if(pc.iceGatheringState==='complete'){clearTimeout(t);res()}})
    })
  }
  async function sysOnSignal(e){
    if(e.k==='hello'){
      if(!sysWsWant||!e.from)return;
      const old=sysPeers.get(e.from);
      if(old){
        const st=old.pc.connectionState;
        if(st==='connected'||st==='connecting'||(st==='new'&&performance.now()-old.at<8000))return;
        try{old.pc.close()}catch(_){}
        sysPeers.delete(e.from)
      }
      if(sysPeers.size>=4){for(const [k,p] of sysPeers)if(p.pc.connectionState!=='connected'){try{p.pc.close()}catch(_){}sysPeers.delete(k)}}
      const pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});
      const peer={pc,at:performance.now()};
      sysPeers.set(e.from,peer);
      const st=sysStreamGet();
      const tr=pc.addTransceiver(sysTrack,{direction:'sendonly',streams:[st]});
      pc.onconnectionstatechange=()=>{
        const s=pc.connectionState;
        if(s==='connected'){sysStatus('OBS へ透過で送っています（受け取り '+sysPeerCount()+'）','ok');sysTune(tr)}
        if(s==='failed'||s==='closed'){sysPeers.delete(e.from);if(sysWsWant)sysStatus(sysPeerCount()?'OBS へ透過で送っています（受け取り '+sysPeerCount()+'）':'映像のつながりが切れました。ブラウザソースからの呼びかけを待っています',sysPeerCount()?'ok':'ng')}
      };
      try{
        await pc.setLocalDescription(await pc.createOffer());
        await sysIceDone(pc);
        sysSend({k:'offer',to:e.from,sdp:pc.localDescription.sdp,fps:state.fps||30})
      }catch(err){console.error(err);sysPeers.delete(e.from);try{pc.close()}catch(_){}}
    }else if(e.k==='answer'&&e.to===sysId){
      const p=sysPeers.get(e.from);
      if(!p||p.pc.signalingState!=='have-local-offer')return;
      try{await p.pc.setRemoteDescription({type:'answer',sdp:e.sdp})}catch(err){console.error(err)}
    }
  }
  // 画質：同じパソコンの中で送るので、帯域を広く取り、解像度を保つ（透明の度合いの白黒が粗くなると、ふちがざらつくため）
  async function sysTune(tr){
    try{
      const s=tr.sender,p=s.getParameters();
      if(!p.encodings||!p.encodings.length)p.encodings=[{}];
      p.encodings[0].maxBitrate=30000000;
      p.encodings[0].maxFramerate=state.fps||30;
      p.degradationPreference='maintain-resolution';
      await s.setParameters(p)
    }catch(_){}
  }
  function sysStop(){
    sysWsWant=false;
    clearTimeout(sysWsTimer);
    for(const p of sysPeers.values())try{p.pc.close()}catch(_){}
    sysPeers.clear();
    if(sysWs){try{sysWs.onclose=null;sysWs.close()}catch(_){}sysWs=null}
    sysWsState='off';
    sysStatus('止めています')
  }

  function sysViewUrl(){
    const u=new URL('sysview.html',location.href);
    u.search='';
    u.hash='port='+sysCfg.port+(sysCfg.pw?'&pw='+encodeURIComponent(sysCfg.pw):'');
    return u.href
  }

  function renderSys(){
    if(!OTONOHA_SYS)return;
    for(const r of document.querySelectorAll('input[name="sysBg"]'))r.checked=r.value===sysCfg.bg;
    E('sysMascot').checked=sysCfg.mascot;
    E('sysPort').value=sysCfg.port;
    E('sysPw').value=sysCfg.pw;
    E('sysAuto').checked=sysCfg.auto;
    E('sysViewUrl').textContent=sysViewUrl().replace(/pw=[^&]*/,'pw=（合言葉）');
    sysStatus(sysWsWant?E('sysLinkState').textContent:'止めています')
  }
  if(OTONOHA_SYS){
    for(const r of document.querySelectorAll('input[name="sysBg"]'))r.onchange=()=>{if(r.checked){sysCfg.bg=r.value;sysCfgSave()}};
    E('sysMascot').onchange=e=>{sysCfg.mascot=e.target.checked;sysCfgSave()};
    E('sysPort').onchange=e=>{sysCfg.port=Math.max(1,Math.min(65535,parseInt(e.target.value,10)||4455));sysCfgSave();renderSys()};
    E('sysPw').onchange=e=>{sysCfg.pw=e.target.value.slice(0,200);sysCfgSave();renderSys()};
    E('sysAuto').onchange=e=>{sysCfg.auto=e.target.checked;sysCfgSave()};
    E('sysLinkBtn').onclick=()=>{
      if(sysWsWant){sysStop();return}
      sysCfg.pw=E('sysPw').value.slice(0,200);
      sysCfgSave();
      sysWsWant=true;
      sysConnect()
    };
    E('sysUrlCopy').onclick=async()=>{
      try{await navigator.clipboard.writeText(sysViewUrl());toast('OBS のブラウザソースに貼る URL をコピーしました（合言葉が入っています。人に見せないでください）',6000)}
      catch(_){prompt('OBS のブラウザソースに貼る URL',sysViewUrl())}
    };
    window.addEventListener('storage',e=>{if(e.key===SYS_LS){sysCfg=sysCfgLoad();renderSys()}});
    renderSys();
    window.__otonohaSys={url:sysViewUrl,cfg:()=>({...sysCfg,pw:sysCfg.pw?'***':''}),peers:sysPeerCount,active:sysLinkActive};
    if(sysCfg.auto){sysWsWant=true;sysConnect()}
  }
