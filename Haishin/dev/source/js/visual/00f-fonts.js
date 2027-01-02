/* 画面に出す文字のフォント（場面の文字・テロップ）。選ばれたときだけ Google Fonts から読む。見本の絵は font-samples.png（build.py が隣に置く） */
  // 並び順は font-samples.png のます目（2列）の順と同じ。mate＝漢字を持たない書体で、漢字だけを補う書体
  const SCENE_FONTS={
    hachimaru:{name:'丸文字（Hachi Maru Pop）',fam:'Hachi Maru Pop',weight:400,q:'Hachi+Maru+Pop',fb:'round',g:'pop'},
    mochiy:{name:'もちっとポップ（まるい太字）',fam:'Mochiy Pop One',weight:400,q:'Mochiy+Pop+One',fb:'round',g:'pop'},
    mochiyp:{name:'もちっとポップ・つめ（字間がせまい）',fam:'Mochiy Pop P One',weight:400,q:'Mochiy+Pop+P+One',fb:'round',g:'pop'},
    potta:{name:'ポッタ（ぽってり筆の丸）',fam:'Potta One',weight:400,q:'Potta+One',fb:'round',g:'pop'},
    otomanopee:{name:'おとまのぺ（はずむ太字）',fam:'Otomanopee One',weight:400,q:'Otomanopee+One',fb:'round',g:'pop',mate:'mochiyp'},
    rocknroll:{name:'ロックンロール（元気な丸み）',fam:'RocknRoll One',weight:400,q:'RocknRoll+One',fb:'round',g:'pop'},
    rampart:{name:'ランパート（白抜きの立体）',fam:'Rampart One',weight:400,q:'Rampart+One',fb:'round',g:'pop'},
    roundb:{name:'まるまるゴシック（太い丸）',fam:'M PLUS Rounded 1c',weight:800,q:'M+PLUS+Rounded+1c:wght@800',fb:'round',g:'pop'},
    lineseed:{name:'ラインシード（すっきり太字）',fam:'LINE Seed JP',weight:800,q:'LINE+Seed+JP:wght@800',fb:'round',g:'pop'},
    kiwi:{name:'やわらか丸（Kiwi Maru）',fam:'Kiwi Maru',weight:500,q:'Kiwi+Maru:wght@500',fb:'round',g:'soft'},
    zenmaru:{name:'ゼン丸ゴシック（やさしい丸）',fam:'Zen Maru Gothic',weight:500,q:'Zen+Maru+Gothic:wght@500',fb:'round',g:'soft'},
    zenmarub:{name:'ゼン丸ゴシック・極太',fam:'Zen Maru Gothic',weight:900,q:'Zen+Maru+Gothic:wght@900',fb:'round',g:'soft'},
    kosugi:{name:'コスギ丸（素直な丸）',fam:'Kosugi Maru',weight:400,q:'Kosugi+Maru',fb:'round',g:'soft'},
    huninn:{name:'粉圓（ころんとした細丸）',fam:'Huninn',weight:400,q:'Huninn',fb:'round',g:'soft'},
    yomogi:{name:'よもぎ（ふんわり手書き）',fam:'Yomogi',weight:400,q:'Yomogi',fb:'round',g:'hand'},
    kurenaido:{name:'くれないど（やわらかな手書き）',fam:'Zen Kurenaido',weight:400,q:'Zen+Kurenaido',fb:'round',g:'hand'},
    klee:{name:'クレー（えんぴつの手書き）',fam:'Klee One',weight:600,q:'Klee+One:wght@600',fb:'round',g:'hand'},
    yusei:{name:'ゆうせいマジック（ペンの手書き）',fam:'Yusei Magic',weight:400,q:'Yusei+Magic',fb:'round',g:'hand'},
    iansui:{name:'芫荽（ほそい手書き）',fam:'Iansui',weight:400,q:'Iansui',fb:'round',g:'hand'},
    marker:{name:'マーカー（ゆるいペン字）',fam:'LXGW Marker Gothic',weight:400,q:'LXGW+Marker+Gothic',fb:'round',g:'hand'},
    stick:{name:'スティック（棒の手書き）',fam:'Stick',weight:400,q:'Stick',fb:'round',g:'hand'},
    tegomin:{name:'テゴミン（手彫りの明朝）',fam:'New Tegomin',weight:400,q:'New+Tegomin',fb:'serif',g:'hand'},
    hina:{name:'ひな明朝（細く繊細な明朝）',fam:'Hina Mincho',weight:400,q:'Hina+Mincho',fb:'serif',g:'grace'},
    shippori:{name:'しっぽり明朝（上品な明朝）',fam:'Shippori Mincho',weight:600,q:'Shippori+Mincho:wght@600',fb:'serif',g:'grace'},
    zenold:{name:'ゼン・オールド明朝（端正な太明朝）',fam:'Zen Old Mincho',weight:700,q:'Zen+Old+Mincho:wght@700',fb:'serif',g:'grace'},
    decol:{name:'昭和レトロ（Kaisei Decol）',fam:'Kaisei Decol',weight:500,q:'Kaisei+Decol:wght@500',fb:'serif',g:'grace'},
    harunoumi:{name:'解星・春の海（のびやか）',fam:'Kaisei HarunoUmi',weight:700,q:'Kaisei+HarunoUmi:wght@700',fb:'serif',g:'grace'},
    opti:{name:'解星・オプティ（すらりと太い）',fam:'Kaisei Opti',weight:700,q:'Kaisei+Opti:wght@700',fb:'serif',g:'grace'},
    tokumin:{name:'解星・特ミン（力のある太明朝）',fam:'Kaisei Tokumin',weight:700,q:'Kaisei+Tokumin:wght@700',fb:'serif',g:'grace'},
    antique:{name:'ゼン・アンティーク（やわらか）',fam:'Zen Antique Soft',weight:400,q:'Zen+Antique+Soft',fb:'serif',g:'grace'},
    shipantique:{name:'しっぽりアンチック（漫画の台詞風）',fam:'Shippori Antique',weight:400,q:'Shippori+Antique',fb:'serif',g:'grace'},
    yujisyuku:{name:'佑字・肅（整った筆）',fam:'Yuji Syuku',weight:400,q:'Yuji+Syuku',fb:'serif',g:'grace'},
    yujimai:{name:'佑字・舞（おどる筆）',fam:'Yuji Mai',weight:400,q:'Yuji+Mai',fb:'serif',g:'grace'},
    yujiboku:{name:'佑字・朴（素朴な筆）',fam:'Yuji Boku',weight:400,q:'Yuji+Boku',fb:'serif',g:'grace'},
    dela:{name:'デラゴシック（とても太い）',fam:'Dela Gothic One',weight:400,q:'Dela+Gothic+One',fb:'round',g:'deco'},
    reggae:{name:'レゲエ（とがった勢い）',fam:'Reggae One',weight:400,q:'Reggae+One',fb:'round',g:'deco'},
    train:{name:'トレイン（線路のような白抜き）',fam:'Train One',weight:400,q:'Train+One',fb:'round',g:'deco'},
    wdxl:{name:'滑油字（縦長の看板文字）',fam:'WDXL Lubrifont JP N',weight:400,q:'WDXL+Lubrifont+JP+N',fb:'round',g:'deco'},
    dot:{name:'ドット文字（DotGothic16）',fam:'DotGothic16',weight:400,q:'DotGothic16',fb:'round',g:'deco'},
    cherry:{name:'チェリーボム（ぷっくり）',fam:'Cherry Bomb One',weight:400,q:'Cherry+Bomb+One',fb:'round',g:'kana',mate:'mochiyp'},
    daruma:{name:'だるまドロップ（ころころ）',fam:'Darumadrop One',weight:400,q:'Darumadrop+One',fb:'round',g:'kana',mate:'potta'},
    tsukimi:{name:'つきみ丸（おだんごのような丸）',fam:'Tsukimi Rounded',weight:600,q:'Tsukimi+Rounded:wght@600',fb:'round',g:'kana',mate:'zenmarub'},
    slackside:{name:'スラックサイド（ゆるい手書き）',fam:'Slackside One',weight:400,q:'Slackside+One',fb:'round',g:'kana',mate:'yusei'},
    shizuru:{name:'しずる（しずく付きの細字）',fam:'Shizuru',weight:400,q:'Shizuru',fb:'round',g:'kana',mate:'yomogi'},
    mosaic:{name:'パレットモザイク（切り絵風）',fam:'Palette Mosaic',weight:400,q:'Palette+Mosaic',fb:'round',g:'kana',mate:'dela'},
    monoman:{name:'モノマニアック（四角い太字）',fam:'Monomaniac One',weight:400,q:'Monomaniac+One',fb:'round',g:'kana',mate:'wdxl'},
    chokoku:{name:'直刻体（彫刻刀のような角）',fam:'Chokokutai',weight:400,q:'Chokokutai',fb:'serif',g:'kana',mate:'reggae'},
    aoboshi:{name:'青星（昔の絵本の文字）',fam:'Aoboshi One',weight:400,q:'Aoboshi+One',fb:'serif',g:'kana',mate:'antique'},
    system:{name:'端末の明朝体（読み込みなし）',fam:'',weight:500,q:'',fb:'serif',g:'sys'}
  };
  const FONT_GROUPS={pop:'ぷっくり・はずむ',soft:'やわらかい丸',hand:'手書き',grace:'上品な明朝・筆',deco:'飾り・個性',kana:'かなが主役（漢字は似た書体で補う）',sys:'端末の文字'};
  const FONT_FALLBACK={round:'"Hiragino Maru Gothic ProN","Hiragino Sans","Yu Gothic","Noto Sans JP",sans-serif',serif:'"Hiragino Mincho ProN","Yu Mincho","Noto Serif JP",serif'};
  // 選ぶ欄を、雰囲気ごとにまとめて作る
  function fontOptions(sel,first){
    sel.replaceChildren(...(first?[first]:[]),...Object.entries(FONT_GROUPS).map(([g,t])=>{
      const o=document.createElement('optgroup');o.label=t;
      o.append(...Object.entries(SCENE_FONTS).filter(([,f])=>f.g===g).map(([k,f])=>new Option(f.name,k)));return o}))
  }
  // 「見本を見て選ぶ」。開いたときに初めて作る（見本の絵もそのとき読む）
  function fontPicker(sel,at){
    const d=document.createElement('details'),s=document.createElement('summary'),box=document.createElement('div'),keys=Object.keys(SCENE_FONTS);
    d.className='font-picker';s.textContent='フォントの見本を見て選ぶ';d.append(s,box);at.after(d);
    const mark=()=>box.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.font===sel.value));
    d.ontoggle=()=>{
      if(!d.open)return;
      if(!box.firstChild)for(const [g,t] of Object.entries(FONT_GROUPS)){
        if(g==='sys')continue;
        const h=document.createElement('div'),r=document.createElement('div');h.className='studio-mini';h.textContent=t;r.className='font-grid';
        for(const k of keys)if(SCENE_FONTS[k].g===g){
          const n=keys.indexOf(k),b=document.createElement('button'),i=document.createElement('i'),c=document.createElement('span');
          b.type='button';b.dataset.font=k;b.title=SCENE_FONTS[k].name;c.textContent=SCENE_FONTS[k].name.replace(/（.*/,'');i.style.setProperty('--x',-(n%2)*260+'px');i.style.setProperty('--y',-(n>>1)*40+'px');
          b.append(i,c);b.onclick=()=>{sel.value=k;sel.dispatchEvent(new Event('change',{bubbles:true}));mark()};r.append(b)
        }
        box.append(h,r)
      }
      mark()
    };
    sel.addEventListener('change',mark)
  }
