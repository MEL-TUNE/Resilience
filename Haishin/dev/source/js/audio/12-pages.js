/* 画面の切り替え（収録画面／音量・マイクの設定） */

function clearPageHash(){
  if(location.hash!=='#settings')return;

  try{
    history.replaceState(null,'',location.href.split('#')[0]);
    return
  }catch(_){}

  try{
    history.replaceState(null,'','#');
    return
  }catch(_){}

  pageOverride='main';
}

let pageOverride=null;

function applyPage(){
  const pg=pageOverride||(location.hash==='#settings'?'settings':'main');
  pageOverride=null;
  if(pg==='settings')stopFilmPreview();
  document.body.dataset.page=pg;
  document.querySelectorAll('[data-app]').forEach(b=>b.classList.toggle('on',pg==='main'&&b.dataset.app===document.body.dataset.app&&(!b.dataset.kind||b.dataset.kind===document.body.dataset.kind)));
  $('#navSettings').classList.toggle('on',pg==='settings');
  window.scrollTo(0,0)
}

const APP_KEY=(typeof OTONOHA_NS==='string'?OTONOHA_NS:'')+'otonoha_app';
function setApp(app,kind){
  if(app==='live'&&kind!=='stream'&&kind!=='video')kind=document.body.dataset.kind||'stream';
  if(OTONOHA_TARGET==='obs'){app='live';kind='stream'}
  if(OTONOHA_TARGET==='rec'&&app==='live')kind='video';
  // 0.13.8：3d.html は 3D の映像だけ（音声（ラジオ）の収録はない）
  if(OTONOHA_TARGET==='3d'&&app==='radio'){app='live';kind=kind==='video'?'video':'stream'}
  app=app==='radio'?'radio':'live';
  document.body.dataset.app=app;
  if(app==='live')document.body.dataset.kind=kind;
  document.body.dataset.view=app==='radio'?'radio':kind;
  try{localStorage.setItem(APP_KEY,app==='radio'?'radio':kind)}catch(_){}
  if(ctx)updateGains();
  // 0.13.15：3d.html で動画に切り替えたら、マイクを開く（許可が済んでいれば、そのままつながる）。起動の途中（設定を読む前）は、起動の終わりでつなぐので何もしない
  if(OTONOHA_TARGET==='3d'&&kind==='video'&&app==='live'&&window.__otonohaAudioUp&&!micLive())enableMic(true);
  window.__otonohaAppChanged?.(app)
}
function savedApp(){
  let v='';
  try{v=localStorage.getItem(APP_KEY)||''}catch(_){}
  // 配信（OBS）用のページは配信だけ、収録用のページは動画と音声だけ
  if(OTONOHA_TARGET==='obs')return ['live','stream'];
  if(OTONOHA_TARGET==='rec'&&v!=='radio')return ['live','video'];
  if(v==='radio')return OTONOHA_TARGET==='3d'?['live','stream']:['radio'];
  if(v==='stream'||v==='video')return ['live',v];
  return ['live',matchMedia('(pointer:coarse)').matches?'video':'stream']
}
document.body.dataset.kind=savedApp()[1]||'stream';
setApp(...savedApp());
document.addEventListener('click',e=>{
  const ab=e.target.closest('[data-app]');
  if(ab)setApp(ab.dataset.app,ab.dataset.kind);
  const b=e.target.closest('[data-goto]');
  if(!b)return;
  const pg=b.dataset.goto;
  if(pg==='settings'){
    if(location.hash!=='#settings')location.hash='settings'
  }else{
    if(location.hash==='#settings')clearPageHash();
    applyPage()
  }
});

window.addEventListener('hashchange',applyPage);
applyPage();

$('#trySe').onclick=()=>{
  const s=cfg.sounds.find(x=>x.type==='emoji'&&x.assetId&&x.tabIndex===emojiTab)||cfg.sounds.find(x=>x.type!=='voice'&&x.assetId);
  if(s)playSound(s);else toast('登録済みの効果音がありません')
};

$('#tryVo').onclick=()=>{
  const s=cfg.sounds.find(x=>x.type==='voice'&&x.assetId);
  if(s)playSound(s);else toast('登録済みのボイスがありません')
};

$('#tryBgm').onclick=()=>{
  if(bgmPlaying||bgmLoadingId){
    bgmSerial++;
    bgmPendingId=null;
    bgmLoadingId=null;
    if(bgmPlaying)fadeStop(bgmPlaying,.4);
    renderBgmNow();
    return
  }
  const b=progBgm()||cfg.bgms.find(x=>x.assetId);
  if(b)playBgm(b);else toast('登録済みのBGMがありません')
};
