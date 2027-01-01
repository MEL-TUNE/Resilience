/* 設定画面の入力と値の結び付け（renderValues）、企画メモ（台本・段落） */

  const bindings={
    studioThreshold:'threshold',
    studioHold:'hold',
    studioMouthMode:'mouthMode',
    studioFlapMin:'flapMin',
    studioFlapMax:'flapMax',
    studioBlink:'blink',
    studioScale:'scale',
    studioX:'x',
    studioY:'y',
    studioBounce:'bounce',
    studioEffect:'effect',
    studioCount:'count',
    studioSpeed:'speed',
    studioFxSize:'fxSize',
    studioFxOpacity:'fxOpacity',
    studioBg:'bg',
    planTitle:'title',
    planCue:'cue',
    planPrompt:'prompt',
    planScript:'script',
    planShow:'show',
    studioMotionAmt:'motionAmt',
    studioMotionSing:'motionSing',
    studioMotionSingSpeed:'motionSingSpeed',
    studioMotionHop:'motionHop',
    studioMotionShake:'motionShake',
    studioMotionWander:'motionWander',
    studioMotionIya:'motionIya',
    studioMotionHopSpeed:'motionHopSpeed',
    studioMotionShakeSpeed:'motionShakeSpeed',
    studioMotionWanderSpeed:'motionWanderSpeed',
    studioMotionIyaSpeed:'motionIyaSpeed',
    studioImageMotion:'imageMotion'
  };

  // 0.13.17：どれか一つが失敗しても、ほかの欄は作る（前は途中で止まり、後ろの欄、たとえば本番の「企画」のボタンが出なかった）
  function rvTry(name,f){try{f()}catch(e){otonohaErr(name,e)}}
  function renderValues(){
    rvTry('効果の一覧',renderEffectOptions);
    rvTry('設定の値',()=>{
      for(const [id,k]of Object.entries(bindings)){
        const el=E(id);
        if(!el)continue;
        if(el.type==='checkbox')el.checked=state[k];else el.value=state[k]
      }
      E('thresholdValue').textContent=state.threshold+' dB';
      E('holdValue').textContent=state.hold+' ms';
      const sv=E('scaleVal');
      if(sv)sv.textContent=Math.round(state.scale)+'%';
      const yv=E('yVal');
      if(yv)yv.textContent=Math.round(state.y)+'%'
    });
    rvTry('口パクの値',renderFlapValues);
    rvTry('台本',renderParagraph);
    rvTry('歌枠ノート',renderSongs);
    rvTry('セリフ・サイコロ・ルーレット',renderPlays);
    rvTry('スロット',renderSlot);
    rvTry('お題帳',renderTopics);
    rvTry('本番の企画',renderPon);
    rvTry('降らせるものの前後',renderFxLay);
    rvTry('カットイン',renderCutins);
    rvTry('背景の一覧',renderBgList);
    rvTry('AI観客席',renderAud);
    rvTry('ボイス録り',renderVoiceRec);
    rvTry('カラオケ',renderKara);
    rvTry('歌の目安',songThRender);
    rvTry('キャラクター',renderCharUI);
    rvTry('場面の画面',()=>renderSceneForm?.());
    rvTry('動きの書き出し',renderMotionOut)
  }

  for(const[id,k]of Object.entries(bindings)){
    const el=E(id);
    el.addEventListener('input',()=>{
      state[k]=el.type==='checkbox'?el.checked:el.type==='range'?Number(el.value):el.value;
      if(k==='script')paragraph=0;
      E('thresholdValue').textContent=state.threshold+' dB';
      E('holdValue').textContent=state.hold+' ms';
      if(k==='flapMin'&&state.flapMax<state.flapMin){state.flapMax=state.flapMin;E('studioFlapMax').value=state.flapMax}
      if(k==='flapMax'&&state.flapMin>state.flapMax){state.flapMin=state.flapMax;E('studioFlapMin').value=state.flapMin}
      renderFlapValues();
      if(k==='script')renderParagraph();
      save()
    })
  }

  function renderFlapValues(){
    E('flapMinValue').textContent=state.flapMin+' ms';
    E('flapMaxValue').textContent=state.flapMax+' ms'
  }

  function paragraphs(){
    return state.script.split(/\n\s*\n/).map(x=>x.trim()).filter(Boolean)
  }

  function renderParagraph(){
    const p=paragraphs();
    paragraph=Math.max(0,Math.min(paragraph,Math.max(0,p.length-1)));
    E('planCurrent').textContent=p.length?`${paragraph+1} / ${p.length}\n\n${p[paragraph]}`:'台本を入力すると、段落ごとに確認できます。';
    E('planNext').disabled=paragraph>=p.length-1
  }

  E('planNext').onclick=()=>{
    paragraph++;
    renderParagraph()
  };
  E('planReset').onclick=()=>{
    paragraph=0;
    renderParagraph()
  };

  async function copy(text){
    try{
      await navigator.clipboard.writeText(text);
      toast('コピーしました')
    }catch{
      const t=document.createElement('textarea');
      t.value=text;
      document.body.append(t);
      t.select();
      const ok=document.execCommand('copy');
      t.remove();
      toast(ok?'コピーしました':'コピーできませんでした。本文を選択してコピーしてください',4000)
    }
  }

  E('planCopy').onclick=()=>copy(`企画：${state.title||'未設定'}\n進行：${state.cue||'未設定'}\n\n${state.prompt}\n\n【台本・ここまでの内容】\n${state.script}\n\nこれは配信・収録用の企画です。上の指定に沿って、次の応答・進行案を作成してください。`);
