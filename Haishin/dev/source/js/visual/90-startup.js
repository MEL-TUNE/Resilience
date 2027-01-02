/* 起動処理 */

  applyPerf();
  renderMotionOut();
  renderMascotUI();
  renderExprUI();
  if(document.body.dataset.app==='radio')window.__otonohaAppChanged('radio');

  renderValues();
  applyAspect();
  setMotion(state.motion);
  renderAssetSlots();
  renderSceneForm();
  renderScene();
  listSinks();
  setMode('live');
  if(document.body.dataset.app==='live')window.__otonohaAppChanged('live');
  scheduleFrame();

  (async()=>{
    // 保存領域は音声側が開く（開き直しを含めて最大20秒ほど）。それまで待つ
    for(let i=0;i<440&&!db;i++)await new Promise(r=>setTimeout(r,50));
    if(!db){
      toast('保存領域が利用できませんでした',5000);
      return
    }
    ready=true;
    if(stateRawBackup&&!db.memory)try{
      const k='backup:visual-state-fmt'+stateRawFmt;
      if(!(await getAsset(k)))await putAsset(k,stateRawBackup);
      if(stateRawFmt>STATE_FMT)toast('新しい版で保存された映像設定を読み込みました。元の設定はブラウザ内に控えています',8000)
    }catch(_){}
    for(const id of new Set([...PARTICLE_IDS,'background',...presetImageIds(),...seasonImageIds(),'scene-standby','scene-away','scene-end',...DECO_IMG_IDS,...(state.mascots||[]).map(m=>'msc-'+m.id)]))try{
      const b=await getAsset(ASSET+id);
      if(b)await installAsset(id,b,state.assetNames[id],false)
    }catch(err){
      toast(assetName(id)+'を復元できませんでした',4000)
    }
    renderDecoImgs();
    ensureProfiles();
    await loadAllChars();
    activateChar(state.charId,true);
    // このページの組が前に使っていた向きに戻す（別の組のページが最後に保存していたとき）
    {const pref=aspPrefGet();if(!pref)aspPrefSet(state.aspect);else if(pref!==state.aspect&&!(OTONOHA_TARGET==='obs'&&pref==='x34')){const from=state.aspect;aspectStash(from);state.aspect=pref;aspectRestore(pref,from);applyAspect();renderValues();renderMascotUI()}}
    syncBgmProfiles(true);
    renderStoredVideos();
    renderMascotUI();
    renderExprUI();
    renderAssetSlots();
    cutWarm()
  })();

  // ---- 0.11.15：同じブラウザで開いている別のページ（全部入り・obs.html・rec.html）との設定のそろえ
  // 以前は、ページごとに読み込んだときの設定を持ち続け、どこかのページで保存が起きると、そのページの古い設定で丸ごと上書きしていた。
  // そのため、全部入りでマスコットの位置・大きさを直しても、開いたままの obs.html などで何か操作すると、元に戻ってしまっていた。
  // いまは、別のページが保存したら（storage の知らせ）、こちらもその設定に入れ替えて、画面を描き直す。
  // こちらにまだ書いていない変更があるときは、こちらを優先する（まもなく書くので、相手がそれを受け取る）。
  // 収録中は、映像の大きさなどが途中で変わらないよう、終わってから取り込む
  let adoptLater=null;
  function adoptSaved(raw){
    let saved=null;try{saved=JSON.parse(raw)}catch(_){return}
    if(!saved||typeof saved!=='object'||Array.isArray(saved))return;
    if(saveTm)return;
    if(studioCapturing||(typeof captureStarting!=='undefined'&&captureStarting)){adoptLater=raw;return}
    let clean;try{clean=sanitize({...defaults,...migrateState(saved)})}catch(_){return}
    const old=state,oldAsp=state.aspect;
    stateAdopting=true;
    try{
      state=clean;
      // 別の組のページ（3D のページ⇔立ち絵のページ）が書いた設定なら、こちらの向きのまま取り込む（向きを変えたときと同じ控え・換算で戻す）
      if(saved.aspGroup&&saved.aspGroup!==ASP_GROUP&&state.aspect!==oldAsp){const from=state.aspect;aspectStash(from);state.aspect=oldAsp;aspectRestore(oldAsp,from)}
      if(state.aspect!==oldAsp)applyAspect();
      applyPerf();
      setMotion(state.motion);
      ensureProfiles();
      activateChar(state.charId,true);
      for(const f of [renderMotionOut,renderMascotUI,renderExprUI,renderValues,renderSceneForm,renderScene,renderAssetSlots,
        typeof renderEffectOptions==='function'&&renderEffectOptions,typeof seasonLoad==='function'&&seasonLoad,
        typeof renderDecoImgs==='function'&&renderDecoImgs,typeof renderManpuOpts==='function'&&renderManpuOpts,
        typeof renderBgList==='function'&&renderBgList,typeof renderCharUI==='function'&&renderCharUI,
        typeof renderSongs==='function'&&renderSongs,typeof renderDeckSet==='function'&&renderDeckSet,
        typeof renderTelop==='function'&&renderTelop,typeof renderTopics==='function'&&renderTopics,
        typeof renderPlays==='function'&&renderPlays,typeof renderKk==='function'&&renderKk,typeof renderLive==='function'&&renderLive])
        if(typeof f==='function')try{f()}catch(_){}
    }finally{stateAdopting=false}
    // 別のページで増えたマスコット・キャラクターの画像を読み込む
    (async()=>{
      for(const m of state.mascots||[])if(!images['msc-'+m.id])try{const b=await getAsset(ASSET+'msc-'+m.id);if(b)await installAsset('msc-'+m.id,b,state.assetNames['msc-'+m.id],false)}catch(_){}
      let more=false;
      for(const cid of Object.keys(state.chars||{}))if(!old.chars?.[cid]){more=true;try{await loadChar(cid)}catch(_){}}
      if(more){applyCharImages();renderMascotUI()}
    })()
  }
  window.addEventListener('storage',e=>{if(e.key===KEY_S&&e.newValue&&e.storageArea===localStorage)adoptSaved(e.newValue)});
  // 収録が終わったら、待たせていた分を取り込む
  setInterval(()=>{if(adoptLater&&!studioCapturing&&!(typeof captureStarting!=='undefined'&&captureStarting)){const r=adoptLater;adoptLater=null;adoptSaved(r)}},2000);
