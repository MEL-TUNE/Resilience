/* 四季・羽の演出の部品（0.13.21）：大きめのもの（big）・小さな光（small）・転がる木の実（roll、秋だけ）に分け、
   それぞれ、出る割合・大きさ・動き・後ろだけ・使う画像（6枚まで）を変えられる。
   設定は state.fxSeason[季節].parts、画像は 'fxs-季節-部品-番号'。はじめの値と動きは fxPartDefs（01-sanitize.js）。
   羽の絵（featherSprite）は、ここで描いて控えておく */

  const isSeason=e=>!!fxPartDefs()[e];
  const FX_PART_NAME={big:'大きめのもの',small:'小さな光',roll:'転がる木の実'},
    FX_MOTION_NAME={flutter:'はらはら舞う',leaf:'ゆらゆら落ちる',feather:'羽のように漂う',snow:'ゆっくり降る',rise:'下から浮かぶ',roll:'下を転がる'};
  function fxsId(fx,part,n){return 'fxs-'+fx+'-'+part+'-'+n}
  function seasonImageIds(){return Object.entries(fxPartDefs()).flatMap(([fx,d])=>Object.keys(d).flatMap(k=>[0,1,2,3,4,5].map(n=>fxsId(fx,k,n))))}
  function fxParts(fx){
    const s=state.fxSeason&&state.fxSeason[fx];
    if(!s)return null;
    return s.parts||(s.parts=fxPartsClean(fx))
  }
  // p が、どの部品を受け持つか。割合どおりに、まんべんなく割り当てる
  function fxPartOf(p,parts){
    let sum=0;for(const k in parts)sum+=parts[k].w;
    if(!sum)return '';
    let u=even(p.i,.4142135624)*sum;
    for(const k in parts){if(u<parts[k].w)return k;u-=parts[k].w}
    return Object.keys(parts)[0]
  }
  function fxPartPics(fx,part){const a=[];for(let n=0;n<6;n++){const im=images[fxsId(fx,part,n)];if(im)a.push(im)}return a}
  // 登録した画像のどれを出すか。「はじめの絵も混ぜる」なら、半分は null（はじめの絵）
  function fxPartPic(p,part,pics){
    if(!pics.length)return null;
    return pics[Math.floor(even(p.i,.7320508076)*pics.length*(part.mix?2:1))]||null
  }

  // ---- 羽の絵：軸から、先へ向かって細い毛を並べて描く（横向き・根もとが左）
  const featherC=[];
  function featherSprite(v){
    if(featherC[v])return featherC[v];
    const c=document.createElement('canvas');c.width=512;c.height=224;
    const x=c.getContext('2d'),bend=[34,-22,16,-38][v],wide=[72,58,82,64][v],tint=['#ffffff','#f3f8ff','#fff3f6','#fdf9ee'][v],edge=['#a9b9cc','#9db6d6','#d3aebb','#c9bb9a'][v];
    const P=t=>({x:18+t*470,y:112+bend*(4*t*(1-t)-.5)}),A=t=>Math.atan2(bend*4*(1-2*t),470);
    x.lineCap='round';
    for(const pass of [0,1])for(const side of [-1,1])for(let n=0;n<190;n++){
      const t=.15+.85*n/189,q=P(t),a=A(t),k=rnd(n*.37+v*11+side);
      // 幅：根もと側でふくらみ、先で細くなる。ところどころ毛が割れて短い
      let len=wide*Math.pow(Math.sin(Math.PI*Math.pow(.06+.94*(1-t),.72)),.75)*(side<0?1:.74)*(.94+k*.1);
      if(rnd(Math.floor(n/5)*2.1+v*5+side*3)>.93)len*=.8;
      const lean=a+side*(.62+.5*(1-t)),ex=q.x+Math.cos(lean)*len,ey=q.y+Math.sin(lean)*len,mx=q.x+Math.cos(lean+side*.35)*len*.55,my=q.y+Math.sin(lean+side*.35)*len*.55;
      x.globalAlpha=pass?.5:.34;x.strokeStyle=pass?tint:edge;x.lineWidth=pass?2.6:4.2;
      x.beginPath();x.moveTo(q.x,q.y);x.quadraticCurveTo(mx,my,ex,ey);x.stroke()
    }
    // 根もとの綿毛
    for(let n=0;n<46;n++){
      const t=.09+rnd(n*1.3+v)*.13,q=P(t),s=n%2?1:-1,l=16+rnd(n*2.7+v)*30,a=A(t)+s*(1+rnd(n*3.1)*.9);
      x.globalAlpha=.42;x.strokeStyle=n%3?tint:edge;x.lineWidth=1.3;
      x.beginPath();x.moveTo(q.x,q.y);x.quadraticCurveTo(q.x+Math.cos(a)*l*.6,q.y+Math.sin(a)*l*.6,q.x+Math.cos(a-s*.7)*l,q.y+Math.sin(a-s*.7)*l);x.stroke()
    }
    // 軸
    for(const [w,col,al] of [[4.4,edge,.75],[2.2,'#fffdf7',.95]]){
      x.globalAlpha=al;x.strokeStyle=col;
      for(let n=0;n<40;n++){const a=P(n/41),b=P((n+1.1)/41);x.lineWidth=w*(1-n/46);x.beginPath();x.moveTo(a.x,a.y);x.lineTo(b.x,b.y);x.stroke()}
    }
    return featherC[v]=c
  }

  // はじめの絵を描く（原点に。size は基準の半径）
  function drawFxDefault(cx,fx,part,p,size){
    const put=(im,span)=>{const f=span/Math.max(im.width,im.height);cx.drawImage(im,-im.width*f/2,-im.height*f/2,im.width*f,im.height*f)};
    if(part==='small'){
      const im=fx==='winter'&&autumnPics.snow[snowIdx(p,'mote')];
      if(im)put(im,size*3.4);else drawElegantMotif(cx,'mote',size,p.variant===1?1:0);
      return
    }
    if(fx==='feather'){put(featherSprite(p.i%4),size*4.8);return}
    const kind=fx==='spring'?(p.variant===2&&p.i%9===2?'blossom':'petal'):fx==='summer'?'bubble':fx==='winter'?'snow':part==='roll'?'acorn':'leaf';
    const im=fx==='winter'?autumnPics.snow[snowIdx(p,kind)]:fx==='autumn'?autumnPics[kind==='leaf'?'leaf':'nut'][autumnIdx(p,kind)]:null;
    if(im)put(im,size*(kind==='snow'?2.6:kind==='leaf'?2.7:2.3));else drawElegantMotif(cx,kind,size,p.variant===1?1:0)
  }

  // ---- 設定の欄
  function fxPartCounts(){
    const fx=state.effect,ps=fxParts(fx),n={};if(!ps)return n;
    for(const k in ps)n[k]=0;
    for(let i=0;i<state.count;i++){const k=fxPartOf(particles[i],ps);if(k)n[k]++}
    return n
  }
  function fxPartNums(){
    const n=fxPartCounts(),ps=fxParts(state.effect)||{};
    for(const o of document.querySelectorAll('#fxParts [data-fxn]'))o.textContent=ps[o.dataset.fxn].w+'（約'+(n[o.dataset.fxn]||0)+'個）';
    for(const o of document.querySelectorAll('#fxParts [data-fxs]'))o.textContent=ps[o.dataset.fxs].s+'%'
  }
  function renderFxParts(){
    const box=E('fxParts'),fx=state.effect,defs=fxPartDefs()[fx];
    document.body.toggleAttribute('data-fxs',!!defs);
    if(!defs){box.replaceChildren();return}
    const ps=fxParts(fx),el=(t,o={},...c)=>{const n=Object.assign(document.createElement(t),o);n.append(...c);return n};
    box.replaceChildren(...Object.keys(defs).map(k=>{
      const P=ps[k],name=FX_PART_NAME[k],f=el('fieldset',{className:'scene-set fx-part'},el('legend',{textContent:name}));
      f.dataset.part=k;
      const slide=(label,key,min,max,step,out)=>{
        const o=el('output'),r=el('input',{type:'range',min,max,step,value:P[key]});o.dataset[out]=k;r.dataset.k=key;r.setAttribute('aria-label',name+'：'+label);
        r.oninput=()=>{P[key]=Number(r.value);fxPartNums();save()};
        return el('label',{className:'studio-field'},label+' ',o,r)
      };
      f.append(el('div',{className:'studio-inline'},slide('出る割合','w',0,100,1,'fxn'),slide('大きさ','s',20,300,5,'fxs')));
      const row=el('div',{className:'fx-part-row'});
      if(k!=='roll'){
        const s=el('select',{},...Object.entries(FX_MOTION_NAME).filter(([m])=>m!=='roll').map(([m,l])=>new Option(l+(m===defs[k].mo?'（はじめの動き）':''),m)));
        s.value=P.mo||defs[k].mo;s.setAttribute('aria-label',name+'：動き');
        s.onchange=()=>{P.mo=s.value===defs[k].mo?'':s.value;save()};row.append(el('label',{},'動き ',s))
      }
      const chk=(key,label)=>{const c=el('input',{type:'checkbox',checked:P[key]});c.dataset.k=key;c.onchange=()=>{P[key]=c.checked;save()};return el('label',{},c,' '+label)};
      const b=chk('b','立ち絵の後ろだけに降らせる');b.dataset.sysNot='';row.append(b);
      f.append(row);
      // 画像
      const have=[0,1,2,3,4,5].filter(n=>images[fxsId(fx,k,n)]),pics=el('div',{className:'fx-part-pics'});
      const thumb=(draw)=>{const c=el('canvas',{width:96,height:96});draw(c.getContext('2d'));return c};
      if(!have.length||P.mix)pics.append(el('figure',{title:'はじめの絵'},thumb(x=>{x.translate(48,48);drawFxDefault(x,fx,k,{i:0,variant:0},k==='small'?15:fx==='feather'?19:27)}),el('figcaption',{textContent:'はじめの絵'})));
      for(const n of have){
        const id=fxsId(fx,k,n),im=images[id],del=el('button',{type:'button',className:'fx-remove',textContent:'外す'});
        del.setAttribute('aria-label',name+'：「'+(state.assetNames[id]||'画像')+'」を外す');del.onclick=()=>removeAsset(id);
        pics.append(el('figure',{title:state.assetNames[id]||''},thumb(x=>{const q=88/Math.max(im.width,im.height),w=im.width*q,h=im.height*q;x.drawImage(im,48-w/2,48-h/2,w,h)}),del))
      }
      const file=el('input',{type:'file',accept:'image/png,image/webp,image/jpeg',multiple:true,hidden:true}),add=el('button',{type:'button',textContent:have.length?'＋ 画像を足す':'＋ 好きな画像に入れ替える',disabled:have.length>=6});
      file.setAttribute('aria-label',name+'の画像');
      add.onclick=()=>file.click();
      file.onchange=()=>fxPartAdd(fx,k,[...file.files]);
      f.append(pics,el('div',{className:'studio-row'},add,file,...(have.length?[(()=>{const m=chk('mix','はじめの絵も混ぜる');m.querySelector('input').addEventListener('change',renderFxParts);return m})()]:[])));
      return f
    }));
    fxPartNums()
  }
  async function fxPartAdd(fx,k,files){
    let n=0;
    try{
      if(!ready)throw Error('保存領域の準備中です。少し待ってください');
      for(const f of files){
        const slot=[0,1,2,3,4,5].find(i=>!images[fxsId(fx,k,i)]);
        if(slot===undefined)throw Error('画像は6枚までです（'+n+'枚を登録しました）');
        await installAsset(fxsId(fx,k,slot),f,f.name);n++
      }
      if(n)toast(FX_PART_NAME[k]+'の画像を登録しました（'+n+'枚）')
    }catch(e){toast(e.message||String(e),5000)}
    renderFxParts()
  }
  E('studioCount').addEventListener('input',fxPartNums);
