/* 設定の書き出し・読み込み */

const LIVE_MAGIC='OTNHLIVE',
  LIVE_FORMAT='otonoha-live-pack',
  LIVE_EXT='.live';

async function buildSoundPack(){
  const conf=JSON.parse(JSON.stringify(cfg)),
    assets=[],
    blobs=[],
    packed=new Set();
  let off=0;
  const add=async(key,kind)=>{
    const unique=(kind==='cover'?'cover:':'asset:')+key;
    if(packed.has(unique))return true;
    const b=kind==='cover'?await idbGet('assets','cover:'+key):await getAsset(key);
    if(!b)return false;
    assets.push({key,kind,offset:off,size:b.size,type:b.type||''});
    blobs.push(b);
    off+=b.size;
    packed.add(unique);
    return true
  };
  for(const item of [...conf.sounds,...conf.bgms])if(item.assetId&&!await add(item.assetId,'audio'))item.assetId=null;
  for(const item of conf.sounds)if(item.imageId&&!await add(item.imageId,'image'))item.imageId=null;
  await add(EFFECT_ASSET,'image');
  await add('default','cover');
  for(const pr of conf.programs||[])for(let n=0;n<PC_SLOTS;n++)await add(progCoverKey(pr.id,n),'cover');
  return {conf,assets,blobs,off}
}

function packBlob(magic,head,blobs){
  const h=new TextEncoder().encode(JSON.stringify(head));
  const len=new Uint8Array(4);
  new DataView(len.buffer).setUint32(0,h.length,true);
  return new Blob([magic,len,h,...blobs],{type:'application/octet-stream'})
}

// 0.13.9：このブラウザだけに置いている設定（歌枠管理シートのつなぎ先・YouTube や AI の鍵・3D の設定・本番の画面の開き具合など）。
// 「このブラウザだけの設定も入れる」のときに .live へ入れ、読み込むときに戻す。音量も、ファイルの値に戻す
const LIVE_LOCAL_RE=/^(otonoha|haishin-|meltune-)/,LIVE_LOCAL_SKIP=/sheet-cache|kara-offered|otonoha-vrm-v1|device-init/;
function liveLocalOn(){const c=document.getElementById('liveLocal');return !c||c.checked}
function liveLocalCollect(){
  const out={};let size=0;
  try{for(let i=0;i<localStorage.length;i++){
    const k=localStorage.key(i);
    if(!k||!LIVE_LOCAL_RE.test(k)||LIVE_LOCAL_SKIP.test(k)||k===KEY||/visual-studio-v1$/.test(k)||k===LOOK_KEY)continue;
    const v=localStorage.getItem(k);if(v==null)continue;
    size+=k.length+v.length;if(size>2e6)break;
    out[k]=v
  }}catch(_){}
  return out
}
function liveLocalRestore(o){
  let n=0;if(!o||typeof o!=='object')return 0;
  for(const [k,v] of Object.entries(o)){
    if(typeof k!=='string'||typeof v!=='string'||!LIVE_LOCAL_RE.test(k)||LIVE_LOCAL_SKIP.test(k)||k===KEY||/visual-studio-v1$/.test(k)||k===LOOK_KEY||v.length>1e6)continue;
    try{localStorage.setItem(k,v);n++}catch(_){}
  }
  return n
}

// 3D（3d.html）の設定と実体。設定は localStorage の 'otonoha-vrm-v1'（31-vrm.js の VRM_LS）、実体は IndexedDB の 'vrm:<id>'・'vrma:<id>'
const LIVE_VRM_LS='otonoha-vrm-v1',LIVE_VRM_KEY=/^vrma?:[a-z0-9]{1,16}$/;
function liveVrmRaw(){try{const r=localStorage.getItem(LIVE_VRM_LS);if(!r)return '';const o=JSON.parse(r);return o&&typeof o==='object'&&!Array.isArray(o)?r:''}catch(_){return ''}}
function liveVrmIds(raw){try{const o=JSON.parse(raw||'null')||{};return [...(o.models||[]).map(m=>m&&m.id&&'vrm:'+m.id),...(o.motions||[]).map(m=>m&&m.id&&'vrma:'+m.id)].filter(k=>k&&LIVE_VRM_KEY.test(k))}catch(_){return []}}

