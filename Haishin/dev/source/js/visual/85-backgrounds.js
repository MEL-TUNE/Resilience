/* 背景画像：名義ごと・映像の向き（横 16:9／縦 9:16／3:4）ごとに20枚まで（0.11.21で10枚から）。位置と拡大は画像ごとに保存する */

  const BG_MAX=20,BG_ASPECTS={landscape:'横 16:9',portrait:'縦 9:16',x34:'3:4'};
  const bgLoading=new Set(),bgThumbs=new Map(),bgMiss=new Map();
  function bgProf(){const p=curProfile();if(!p)return null;if(!p.bgs||typeof p.bgs!=='object')p.bgs={};if(!p.bgSel||typeof p.bgSel!=='object')p.bgSel={};return p}
  function bgList(p=bgProf(),asp=state.aspect){if(!p)return [];if(!Array.isArray(p.bgs[asp]))p.bgs[asp]=[];return p.bgs[asp]}
  function bgCur(){const p=bgProf();if(!p)return null;const l=bgList(p);return l.find(b=>b.id===p.bgSel[state.aspect])||l[0]||null}
  // 画像は使うときに読み込む（全名義・全部の向きを最初に読み込むと重くなるため）
  function bgImage(b){
    const id='bgi-'+b.id;
    if(images[id])return images[id];
    // 保存場所に画像がなかったとき・読めなかったときは、5秒おいてから探し直す（毎コマ探しに行かない）
    const miss=bgMiss.get(id);
    if(!bgLoading.has(id)&&ready&&!(miss&&performance.now()-miss<5000)){
      bgLoading.add(id);
      getAsset(ASSET+id).then(async blob=>{if(blob){images[id]=await decode(blob);assetBlobs[id]=blob;bgMiss.delete(id)}else bgMiss.set(id,performance.now())}).catch(()=>{bgMiss.set(id,performance.now())}).finally(()=>bgLoading.delete(id))
    }
    return null
  }
  // 縦横同じ倍率で、枠いっぱいに敷く（はみ出した分は、位置の指定で見せる場所を選ぶ）
  function coverImgAt(cg,im,b){
    const z=Math.max(100,Math.min(300,b.z||100))/100,s=Math.max(W/im.width,H/im.height)*z,dw=im.width*s,dh=im.height*s;
    cg.drawImage(im,(W-dw)*(b.x??50)/100,(H-dh)*(b.y??50)/100,dw,dh)
  }
  async function bgThumb(b){
    if(bgThumbs.has(b.id))return bgThumbs.get(b.id);
    // 起動直後で保存場所の準備がまだなら、整うまで待つ（0.10.6）
    for(let i=0;i<100&&!db;i++)await new Promise(r=>setTimeout(r,50));
    let blob=assetBlobs['bgi-'+b.id];
    if(!blob&&db)try{blob=await getAsset(ASSET+'bgi-'+b.id)}catch(_){}
    if(!blob)return '';
    const u=URL.createObjectURL(blob);bgThumbs.set(b.id,u);return u
  }
  function renderBgList(){
    const p=bgProf();
    if(!p||!E('bgList'))return;
    const l=bgList(p),cur=bgCur();
    E('bgWhere').textContent='名義「'+p.name+'」・'+BG_ASPECTS[state.aspect]+'の背景（'+l.length+'/'+BG_MAX+'枚）';
    E('bgList').replaceChildren(...l.map(b=>{
      const btn=document.createElement('button');btn.type='button';btn.className='bg-item'+(cur&&b.id===cur.id?' selected':'');
      btn.setAttribute('aria-pressed',String(!!cur&&b.id===cur.id));btn.title=b.name;
      const im=document.createElement('img');im.alt='';bgThumb(b).then(u=>{if(u)im.src=u});
      const sp=document.createElement('span');sp.textContent=b.name;
      btn.append(im,sp);
      btn.onclick=()=>{p.bgSel[state.aspect]=b.id;state.bg='image';E('studioBg').value='image';syncChar();save();renderBgList()};
      // 0.11.23：つかんで動かして並べ替える（パソコン）。落とした画像の前に入れる
      btn.draggable=true;btn.dataset.id=b.id;
      btn.ondragstart=e=>{e.dataTransfer.setData('text/plain',b.id);e.dataTransfer.effectAllowed='move';btn.classList.add('dragging')};
      btn.ondragend=()=>btn.classList.remove('dragging');
      btn.ondragover=e=>{e.preventDefault();e.dataTransfer.dropEffect='move';btn.classList.add('drop-to')};
      btn.ondragleave=()=>btn.classList.remove('drop-to');
      btn.ondrop=e=>{e.preventDefault();btn.classList.remove('drop-to');const id=e.dataTransfer.getData('text/plain');if(id&&id!==b.id)bgMoveTo(id,bgList(p).findIndex(x=>x.id===b.id))};
      return btn
    }));
    if(!l.length)E('bgList').append(Object.assign(document.createElement('span'),{className:'studio-mini',textContent:'まだ登録がありません'}));
    E('bgAdd').disabled=l.length>=BG_MAX;
    E('bgEdit').hidden=!cur;
    if(cur){
      for(const [id,k,df] of [['bgX','x',50],['bgY','y',50],['bgZ','z',100]]){E(id).value=cur[k]??df;E(id+'Val').textContent=(cur[k]??df)+'%'}
      E('bgName').value=cur.name;
      const i=l.indexOf(cur);E('bgPos').textContent=(i+1)+'/'+l.length+'番目';
      E('bgFirst').disabled=E('bgPrev').disabled=i<=0;E('bgNext').disabled=E('bgLast').disabled=i>=l.length-1
    }
    E('bgUseNote').hidden=state.bg==='image'||!l.length
  }
  E('bgAdd').onclick=()=>E('bgFile').click();
  E('bgFile').onchange=async e=>{
    const files=[...e.target.files];e.target.value='';
    const p=bgProf();if(!p||!files.length)return;
    const l=bgList(p);let n=0;
    for(const f of files){
      if(l.length>=BG_MAX){toast('1つの向きに登録できる背景画像は'+BG_MAX+'枚までです',4000);break}
      const id=Math.random().toString(36).slice(2,12);
      try{
        if(!ready)throw Error('保存領域の準備中です。少し待ってください');
        await installAsset('bgi-'+id,f,f.name);
        l.push({id,name:f.name.replace(/\.(png|webp|jpe?g)$/i,'').slice(0,40)||'背景',x:50,y:50,z:100});
        p.bgSel[state.aspect]=id;n++
      }catch(err){toast(err.message,5000)}
    }
    if(n){state.bg='image';E('studioBg').value='image';syncChar();save();renderBgList();toast(BG_ASPECTS[state.aspect]+'の背景画像を'+n+'枚登録しました',3000)}
  };
  for(const [id,k,lo,hi] of [['bgX','x',0,100],['bgY','y',0,100],['bgZ','z',100,300]])E(id).oninput=e=>{
    const b=bgCur();if(!b)return;b[k]=Math.max(lo,Math.min(hi,Math.round(Number(e.target.value))));E(id+'Val').textContent=b[k]+'%';save()
  };
  E('bgName').oninput=e=>{const b=bgCur();if(!b)return;b.name=e.target.value.slice(0,40)||'背景';save();clearTimeout(E('bgName')._t);E('bgName')._t=setTimeout(renderBgList,500)};
  E('bgDel').onclick=e=>armed(e.currentTarget,'もう一度押すと外す',async()=>{
    const p=bgProf(),b=bgCur();if(!p||!b)return;
    try{await deleteAsset(ASSET+'bgi-'+b.id)}catch(_){}
    delete images['bgi-'+b.id];delete assetBlobs['bgi-'+b.id];delete state.assetNames['bgi-'+b.id];
    if(bgThumbs.has(b.id)){URL.revokeObjectURL(bgThumbs.get(b.id));bgThumbs.delete(b.id)}
    p.bgs[state.aspect]=bgList(p).filter(x=>x!==b);
    p.bgSel[state.aspect]=p.bgs[state.aspect][0]?.id||'';
    save();renderBgList();toast('背景画像を外しました')
  });
  // ---- 並べ替え（0.11.23）。いまの名義・いまの向きの一覧の中で、id の背景画像を to 番目へ
  function bgMoveTo(id,to){
    const p=bgProf();if(!p)return;
    const l=bgList(p).slice(),from=l.findIndex(x=>x.id===id);if(from<0)return;
    to=Math.max(0,Math.min(l.length-1,to));if(to===from)return;
    const [b]=l.splice(from,1);l.splice(to,0,b);
    p.bgs[state.aspect]=l;save();renderBgList()
  }
  for(const [id,f] of [['bgFirst',()=>0],['bgPrev',i=>i-1],['bgNext',i=>i+1],['bgLast',(i,n)=>n-1]])
    E(id).onclick=()=>{const p=bgProf(),b=bgCur();if(!p||!b)return;const l=bgList(p);bgMoveTo(b.id,f(l.indexOf(b),l.length))};
  // .live 書き出し用：まだ読み込んでいない背景画像も渡す
  async function bgAllBlobs(){
    const out={};
    for(const p of state.profiles||[])for(const a of Object.keys(BG_ASPECTS))for(const b of (p.bgs?.[a]||[])){
      const id='bgi-'+b.id;if(assetBlobs[id])continue;
      try{const blob=await getAsset(ASSET+id);if(blob)out[id]=blob}catch(_){}
    }
    return out
  }
