/* 設定の点検（sanitize）：読み込んだ設定・ファイルの値を、使える範囲と形にそろえる */

  function sanitize(v){
    v=v&&typeof v==='object'&&!Array.isArray(v)?v:{};
    const out={...defaults};
    for(const k of ['threshold','hold','scale','x','y','count','speed','fxSize','fxOpacity']){
      const ranges={threshold:[-65,-5],hold:[40,600],scale:[10,500],x:[-300,300],y:[-200,500],count:[5,100],speed:[10,150],fxSize:[35,200],fxOpacity:[10,100]};
      const n=Number(v[k]);
      if(Number.isFinite(n))out[k]=Math.max(ranges[k][0],Math.min(ranges[k][1],n))
    }
    for(const k of ['blink','bounce','show'])if(typeof v[k]==='boolean')out[k]=v[k];
    for(const k of ['title','cue','prompt','script'])if(typeof v[k]==='string')out[k]=v[k].slice(0,150000);
    if(['none','spring','summer','autumn','winter','feather'].includes(v.effect)||/^p:[a-z0-9]{1,24}$/.test(v.effect))out.effect=v.effect;
    if(['cafe','transparent','green','blue','black','image'].includes(v.bg))out.bg=v.bg;
    if(Array.isArray(v.songs))out.songs=v.songs.slice(0,300).filter(x=>x&&typeof x.title==='string').map(x=>({title:x.title.slice(0,200),artist:String(x.artist||'').slice(0,200)}));
    // セトリを、シートを通してほかの端末とそろえるための控え（19t-set-sync.js）。セトリと必ず同じ保存の中に置く
    if(v.setSync&&typeof v.setSync==='object'&&Array.isArray(v.setSync.base))out.setSync={to:String(v.setSync.to||'').slice(0,40),base:v.setSync.base.slice(0,300).filter(x=>Array.isArray(x)&&typeof x[0]==='string'&&x[0]).map(x=>[x[0].slice(0,200),String(x[1]||'').slice(0,200)])};else out.setSync=null;
    {const S=(x,n)=>String(x??'').slice(0,n),iso=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\dT/.test(x)?x.slice(0,30):'';
     if(Array.isArray(v.repertoire))out.repertoire=v.repertoire.filter(x=>x&&typeof x.title==='string'&&x.title).slice(0,3000).map(x=>({id:S(x.id,16)||Math.random().toString(36).slice(2,10),title:S(x.title,200),artist:S(x.artist,200),memo:S(x.memo,200),count:Math.max(0,Math.floor(Number(x.count)||0)),last:iso(x.last),...(()=>{const o={};
       const http=u=>{const t=S(u,500);return /^https?:\/\//i.test(t)?t:''};
       if(Array.isArray(x.srcs))o.srcs=x.srcs.filter(y=>y&&typeof y==='object').slice(0,8).map(y=>({u:http(y.u),n:S(y.n,200),by:S(y.by,120),k:S(y.k,20),kind:S(y.kind,30),f:http(y.f),...(y.sh===1?{sh:1}:{}),...(y.kk?{kk:S(y.kk,20)}:{}),...(y.ly?{ly:S(y.ly,10)}:{}),...(()=>{const p={};if(y.pv&&typeof y.pv==='object')for(const k of ['yt','mon','oth'])if(y.pv[k])p[k]=S(y.pv[k],10);return Object.keys(p).length?{pv:p}:{}})()})).filter(y=>y.u||y.n);
       if(x.useSrc)o.useSrc=S(x.useSrc,500);if(x.sk)o.sk=S(x.sk,420);if(x.w)o.w=S(x.w,200);if(x.tag)o.tag=S(x.tag,200);if(x.org)o.org=S(x.org,40);if(x.lu){const u=http(x.lu);if(u)o.lu=u}return o})()}));
     if(Array.isArray(v.singLog))out.singLog=v.singLog.filter(x=>x&&typeof x.title==='string'&&iso(x.t)).map(x=>{const o={id:S(x.id,16)||Math.random().toString(36).slice(2,10),t:iso(x.t),title:S(x.title,200),artist:S(x.artist,200),sess:S(x.sess,16),start:iso(x.start)||iso(x.t),off:Math.max(0,Math.floor(Number(x.off)||0)),prof:S(x.prof,40)};if(Number.isFinite(Number(x.off0)))o.off0=Math.max(0,Math.floor(Number(x.off0)));if(x.ts!==null&&x.ts!==undefined&&Number.isFinite(Number(x.ts)))o.ts=Math.max(0,Math.floor(Number(x.ts)));if(x.src)o.src=S(x.src,500);return o});
     if(Array.isArray(v.legacyVideos))out.legacyVideos=v.legacyVideos.filter(x=>x&&typeof x.id==='string'&&/^[a-z0-9]{1,16}$/.test(x.id)).slice(0,60).map(x=>({id:x.id,name:S(x.name,120)||'otonoha.mp4',size:Math.max(0,Number(x.size)||0),type:S(x.type,40),at:iso(x.at),missing:x.missing===true}));
     out.singSess=v.singSess&&typeof v.singSess==='object'&&iso(v.singSess.start)?{id:S(v.singSess.id,16),start:iso(v.singSess.start),prof:S(v.singSess.prof,40)}:null}
    out.assetNames=v.assetNames&&typeof v.assetNames==='object'?v.assetNames:{};
    out.scenes={};
    for(const k of ['standby','away','end'])out.scenes[k]=sceneClean(k,v.scenes&&typeof v.scenes==='object'?v.scenes[k]:null);
    if(typeof v.restoreBgm==='boolean')out.restoreBgm=v.restoreBgm;
    if(typeof v.sceneFont==='string'&&/^[a-z]{1,16}$/.test(v.sceneFont))out.sceneFont=v.sceneFont;
    if(['hold','flap'].includes(v.mouthMode))out.mouthMode=v.mouthMode;
    for(const [k,lo,hi] of [['flapMin',40,400],['flapMax',40,600]])if(Number.isFinite(Number(v[k])))out[k]=Math.max(lo,Math.min(hi,Math.round(Number(v[k]))));
    if(out.flapMax<out.flapMin)out.flapMax=out.flapMin;
    if(typeof v.sinkId==='string')out.sinkId=v.sinkId.slice(0,300);
    if(['landscape','portrait','x34'].includes(v.aspect))out.aspect=v.aspect;
    if(v.res3d===720||v.res3d===1080)out.res3d=v.res3d;
    if(v.res2d===720||v.res2d===1080)out.res2d=v.res2d;
    for(const k of ['motionAmt','motionSing','motionSingSpeed','motionHop','motionShake','motionWander','motionIya','motionHopSpeed','motionShakeSpeed','motionWanderSpeed','motionIyaSpeed']){
      const n=Number(v[k]);
      if(Number.isFinite(n))out[k]=Math.max(CHAR_RANGES[k][0],Math.min(CHAR_RANGES[k][1],n))
    }
    if(['flutter','leaf','rise','snow','roll','feather'].includes(v.imageMotion))out.imageMotion=v.imageMotion;
    if(['yt','iriam','l17'].includes(v.okeDest))out.okeDest=v.okeDest;
    if(Array.isArray(v.karaChannels))out.karaChannels=v.karaChannels.slice(0,60).filter(x=>x&&typeof x==='object').map(x=>({name:String(x.name||'').slice(0,80),url:String(x.url||'').slice(0,300),memo:String(x.memo||'').slice(0,300)}));
    if(['popup','tab','newtab'].includes(v.karaOpen))out.karaOpen=v.karaOpen;
    if(['recent','name','count'].includes(v.repSort))out.repSort=v.repSort;
    {const S=(x,n)=>String(x??'').slice(0,n),iso=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\dT/.test(x)?x.slice(0,30):'';
    out.sessInfo={};
    if(v.sessInfo&&typeof v.sessInfo==='object'&&!Array.isArray(v.sessInfo))for(const [k,x] of Object.entries(v.sessInfo).slice(0,2000))if(/^[a-z0-9]{1,16}$/.test(k)&&x&&typeof x==='object'){const o=out.sessInfo[k]={url:S(x.url,500)};if(x.sheet&&typeof x.sheet==='object')o.sheet={id:S(x.sheet.id,60),at:iso(x.sheet.at)};
      // 0.10.8：概要欄用（全体をずらす秒・オープニングを載せない印・エンディングの時刻・足した行）と、配信一覧に送る値
      const I=(n,lo,hi)=>{n=Number(n);return Number.isFinite(n)?Math.max(lo,Math.min(hi,Math.round(n))):null};
      if(I(x.shift,-36000,36000))o.shift=I(x.shift,-36000,36000);
      if(x.op===0)o.op=0;
      if(I(x.end,0,360000)!==null&&x.end!==null&&x.end!=='')o.end=I(x.end,0,360000);
      if(I(x.endRec,0,360000)!==null&&x.endRec!==null&&x.endRec!=='')o.endRec=I(x.endRec,0,360000);
      if(Array.isArray(x.extra)){const ex=x.extra.slice(0,30).filter(y=>y&&typeof y==='object'&&I(y.ts,0,360000)!==null&&S(y.t,120).trim()).map(y=>({ts:I(y.ts,0,360000),t:S(y.t,120)}));if(ex.length)o.extra=ex}
      for(const kk of ['tt','dest','mon'])if(typeof x[kk]==='string'&&x[kk])o[kk]=S(x[kk],kk==='tt'?300:20)}
    if(typeof v.descHead==='string')out.descHead=v.descHead.slice(0,200);
    if(['blank','rec','skip'].includes(v.descEmpty))out.descEmpty=v.descEmpty;
    // 0.10.8：概要欄の形。0.10.7 までの設定（desc がない）は、時刻を入れていない曲の初めの値「曲名だけ」を「記録した時刻を使う」に読み替える
    out.desc={...defaults.desc};
    if(v.desc&&typeof v.desc==='object'&&!Array.isArray(v.desc)){
      const d=v.desc;
      if(['work','plain'].includes(d.fmt))out.desc.fmt=d.fmt;
      for(const [k,n] of [['sep',80],['srcHead',200],['pm',8],['sm',8],['op',40],['ed',40]])if(typeof d[k]==='string')out.desc[k]=d[k].slice(0,n);
      for(const k of ['sama','purl','pad'])if(typeof d[k]==='boolean')out.desc[k]=d[k]
    }
    if(v.descV!==2&&v.descEmpty==='blank')out.descEmpty='rec';
    out.descV=2;
    // 0.10.9：リオと掛け合い（人格・口調の設定。会話の履歴は IndexedDB の ai:キャラ:企画 に置き、ここには入れない）
    if(v.ai&&typeof v.ai==='object'&&!Array.isArray(v.ai)){
      const a=v.ai,T=(x,n)=>typeof x==='string'?x.slice(0,n):'';
      const chars=(Array.isArray(a.chars)?a.chars:[]).slice(0,12).filter(c=>c&&typeof c==='object'&&/^[\w-]{1,40}$/.test(c.id)).map(c=>({id:c.id,name:T(c.name,40).trim()||'名前なし',persona:T(c.persona,4000),style:T(c.style,4000),call:T(c.call,40),love:[0,1,2].includes(c.love)?c.love:0}));
      const ids=new Set();const uniq=chars.filter(c=>!ids.has(c.id)&&ids.add(c.id));
      if(uniq.length)out.ai={chars:uniq,cur:ids.has(a.cur)?a.cur:uniq[0].id,plan:['chat','rp','love','podcast','meeting'].includes(a.plan)?a.plan:'chat',ctx:[4,8,12,20].includes(a.ctx)?a.ctx:8,me:T(a.me,40),pos:['bottom','top','left','right'].includes(a.pos)?a.pos:''}
    }
    // 0.10.11：テロップ（効果音は音の id で指名するだけ）
    out.fxLay=fxLayClean(v.fxLay);
    out.cutins=cutinsClean(v.cutins);
    if(v.telop&&typeof v.telop==='object'&&!Array.isArray(v.telop)){
      const TS=x=>{x=x&&typeof x==='object'?x:{};return {anim:['band','pop','scatter','rise'].includes(x.anim)?x.anim:'band',color:['look','white','pink','yellow','sky','dark'].includes(x.color)?x.color:'white',pos:['bottom','top','center'].includes(x.pos)?x.pos:'bottom',sec:Math.max(1,Math.min(15,Math.round(Number(x.sec)||4))),n:Math.max(1,Math.min(16,Math.round(Number(x.n)||8))),font:typeof x.font==='string'&&/^[a-z]{0,16}$/.test(x.font)?x.font:'',se:typeof x.se==='string'?x.se.slice(0,80):'',expr:typeof x.expr==='string'&&/^[a-z0-9]{0,8}$/.test(x.expr)?x.expr:'',mp:['sweat','spark','heart'].includes(x.mp)?x.mp:''}};
      const tids=new Set();
      const items=(Array.isArray(v.telop.items)?v.telop.items:[]).filter(x=>x&&typeof x==='object'&&typeof x.text==='string'&&x.text.trim()&&/^[\w-]{1,40}$/.test(x.id)&&!tids.has(x.id)&&tids.add(x.id)).slice(0,60).map(x=>({id:x.id,text:x.text.trim().slice(0,80),...TS(x)}));
      out.telop={items,typed:TS(v.telop.typed)}
    }else out.telop=JSON.parse(JSON.stringify(defaults.telop));
    // 0.10.12：漫符・草・ハート（1回で出す数・ハートの秒数・歌い始めで止めるか）
    {const d=v.deco&&typeof v.deco==='object'?v.deco:{};const R=(x,a,b,df)=>Number.isFinite(Number(x))?Math.max(a,Math.min(b,Math.round(Number(x)))):df;out.deco={n:[1,3,5,8,12].includes(d.n)?d.n:5,sec:[3,5,8].includes(d.sec)?d.sec:5,sing:d.sing!==false,msize:R(d.msize,30,300,100),mamt:['few','mid','many'].includes(d.mamt)?d.mamt:'mid',mx:R(d.mx,-300,300,0),my:R(d.my,-300,300,0),rsize:R(d.rsize,50,200,100)};
    // 0.10.15：草・ハートは、それぞれ数・大きさ・秒数を持つ（前の版の共通の値を初めの値に）
    {const r=d.r&&typeof d.r==='object'?d.r:{},RK=(m,dsec)=>{m=m&&typeof m==='object'?m:{};return {n:[1,3,5,8,12].includes(m.n)?m.n:out.deco.n,s:[50,75,100,130,160,200].includes(m.s)?m.s:([50,75,100,130,160,200].includes(out.deco.rsize)?out.deco.rsize:100),sec:[3,5,8,12].includes(m.sec)?m.sec:dsec}};out.deco.r={grass:RK(r.grass,5),heart:RK(r.heart,out.deco.sec)}}}
    if(['off','now','list','menu'].includes(v.setlistShow))out.setlistShow=v.setlistShow;
    if(['tl','tr','bl','br'].includes(v.setlistPos))out.setlistPos=v.setlistPos;
    if([0,15,30,60,120].includes(v.setlistTime))out.setlistTime=v.setlistTime;
    out.setlistSize=Math.max(50,Math.min(200,Math.round(Number(v.setlistSize)||100)));
    out.setlistHide=S(v.setlistHide,16);
    // 0.13.0：お品書き（見出し・枠のテーマ・出す曲の数）
    out.setlistHead=typeof v.setlistHead==='string'?v.setlistHead.slice(0,40):'本日のお品書き';
    out.setlistTheme=S(v.setlistTheme,80);
    out.setlistMax=Math.max(3,Math.min(20,Math.round(Number(v.setlistMax)||10)));
    if(Array.isArray(v.apps))out.apps=v.apps.filter(a=>a&&/^[a-z0-9]{1,16}$/.test(a.id)&&(a.kind==='file'||(a.kind==='url'&&/^https?:\/\//.test(a.url)))).slice(0,12).map(a=>({id:a.id,kind:a.kind,name:S(a.name,40)||'アプリ',...(a.kind==='url'?{url:S(a.url,2000)}:{file:S(a.file,120),store:a.store!==false})}));
    out.apps.forEach((a,i)=>{const s=v.apps.find(x=>x&&x.id===a.id)||{};a.bridge=s.bridge!==false;a.bridgeMore=s.bridgeMore===true});
    out.appSel=out.apps.some(a=>a.id===v.appSel)?v.appSel:'';
    if(v.aud&&typeof v.aud==='object'&&Array.isArray(v.aud.cast)){
      const a=v.aud;
      out.aud={streamer:S(a.streamer,40),topic:S(a.topic,2000),max:[1,2,3,4,5].includes(a.max)?a.max:3,show:a.show!==false,pos:a.pos==='left'?'left':'right',life:Math.max(5,Math.min(60,Number(a.life)||14)),
        recent:(Array.isArray(a.recent)?a.recent:[]).slice(0,8).map(r=>({event:S(r?.event,400),comments:(Array.isArray(r?.comments)?r.comments:[]).slice(0,5).map(c=>({name:S(c?.name,40),text:S(c?.text,140)}))})),
        cast:a.cast.filter(c=>c&&typeof c.id==='string'&&c.core&&typeof c.core==='object').slice(0,5).map(c=>({id:S(c.id,24),enabled:c.enabled!==false,core:Object.fromEntries(['name','role','firstPerson','secondPerson','voice','summary','boundaries'].map(k=>[k,S(c.core[k],500)])),display:{icon:S(c.display?.icon,4),color:/^#[0-9a-f]{6}$/i.test(c.display?.color)?c.display.color:'#f4e6d8'},tuning:Object.fromEntries(Object.entries(c.tuning||{}).filter(([k,x])=>/^[a-z]{2,20}$/.test(k)).map(([k,x])=>[k,Math.max(0,Math.min(100,Number(x)||0))])),lexicon:Object.fromEntries(Object.entries(c.lexicon||{}).filter(([k,x])=>/^[a-z]{2,20}$/.test(k)&&Array.isArray(x)).map(([k,x])=>[k,x.slice(0,20).map(s=>S(s,120))]))}))}
    }
    if(v.slot&&typeof v.slot==='object'){const c=v.slot;out.slot={aName:S(c.aName,20)||'役柄',bName:S(c.bName,20)||'セリフ',dur:Math.max(0,Math.min(10,Number(c.dur)||0)),se:S(c.se,40),use:(Array.isArray(c.use)?c.use:[]).filter(x=>typeof x==='string'&&/^[a-z0-9]{1,16}$/.test(x)).slice(0,100),look:c.look==='bubble'?'bubble':'machine',aiNote:S(c.aiNote,2000),pos:['left','right'].includes(c.pos)?c.pos:'center',size:Math.max(30,Math.min(90,Math.round(Number(c.size)||62))),color:['theme','custom'].includes(c.color)?c.color:'classic',colors:(Array.isArray(c.colors)?c.colors:[]).slice(0,5).map(x=>/^#[0-9a-f]{6}$/i.test(x)?x.toLowerCase():'#000000')}}
    if(v.pon&&typeof v.pon==='object'){const c=v.pon;out.pon={hide:(Array.isArray(c.hide)?c.hide:[]).filter(x=>typeof x==='string'&&/^(?:[sa]:[a-z0-9]{1,16}|topic:[a-z0-9]{1,16}|slot|wheel|dice|topic)$/.test(x)).slice(0,300),app:c.app==='page'?'page':'window',serif:typeof c.serif==='string'&&/^(?:none|all|s:[a-z0-9]{1,16})$/.test(c.serif)?c.serif:'all'}}
    if(v.vr&&typeof v.vr==='object'&&Array.isArray(v.vr.lines)){
      const r=v.vr;
      out.vr={speaker:S(r.speaker,30)||'speaker',trim:r.trim!==false,autoNext:r.autoNext!==false,lines:r.lines.filter(l=>l&&/^[a-z0-9]{1,16}$/.test(l.id)).slice(0,2000).map(l=>({id:l.id,text:S(l.text,300),...(l.done?{done:true,secs:Number(l.secs)||0,rate:Number(l.rate)||48000,notes:(Array.isArray(l.notes)?l.notes:[]).slice(0,4).map(n=>S(n,40))}:{})}))};
      out.vr.cur=Math.max(0,Math.min(out.vr.lines.length-1,Number(r.cur)||0))
    }
    if(['overlay','side'].includes(v.appLayout))out.appLayout=v.appLayout;
    if(['tl','tr','bl','br'].includes(v.appPos))out.appPos=v.appPos;
    out.appSize=Math.max(15,Math.min(70,Math.round(Number(v.appSize)||35)));
    if(['char','stage'].includes(v.appView))out.appView=v.appView;
    if(typeof v.appMsc==='boolean')out.appMsc=v.appMsc;
    if(['over','side'].includes(v.appCSide))out.appCSide=v.appCSide;
    {const n=(x,lo,hi,df)=>{const k=Number(x);return Number.isFinite(k)?Math.max(lo,Math.min(hi,Math.round(k))):df};out.appCX=n(v.appCX,0,100,100);out.appCY=n(v.appCY,0,100,100);out.appCSize=n(v.appCSize,15,90,42)}
    if(Array.isArray(v.serifs))out.serifs=v.serifs.filter(s=>s&&/^[a-z0-9]{1,16}$/.test(s.id)).slice(0,100).map(s=>({id:s.id,title:S(s.title,80)||'シチュエーション',lines:(Array.isArray(s.lines)?s.lines:[]).slice(0,300).map(x=>S(x,300)),...(Number.isInteger(s.pos)?{pos:s.pos}:{})}));
    out.serifSel=out.serifs.some(s=>s.id===v.serifSel)?v.serifSel:'';
    if(['bottom','top','left','right'].includes(v.serifPos))out.serifPos=v.serifPos;
    if([85,100,120,140,160].includes(Number(v.cardScale)))out.cardScale=Number(v.cardScale);
    out.serifName=v.serifName!==false;
    out.diceN=[1,2,3].includes(v.diceN)?v.diceN:1;
    out.diceF=[4,6,8,10,12,20,100].includes(v.diceF)?v.diceF:6;
    if(typeof v.wheelItems==='string')out.wheelItems=v.wheelItems.slice(0,2000);
    if(['center','left','right'].includes(v.playPos))out.playPos=v.playPos;
    if(v.topics)out.topics=topicSanitize(v.topics);
    if(v.playLay&&typeof v.playLay==='object'){out.playLay={};for(const a of ['landscape','portrait','x34']){const o=v.playLay[a];if(!o||typeof o!=='object')continue;const r={};for(const k of ['slot','wheel','dice','topic']){const q=o[k];if(!q)continue;const x=Number(q.x),y=Number(q.y),s=Number(q.s);if([x,y,s].every(Number.isFinite))r[k]={x:Math.max(0,Math.min(100,x)),y:Math.max(0,Math.min(100,y)),s:Math.max(30,Math.min(200,s))}}out.playLay[a]=r}}}
    {
      const n=Number(v.karaVol);
      if(Number.isFinite(n))out.karaVol=Math.max(0,Math.min(150,n))
    }
    if(typeof v.karaSuppress==='boolean')out.karaSuppress=v.karaSuppress;
    if(typeof v.karaAutoFade==='boolean')out.karaAutoFade=v.karaAutoFade;
    if(typeof v.karaFadeEnv==='boolean')out.karaFadeEnv=v.karaFadeEnv;
    if(v.songTh&&typeof v.songTh==='object'){const n=Number(v.songTh.db);out.songTh={on:v.songTh.on===true,db:Number.isFinite(n)?Math.max(-65,Math.min(-5,Math.round(n))):-30,mode:v.songTh.mode===true}}
    {
      const fs={},
        src=v.fxSeason&&typeof v.fxSeason==='object'?v.fxSeason:{},
        R={count:[5,100],speed:[10,150],fxSize:[35,200],fxOpacity:[10,100]};
      for(const e of ['spring','summer','autumn','winter','feather']){
        // 羽は細くて淡いので、はじめは大きめ・濃いめ
        const x=src[e]&&typeof src[e]==='object'?src[e]:e==='feather'?{count:32,speed:40,fxSize:135,fxOpacity:96}:{},
          o={};
        for(const k in R){
          const n=Number(x[k]);
          o[k]=Number.isFinite(n)?Math.max(R[k][0],Math.min(R[k][1],n)):out[k]
        }
        o.imageMotion=['flutter','leaf','rise','snow','roll','feather'].includes(x.imageMotion)?x.imageMotion:out.imageMotion;
        o.pos=fxPosClean(x.pos);
        o.parts=fxPartsClean(e,x.parts,v.fxLay?.mote!==false);
        fs[e]=o
      }
      out.fxSeason=fs;

      const MV=['flutter','leaf','rise','snow','roll','feather'],mk=(x,id,name)=>{const o={id,name:String(name||'画像のプリセット').slice(0,30)};for(const k in R){const n=Number(x[k]);o[k]=Number.isFinite(n)?Math.max(R[k][0],Math.min(R[k][1],n)):out[k]}o.imageMotion=MV.includes(x.imageMotion)?x.imageMotion:'flutter';o.pos=fxPosClean(x.pos);o.img=fxImgClean(x.img);return o};
      out.fxPresets=[];
      if(Array.isArray(v.fxPresets)){const seenP=new Set();for(const x of v.fxPresets.slice(0,30)){if(!x||typeof x!=='object'||typeof x.id!=='string'||!/^[a-z0-9]{1,24}$/.test(x.id)||seenP.has(x.id))continue;seenP.add(x.id);out.fxPresets.push(mk(x,x.id,x.name))}}
      else out.fxPresets.push(mk({imageMotion:out.imageMotion},'img','好きな画像'))
      const okP=e=>!/^p:/.test(e)||out.fxPresets.some(p=>'p:'+p.id===e);
      if(!okP(out.effect))out.effect='none';
      for(const k of ['standby','away','end'])if(!okP(out.scenes[k].effect))out.scenes[k].effect='keep'
    }
    out.fps=[10,15,30].includes(Number(v.fps))?Number(v.fps):30;
    out.light=v.light===true;
    out.autoPerf=v.autoPerf!==false;
    out.motion=['still','sing','hop','shake','wander','iya'].includes(v.motion)?v.motion:'still';
    out.vidFormat=v.vidFormat==='webm'?'webm':'mp4';
    out.vidEngine=['auto','xmp4','webcodecs','mediarecorder'].includes(v.vidEngine)?v.vidEngine:'auto';
    out.vidQuality=[2.5,4.5,8,16].includes(Number(v.vidQuality))?Number(v.vidQuality):8;
    // 0.11.2：マスコットの位置・大きさ・傾きを、PNGTuber のキャラクターごと・映像の向きごとに覚える（pc＝{キャラID:{向き:{x,y,size,tilt}}}）
    function mscPcClean(pc){
      const o={};if(!pc||typeof pc!=='object')return o;
      for(const [cid,v] of Object.entries(pc).slice(0,60)){if(!/^[a-z0-9]{1,24}$/.test(cid))continue;const r=aspectPosClean(v,'msc');if(Object.keys(r).length)o[cid]=r}
      return o
    }
    {const MV=['float','sway','hop','run','shake','still','play','walk'],num=(x,a,b,df)=>{const n=Number(x);return Number.isFinite(n)?Math.max(a,Math.min(b,n)):df},seenM=new Set();out.mascots=[];
     if(Array.isArray(v.mascots))for(const m of v.mascots.slice(0,600)){if(!m||typeof m!=='object'||typeof m.id!=='string'||!/^[a-z0-9]{1,12}$/.test(m.id)||seenM.has(m.id))continue;seenM.add(m.id);out.mascots.push({id:m.id,name:String(m.name||'マスコット').slice(0,20),show:m.show!==false,talk:m.talk===true,motion:MV.includes(m.motion)?m.motion:'float',amp:num(m.amp,0,200,100),speed:num(m.speed,20,300,100),size:num(m.size,3,90,22),x:num(m.x,-100,100,60),y:num(m.y,-100,100,40),tilt:num(m.tilt,-180,180,0),pos:aspectPosClean(m.pos,'msc'),kind:m.kind==='mini'?'mini':'mascot',pc:mscPcClean(m.pc),owner:typeof m.owner==='string'&&/^[a-z0-9]{1,16}$/.test(m.owner)?m.owner:''})}
     
     out.speaker=typeof v.speaker==='string'&&(v.speaker==='self'||out.mascots.some(m=>m.id===v.speaker))?v.speaker:'self';
     out.sceneBoost=num(v.sceneBoost,0,12,6)}
    if(Array.isArray(v.profiles))out.profiles=v.profiles.slice(0,20).filter(p=>p&&typeof p==='object'&&typeof p.id==='string'&&/^[a-z0-9]{1,24}$/.test(p.id)).map(p=>({
      id:p.id,
      name:String(p.name||'名義').slice(0,40),
      chars:Array.isArray(p.chars)?p.chars.filter(c=>typeof c==='string'&&/^[a-z0-9]{1,24}$/.test(c)).slice(0,60):[],
      cur:typeof p.cur==='string'?p.cur:'',
      snap:p.snap&&typeof p.snap==='object'?p.snap:{},
      mscShow:Array.isArray(p.mscShow)?p.mscShow.filter(x=>typeof x==='string'&&/^[a-z0-9]{1,12}$/.test(x)).slice(0,4):null,
      ...(()=>{const n=(x,lo,hi,df)=>{const k=Number(x);return Number.isFinite(k)?Math.max(lo,Math.min(hi,Math.round(k))):df},bgs={},bgSel={};
        for(const a of ['landscape','portrait','x34']){
          bgs[a]=(Array.isArray(p.bgs?.[a])?p.bgs[a]:[]).filter(b=>b&&typeof b.id==='string'&&/^[a-z0-9]{1,16}$/.test(b.id)).slice(0,20).map(b=>({id:b.id,name:String(b.name||'背景').slice(0,40),x:n(b.x,0,100,50),y:n(b.y,0,100,50),z:n(b.z,100,300,100)}));
          const s=p.bgSel?.[a];bgSel[a]=typeof s==='string'&&bgs[a].some(b=>b.id===s)?s:''}
        return {bgs,bgSel}})()
    }));
    if(v.chars&&typeof v.chars==='object'){
      out.chars={};
      for(const[id,c]of Object.entries(v.chars).slice(0,1200))if(/^[a-z0-9]{1,24}$/.test(id)&&c&&typeof c==='object')out.chars[id]=cleanChar(c)
    }
    if(typeof v.profileId==='string')out.profileId=v.profileId.slice(0,24);
    if(typeof v.charId==='string')out.charId=v.charId.slice(0,24);
    if(['fade','cut'].includes(v.switchFx))out.switchFx=v.switchFx;
    if(['s','m','l'].includes(v.padSize))out.padSize=v.padSize;
    out.vrm=vrmClean(v.vrm);
    out.live=liveClean(v.live);
    out.fmt=STATE_FMT;
    return out
  }
  // 0.13.0：流れるテロップ・YouTube の数字・大感謝の演出・お品書きの色（28-live.js）
  function liveClean(v){
    const LIVE_TICKER='コメントを閉じ、ご視聴に特化したお歌枠をお送りしております❄もしも応援いただける場合は、ぜひ「チャンネル登録」「高評価」を賜われますと幸せです🍀';
    v=v&&typeof v==='object'?v:{};
    const N=(x,lo,hi,d)=>{const n=Number(x);return Number.isFinite(n)?Math.round(Math.max(lo,Math.min(hi,n))):d},B=(x,d)=>typeof x==='boolean'?x:d,S=(x,n,d)=>typeof x==='string'?x.slice(0,n):d,P=(x,a,d)=>a.includes(x)?x:d,
      hex=x=>typeof x==='string'&&/^#[0-9a-f]{6}$/i.test(x);
    const L=v.look&&typeof v.look==='object'?v.look:{},T=v.ticker&&typeof v.ticker==='object'?v.ticker:{},St=v.stats&&typeof v.stats==='object'?v.stats:{},C=v.celeb&&typeof v.celeb==='object'?v.celeb:{};
    const CA={};
    for(const [a,y] of [['landscape',38],['portrait',70]]){const o=C.at&&typeof C.at==='object'&&C.at[a]&&typeof C.at[a]==='object'?C.at[a]:{};CA[a]={x:N(o.x,0,100,50),y:N(o.y,0,100,y)}}
    return {
      look:{color:P(L.color,['classic','theme','custom'],'classic'),colors:Array.isArray(L.colors)&&L.colors.length===5&&L.colors.every(hex)?L.colors.slice():['#e8c984','#fffdf7','#dfb4c3','#a9cfa7','#5e4a43']},
      ticker:{on:B(T.on,false),text:S(T.text,1000,LIVE_TICKER),pos:P(T.pos,['top','bottom'],'bottom'),speed:N(T.speed,20,300,80),size:N(T.size,50,200,100)},
      stats:{on:B(St.on,false),likes:B(St.likes,true),viewers:B(St.viewers,true),views:B(St.views,false),time:B(St.time,false),pos:P(St.pos,['tl','tr','bl','br'],'tr'),size:N(St.size,50,200,100)},
      // 0.13.2：配信時間を手で数え始めた時刻（YouTube の配信開始時刻が読めないとき）
      timer:{start:v.timer&&typeof v.timer==='object'?N(v.timer.start,0,9e15,0):0},
      celeb:{auto:B(C.auto,true),cool:N(C.cool,0,600,60),likes:N(C.likes,0,100000,1),
        // 0.13.2：大感謝の画像（サイリウムなど）。kinds：どの大感謝で出すか
        imgs:(Array.isArray(C.imgs)?C.imgs:[]).filter(x=>x&&typeof x==='object'&&/^[a-z0-9]{1,16}$/.test(x.id)).slice(0,12).map(x=>({id:x.id,name:S(x.name,30,'画像'),pixel:B(x.pixel,false),kinds:{likes:B(x.kinds&&x.kinds.likes,true),views:B(x.kinds&&x.kinds.views,true),viewers:B(x.kinds&&x.kinds.viewers,true),free:B(x.kinds&&x.kinds.free,true)}})),
        imgMotion:P(C.imgMotion,['swing','pop'],'swing'),imgCount:N(C.imgCount,1,12,6),imgSize:N(C.imgSize,30,200,100),views:N(C.views,0,1000000,100),viewers:N(C.viewers,0,100000,0),
        lLikes:S(C.lLikes,30,'高評価'),lViews:S(C.lViews,30,'視聴回数'),lViewers:S(C.lViewers,30,'同時視聴者'),num:P(C.num,['plus','total'],'plus'),big:S(C.big,30,'大感謝！'),free:S(C.free,30,'いつもありがとう'),size:N(C.size,50,200,100),sec:N(C.sec,2,10,5),
        // 0.13.13：札の位置。auto＝顔・お品書き・数字を避けて置く。manual＝自分で決めた位置（札の真ん中。画面に対する％。映像の向きごと）
        place:P(C.place,['auto','manual'],'auto'),at:CA}
    }
  }
  // 3D の立ち絵（VRM）の設定（0.12.0）。3d.html だけが使うが、ほかのページで保存しても消えないよう、ここで点検する（31-vrm.js は 3d.html だけ）
  function vrmClean(v){
    v=v&&typeof v==='object'?v:{};
    const N=(x,lo,hi,d)=>{const n=Number(x);return Number.isFinite(n)?Math.max(lo,Math.min(hi,n)):d},B=(x,d)=>typeof x==='boolean'?x:d,S=(x,n)=>String(x??'').slice(0,n),id=x=>/^[a-z0-9]{1,16}$/.test(x)?x:'';
    const o={on:true,models:[],sel:'',pos:{},quality:[50,75,100,150].includes(v.quality)&&(v.qv===2||v.quality>=100)?v.quality:100,qv:2,aa:B(v.aa,true),light:N(v.light,30,200,100),arm:N(v.arm,30,85,65),spring:B(v.spring,true),outline:B(v.outline,true),exprAmt:N(v.exprAmt,0,100,100)};
    if(Array.isArray(v.models))for(const m of v.models.slice(0,40)){
      if(!m||typeof m!=='object'||!id(m.id)||o.models.some(x=>x.id===m.id))continue;
      const x={id:m.id,name:S(m.name,40)||'VRM',size:Math.max(0,Math.floor(Number(m.size)||0)),at:S(m.at,10)};
      {const f=faceClean(m.face);if(f)x.face=f}
      if(m.meta&&typeof m.meta==='object')x.meta={t:S(m.meta.t,80),a:S(m.meta.a,80),v:m.meta.v==='0'?'0':'1',p:Array.isArray(m.meta.p)?m.meta.p.slice(0,12).map(y=>S(y,80)):[]};
      o.models.push(x)
    }
    o.sel=o.models.some(x=>x.id===v.sel)?v.sel:(o.models[0]?.id||'');
    // 0.13.1：表情の名前・ボタンに出さない表情・組み合わせの表情、動き（VRMA）
    const en=x=>typeof x==='string'&&/^[\w .\-]{1,40}$/.test(x);
    o.labels={};if(v.labels&&typeof v.labels==='object')for(const [k,x] of Object.entries(v.labels).slice(0,80))if(en(k)&&typeof x==='string'&&x.trim())o.labels[k]=x.slice(0,20);
    o.hide=Array.isArray(v.hide)?[...new Set(v.hide.filter(en))].slice(0,80):[];
    o.exprs=[];if(Array.isArray(v.exprs))for(const e of v.exprs.slice(0,40)){if(!e||!id(e.id)||o.exprs.some(x=>x.id===e.id))continue;const w={};if(e.w&&typeof e.w==='object')for(const [k,x] of Object.entries(e.w).slice(0,80))if(en(k))w[k]=N(x,0,100,0);o.exprs.push({id:e.id,name:S(e.name,20)||'表情',w})}
    o.motions=[];if(Array.isArray(v.motions))for(const m of v.motions.slice(0,40)){if(!m||!id(m.id)||o.motions.some(x=>x.id===m.id))continue;o.motions.push({id:m.id,name:S(m.name,30)||'動き',loop:B(m.loop,false),hold:B(m.hold,false)})}
    if(v.pos&&typeof v.pos==='object')for(const a of ['landscape','portrait','x34']){
      // v:2（0.12.1）：y は頭のてっぺんの位置（画面の上から％）。0.12.0 の y（足もとの高さ）は意味が違うので読み捨てる
      const p=v.pos[a];if(!p||typeof p!=='object'||p.v!==2)continue;
      o.pos[a]={v:2,x:N(p.x,-60,60,0),y:N(p.y,-60,120,8),size:N(p.size,20,800,100),turn:N(p.turn,-60,60,0)}
    }
    const c=v.cam&&typeof v.cam==='object'?v.cam:{},z=c.zero&&typeof c.zero==='object'?c.zero:{};
    o.cam={on:B(c.on,false),dev:S(c.dev,200),mirror:B(c.mirror,true),mouth:['cam','mic','both'].includes(c.mouth)?c.mouth:'both',smooth:N(c.smooth,0,90,40),fps:[10,15,20,30].includes(c.fps)?c.fps:20,gpu:B(c.gpu,true),head:N(c.head,0,150,100),eyes:B(c.eyes,true),eyeLink:B(c.eyeLink,true),flipV:B(c.flipV,false),prev:B(c.prev,false),
      mouthGain:N(c.mouthGain,10,150,70),mouthDead:N(c.mouthDead,0,40,12),vowel:B(c.vowel,true),blinkSens:N(c.blinkSens,0,100,50),gaze:N(c.gaze,0,150,100),
      zero:{yaw:N(z.yaw,-1,1,0),pitch:N(z.pitch,-1,1,0),roll:N(z.roll,-1,1,0)}};
    return o
  }

  // 保存された設定の点検に失敗しても、画面は初期の状態で立ち上げる。そのとき映像側の設定は保存せず、
  // 保存されている設定を上書きしない（0.10.6。.live を読み込んで入れ替えたら、保存を再び始める）
  try{state=sanitize(state)}catch(err){
    stateLoadBroken=String(err&&err.message||err).slice(0,200);
    try{state=sanitize({})}catch(_){state={...defaults}}
    setTimeout(()=>toast('保存されている映像・キャラクターの設定をうまく読めませんでした。上書きしないよう、映像側の設定の保存を止めています（データは消えていません）',15000),1500)
  }

  // 0.13.19：降らせる画像ごとの大きさ（s）・量（n：1 か 3）・後ろだけ（b）
  function fxImgClean(v){
    return [0,1,2,3,4,5].map(i=>{const x=Array.isArray(v)&&v[i]&&typeof v[i]==='object'?v[i]:{};return {s:[20,35,60,100,150].includes(x.s)?x.s:100,n:x.n===3?3:1,b:x.b===true}})
  }
  function fxLayClean(v){
    v=v&&typeof v==='object'?v:{};
    const n=(k,lo,hi,d)=>typeof v[k]==='number'&&Number.isFinite(v[k])?Math.max(lo,Math.min(hi,v[k])):d;
    return {back:n('back',0,100,75),face:v.face!==false,size:n('size',30,250,100),dy:n('dy',-30,60,0),mote:v.mote!==false,mOn:v.mOn===true,mx:n('mx',0,100,50),my:n('my',0,100,35),ms:n('ms',30,250,100)}
  }
  function cutinsClean(v){
    const ids=new Set(),n=(x,lo,hi,d)=>typeof x==='number'&&Number.isFinite(x)?Math.max(lo,Math.min(hi,x)):d,S=(x,m)=>typeof x==='string'?x.trim().slice(0,m):'';
    return (Array.isArray(v)?v:[]).filter(c=>c&&typeof c==='object'&&typeof c.id==='string'&&/^[a-z0-9]{1,16}$/.test(c.id)&&!ids.has(c.id)&&ids.add(c.id)).slice(0,30).map(c=>({
      id:c.id,name:S(c.name,40)||'カットイン',file:S(c.file,120),bytes:n(c.bytes,0,1e10,0),size:n(c.size,10,200,100),x:n(c.x,0,100,50),y:n(c.y,0,100,50),vol:n(c.vol,0,100,100),
      fit:c.fit==='cover'?'cover':'contain',layer:['back','front','top'].includes(c.layer)?c.layer:'top',loop:c.loop===true,se:S(c.se,60)}))
  }

  // 0.13.21：四季・羽の部品。w：出る割合、mo：動き
  function fxPartDefs(){
    return {
      spring:{big:{w:100,mo:'flutter'},small:{w:0,mo:'snow'}},
      summer:{big:{w:75,mo:'rise'},small:{w:25,mo:'rise'}},
      autumn:{big:{w:80,mo:'leaf'},small:{w:0,mo:'snow'},roll:{w:20,mo:'roll'}},
      winter:{big:{w:33,mo:'snow'},small:{w:67,mo:'snow'}},
      feather:{big:{w:70,mo:'feather'},small:{w:30,mo:'snow'}}
    }
  }
  function fxPartsClean(e,v,mote=true){
    v=v&&typeof v==='object'?v:{};
    const o={},n=(x,lo,hi,d)=>typeof x==='number'&&Number.isFinite(x)?Math.max(lo,Math.min(hi,x)):d;
    for(const [k,d] of Object.entries(fxPartDefs()[e])){
      const x=v[k]&&typeof v[k]==='object'?v[k]:{};
      o[k]={w:n(x.w,0,100,d.w),s:n(x.s,20,300,100),mo:k!=='roll'&&x.mo!==d.mo&&['flutter','leaf','rise','snow','feather'].includes(x.mo)?x.mo:'',b:typeof x.b==='boolean'?x.b:k==='small'&&mote,mix:x.mix===true}
    }
    return o
  }
  // 0.13.21：顔の場所（立ち絵ごと）。size：大きさ％、dx・dy：頭のてっぺんの真ん中から見た、立ち絵の高さに対する％
  function faceClean(v){
    if(!v||typeof v!=='object')return null;
    const n=(k,lo,hi,d)=>typeof v[k]==='number'&&Number.isFinite(v[k])?Math.max(lo,Math.min(hi,v[k])):d;
    return {size:n('size',20,400,100),dx:n('dx',-60,60,0),dy:n('dy',-40,100,0)}
  }
  // sys.html で手で置いた顔の場所（立ち絵ごと・映像の向きごと）
  function handClean(v){
    const o={};
    if(v&&typeof v==='object')for(const a of ['landscape','portrait','x34']){
      const q=v[a];if(!q||typeof q!=='object')continue;
      const n=(k,lo,hi,d)=>typeof q[k]==='number'&&Number.isFinite(q[k])?Math.max(lo,Math.min(hi,q[k])):d;
      o[a]={mx:n('mx',0,100,50),my:n('my',0,100,35),ms:n('ms',20,400,100)}
    }
    return Object.keys(o).length?o:null
  }