// 0.13.11：端末の力で決める設定（重さ・細かさ）は、.live で別の端末へ持ち込まない。読み込む端末の値のままにする。
// パソコンの「1920×1080・ギザギザ対策あり・細かさ 150%」を iPhone に持ち込むと、重すぎて 3D の描画が止まり続けていたため
const LIVE_DEV_STATE=['res3d','res2d','fps','light','autoPerf'],LIVE_DEV_VRM=['quality','qv','aa','outline','spring'],LIVE_DEV_CAM=['fps','gpu'];
function otonohaMobile(){const u=navigator.userAgent||'';return /iPhone|iPad|iPod|Android/i.test(u)||(navigator.maxTouchPoints>1&&/Macintosh/.test(u))}
function liveKeepDevice(head){
  try{const cur=window.__otonohaChars&&window.__otonohaChars.state;
    if(cur&&head.studio&&typeof head.studio==='object')for(const k of LIVE_DEV_STATE)if(k in cur)head.studio[k]=cur[k]}catch(_){}
  if(typeof head.vrm==='string')try{
    const o=JSON.parse(head.vrm);let c=null;try{c=JSON.parse(liveVrmRaw()||'null')}catch(_){}
    if(c&&typeof c==='object'){for(const k of LIVE_DEV_VRM)if(k in c)o[k]=c[k];else delete o[k];if(c.cam&&o.cam)for(const k of LIVE_DEV_CAM)if(k in c.cam)o.cam[k]=c.cam[k]}
    else for(const k of LIVE_DEV_VRM)delete o[k];
    if(o.cam&&!c)for(const k of LIVE_DEV_CAM)delete o.cam[k];
    head.vrm=JSON.stringify(o)
  }catch(_){}
}

async function exportLive(){
  const st=window.__otonohaStudio;
  if(!st){toast('映像側の準備中です。少し待ってからお試しください');return}
  try{
    toast('すべての設定を書き出しています…',60000);
    const {conf,assets,blobs,off:o}=await buildSoundPack();
    let off=o,images=0;
    const studio=st.collect();
    if(st.extra)Object.assign(studio.assets,await st.extra());
    for(const[key,b]of Object.entries(studio.assets)){
      assets.push({key,kind:'studio',offset:off,size:b.size,type:b.type||''});
      blobs.push(b);
      off+=b.size;
      images++
    }
    // 企画卓に登録したアプリ（ファイルから読み込んだもの）のHTMLも入れる
    let apps=0;
    for(const a of (studio.state.apps||[]))if(a&&a.kind==='file'&&/^[a-z0-9]{1,16}$/.test(a.id)){
      const b=await getAsset('app:'+a.id);
      if(!b)continue;
      const bb=b instanceof Blob?new Blob([b],{type:'text/html'}):new Blob([String(b)],{type:'text/html'});
      assets.push({key:'app-'+a.id,kind:'studio',offset:off,size:bb.size,type:'text/html'});
      blobs.push(bb);off+=bb.size;apps++
    }
    // 0.13.19：カットインの動画・動く画像
    for(const c of (studio.state.cutins||[])){
      const b=await getAsset('cut:'+c.id);
      if(!(b instanceof Blob))continue;
      assets.push({key:'cut-'+c.id,kind:'studio',offset:off,size:b.size,type:b.type});
      blobs.push(b);off+=b.size
    }
    // 0.13.10：3D のモデル（VRM）と動き（VRMA）の実体も入れる。どれを使うかの設定（VRM_LS）は head.vrm に入れる
    // （「このブラウザだけの設定」を切っていても入れる。モデルと設定は一組なので）
    let vrms=0;const vrmRaw=liveVrmRaw();
    if(vrmRaw){
      let vc=null;try{vc=JSON.parse(vrmRaw)}catch(_){}
      const ids=[...((vc&&vc.models)||[]).map(m=>m&&m.id&&'vrm:'+m.id),...((vc&&vc.motions)||[]).map(m=>m&&m.id&&'vrma:'+m.id)].filter(k=>k&&LIVE_VRM_KEY.test(k));
      for(const k of new Set(ids)){
        const b=await getAsset(k);if(!b)continue;
        const bb=b instanceof Blob?b:new Blob([b]);
        assets.push({key:k,kind:'vrm',offset:off,size:bb.size,type:'model/gltf-binary'});
        blobs.push(bb);off+=bb.size;vrms++
      }
    }
    const local=liveLocalOn()?liveLocalCollect():null;
    download(packBlob(LIVE_MAGIC,{format:LIVE_FORMAT,version:1,app:look.title,created:new Date().toISOString(),config:conf,look:lookForExport(),studio:studio.state,assets,...(vrmRaw?{vrm:vrmRaw}:{}),...(local?{local}:{})},blobs),packFileName());
    try{localStorage.setItem((typeof OTONOHA_NS==='string'?OTONOHA_NS:'')+'otonoha-last-export',String(Date.now()))}catch(_){}
    if(typeof storageKeep==='function')storageKeep();
    toast(`すべての設定を書き出しました（.live・音源${assets.filter(a=>a.kind==='audio').length}件・画像${images}枚・アプリ${apps}件${vrms?'・3D のモデルと動き'+vrms+'件':''}・${(off/1048576).toFixed(1)}MB）`,5000);
  }catch(e){
    console.error(e);
    toast('書き出しに失敗しました（'+errText(e)+'）',6000)
  }
}

