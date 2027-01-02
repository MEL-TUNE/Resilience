/* 映像の向き・立ち絵の動きボタン・画像生成AI用のプロンプト */

  function applyAspect(){
    const a=state.aspect;
    // 0.13.7：3d.html は映像そのものを 1920×1080（縦は 1080×1920）で作れる（state.res3d。はじめは 1080）。
    // 文字・飾り・マスコットは画面の大きさに合わせて描くので、並び方は変わらない
    // 0.13.9：立ち絵（2D）のページも選べる（state.res2d。はじめは 720。1080 にすると、配信ソフトで広げずに済むぶん、絵がくっきりする）
    const R=(OTONOHA_TARGET==='3d'?state.res3d!==720:state.res2d===1080)?1.5:1;
    W=Math.round((a==='portrait'?720:a==='x34'?960:1280)*R);
    H=Math.round((a==='landscape'?720:1280)*R);
    if(canvas.width!==W||canvas.height!==H){
      canvas.width=W;
      canvas.height=H;
      for(const p of particles)p.beh=''
    }
    // 配信（OBS）用のページでは 3:4 を使わない（収録用のページで選んだときは、縦 9:16 で出す）
    if(OTONOHA_TARGET==='obs'&&state.aspect==='x34')state.aspect='portrait';
    document.body.dataset.studioAspect=state.aspect;
    E('studioAspect').value=state.aspect;
    applyPerfLabel();
    renderLive()
  }

  E('studioAspect').onchange=e=>{
    if(mediaRecorder&&mediaRecorder.state!=='inactive'){
      e.target.value=state.aspect;
      toast('収録中は映像の向きを変えられません');
      return
    }
    const next=['portrait','x34'].includes(e.target.value)?e.target.value:'landscape';
    if(next===state.aspect)return;
    // いまの向きの立ち絵・マスコットの位置を残して、次の向きの位置に戻す
    const prev=state.aspect;
    aspectStash(prev);
    state.aspect=next;
    aspectRestore(next,prev);
    aspPrefSet(next);
    save();
    applyAspect();
    renderValues();
    renderMascotUI();
    renderBgList();
    if(outputWindow&&!outputWindow.closed)try{
      {outputWindow.__fitDone=false;fitOutputWindow()}
    }catch(_){}
    toast((W>H?'横向き':state.aspect==='x34'?'3:4':'縦向き')+'（'+W+'×'+H+'）にしました')
  };

  // 選んだ動きは設定に残す（読み込み直しても、直立に戻らない）
  function setMotion(m){
    motion=MOTION_LABEL[m]?m:'still';
    if(state.motion!==motion){state.motion=motion;save()}
    document.querySelectorAll('[data-motion]').forEach(b=>{
      const on=b.dataset.motion===motion;
      b.classList.toggle('selected',on);
      b.setAttribute('aria-pressed',String(on))
    })
  }

  document.querySelectorAll('[data-motion]').forEach(b=>b.onclick=()=>setMotion(b.dataset.motion));

  const PROMPT_GUIDE={
    flutter:'薄く平たい形。真上からやや斜め上に見た向き。回転したり裏返ったりしても不自然に見えない、左右対称に近い輪郭。',
    leaf:'葉や花びらのように平たい形。柄や茎を下側に短く残す。左右に揺れながら落ちても自然な向き。',
    feather:'羽や綿毛のように、細長くて軽い形。真横に寝かせた向きで、根もとを左、先を右にする。軸をゆるく弓なりに反らせる。',
    rise:'丸みのある形。真正面から見た向き。回転しても見た目がほぼ変わらない形。',
    snow:'小さく軽そうな形。中心から放射状、または中心対称に近い輪郭。',
    roll:'真横から見た向き。重心が画像のちょうど中心に来るよう配置し、転がって回転しても不自然に見えない丸みのある輪郭。'
  };

  function imagePrompt(){
    const motif=E('promptMotif').value.trim()||'（モチーフ名）',
      mv=E('promptMotion').value,
      color=E('promptColor').value.trim();
    return `配信画面の演出で、画面上を舞わせる「${motif}」の素材画像を1枚作ってください。

【必須条件】
・背景は完全な透過（透過PNG）。白い背景や市松模様を描き込まない
・${motif}を1つだけ、画像の中央に配置し、上下左右に約10％の余白を残して全体を収める
・正方形、1024×1024
・文字、ロゴ、枠線、署名、地面の影、背景の小物は入れない

【画風】
・大人向けアニメイラストの繊細な立ち絵と並べても浮かない、上品で洗練された描写
・細い線、またはごく淡い輪郭。太い黒の縁取り、原色のベタ塗り、幼児向けクリップアート調にはしない
・淡い陰影、柔らかな反射光、ほんのりとした透明感
・画面では直径20〜80ピクセルほどの小ささで表示されるため、縮小してもシルエットが判別できる形にする

【形と向き】
${PROMPT_GUIDE[mv]||PROMPT_GUIDE.flutter}

【色】
${color||'モチーフ本来の色を、彩度をやや抑えて上品に'}

色や形の違うバリエーションが欲しいときは、1枚の画像に並べず、別々の画像として1枚ずつ作ってください。`
  }

  E('promptMotion').value='flutter';
  E('promptCopy').onclick=()=>copy(imagePrompt());
  E('promptPreview').onclick=()=>{
    E('promptOut').textContent=imagePrompt();
    E('promptOut').hidden=false
  };
