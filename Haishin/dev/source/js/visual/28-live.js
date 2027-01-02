/* 0.13.0：配信画面の「流れるテロップ」「YouTube の数字（高評価・同時視聴者・視聴回数）」「大感謝の演出」と、その色（お品書きと共通）。
   - 色：state.live.look（スロットと同じ classic／着せ替えの色 theme／自分で選ぶ custom）。お品書き（11-songbook.js の drawSetlist）も livePal を使う。
   - YouTube：YouTube Data API v3 の videos.list（part=statistics,liveStreamingDetails）。API キーと URL は localStorage の YT_LS（.live に入れない）。
   - 大感謝：区切り（高評価10ごと など）を超えたら1回だけ。その配信でいちばん大きかった区切りを、動画ごとに localStorage の YT_LV に覚える
     （高評価を外して付け直しても、同じ区切りでは出ない）。読み取りを始めたときにすでに超えている区切りでは出さない。
   - 毎フレームの描画は drawLive(now)（60-frame.js の drawSetlist の後）。四隅の使った高さは liveOcc に入れ、重ならないようにずらす。 */

  const LIVE_CLASSIC=['#e8c984','#fffdf7','#dfb4c3','#a9cfa7','#5e4a43'],
    YT_LS='otonoha-yt-v1',YT_LV='otonoha-yt-level-v1';
  const liveOcc={tl:0,tr:0,bl:0,br:0};
  // この1コマで描いた、お品書き・数字の四角（大感謝の札が避けるため。drawLive の終わりに空にする）
  const liveRects=[];
  let liveSeen=[];
  // 0.13.13：配信中にしか要らないもの（流れるテロップ・お品書き／曲名・数字・配信時間・大感謝）を出してよい画面か。
  // 3:4（SNS に載せる動画の比率）と、収録のページ（rec.html）では、設定がオンでも出さない。設定の値は変えない
  function liveOnAir(){return OTONOHA_TARGET!=='rec'&&state.aspect!=='x34'}
  function liveCfg(){return state.live||(state.live=liveClean(null))}
  function liveHex(h){const n=parseInt(String(h).slice(1),16);return [n>>16&255,n>>8&255,n&255]}
  function liveMix(a,b,t){const x=liveHex(a),y=liveHex(b);return '#'+x.map((v,i)=>Math.round(v+(y[i]-v)*t).toString(16).padStart(2,'0')).join('')}
  function liveLum(h){const [r,g,b]=liveHex(h);return (r*.299+g*.587+b*.114)/255}
  function livePal(){
    const L=liveCfg().look;let base=LIVE_CLASSIC;
    if(L.color==='custom')base=L.colors;
    else if(L.color==='theme'&&typeof look!=='undefined'){
      const inner=look.paper||'#fffdf7',frame=look.accent||'#234c40',deco=look.decor||'#a47c42';
      base=[frame,inner,liveMix(frame,inner,.35),deco,liveLum(inner)>.35?liveMix(frame,'#000000',.35):liveMix(look.accent||'#ffffff','#ffffff',.6)]
    }
    const [frame,inner,acc,deco,text]=base;
    return {frame,in0:inner,in1:liveMix(inner,frame,.07),acc,accIn:liveMix(acc,inner,.72),deco,decoL:liveMix(deco,'#000000',.2),badge:liveMix(deco,inner,.78),badgeL:liveMix(deco,inner,.35),text,sub:liveMix(text,inner,.38)}
  }
  // 筐体（外枠・内側・四隅の鋲）。スロットと同じ作り
  function liveBox(x,y,w,h,k,P,studs=true){
    const r=Math.min(26*k,h/2.2);
    g.fillStyle='rgba(60,40,30,.16)';g.beginPath();g.roundRect(x+5*k,y+6*k,w,h,r);g.fill();
    g.fillStyle=P.frame;g.beginPath();g.roundRect(x,y,w,h,r);g.fill();
    const ix=x+7*k,iy=y+7*k,iw=w-14*k,ih=h-14*k,gr=g.createLinearGradient(0,iy,0,iy+ih);
    gr.addColorStop(0,P.in0);gr.addColorStop(1,P.in1);
    g.fillStyle=gr;g.beginPath();g.roundRect(ix,iy,iw,ih,Math.max(4,r-7*k));g.fill();
    if(studs&&ih>40*k)for(const [cx,cy] of [[ix+14*k,iy+14*k],[ix+iw-14*k,iy+14*k],[ix+14*k,iy+ih-14*k],[ix+iw-14*k,iy+ih-14*k]]){
      g.fillStyle=P.deco;g.strokeStyle=P.decoL;g.lineWidth=1.5*k;g.beginPath();g.arc(cx,cy,7*k,0,Math.PI*2);g.fill();g.stroke();
      g.fillStyle='rgba(255,255,255,.7)';g.beginPath();g.arc(cx-2*k,cy-2*k,2.3*k,0,Math.PI*2);g.fill()
    }
    return {ix,iy,iw,ih}
  }
  function liveFit(s,maxW){if(g.measureText(s).width<=maxW)return s;let t=s;while(t.length>1&&g.measureText(t+'…').width>maxW)t=t.slice(0,-1);return t+'…'}

  // ---- 流れるテロップ
  function liveTickerH(){const t=liveCfg().ticker;return liveOnAir()&&t.on&&t.text.trim()?Math.round(50*Math.min(W,H)/720*t.size/100):0}
  function liveBand(side){const t=liveCfg().ticker;return t.pos===side?liveTickerH():0}
  function drawTicker(now){
    const t=liveCfg().ticker,h=liveTickerH();
    if(!h)return;
    const P=livePal(),k=h/50,y=t.pos==='top'?0:H-h,txt=t.text.split(/\n+/).map(x=>x.trim()).filter(Boolean).join('　　　　');
    g.save();
    g.fillStyle=P.frame;g.fillRect(0,y,W,h);
    const iy=y+5*k,ih=h-10*k;
    g.fillStyle=P.in0;g.fillRect(0,iy,W,ih);
    g.fillStyle=P.deco;g.fillRect(0,t.pos==='top'?y+h-3*k:y,W,3*k);
    g.beginPath();g.rect(0,iy,W,ih);g.clip();
    g.font=sceneFontCss(24*k,txt);g.textBaseline='middle';g.textAlign='left';g.fillStyle=P.text;
    const tw=g.measureText(txt).width,gap=Math.max(W*.2,160*k),span=tw+gap,off=(now/1000*t.speed*k)%span;
    for(let x=W-off;x<W;x+=span){if(x+tw>0)g.fillText(txt,x,iy+ih/2)}
    for(let x=W-off-span;x+tw>0;x-=span)g.fillText(txt,x,iy+ih/2);
    g.restore()
  }

  // ---- YouTube の数字
  // ended：読んでいた配信が終わった時刻。最後の数字は残し、しばらく読み直してから、次の配信を待つ。old：入れてある URL の配信が終わっていて、チャンネルの配信を読んでいる
  const YT={timer:0,on:false,busy:false,last:null,err:'',vid:'',pend:null,lastAuto:0,n:0,found:false,wait:false,lastSearch:0,gen:0,again:false,ended:0,old:false,asked:0,ctl:null};
  // 0.13.5：チャンネル（@ハンドルなど）を一度入れておけば、そのチャンネルで「いまライブ配信中」の動画を自動で探す。
  // 配信の URL は、入れたときだけそちらを使う。autoAt：開いたら自動で読み取りを始めるページ（ページごと。2つ開いても二重に読まないため）
  const YT_PAGE=(location.pathname.split('/').pop()||'index.html');
  function ytConn(){try{const o=JSON.parse(localStorage.getItem(YT_LS)||'{}');
    return {key:String(o.key||''),url:String(o.url||''),ch:String(o.ch||''),chId:String(o.chId||''),chFor:String(o.chFor||''),
      autoAt:Array.isArray(o.autoAt)?o.autoAt.filter(x=>typeof x==='string').slice(0,8):[],every:ytEvery(o),ev:2}}
    catch(_){return {key:'',url:'',ch:'',chId:'',chFor:'',autoAt:[],every:10,ev:2}}}
  // 0.13.13：間隔に5秒・10秒を足し、はじめの値を10秒に。ev のない前の保存で、前のはじめの値（30秒）のままなら10秒に読み替える
  function ytEvery(o){return ![5,10,15,30,60,120].includes(o.every)||(o.ev!==2&&o.every===30)?10:o.every}
  function ytConnSet(o){try{localStorage.setItem(YT_LS,JSON.stringify(o))}catch(_){}}
  function ytVid(u){
    u=String(u||'').trim();if(/^[\w-]{11}$/.test(u))return u;
    const m=u.match(/(?:[?&]v=|youtu\.be\/|\/live\/|\/shorts\/|\/embed\/)([\w-]{11})/);return m?m[1]:''
  }
  // チャンネルの書き方：@ハンドル／https://www.youtube.com/@ハンドル／チャンネル ID（UC…）／https://www.youtube.com/channel/UC…
  function ytChParse(s){
    s=String(s||'').trim();if(!s)return null;
    let m=s.match(/(?:^|\/channel\/)(UC[\w-]{22})(?:$|[/?#])/);if(m)return {id:m[1]};
    m=s.match(/@([^/?#\s]{3,100})/);if(m)return {handle:'@'+decodeURIComponent(m[1])};
    if(/^[\w.\-]{3,100}$/.test(s))return {handle:'@'+s};
    return null
  }
  function ytLevels(){try{return JSON.parse(localStorage.getItem(YT_LV)||'{}')||{}}catch(_){return {}}}
  function ytLevelsSet(o){try{const ks=Object.keys(o);for(const k of ks.slice(0,Math.max(0,ks.length-8)))delete o[k];localStorage.setItem(YT_LV,JSON.stringify(o))}catch(_){}}
  const YT_VF='&fields=items(id,statistics(viewCount,likeCount),liveStreamingDetails(concurrentViewers,actualStartTime,actualEndTime))';
  // 0.14.0：返事が来ないまま待ち続けて読み取りが止まることがあったので、12秒で打ち切る。一時的な失敗は、少し待って1度だけやり直す。
  // ブラウザが前の返事を使い回さないよう、毎回取りに行く（no-store）
  async function ytFetch(url){
    const ctl=YT.ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),12000);
    try{const r=await fetch(url,{signal:ctl.signal,cache:'no-store'});return {r,j:await r.json().catch(()=>null)}}
    finally{clearTimeout(t)}
  }
  async function ytGet(path,key){
    const url='https://www.googleapis.com/youtube/v3/'+path+'&key='+encodeURIComponent(key);let a=null;
    try{a=await ytFetch(url)}catch(_){}
    if(!a||a.r.status>=500){
      await new Promise(ok=>setTimeout(ok,1500));
      try{a=await ytFetch(url)}catch(_){throw Error('YouTube から返事がありません。回線を確かめてください（自動で読み直します）')}
    }
    const {r,j}=a;
    if(!r.ok){
      const why=j&&j.error&&(j.error.errors&&j.error.errors[0]&&j.error.errors[0].reason||j.error.status)||'',msg=j&&j.error&&j.error.message||'';
      throw Error(/quota/i.test(why)?'今日の読み取りの上限に達しました（日本時間の夕方、太平洋時間の0時に戻ります）':/keyInvalid|API_KEY_INVALID/i.test(why+msg)?'API キーが正しくありません':/accessNotConfigured|SERVICE_DISABLED/i.test(why+msg)?'この API キーのプロジェクトで「YouTube Data API v3」が有効になっていません':/referer|blocked/i.test(why+msg)?'API キーの制限で、このページからは使えません（キーの「ウェブサイトの制限」をご確認ください）':'読み取れませんでした（'+r.status+' '+(why||msg)+'）')
    }
    return j||{}
  }
  const ytIsLive=it=>{const ls=it&&it.liveStreamingDetails;return !!(ls&&ls.actualStartTime&&!ls.actualEndTime)};
  async function ytVideos(ids,key){return ((await ytGet('videos?part=statistics,liveStreamingDetails&id='+ids.map(encodeURIComponent).join(',')+YT_VF,key)).items)||[]}
  // チャンネル ID（UC…）。@ハンドルは channels.list（1）で調べ、このブラウザに覚えておく
  async function ytChannelId(c){
    if(c.chId&&c.chFor===c.ch)return c.chId;
    const p=ytChParse(c.ch);if(!p)throw Error('チャンネルの書き方が読めません（@ハンドル、またはチャンネルのページの URL を入れてください）');
    let id=p.id;
    if(!id){const j=await ytGet('channels?part=id&forHandle='+encodeURIComponent(p.handle),c.key);id=j.items&&j.items[0]&&j.items[0].id;
      if(!id)throw Error(p.handle+' のチャンネルが見つかりません（ハンドルの写し間違いかもしれません）')}
    const o=ytConn();o.chId=id;o.chFor=c.ch;ytConnSet(o);return id
  }
  // いまライブ配信中の動画を探す：アップロード一覧の新しい8本（1）＋その動画の詳細（1）。
  // 見つからなければ、10分に1回だけ「検索」（100）でも探す（アップロード一覧に、配信中の動画がすぐ出ないことがあるため）
  async function ytFindLive(c){
    const id=await ytChannelId(c);
    const pl=await ytGet('playlistItems?part=contentDetails&maxResults=8&playlistId=UU'+id.slice(2)+'&fields=items(contentDetails(videoId))',c.key).catch(e=>{if(/上限|API キー|有効になって|制限/.test(e.message))throw e;return {}});
    const ids=(pl.items||[]).map(x=>x.contentDetails&&x.contentDetails.videoId).filter(Boolean);
    if(ids.length){const live=(await ytVideos(ids,c.key)).find(ytIsLive);if(live)return live}
    if(!YT.ended&&Date.now()-YT.lastSearch>600000){
      YT.lastSearch=Date.now();
      const s=await ytGet('search?part=id&type=video&eventType=live&maxResults=1&channelId='+id+'&fields=items(id(videoId))',c.key);
      const v=s.items&&s.items[0]&&s.items[0].id&&s.items[0].id.videoId;
      if(v){const it=(await ytVideos([v],c.key))[0];if(ytIsLive(it))return it}
    }
    return null
  }
  async function ytPoll(){
    // 読み取り中に始め直したときは、いまの読み取りが終わってから、もう一度読む（古い結果は捨てる）
    if(YT.busy){YT.again=true;return}
    const gen=YT.gen;
    const c=ytConn(),fixed=ytVid(c.url);
    if(!c.key||(!fixed&&!c.ch)){YT.err=!c.key?'API キーを入れてください':'チャンネル（@ハンドル）か、配信の URL を入れてください';renderYt();return}
    YT.busy=true;YT.asked=Date.now();
    try{
      let it=null;
      if(fixed&&!YT.old){
        it=(await ytVideos([fixed],c.key))[0];YT.found=false;
        if(!it&&!c.ch)throw Error('その URL の動画が見つかりません（非公開・削除、または URL の写し間違いかもしれません）');
        // 前の配信の URL が残っていると、終わった配信の数字を読み続けてしまう。チャンネルが入っていれば、いまの配信を探して読む
        if(c.ch&&!ytIsLive(it)){
          const now=await ytFindLive(c).catch(()=>null);if(gen!==YT.gen)return;
          if(now){it=now;YT.found=true;YT.auto=true;YT.old=true}
        }
        if(!it)throw Error('その URL の動画が見つからず、チャンネルにも配信中の動画がありません');
      }else{
        YT.found=true;
        if(YT.vid&&YT.auto){
          const same=(await ytVideos([YT.vid],c.key))[0];if(gen!==YT.gen)return;
          const d=same&&same.liveStreamingDetails;
          // 配信が終わったら：最後の数字は消さない。終わったあとの10分は、確定していく数字を読み直す
          if(d&&d.actualEndTime){if(!YT.ended)YT.ended=Date.now();if(Date.now()-YT.ended<600000)it=same}
          // 返事に中身が足りないだけのときは、配信が終わったとは見なさない
          else if(same&&(ytIsLive(same)||YT.last&&YT.last.live))it=same;
          else if(!same&&YT.last&&YT.last.live&&Date.now()-YT.last.at<180000)return
        }
        if(!it||YT.ended){const nx=await ytFindLive(c);if(gen!==YT.gen)return;if(nx&&nx.id!==YT.vid){it=nx;YT.ended=0;YT.auto=true}}
        if(!it){if(!YT.ended){YT.vid='';YT.last=null}YT.err='';YT.wait=true;return}
      }
      if(gen!==YT.gen)return;
      YT.wait=false;YT.vid=it.id||fixed;
      const num=x=>x==null||x===''?null:Number(x),st=it.statistics||{},ls=it.liveStreamingDetails||null;
      YT.last={likes:num(st.likeCount),views:num(st.viewCount),viewers:ls?num(ls.concurrentViewers):null,live:!!(ls&&!ls.actualEndTime&&(ls.actualStartTime||YT.last&&YT.last.live&&YT.vid===YT.last.id)),id:it.id||fixed,end:ls&&ls.actualEndTime?Date.parse(ls.actualEndTime)||0:0,start:ls&&ls.actualStartTime?Date.parse(ls.actualStartTime)||0:YT.last&&YT.last.id===it.id?YT.last.start:0,at:Date.now()};
      // いちばん多かった同時視聴者（読み取れた中で）。開き直しても続きから数えるよう、動画ごとに覚える
      {const lv=ytLevels(),m=lv[YT.vid]||(lv[YT.vid]={});if(YT.last.viewers!=null&&YT.last.viewers>(m.peak||0)){m.peak=YT.last.viewers;ytLevelsSet(lv)}YT.last.peak=m.peak||null}
      YT.err='';YT.n++;
      ytMilestones()
    }catch(e){if(gen===YT.gen)YT.err=String(e&&e.message||e)}
    finally{YT.busy=false;renderYt();if(YT.again){YT.again=false;if(YT.on)ytPoll()}}
  }
  function ytStart(){
    const c=ytConn();
    if(!c.key||(!ytVid(c.url)&&!c.ch)){YT.err=!c.key?'API キーを入れてください':'チャンネル（@ハンドル）か、配信の URL を入れてください';renderYt();return}
    ytStop(true);YT.gen++;YT.on=true;YT.last=null;YT.vid='';YT.auto=false;YT.wait=false;YT.lastSearch=0;YT.ended=0;YT.old=false;ytPoll();
    YT.timer=ytTicker(()=>{if(!(YT.wait||YT.ended)||Date.now()-YT.asked>=Math.max(30,c.every)*1000-500)ytPoll()},c.every*1000);renderYt()
  }
  // ページが後ろに隠れていると、ふつうのタイマーは1分に1回まで間引かれることがあるので、別の働き手（Worker）に数えさせる。
  // 配信が始まるのを待っているあいだ（1回で2、ときどき100を使う）は、短い間隔を選んでいても30秒ごと
  function ytTicker(fn,ms){
    try{
      const u=URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),'+Number(ms)+')'],{type:'text/javascript'})),w=new Worker(u);
      URL.revokeObjectURL(u);w.onmessage=fn;return {stop:()=>w.terminate()}
    }catch(_){const t=setInterval(fn,ms);return {stop:()=>clearInterval(t)}}
  }
  // パソコンが眠りから覚めた・回線が戻った・画面に戻ったとき：待たずに読み直す。固まったままの読み取りは打ち切る
  function ytWake(){
    if(!YT.on)return;
    const age=Date.now()-YT.asked;
    if(YT.busy&&age>30000){try{YT.ctl&&YT.ctl.abort()}catch(_){}YT.busy=false}
    if(!YT.busy&&age>Math.max(5,ytConn().every)*1000)ytPoll()
  }
  addEventListener('online',ytWake);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')ytWake()});
  function ytStop(quiet){if(YT.timer)YT.timer.stop();YT.timer=0;YT.on=false;YT.gen++;YT.again=false;if(!quiet)renderYt()}
  function ytMilestones(){
    const c=liveCfg().celeb,L=YT.last,lv=ytLevels(),mine=lv[YT.vid]||(lv[YT.vid]={});
    let best=null;
    for(const [kind,step,label] of [['likes',c.likes,c.lLikes],['views',c.views,c.lViews],['viewers',c.viewers,c.lViewers]]){
      const n=L[kind];if(!step||n==null||!Number.isFinite(n))continue;
      const lvl=Math.floor(n/step);
      if(mine[kind]==null){mine[kind]=lvl;continue}
      if(lvl>mine[kind]){
        // 数の出し方：増えた数（+100。前に出した区切りからの差）か、その区切りの数（1,200）
        const num=c.num==='total'?(lvl*step).toLocaleString('ja-JP'):'+'+((lvl-mine[kind])*step).toLocaleString('ja-JP');
        mine[kind]=lvl;
        if(lvl>0&&(!best||kind==='likes'))best={kind,label,num}
      }
    }
    ytLevelsSet(lv);
    if(best&&c.auto){YT.pend=best;livePendCheck()}
  }
  function livePendCheck(){
    if(!YT.pend)return;
    const now=Date.now();
    if(YT.lastAuto&&now<YT.lastAuto+liveCfg().celeb.cool*1000)return;
    celebrate(YT.pend);YT.pend=null;YT.lastAuto=now
  }
  setInterval(livePendCheck,1000);
  // 動画は読めているのに高評価の数だけ届かないとき（YouTube 側で、高評価の数を表示しない設定になっていると、数そのものが返ってこない）
  const ytNoLikes=()=>!!(YT.on&&YT.last&&YT.last.likes==null);
  function ytNumText(){
    const L=YT.last;if(!L)return '';
    const f=n=>n==null?'—':n.toLocaleString('ja-JP');
return '高評価 '+f(L.likes)+'　同時視聴者 '+(L.live?f(L.viewers):'—')+(L.peak?'（最大 '+f(L.peak)+'）':'')+'　視聴回数 '+f(L.views)
  }
  function renderYt(){
    const info=E('ytInfo');
    const tm=d=>new Date(d).toLocaleTimeString('ja-JP',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
    const t=YT.err?YT.err:YT.on?(YT.wait?'チャンネルで、いまライブ配信中の動画を待っています（'+tm(Date.now())+'に確かめました。配信が始まると自動で読み取ります）':
      YT.last?ytNumText()+'（'+tm(YT.last.at)+'に読み取り'+(YT.last.live?'':YT.last.end?'・この配信は終わりました':'・ライブ配信中ではありません')+(YT.old?'・入れてある URL の配信は終わっているので、チャンネルの配信を読んでいます':YT.found?'・自動で見つけた配信':'')+'）':'読み取っています…'):'';
    if(E('ytLikesNote'))E('ytLikesNote').hidden=!ytNoLikes();
    if(E('ytStripNote'))E('ytStripNote').hidden=!ytNoLikes();
    if(info)info.textContent=t||(ytConn().key?'API キーは入っています。「読み取りを始める」で始まります。':'');
    renderYtStrip();
  }

  // 0.14.0：映像のすぐ下の「YouTube」の帯。始める・止めると、いまの数字をここだけで見られる
  function renderYtStrip(){
    const box=E('ytStrip');if(!box)return;
    const c=ytConn(),set=!!(c.key&&(c.ch||ytVid(c.url))),L=YT.last,f=n=>n==null?'—':n.toLocaleString('ja-JP'),age=L?Math.round((Date.now()-L.at)/1000):0,late=YT.on&&L&&L.live&&age>Math.max(60,c.every*4);
    box.dataset.st=!set?'none':!YT.on?'off':YT.err||late?'bad':YT.ended?'end':YT.wait||!L?'wait':'on';
    const t=E('ytStripState'),w=(el,v)=>{if(el.textContent!==v)el.textContent=v};
    w(t,!set?'まだ設定していません':!YT.on?'止まっています':YT.err?YT.err:YT.ended?'配信が終わりました（最後の数字）':YT.wait?'配信が始まるのを待っています':!L?'読み取っています…':late?'新しい数字が届いていません（'+age+'秒前）':!L.live?'ライブ配信中ではない動画です':'読み取り中（'+(age<2?'いま':age+'秒前')+'）');
    w(E('ytStripLikes'),L?f(L.likes):'—');w(E('ytStripNow'),L&&L.live?f(L.viewers):'—');w(E('ytStripPeak'),L&&L.peak?'最大 '+f(L.peak):'');w(E('ytStripViews'),L?f(L.views):'—');
    const st=liveStart();w(E('ytStripTime'),st?liveDur(liveNow()-st):'—');
    const b=E('ytStripGo');w(b,!set?'設定する':YT.on?'■ 止める':'▶ 読み取りを始める');b.classList.toggle('accent',!YT.on)
  }
  // 配信時間：YouTube の配信開始（ライブ中）→ 手で数え始めた時刻
  function liveStart(){const L=YT.last;if(L&&L.start&&(L.live||L.end))return L.start;const t=liveCfg().timer.start||0;return Date.now()-t<46800000?t:0}
  // 終わった配信は、終わった時刻で止める
  const liveNow=()=>{const L=YT.last;return L&&L.end?L.end:Date.now()};
  function liveDur(ms){const t=Math.max(0,Math.floor(ms/1000)),h=Math.floor(t/3600),m=Math.floor(t/60)%60,s=t%60;return (h?h+':'+String(m).padStart(2,'0'):String(m))+':'+String(s).padStart(2,'0')}
  function drawStats(){
    const s=liveCfg().stats,L=YT.last;
    if(!s.on||!liveOnAir())return;
    const f=n=>n==null?'—':n.toLocaleString('ja-JP'),parts=[];
    if(L){
      // 数が届かないもの（高評価を非公開にしている配信など）は、「—」を出し続けずに省く
      if(s.likes&&L.likes!=null)parts.push(['高評価',f(L.likes)]);
      if(s.viewers&&L.live)parts.push(['同時視聴',f(L.viewers)]);
      if(s.views)parts.push(['視聴回数',f(L.views)]);
    }
    if(s.time){const st=liveStart();if(st)parts.push(['配信時間',liveDur(liveNow()-st)])}
    if(!parts.length)return;
    const P=livePal(),k=Math.min(W,H)/720*s.size/100,fs=20*k,fl=14*k,pad=16*k,gapX=18*k;
    g.save();g.textBaseline='middle';
    const ws=parts.map(([a,b])=>{g.font=sceneFontCss(fl,a);const wa=g.measureText(a).width;g.font=sceneFontCss(fs,b);return Math.max(wa,g.measureText(b).width)});
    const w=ws.reduce((a,b)=>a+b,0)+gapX*(parts.length-1)+pad*2+14*k,h=fs*1.25+fl*1.3+pad*1.3+14*k,m=24*k,pos=s.pos;
    const x=pos.endsWith('l')?m:W-m-w,top=pos.startsWith('t');
    let y=top?m+liveBand('top')+liveOcc[pos]:H-m-h-liveBand('bottom')-liveOcc[pos];
    // 反対側の隅のお品書きが幅いっぱいに近いとき（縦の画面など）は、重ならないよう、その下（上）へずらす
    for(const r of liveRects)if(x<r.x+r.w&&x+w>r.x&&y<r.y+r.h&&y+h>r.y)y=top?r.y+r.h+10*k:r.y-h-10*k;
    const b=liveBox(x,y,w,h,k,P,false);
    let xx=b.ix+pad;
    parts.forEach(([a,v],i)=>{
      const cw=ws[i];g.textAlign='center';
      g.font=sceneFontCss(fl,a);g.fillStyle=P.sub;g.fillText(a,xx+cw/2,b.iy+pad*.55+fl*.65);
      g.font=sceneFontCss(fs,v);g.fillStyle=P.text;g.fillText(v,xx+cw/2,b.iy+pad*.55+fl*1.3+fs*.62);
      if(i<parts.length-1){g.fillStyle=P.badgeL;g.fillRect(xx+cw+gapX/2-k*.75,b.iy+pad*.5,1.5*k,b.ih-pad)}
      xx+=cw+gapX
    });
    liveOcc[pos]+=h+10*k;liveRects.push({x,y,w,h});
    g.restore()
  }

  // ---- 大感謝の演出（いちどに1つ。手で押したものは次に出す）
  const CEL={q:[],cur:null},CIMG=new Map();
  // 画像は IndexedDB の 'celebimg:<id>'。読み込んだ絵を CIMG に置く
  function celebImg(id){
    let o=CIMG.get(id);
    if(!o){o={img:null};CIMG.set(id,o);getAsset('celebimg:'+id).then(b=>{if(!b)return;const im=new Image();im.onload=()=>{o.img=im};im.src=URL.createObjectURL(b)}).catch(()=>{})}
    return o.img
  }
  function celebImgsFor(kind){const C=liveCfg().celeb;return C.imgs.filter(x=>x.kinds[kind==='free'?'free':kind]!==false)}
  // 札は3段：見出し（視聴回数）・数（+100）・大きな文字（大感謝！）。数がないときは2段
  function celebrate(o){
    o=o||{};
    CEL.q.push({label:String(o.label||'').slice(0,30),num:String(o.num||'').slice(0,20),kind:o.kind||'free',text:[o.label,o.num].filter(Boolean).join(' ')});
    if(CEL.q.length>5)CEL.q.splice(0,CEL.q.length-5)
  }
  // 札の真ん中の位置。cw・ch は札の幅と高さ
  function celebAt(c,w,h){
    const C=liveCfg().celeb,m=14*Math.min(W,H)/720,lo=m+h/2+liveBand('top'),hi=H-m-h/2-liveBand('bottom'),
      fit=p=>({x:Math.max(m+w/2,Math.min(W-m-w/2,p.x)),y:Math.max(lo,Math.min(Math.max(lo,hi),p.y))});
    if(C.place==='manual'){const a=C.at[state.aspect]||C.at.landscape;return fit({x:W*a.x/100,y:H*a.y/100})}
    // おまかせ：出し始めに一度だけ決める（出ている途中で動かない）。顔・お品書き・数字に、いちばん掛からない所を選ぶ
    if(c.spot&&c.spot.k===W+'x'+H)return c.spot.p;
    const q=avHead,boxes=[...liveRects.map(r=>({...r,v:6}))];
    if(q){
      // 頭のあたり。立ち絵は上半身だけの絵や頭身の低い絵もあるので広めに、3D は全身の比率なので狭めに見る
      const d3=OTONOHA_TARGET==='3d',fw=d3?q.h*.2:Math.min(q.w*.7,q.h*.42),fh=q.h*(d3?.2:.36);
      boxes.push({x:q.x-fw/2,y:q.y,w:fw,h:fh,v:10},{x:q.x-Math.min(q.w,q.h*.6)/2,y:q.y,w:Math.min(q.w,q.h*.6),h:q.h,v:1})
    }else boxes.push({x:W*.35,y:H*.1,w:W*.3,h:H*.4,v:3});
    const hit=(p,r)=>Math.max(0,Math.min(p.x+w/2,r.x+r.w)-Math.max(p.x-w/2,r.x))*Math.max(0,Math.min(p.y+h/2,r.y+r.h)-Math.max(p.y-h/2,r.y))/(w*h);
    let best=null,n=0;
    for(const y of [H*.45,H*.62,H,0])for(const x of [W,0,W/2]){
      const p=fit({x,y}),s=boxes.reduce((a,r)=>a+hit(p,r)*r.v,0)+(n++)*.004;
      if(!best||s<best.s-1e-9)best={s,p}
    }
    c.spot={k:W+'x'+H,p:best.p};return best.p
  }
  function drawCeleb(now){
    // 出さない画面では、待っているものもためない（向きを戻したときに、まとめて出ないように）
    if(!liveOnAir()){CEL.q.length=0;CEL.cur=null;return}
    if(!CEL.cur&&CEL.q.length){
      const c=CEL.q.shift(),P=livePal(),cols=[P.acc,P.deco,P.frame,P.badgeL];
      c.at=now;c.bits=Array.from({length:70},(_,i)=>({x:Math.random(),d:Math.random()*.25,v:.35+Math.random()*.45,sw:(Math.random()-.5)*.08,ph:Math.random()*6.3,r:Math.random()*6.3,vr:(Math.random()-.5)*8,c:cols[i%cols.length],s:.6+Math.random()*.8}));
      // 出す画像（決めた数だけ、登録した画像を順に）と、それぞれの置き場所・揺れの始まり
      const C0=liveCfg().celeb,list=celebImgsFor(c.kind);
      c.imgs=list.length?Array.from({length:C0.imgCount},(_,i)=>({it:list[i%list.length],ph:Math.random()*6.3,rx:Math.random(),ry:Math.random(),tilt:(Math.random()-.5)*.5,d:i*.07})):[];
      CEL.cur=c
    }
    const c=CEL.cur;if(!c)return;
    const C=liveCfg().celeb,dur=C.sec*1000,t=(now-c.at)/dur;
    if(t>=1){CEL.cur=null;return}
    const P=livePal(),k=Math.min(W,H)/720*C.size/100,tt=(now-c.at)/1000;
    g.save();
    // 紙吹雪（上から降る）
    for(const b of c.bits){
      const life=tt-b.d*C.sec;if(life<0)continue;
      const y=-20*k+life*b.v*H*.6,x=(b.x+Math.sin(b.ph+life*2.2)*b.sw)*W;
      if(y>H+20*k)continue;
      g.save();g.translate(x,y);g.rotate(b.r+life*b.vr);g.fillStyle=b.c;g.fillRect(-6*k*b.s,-3.5*k*b.s,12*k*b.s,7*k*b.s);g.restore()
    }
    // 札：見出し → 数（ぽんと大きく）→ 大きな文字（少し遅れて下から）。終わりに薄くなる
    const ease=u=>{u=Math.max(0,Math.min(1,u));return 1+2.2*Math.pow(u-1,3)+1.2*Math.pow(u-1,2)},
      alpha=t>.85?Math.max(0,(1-t)/.15):1,sec=tt;
    if(c.imgs&&c.imgs.length)drawCelebImgs(c,tt,C,k,alpha);
    const big=C.big.trim(),fsL=32*k,fsN=104*k,fsB=62*k;
    const rows=[];
    if(c.label)rows.push({t:c.label,fs:fsL,h:fsL*1.5,col:P.sub,at:0});
    if(c.num)rows.push({t:c.num,fs:fsN,h:fsN*1.08,col:liveLum(P.acc)>.8?P.text:liveMix(P.acc,P.text,.35),at:.12,pop:true});
    if(big)rows.push({t:big,fs:fsB,h:fsB*1.35,col:P.text,at:c.num?.35:.15,rise:true});
    if(!rows.length){g.restore();return}
    g.textAlign='center';g.textBaseline='middle';
    let wmax=0;for(const r of rows){g.font=sceneFontCss(r.fs,r.t);wmax=Math.max(wmax,g.measureText(r.t).width)}
    const w=Math.min(W*.9,wmax+110*k),h=rows.reduce((a,r)=>a+r.h,0)+56*k,{x:cx,y:cy}=celebAt(c,w,h);c.box={x:cx-w/2,y:cy-h/2,w,h};
    g.globalAlpha=alpha;g.translate(cx,cy);
    const s0=ease(sec/.22);g.scale(.7+.3*s0,.7+.3*s0);
    const b=liveBox(-w/2,-h/2,w,h,k,P);
    let y=b.iy+21*k;
    for(const r of rows){
      const u=(sec-r.at)/.3;if(u<=0){y+=r.h;continue}
      g.save();
      g.globalAlpha=alpha*Math.min(1,u*1.6);
      g.translate(0,y+r.h/2+(r.rise?(1-ease(u))*24*k:0));
      if(r.pop){const ps=.4+.6*ease(u);g.scale(ps,ps)}
      g.font=sceneFontCss(r.fs,r.t);
      if(r.fs>=fsB){g.lineWidth=Math.max(4,r.fs*.11);g.lineJoin='round';g.strokeStyle=P.in0;g.strokeText(r.t,0,0,w-50*k)}
      g.fillStyle=r.col;g.fillText(r.t,0,0,w-50*k);
      g.restore();
      y+=r.h
    }
    g.restore()
  }

  // 画像：swing＝画面の下から差し上げて、左右に振る（下の端を軸に回すだけ）。pop＝札のまわりにスタンプのようにぽんと押す
  function drawCelebImgs(c,tt,C,k,alpha){
    const n=c.imgs.length,hBase=Math.min(W,H)*.34*C.imgSize/100;
    for(let i=0;i<n;i++){
      const o=c.imgs[i],img=celebImg(o.it.id);if(!img||!img.naturalWidth)continue;
      const h=hBase*(C.imgMotion==='pop'?.75:1),w=h*img.naturalWidth/img.naturalHeight,life=tt-o.d;
      if(life<=0)continue;
      g.save();g.globalAlpha=alpha;g.imageSmoothingEnabled=!o.it.pixel;
      if(C.imgMotion==='pop'){
        // 札の左右・上下に散らす（真ん中は札なので避ける）
        const side=i%2?1:-1,x=c.box&&Math.abs(c.box.x+c.box.w/2-W/2)>W*.1?W*(.1+o.rx*.8):W/2+side*(W*.2+o.rx*W*.25),y=H*.15+o.ry*H*.6,u=Math.min(1,life/.25),
          sc=u<1?.3+.7*(1+2.2*Math.pow(u-1,3)+1.2*Math.pow(u-1,2)):1;
        g.translate(x,y);g.rotate(o.tilt);g.scale(sc,sc);g.drawImage(img,-w/2,-h/2,w,h)
      }else{
        // 画面の下にならべ、下から差し上げる（持ち手の下のほうは画面の外）。軸は絵の下の端の真ん中
        // 0.13.6：下に流れるテロップがあるときは、その上の端から差し上げ、テロップには重ねない
        const hb=H-liveBand('bottom'),x=W*(n===1?.5:.08+.84*i/(n-1)),rise=Math.min(1,life/.45),e=1-Math.pow(1-rise,3),
          y=hb+h-(h*.78)*e,a=Math.sin(life*Math.PI*2*1.1+o.ph*.3+i*.6)*.32;
        if(hb<H){g.beginPath();g.rect(0,0,W,hb);g.clip()}
        g.translate(x,y);g.rotate(a);g.drawImage(img,-w/2,-h,w,h)
      }
      g.restore()
    }
  }

  // ---- 毎フレーム（drawSetlist の後）
  function drawLive(now){
    drawTicker(now);
    drawStats();
    drawCeleb(now);
    liveOcc.tl=liveOcc.tr=liveOcc.bl=liveOcc.br=0;liveSeen=liveRects.splice(0)
  }

  // ---- 設定の画面
  function renderLive(){
    if(!E('tickerOn'))return;
    const L=liveCfg(),t=L.ticker,s=L.stats,c=L.celeb,yc=ytConn();
    const put=(id,v)=>{const i=E(id);if(i&&document.activeElement!==i)i.value=v},chk=(id,v)=>{const i=E(id);if(i)i.checked=v},out=(id,v)=>{const o=E(id);if(o)o.textContent=v};
    chk('tickerOn',t.on);put('tickerText',t.text);put('tickerPos',t.pos);put('tickerSpeed',t.speed);out('tickerSpeedVal',t.speed+'');put('tickerSize',t.size);out('tickerSizeVal',t.size+'%');
    const q=E('tickerQuick');q.setAttribute('aria-pressed',String(t.on));q.textContent='流れるテロップ：'+(t.on?'オン':'オフ');q.classList.toggle('on',t.on);
    put('liveColor',L.look.color);E('liveColors').hidden=L.look.color!=='custom';L.look.colors.forEach((v,i)=>put('liveC'+i,v));
    chk('statsOn',s.on);chk('statsLikes',s.likes);chk('statsViewers',s.viewers);chk('statsViews',s.views);chk('statsTime',s.time);
    {const tq=E('timerQuick'),on=!!L.timer.start;tq.setAttribute('aria-pressed',String(on));tq.textContent=on?'⏱ 配信時間：止める（'+liveDur(Date.now()-L.timer.start)+'）':'⏱ 配信時間：数え始める'}
    put('celebImgMotion',c.imgMotion);put('celebImgCount',c.imgCount);out('celebImgCountVal',c.imgCount+'');put('celebImgSize',c.imgSize);out('celebImgSizeVal',c.imgSize+'%');
    renderCelebImgs();put('statsPos',s.pos);put('statsSize',s.size);out('statsSizeVal',s.size+'%');
    chk('celebAuto',c.auto);put('celebStepLikes',c.likes);put('celebStepViews',c.views);put('celebStepViewers',c.viewers);
    put('celebCool',c.cool);out('celebCoolVal',c.cool+'秒');put('celebSec',c.sec);out('celebSecVal',c.sec+'秒');put('celebSize',c.size);out('celebSizeVal',c.size+'%');
    {const a=c.at[state.aspect==='portrait'?'portrait':'landscape'];
      put('celebPlace',c.place);E('celebPos').hidden=c.place!=='manual';put('celebX',a.x);out('celebXVal',a.x+'%');put('celebY',a.y);out('celebYVal',a.y+'%')}
    put('celebBig',c.big);put('celebFreeText',c.free);put('celebLLikes',c.lLikes);put('celebLViews',c.lViews);put('celebLViewers',c.lViewers);put('celebNum',c.num);
    put('ytKey',yc.key);put('ytUrl',yc.url);put('ytCh',yc.ch);if(E('ytAuto'))E('ytAuto').checked=yc.autoAt.includes(YT_PAGE);put('ytEvery',String(yc.every));
    for(const id of ['liveOffNote','liveOffNote2'])if(E(id))E(id).hidden=liveOnAir();
    renderYt()
  }
  function renderCelebImgs(){
    const list=E('celebImgList');if(!list)return;
    const C=liveCfg().celeb,KN=[['likes','高評価'],['views','視聴回数'],['viewers','同時視聴者'],['free','手で出す']];
    for(const m of C.imgs)celebImg(m.id);
    list.replaceChildren(...C.imgs.map((m,i)=>{
      const li=document.createElement('li');li.className='vrm-item';
      const th=document.createElement('img');th.className='celeb-thumb';th.alt='';getAsset('celebimg:'+m.id).then(b=>{if(b)th.src=URL.createObjectURL(b)}).catch(()=>{});
      const nm=document.createElement('input');nm.type='text';nm.maxLength=30;nm.value=m.name;nm.setAttribute('aria-label','画像の名前');nm.oninput=()=>{m.name=nm.value.slice(0,30);save()};
      const row=document.createElement('div');row.className='studio-row';row.append(th,nm);
      for(const [k,lab] of KN){const l=document.createElement('label');const cb=document.createElement('input');cb.type='checkbox';cb.checked=m.kinds[k];cb.onchange=()=>{m.kinds[k]=cb.checked;save()};l.append(cb,' '+lab);row.append(l)}
      const px=document.createElement('label');const pc=document.createElement('input');pc.type='checkbox';pc.checked=m.pixel;pc.onchange=()=>{m.pixel=pc.checked;save()};px.append(pc,' ドット絵（くっきり）');
      const del=document.createElement('button');del.type='button';del.textContent='削除';
      del.onclick=ev=>armed(ev.currentTarget,'もう一度押すと削除',async()=>{C.imgs=C.imgs.filter(x=>x!==m);CIMG.delete(m.id);try{await deleteAsset('celebimg:'+m.id)}catch(_){}save();renderCelebImgs()});
      row.append(px,del);li.append(row);return li
    }))
  }
  if(E('tickerOn')){
    const L=()=>liveCfg();
    E('tickerOn').onchange=e=>{L().ticker.on=e.target.checked;save();renderLive()};
    E('tickerQuick').onclick=()=>{L().ticker.on=!L().ticker.on;save();renderLive()};
    E('tickerText').oninput=e=>{L().ticker.text=e.target.value.slice(0,1000);save()};
    E('tickerPos').onchange=e=>{L().ticker.pos=e.target.value==='top'?'top':'bottom';save()};
    for(const [id,k,o,u] of [['tickerSpeed','speed','tickerSpeedVal',''],['tickerSize','size','tickerSizeVal','%']])E(id).oninput=e=>{L().ticker[k]=Number(e.target.value);E(o).textContent=e.target.value+u;save()};
    E('liveColor').onchange=e=>{L().look.color=e.target.value;save();renderLive()};
    for(let i=0;i<5;i++)E('liveC'+i).oninput=e=>{L().look.colors[i]=e.target.value;save()};
    for(const [id,k] of [['statsOn','on'],['statsLikes','likes'],['statsViewers','viewers'],['statsViews','views']])E(id).onchange=e=>{L().stats[k]=e.target.checked;save()};
    E('statsTime').onchange=e=>{L().stats.time=e.target.checked;save()};
    E('timerQuick').onclick=()=>{L().timer.start=L().timer.start?0:Date.now();saveNow();renderLive()};
    setInterval(()=>{if(L().timer.start&&Date.now()-L().timer.start>46800000){L().timer.start=0;save();renderLive()}if(L().timer.start&&document.visibilityState==='visible'){const tq=E('timerQuick');if(tq)tq.textContent='⏱ 配信時間：止める（'+liveDur(Date.now()-L().timer.start)+'）'}},1000);
    E('celebImgMotion').onchange=e=>{L().celeb.imgMotion=e.target.value==='pop'?'pop':'swing';save()};
    E('celebImgCount').oninput=e=>{L().celeb.imgCount=Number(e.target.value);E('celebImgCountVal').textContent=e.target.value;save()};
    E('celebImgSize').oninput=e=>{L().celeb.imgSize=Number(e.target.value);E('celebImgSizeVal').textContent=e.target.value+'%';save()};
    E('celebImgFile').onchange=async e=>{
      const files=[...e.target.files];e.target.value='';let n=0;
      for(const f of files){
        if(!/^image\//.test(f.type)){toast('「'+f.name+'」は画像ではありません',4000);continue}
        if(L().celeb.imgs.length>=12){toast('大感謝の画像は12枚までです',4000);break}
        const id=Math.random().toString(36).slice(2,10);
        try{await putAsset('celebimg:'+id,new Blob([await f.arrayBuffer()],{type:f.type}))}catch(_){toast('「'+f.name+'」を保存できませんでした',4000);continue}
        L().celeb.imgs.push({id,name:f.name.replace(/\.[^.]+$/,'').slice(0,30)||'画像',pixel:false,kinds:{likes:true,views:true,viewers:true,free:true}});n++
      }
      if(n)toast('大感謝の画像を'+n+'枚足しました',2500);
      save();renderCelebImgs()
    };
    E('statsPos').onchange=e=>{L().stats.pos=e.target.value;save()};
    E('statsSize').oninput=e=>{L().stats.size=Number(e.target.value);E('statsSizeVal').textContent=e.target.value+'%';save()};
    E('celebAuto').onchange=e=>{L().celeb.auto=e.target.checked;save()};
    for(const [id,k,max] of [['celebStepLikes','likes',100000],['celebStepViews','views',1000000],['celebStepViewers','viewers',100000]])E(id).onchange=e=>{L().celeb[k]=Math.max(0,Math.min(max,Math.round(Number(e.target.value)||0)));e.target.value=L().celeb[k];save()};
    for(const [id,k,o] of [['celebCool','cool','celebCoolVal'],['celebSec','sec','celebSecVal']])E(id).oninput=e=>{L().celeb[k]=Number(e.target.value);E(o).textContent=e.target.value+'秒';save()};
    E('celebSize').oninput=e=>{L().celeb.size=Number(e.target.value);E('celebSizeVal').textContent=e.target.value+'%';save()};
    // 位置を動かしているあいだは、見本の札を出しておく（動かすと、そのままついてくる）
    const posShow=()=>{if(!liveOnAir()){toast('3:4 のあいだは、大感謝を出しません。横か縦 9:16 にすると見本が出ます',5000);return}
      if(CEL.cur&&CEL.cur.kind==='sample'&&performance.now()-CEL.cur.at<L().celeb.sec*600)return;
      if(CEL.cur&&CEL.cur.kind==='sample')CEL.cur.at=performance.now()-400;else if(!CEL.cur)celebrate({label:'位置の見本',num:'+10',kind:'sample'})};
    E('celebPlace').onchange=e=>{L().celeb.place=e.target.value==='manual'?'manual':'auto';save();renderLive();posShow()};
    for(const [id,k] of [['celebX','x'],['celebY','y']])E(id).oninput=e=>{L().celeb.at[state.aspect==='portrait'?'portrait':'landscape'][k]=Number(e.target.value);E(id+'Val').textContent=e.target.value+'%';save();posShow()};
    for(const [id,k,n] of [['celebBig','big',30],['celebFreeText','free',30],['celebLLikes','lLikes',30],['celebLViews','lViews',30],['celebLViewers','lViewers',30]])E(id).oninput=e=>{L().celeb[k]=e.target.value.slice(0,n);save()};
    E('celebNum').onchange=e=>{L().celeb.num=e.target.value==='total'?'total':'plus';save()};
    // 手で出す：見出しと「大感謝！」（数は、本番の欄に入れたときだけ）
    const manual=kind=>{
      if(!liveOnAir()){toast('3:4（SNS 用の動画の比率）のあいだは、大感謝を出しません',4000);return}
      const c=L().celeb,num=(E(kind==='likes'?'celebNumLikes':kind==='views'?'celebNumViews':'celebNumFree').value||'').trim().slice(0,20);
      celebrate({label:kind==='likes'?c.lLikes:kind==='views'?c.lViews:c.free,num,kind})
    };
    E('celebLikes').onclick=()=>manual('likes');
    E('celebViews').onclick=()=>manual('views');
    E('celebFree').onclick=()=>manual('free');
    // YouTube のつなぎ先
    const conn=()=>{const o=ytConn(),at=o.autoAt.filter(x=>x!==YT_PAGE);if(E('ytAuto').checked)at.push(YT_PAGE);
      return Object.assign(o,{key:E('ytKey').value.trim(),url:E('ytUrl').value.trim(),ch:E('ytCh').value.trim(),autoAt:at,every:Number(E('ytEvery').value)||10,ev:2})};
    E('ytKey').onchange=E('ytUrl').onchange=E('ytCh').onchange=E('ytEvery').onchange=()=>{ytConnSet(conn());if(YT.on)ytStart();else renderYt()};
    E('ytAuto').onchange=()=>ytConnSet(conn());
    E('ytUrlClear').onclick=()=>{E('ytUrl').value='';ytConnSet(conn());if(YT.on)ytStart();else renderYt()};
    E('ytStart').onclick=()=>{ytConnSet(conn());ytStart()};
    {const set=()=>deckShow('songs',E('ytBox')),c0=()=>{const c=ytConn();return c.key&&(c.ch||ytVid(c.url))};
      E('ytStripGo').onclick=()=>{if(!c0()){set();setTimeout(()=>E(ytConn().key?'ytCh':'ytKey').focus({preventScroll:true}),300)}else if(YT.on){ytStop();YT.err='';renderYt()}else ytStart()};
      E('ytStripSet').onclick=set;
      setInterval(()=>{if(document.visibilityState==='visible'&&!E('ytStrip').closest('[hidden]'))renderYtStrip()},1000)}
    E('ytStop').onclick=()=>{ytStop();YT.err='';renderYt()};
    E('ytForget').onclick=e=>armed(e.currentTarget,'もう一度押すと消す',()=>{ytStop();try{localStorage.removeItem(YT_LS)}catch(_){}YT.err='';YT.last=null;E('ytKey').value='';E('ytUrl').value='';E('ytCh').value='';E('ytAuto').checked=false;renderYt()});
    window.addEventListener('pagehide',()=>ytStop(true));
    renderLive();
    // 開いたら自動で読み取り（このページでチェックしたときだけ）
    {const c=ytConn();if(c.autoAt.includes(YT_PAGE)&&c.key&&(c.ch||ytVid(c.url)))setTimeout(()=>{if(!YT.on)ytStart()},1500)}
  }
  // 試験・確かめ用（見るだけ）
  window.__otonohaLive={wake:()=>ytWake(),yt:()=>({ended:YT.ended,old:YT.old,busy:YT.busy,on:YT.on,last:YT.last,err:YT.err,pend:YT.pend,n:YT.n,vid:YT.vid,wait:YT.wait,found:YT.found}),cel:()=>({cur:CEL.cur&&CEL.cur.text,q:CEL.q.map(x=>x.text),label:CEL.cur&&CEL.cur.label,num:CEL.cur&&CEL.cur.num,imgs:CEL.cur&&CEL.cur.imgs?CEL.cur.imgs.length:0,loaded:CEL.cur&&CEL.cur.imgs?CEL.cur.imgs.filter(o=>celebImg(o.it.id)).length:0}),
    box:()=>CEL.cur&&CEL.cur.box?{...CEL.cur.box}:null,onAir:()=>liveOnAir(),rects:()=>liveSeen.map(r=>({...r})),
    ticker:()=>liveTickerH(),occ:()=>({...liveOcc})};