function errText(e){
  if(!e)return '原因不明';
  if(e.name==='QuotaExceededError')return '端末の空き容量が足りません';
  if(e instanceof RangeError||/memory|allocation/i.test(e.message||''))return 'ファイルが大きく、この端末では一度に読み込めません';
  return e.userMessage||((e.name&&e.name!=='Error'?e.name+'：':'')+(e.message||String(e)))
}

async function readPackHeader(file){
  const first=new Uint8Array(await file.slice(0,12).arrayBuffer());

  if(String.fromCharCode(...first.slice(0,8))!==LIVE_MAGIC)return null;

  if(first.length<12)throw Error('設定ファイルのヘッダーが途中で切れています');

  const len=new DataView(first.buffer).getUint32(8,true);

  if(!len||len>32*1048576||12+len>file.size)throw Error('設定ファイルのヘッダーが壊れています');

  const head=JSON.parse(new TextDecoder().decode(await file.slice(12,12+len).arrayBuffer()));

  if(head.format!==LIVE_FORMAT||!head.config||!head.studio||typeof head.studio!=='object')throw Object.assign(Error(''),{userMessage:'設定ファイルの中身を読み取れませんでした'});

  if(!head.config||typeof head.config!=='object'||Array.isArray(head.config)||!Array.isArray(head.assets))throw Error('設定ファイルの形式が正しくありません');

  const seen=new Set();
  let end=0;

  for(const a of head.assets){
    if(!a||typeof a.key!=='string'||!['audio','image','cover','studio','vrm'].includes(a.kind)||!Number.isSafeInteger(a.offset)||!Number.isSafeInteger(a.size)||a.offset<end||a.size<0||a.offset+a.size>file.size-12-len)throw Error('設定ファイルの音源・画像の範囲が壊れています');

    if(a.kind==='vrm'&&(!LIVE_VRM_KEY.test(a.key)||a.size>300*1024*1024))throw Error('設定ファイルの 3D のデータが正しくありません');
    const key=(a.kind==='cover'?'cover:':a.kind==='studio'?'studio:':a.kind==='vrm'?'vrm:':'asset:')+a.key;
    if(seen.has(key))throw Error('設定ファイルの音源・画像キーが重複しています');
    seen.add(key);
    end=a.offset+a.size;
  }

  return {head,base:12+len};
}

