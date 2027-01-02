/* カットイン（0.13.19）：自分で作った透過つき動画（webm）・動く画像（WebP・PNG）・静止画を登録して、本番の「🔊 効果音・BGM」タブのボタンで一度だけ流す。
   動画は <video>、動く画像は ImageDecoder で1コマずつ取り出し、配信画面（canvas）へ写す。流れていないあいだは何もしない。
   音は効果音と同じ通り道（seBus）に流すので、音量・収録・全音停止が効く。
   拡大縮小は縦横同じ倍率だけ（歪ませない・反転しない）。実体は保存場所の 'cut:'+id、設定は state.cutins（.live に入る） */

  const CUT_MAX=30,CUT_BYTES=200*1024*1024,CUT_KEEP=8,CUT_STILL=3000;
  const CUT_EXT={webm:'video/webm',mp4:'video/mp4',webp:'image/webp',png:'image/png',apng:'image/png',gif:'image/gif'};
  function cutList(){return Array.isArray(state.cutins)?state.cutins:(state.cutins=[])}
  const cutReady=new Map(); // id → 用意した動画・画像（新しく使った順に CUT_KEEP 個まで）
  // var：25-telop.js が読み込みの途中で見るため（let だと、まだ無いものとしてエラーになる）
  var cutNow=null;
  let cutSeq=0,cutEditing='';

  function cutForget(id){
    const m=cutReady.get(id);if(!m)return;
    cutReady.delete(id);
    if(m.el){try{m.el.pause();m.el.removeAttribute('src');m.el.load()}catch(_){}}
    try{m.gain&&m.gain.disconnect()}catch(_){}
    try{m.dec&&m.dec.close()}catch(_){}
    if(m.url)URL.revokeObjectURL(m.url)
  }
  async function cutPrepare(c){
    const had=cutReady.get(c.id);
    if(had){cutReady.delete(c.id);cutReady.set(c.id,had);return had}
    const blob=await getAsset('cut:'+c.id);
    if(!blob)throw Error('「'+c.name+'」のファイルが、この端末にありません');
    const again=cutReady.get(c.id);if(again)return again;
    const m={kind:'',w:0,h:0};
    if(blob.type.startsWith('video/')){
      const el=document.createElement('video');
      el.playsInline=true;el.setAttribute('playsinline','');el.preload='auto';
      m.kind='video';m.el=el;m.url=URL.createObjectURL(blob);
      await new Promise((res,rej)=>{
        const t=setTimeout(()=>rej(Error('動画の読み込みに時間がかかりすぎています')),15000);
        el.onloadeddata=()=>{clearTimeout(t);res()};
        el.onerror=()=>{clearTimeout(t);rej(Error('このブラウザでは再生できない動画です'))};
        el.src=m.url;el.load()
      }).catch(e=>{URL.revokeObjectURL(m.url);throw e});
      m.w=el.videoWidth;m.h=el.videoHeight;
      if(!m.w)throw Error('映像の入っていない動画です')
    }else{
      if(typeof ImageDecoder==='function'&&await ImageDecoder.isTypeSupported(blob.type).catch(()=>false)){
        try{
          const d=new ImageDecoder({data:await blob.arrayBuffer(),type:blob.type});
          await d.tracks.ready;await d.completed;
          const n=d.tracks.selectedTrack?.frameCount||1;
          if(n>1){
            const f=(await d.decode({frameIndex:0})).image;
            Object.assign(m,{kind:'anim',dec:d,n,w:f.displayWidth,h:f.displayHeight});f.close()
          }else d.close()
        }catch(e){console.warn('動く画像として読めないため、静止画として扱います',e)}
      }
      if(!m.kind){const im=await decode(blob);Object.assign(m,{kind:'still',im,w:im.width,h:im.height})}
    }
    cutReady.set(c.id,m);
    for(const id of [...cutReady.keys()])if(cutReady.size>CUT_KEEP&&id!==c.id&&cutNow?.c.id!==id)cutForget(id);
    return m
  }

  // 動く画像：先の数コマだけ取り出しておく（全部を広げると、大きいものはメモリが足りなくなる）
  async function cutPump(p){
    if(p.pumping)return;p.pumping=true;
    try{
      while(cutNow===p&&!p.over&&p.q.length<4){
        const f=(await p.m.dec.decode({frameIndex:p.fi})).image;
        if(cutNow!==p){f.close();break}
        const len=Math.max(10,(f.duration||100000)/1000);
        p.q.push({f,at:p.tail,end:p.tail+len});p.tail+=len;
        if(++p.fi>=p.m.n){if(p.c.loop)p.fi=0;else p.over=true}
      }
    }catch(e){otonohaErr('カットイン（動く画像）',e);p.over=true}
    finally{p.pumping=false}
  }

  function cutStop(quiet){
    cutSeq++;
    const p=cutNow;cutNow=null;
    if(p){
      if(p.q)for(const x of p.q)x.f.close();
      if(p.m.el){try{p.m.el.pause();p.m.el.onended=null;p.m.el.currentTime=0}catch(_){}}
    }
    if(!quiet)cutMark()
  }
  async function cutPlay(c){
    if(cutNow?.c.id===c.id&&!cutNow.test){cutStop();return}
    cutStop(true);
    const my=cutSeq;
    try{
      const m=await cutPrepare(c);
      if(my!==cutSeq)return;
      const p={c,m,at:performance.now(),ready:false};
      if(m.kind==='video'){
        const el=m.el;
        await ensureRunning();
        if(my!==cutSeq)return;
        if(ctx&&seBus&&!m.gain){
          m.gain=ctx.createGain();ctx.createMediaElementSource(el).connect(m.gain);m.gain.connect(seBus)
        }
        if(m.gain)m.gain.gain.value=c.vol/100;else el.volume=c.vol/100;
        el.loop=!!c.loop;
        if(el.currentTime>0)el.currentTime=0;
        el.onended=()=>{if(cutNow===p)cutStop()};
        cutNow=p;
        await el.play();
        p.ready=true
      }else{
        if(m.kind==='anim')Object.assign(p,{q:[],fi:0,tail:0,over:false});
        cutNow=p;p.ready=true;
        if(p.q){await cutPump(p);p.at=performance.now()}
      }
      if(my!==cutSeq)return;
      const s=telopSound(c.se);
      if(s)try{playSound(s)}catch(_){}
    }catch(e){
      if(my!==cutSeq)return;
      cutStop(true);
      toast('カットインを流せませんでした：'+(e.message||e),5000)
    }
    cutMark()
  }

  // 毎コマ：layer は back（立ち絵の後ろ）・front（立ち絵の前、文字の後ろ）・top（いちばん手前）
  function drawCutin(now,layer){
    const p=cutNow;
    if(!p||!p.ready||p.c.layer!==layer)return;
    const {c,m}=p,el=now-p.at;
    let src=null,alpha=1;
    if(m.kind==='video'){if(m.el.readyState<2||m.el.seeking)return;src=m.el}
    else if(m.kind==='anim'){
      while(p.q.length>1&&p.q[0].end<=el)p.q.shift().f.close();
      if(p.over&&p.q.length===1&&p.q[0].end<=el){cutStop();return}
      cutPump(p);
      if(!p.q.length)return;
      src=p.q[0].f
    }else{
      if(!c.loop&&el>CUT_STILL){cutStop();return}
      alpha=Math.min(1,el/200,c.loop?1:(CUT_STILL-el)/400);src=m.im
    }
    const k=(c.fit==='cover'?Math.max(W/m.w,H/m.h):Math.min(W/m.w,H/m.h))*c.size/100,w=m.w*k,h=m.h*k;
    g.save();g.globalAlpha=Math.max(0,alpha);
    g.drawImage(src,W*c.x/100-w/2,H*c.y/100-h/2,w,h);
    g.restore()
  }

  // ---- 画面
  function cutMark(){
    const id=cutNow?.c.id||'';
    for(const b of E('cutGrid').querySelectorAll('[data-cut]')){const on=b.dataset.cut===id;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)}
    renderTelopNow()
  }
  function renderCutins(){
    const add=Object.assign(document.createElement('button'),{type:'button',className:'telop-btn telop-add',textContent:'＋ カットインを登録'});
    E('cutGrid').replaceChildren(...cutList().map(c=>{
      const b=document.createElement('button');b.type='button';b.className='telop-btn cut-btn';b.dataset.cut=c.id;b.textContent='🎞 '+c.name;b.title=c.name+'（長押し・右クリックで編集）';return b
    }),add);
    cutMark()
  }
  const cutFields=[['cutName','name'],['cutSize','size'],['cutX','x'],['cutY','y'],['cutVol','vol'],['cutFit','fit'],['cutLayer','layer']];
  function cutOut(){for(const k of ['cutSize','cutX','cutY','cutVol'])E(k+'Out').textContent=E(k).value+'%'}
  function cutEditOpen(id){
    const c=cutList().find(x=>x.id===id);if(!c)return;
    cutEditing=id;
    for(const [el,k] of cutFields)E(el).value=c[k];
    E('cutLoop').checked=!!c.loop;
    const snd=(typeof cfg!=='undefined'&&cfg?cfg.sounds:[]).filter(s=>s.assetId);
    E('cutSe').replaceChildren(new Option('鳴らさない',''),...snd.map(s=>new Option((s.type==='emoji'?'絵文字 ':s.type==='voice'?'ボイス ':'文字 ')+(s.label||'（名前なし）'),s.id)));
    E('cutSe').value=snd.some(s=>s.id===c.se)?c.se:'';
    E('cutFile2').textContent=c.file+'（'+(c.bytes/1048576).toFixed(1)+'MB）';
    cutOut();E('cutEdit').hidden=false;E('cutEdit').scrollIntoView?.({block:'nearest'})
  }
  function cutEditClose(){cutEditing='';E('cutEdit').hidden=true}
  // 値は、変えたときにそのまま保存する（流しているあいだに変えると、その場で動く）
  function cutEditRead(){
    const c=cutList().find(x=>x.id===cutEditing);if(!c)return;
    for(const [el,k] of cutFields)c[k]=E(el).type==='range'?Number(E(el).value):E(el).value;
    c.name=c.name.trim().slice(0,40)||'カットイン';
    c.loop=E('cutLoop').checked;c.se=E('cutSe').value;
    const m=cutReady.get(c.id);if(m){if(m.gain)m.gain.gain.value=c.vol/100;if(m.el)m.el.loop=c.loop}
    cutOut();save();
    const b=E('cutGrid').querySelector('[data-cut="'+c.id+'"]');if(b)b.textContent='🎞 '+c.name
  }
  let cutPress=0,cutHeld='';
  E('cutGrid').addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.classList.contains('telop-add')){E('cutFile').click();return}
    if(cutHeld===b.dataset.cut){cutHeld='';return}
    const c=cutList().find(x=>x.id===b.dataset.cut);if(c)cutPlay(c)
  });
  E('cutGrid').addEventListener('contextmenu',e=>{const b=e.target.closest('[data-cut]');if(b){e.preventDefault();cutEditOpen(b.dataset.cut)}});
  E('cutGrid').addEventListener('pointerdown',e=>{
    const b=e.target.closest('[data-cut]');cutHeld='';
    if(!b||e.pointerType==='mouse')return;
    clearTimeout(cutPress);cutPress=setTimeout(()=>{cutHeld=b.dataset.cut;cutEditOpen(cutHeld)},550)
  });
  for(const ev of ['pointerup','pointercancel','pointerleave'])E('cutGrid').addEventListener(ev,()=>clearTimeout(cutPress));

  async function cutAdd(f){
    if(!ready)throw Error('保存領域の準備中です。少し待ってください');
    if(cutList().length>=CUT_MAX)throw Error('カットインは'+CUT_MAX+'個までです');
    const ext=(f.name.match(/\.([a-z0-9]+)$/i)||[])[1]?.toLowerCase(),type=CUT_EXT[ext];
    if(!type)throw Error('透過つき動画（webm）・MP4・動く画像（WebP・PNG・GIF）を選んでください');
    if(f.size>CUT_BYTES)throw Error('1つ200MB以下にしてください');
    const id=Math.random().toString(36).slice(2,10);
    const c={id,name:f.name.replace(/\.[^.]+$/,'').slice(0,40)||'カットイン',file:f.name.slice(0,120),bytes:f.size,size:100,x:50,y:50,vol:100,fit:'contain',layer:'top',loop:false,se:''};
    await putAsset('cut:'+id,new Blob([await f.arrayBuffer()],{type}));
    try{await cutPrepare(c)}catch(e){await deleteAsset('cut:'+id);throw e}
    cutList().push(c);save();return c
  }
  E('cutFile').onchange=async e=>{
    const files=[...e.target.files];e.target.value='';
    let n=0,last=null;
    for(const f of files)try{toast('「'+f.name+'」を登録しています…',60000);last=await cutAdd(f);n++}catch(err){toast('「'+f.name+'」を登録できませんでした：'+(err.message||err),7000);break}
    renderCutins();renderCharUI();
    if(last&&n===files.length){toast(n>1?n+'個のカットインを登録しました':'「'+last.name+'」を登録しました。ボタンを押すと流れます');if(typeof updateStorage==='function')updateStorage()}
  };
  for(const [el] of cutFields)E(el).addEventListener('input',cutEditRead);
  E('cutLoop').onchange=E('cutSe').onchange=cutEditRead;
  E('cutTry').onclick=()=>{const c=cutList().find(x=>x.id===cutEditing);if(c){cutStop(true);cutPlay(c)}};
  E('cutClose').onclick=cutEditClose;
  E('cutDel').onclick=e=>armed(e.currentTarget,'もう一度押すと、このカットインを消す',async()=>{
    const id=cutEditing;if(cutNow?.c.id===id)cutStop(true);
    cutForget(id);await deleteAsset('cut:'+id);state.cutins=cutList().filter(c=>c.id!==id);save();cutEditClose();renderCutins();renderCharUI()
  });
  const cutMove=d=>{const l=cutList(),i=l.findIndex(c=>c.id===cutEditing),j=i+d;if(i<0||j<0||j>=l.length)return;[l[i],l[j]]=[l[j],l[i]];save();renderCutins()};
  E('cutUp').onclick=()=>cutMove(-1);
  E('cutDown').onclick=()=>cutMove(1);
  // 「全音停止」で、音の付いたカットインも止める
  window.__otonohaCutStop=()=>{if(cutNow)cutStop()};
  // 最初の数個は先に用意しておき、押したときにすぐ出るようにする
  async function cutWarm(){for(const c of cutList().slice(0,4))try{await cutPrepare(c)}catch(_){}}
  // .live を読み込んだあと：前のものを捨てる
  function cutReset(){cutStop(true);for(const id of [...cutReady.keys()])cutForget(id);cutEditClose()}
  window.__otonohaCut={now:()=>cutNow&&{id:cutNow.c.id,ready:cutNow.ready,kind:cutNow.m.kind},list:cutList};