async function applyImported(incoming,stored,coverBlob,progCovers={}){
  const nextConfig=normalize(incoming);
 delete nextConfig.rec.effectImageAsset;

  stopFilmPreview();
  const importedEffect=incoming.rec?.effectImageAsset;
  if(importedEffect){
    const effectBlob=await getAsset(importedEffect);
    if(effectBlob)await putAsset(EFFECT_ASSET,effectBlob);
    delete incoming.rec.effectImageAsset;
    await deleteAsset(importedEffect)
  }else await deleteAsset(EFFECT_ASSET);

  const oldAssets=[...cfg.sounds,...cfg.bgms].flatMap(x=>[x.assetId,x.imageId]).filter(Boolean);
  for(const u of imgUrls.values())if(u)URL.revokeObjectURL(u);
  imgUrls.clear();

  const keepRec=cfg.rec,
    keepVol={master:cfg.master,seDb:cfg.seDb,bgmDb:cfg.bgmDb,voDb:cfg.voDb,envDb:cfg.envDb,micVolume:cfg.rec.micVolume};
  stopAll();
  cfg=nextConfig;
  if(!incoming.rec)cfg.rec=keepRec;
  // 「このブラウザだけの設定も入れる・戻す」が入っていれば、音量もファイルの値にする（同じ端末で戻すとき）。切っていれば、この端末の音量のまま（別の端末へ移すとき）
  if(!liveLocalOn()){
    Object.assign(cfg,{master:keepVol.master,seDb:keepVol.seDb,bgmDb:keepVol.bgmDb,voDb:keepVol.voDb,envDb:keepVol.envDb});
    cfg.rec.micVolume=keepVol.micVolume
  }
  emojiTab=0;
  textTab=0;
  bgmTab=0;
  saveBoard();
  renderVolumes();
  updateGains();

  if(coverBlob){
    await setCover('default',coverBlob)
  }

  for(const [k,b] of Object.entries(progCovers))await setCover(k,b);
  persistNow();

  renderPrograms();
  renderEffectControls();
  await renderEffectAsset();

  for(const assetId of oldAssets)await deleteAsset(assetId);
  updateStorage();

  toast(`設定を読み込みました（音源${stored}件${coverBlob?'・サムネイル画像':''}。${liveLocalOn()?'音量もファイルの値にしました':'音量はこの端末の設定のままです'}）`,5000);
}

$('#exportBtn').onclick=exportLive;
$('#importBtn').onclick=()=>$('#importFile').click();

$('#importFile').onchange=async e=>{
  const file=e.target.files[0];
  if(!file)return;
  if(rec.state!=='idle'||videoJob||studioCapturing){
    e.target.value='';
    toast('収録・動画書き出しが終わってから読み込んでください');
    return
  }
  const added=[];

  try{
    toast('設定ファイルを確認しています…',120000);

    const pack=await readPackHeader(file);

    if(pack){
      const st=window.__otonohaStudio,
        studioBlobs={};
      {
        if(!st)throw Object.assign(Error(''),{userMessage:'映像側の準備中です。少し待ってからお試しください'});
        if(st.busy())throw Object.assign(Error(''),{userMessage:'動画の収録が終わってから読み込んでください'});
        for(const a of pack.head.assets)if(a.kind==='studio'){
          const blob=file.slice(pack.base+a.offset,pack.base+a.offset+a.size,a.type);
          if(blob.size!==a.size)throw Object.assign(Error(''),{userMessage:'ファイルが途中で切れています。書き出し直したファイルでお試しください'});
          studioBlobs[a.key]=new Blob([await blob.arrayBuffer()],{type:a.type})
        }
        await st.validate(studioBlobs)
      }
      if(!await askConfirm('現在の効果音・BGM・立ち絵・名義・降らせる画像・背景・台本・映像設定・歌枠ノート（3D のモデルと動きが入っているファイルなら、それも）を、読み込む内容ですべて置き換えますか？\n録音したテイクと収録済みの動画は残ります。','置き換える','すべての設定の読み込み（.live）')){
        toast('読み込みを取り消しました');
        return
      }

      const incoming=pack.head.config,
        map=new Map(),
        assets=pack.head.assets||[],
        progCovers={};
      let n=0,
        cover=null;
      const total=assets.filter(a=>a.kind==='audio').length;

      for(const a of assets){
        const blob=file.slice(pack.base+a.offset,pack.base+a.offset+a.size,a.type);

        if(blob.size!==a.size)throw Object.assign(Error(''),{userMessage:'ファイルが途中で切れています。書き出し直したファイルでお試しください'});

        if(a.kind==='studio'||a.kind==='vrm')continue;
        if(a.kind==='cover'){
          const cb=new Blob([await blob.arrayBuffer()],{type:a.type});
          if(a.key==='default')cover=cb;else progCovers[a.key]=cb;
          continue
        }

        const nid=id();
        added.push(nid);
        await putAsset(nid,new Blob([await blob.arrayBuffer()],{type:a.type}));
        map.set(a.key,nid);
        if(a.kind==='audio')toast(`音源を取り込み中 ${++n}/${total}`,120000);
      }

      for(const item of [...(incoming.sounds||[]),...(incoming.bgms||[])]){
        item.assetId=item.assetId&&map.get(item.assetId)||null;
        if(item.imageId)item.imageId=map.get(item.imageId)||null
      }

      incoming.rec??={...REC_DEFAULTS};
      incoming.rec.effectImageAsset=map.get(EFFECT_ASSET)||null;
      await applyImported(incoming,n,cover,progCovers);
      if(pack.head.look)lookCommit(lookSanitize(pack.head.look));
      liveKeepDevice(pack.head);
      await st.apply(pack.head.studio,studioBlobs);
      // 3D のモデル・動き（このファイルに入っているときだけ、いまのものと入れ替える。前の版の .live には入っていない）
      if(typeof pack.head.vrm==='string'&&pack.head.vrm.length<2e6){
        let ok=false;try{const o=JSON.parse(pack.head.vrm);ok=!!o&&typeof o==='object'&&!Array.isArray(o)}catch(_){}
        if(ok){
          let nv=0;
          const keep=new Set();
          for(const a of pack.head.assets)if(a.kind==='vrm'){
            const blob=file.slice(pack.base+a.offset,pack.base+a.offset+a.size);
            if(blob.size!==a.size)throw Object.assign(Error(''),{userMessage:'ファイルが途中で切れています。書き出し直したファイルでお試しください'});
            await putAsset(a.key,new Blob([await blob.arrayBuffer()],{type:'model/gltf-binary'}));keep.add(a.key);nv++
          }
          for(const k of liveVrmIds(liveVrmRaw()))if(!keep.has(k))try{await deleteAsset(k)}catch(_){}
          if(window.__otonohaVrmForget)window.__otonohaVrmForget();
          try{localStorage.setItem(LIVE_VRM_LS,pack.head.vrm)}catch(_){}
          // 3D のページで読み込んだときは、モデルを入れ替えるため開き直す
          if(OTONOHA_TARGET==='3d'){toast('3D のモデルと動きを入れ替えるため、ページを開き直します',4000);setTimeout(()=>location.reload(),2500)}
          if(nv)setTimeout(()=>toast('3D のモデルと動き（'+nv+'件）も読み込みました。3D のページを開いている場合は、開き直すと反映されます',8000),10400)
        }
      }
      if(liveLocalOn()&&pack.head.local){const n=liveLocalRestore(pack.head.local);if(n)setTimeout(()=>toast('このブラウザだけの設定（歌枠管理シートのつなぎ先・YouTube の鍵・3D の設定など）も戻しました。3D のページを開いている場合は、開き直すと反映されます',8000),5200)}
      return;
    }
    throw Object.assign(Error(''),{userMessage:'配信処オトノハの設定ファイル（.live）ではありません'});
   }catch(err){
    console.error(err);
    for(const k of added)await deleteAsset(k);
    toast('設定ファイルを読み込めませんでした（'+errText(err)+'）',9000)
  }
 finally{
    e.target.value=''
  }
};
