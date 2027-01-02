/* 今日のセトリを、歌枠管理シートの「今日のセトリ」タブを通して、ほかの端末とそろえる（Apps Script 版7から） */

  // 0.13.12。しくみ：
  // ・state.setSync.base＝前にシートとそろえたときのセトリ。セトリ（state.songs）と同じ保存の中に置くので、
  //   同じブラウザの別のページや .live に渡っても、セトリと控えが食い違わない
  // ・そろえるときは、控え・この端末・シートの3つを比べる。控えにあって片方にないものは「外した」、控えにないものは「足した」とみなす
  // ・書くときは、読んだときの中身（base）も送る。その間にほかの端末が書いていたら、シートは書かずにいまの中身を返すので、合わせ直す
  // 読み込みの途中で renderSet（11-songbook.js）から呼ばれることがあるので、let ではなく var で置く
  var SETS=null;
  const SET_SYNC_LS='otonoha-set-sync';
  const SET_POLL=30000;
  const setSyncOn=()=>{try{return localStorage.getItem(SET_SYNC_LS)!=='0'}catch(_){return true}};

  // シート側（setRow_）と同じ形にそろえた [曲名, アーティスト]
  const setCell=v=>String(v==null?'':v).replace(/[\t\r\n]+/g,' ').replace(/^'=/,'=').trim().slice(0,200);
  const setRows=v=>(Array.isArray(v)?v:[]).slice(0,300).map(r=>[setCell(r&&r[0]),setCell(r&&r[1])]).filter(r=>r[0]);
  const setMine=()=>setRows(state.songs.map(s=>[s.title,s.artist]));
  const setSame=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  // シートの見分け（IDそのものは設定に残さず、短い印だけにする）
  const setMark=id=>{let h=5381;for(const c of String(id||''))h=((h*33)^c.codePointAt(0))>>>0;return h.toString(36)};

  // 同じ曲が2回入っていても数が合うように、「曲＋何回目か」で見分ける
  function setKeyed(list){
    const n=new Map();
    return list.map(r=>{const k=songKey(r[0],r[1]),i=n.get(k)||0;n.set(k,i+1);return {id:k+'\n'+i,r}})
  }
  function setMerge(base,mine,theirs){
    if(setSame(mine,theirs)||setSame(mine,base))return theirs;
    if(setSame(theirs,base))return mine;
    const B=setKeyed(base),M=setKeyed(mine),T=setKeyed(theirs);
    const ids=l=>new Set(l.map(x=>x.id)),b=ids(B),m=ids(M),t=ids(T);
    const keep=id=>b.has(id)?m.has(id)&&t.has(id):true;
    // 順番：この端末で並べ替えていれば、この端末の順。そうでなければシートの順。相手だけにある曲は、相手の並びで前にある曲の後ろへ
    // （同じ所にどちらも足していたら、土台にした側の曲が先）
    const both=l=>l.filter(x=>b.has(x.id)&&m.has(x.id)&&t.has(x.id)).map(x=>x.id).join('\n\n');
    const [main,other]=both(M)!==both(B)?[M,T]:[T,M];
    const out=main.filter(x=>keep(x.id)),have=ids(out);
    let prev='';
    for(const x of other){
      if(!keep(x.id))continue;
      if(!have.has(x.id)){
        let at=prev?out.findIndex(y=>y.id===prev)+1:0;
        while(out[at]&&!b.has(out[at].id))at++;
        out.splice(at,0,x);have.add(x.id)
      }
      prev=x.id
    }
    return out.slice(0,300).map(x=>x.r)
  }

  // セトリを入れ替える。この端末の曲リストに同じ曲があれば、その表記のまま使う（音源のボタンがつながるように）
  function setApply(list){
    const now=setMine(),had=new Set(now.map(r=>songKey(r[0],r[1]))),next=new Set(list.map(r=>songKey(r[0],r[1])));
    const local=new Map();
    for(const s of [...repList(),...state.songs])local.set(songKey(setCell(s.title),setCell(s.artist)),s);
    state.songs=list.map(r=>{const s=local.get(songKey(r[0],r[1]));return s?{title:s.title,artist:s.artist||''}:{title:r[0],artist:r[1]}});
    const add=list.filter(r=>!had.has(songKey(r[0],r[1]))),gone=now.filter(r=>!next.has(songKey(r[0],r[1])));
    for(const r of add)if(!(local.get(songKey(r[0],r[1]))?.srcs||[]).length)SETS.want.set(r[0]+'／'+r[1],0);
    const name=l=>l.slice(0,3).map(r=>'「'+r[0]+'」').join('')+(l.length>3?'など'+l.length+'曲':'');
    // 0.13.14：知らせは、歌枠ノートのセトリを見ているときだけ（本番の画面には、同期のことは何も出さない。配信中に気が散るため）
    if(SETS.bar&&SETS.bar.offsetParent)toast('ほかの端末でのセトリの変更を取り込みました'+(add.length?'。入った曲：'+name(add):'')+(gone.length?'。外れた曲：'+name(gone):'')+(!add.length&&!gone.length?'（順番）':''),6000)
  }
  function setKeep(to,base){state.setSync={to,base:base.map(r=>r.slice())};saveNow();return state.setSync}

  // force＝「今すぐそろえる」「シートから読み込む」など、押して始めたとき
  async function setSync(force){
    if(!SETS||!sheetLink()||!setSyncOn()){setSyncDraw();return}
    if(SETS.busy){SETS.again=true;return}
    clearTimeout(SETS.tm);SETS.tm=0;
    SETS.busy=true;SETS.last=Date.now();
    if(force)setSyncDraw();
    const url=sheetLink().url;
    try{
      let j=await sheetCall('set'),to=setMark(j.id);
      if(!Array.isArray(j.list))throw Error('知らない操作です');
      if(sheetLink()?.url!==url)throw Error('つなぎ先が変わりました');
      if(Number(j.version)!==sheetLink().ver){sheetLinkInfo(j);renderSheetBar()}
      SETS.old=false;
      let theirs=setRows(j.list),has=!!j.has;
      for(let i=0;;i++){
        const mine=setMine(),s=state.setSync;
        let base=s&&s.to===to&&Array.isArray(s.base)?setRows(s.base):null;
        // タブがない（まだ使っていない・タブごと消された）ときは、この端末のセトリから作り直す。「全部外した」とは取らない
        if(!has)base=[];
        if(!base){
          // この端末では初めて。片方が空か同じなら迷わない。両方に曲があって違うときは、どちらを使うかを選んでもらう（勝手に混ぜない・消さない）
          if(!mine.length||setSame(mine,theirs))base=mine;
          else{SETS.ask={to,list:theirs};break}
        }
        SETS.ask=null;
        const merged=setMerge(base,mine,theirs),changed=!setSame(merged,mine);
        if(changed)setApply(merged);
        if(setSame(merged,theirs)){
          if(!s||s.to!==to||!setSame(setRows(s.base),merged)||changed)setKeep(to,merged);
          if(changed)renderSet();
          break
        }
        const ref=setKeep(to,theirs);
        if(changed)renderSet();
        if(i>=4)throw Error('ほかの端末の変更と重なり続けました。少しあとでもう一度そろえます');
        try{
          await sheetCall('setw',{base:theirs,list:merged});
          // 待っている間に、同じブラウザの別のページの設定を取り込んでいたら、控えは付けずに読み直す（付けると、足した曲を「外した」と取り違えるため）
          if(state.setSync===ref)setKeep(to,merged);else SETS.again=true;
          break
        }catch(e){
          if(!e.conflict||!Array.isArray(e.list))throw e;
          theirs=setRows(e.list);has=true
        }
      }
      SETS.err='';SETS.ok=Date.now()
    }catch(e){
      if(/知らない操作/.test(e.message)){SETS.old=true;SETS.err=''}
      else SETS.err=e.message
    }
    SETS.busy=false;setSyncDraw();
    if(!SETS.err&&!SETS.old&&!SETS.ask){
      if(SETS.again||!setSame(setMine(),setRows(state.setSync?.base)))setSyncSoon(400);
      setFill()
    }
    SETS.again=false
  }
  function setSyncSoon(ms){clearTimeout(SETS.tm);SETS.tm=setTimeout(()=>setSync(),ms)}
  // セトリを描くたびに呼ばれる（11-songbook.js の renderSet）。控えと違っていれば、少し待ってからまとめて送る
  function setSyncTouch(){
    if(!SETS||!sheetLink()||!setSyncOn()||SETS.old||SETS.ask)return;
    if(state.setSync&&setSame(setMine(),setRows(state.setSync.base)))return;
    if(SETS.busy)SETS.again=true;else setSyncSoon(1200)
  }

  // ほかの端末で足された曲が、この端末の曲リストにない（か、音源がない）とき、シートからその曲と音源だけを足す。
  // 曲を足した端末がシートへ音源を書き終える前のこともあるので、あいだを空けて3回まで見る
  async function setFill(){
    const keys=[...SETS.want.keys()];
    if(!keys.length||SETS.filling||Date.now()-SETS.fillAt<SET_POLL*.8)return;
    SETS.filling=true;SETS.fillAt=Date.now();
    try{
      const j=await sheetCall('read'),norm=k=>sbNorm(k),want=new Set(keys.map(norm));
      const songs=(j.songs||[]).filter(x=>want.has(norm(x.t+'／'+(x.a||'')))),sk=new Set(songs.map(x=>x.k));
      const srcs=(j.srcs||[]).filter(x=>sk.has(x.s));
      if(songs.length){sheetImport(songs,srcs);renderDeckSet()}
      const got=new Set(songs.filter(x=>srcs.some(y=>y.s===x.k)).map(x=>norm(x.t+'／'+(x.a||''))));
      for(const k of keys){const n=(SETS.want.get(k)||0)+1;if(got.has(norm(k))||n>=3)SETS.want.delete(k);else SETS.want.set(k,n)}
    }catch(_){}
    SETS.filling=false
  }

  // ---- 画面：歌枠ノートの「① セトリ」にだけ、そろえた時刻と操作を出す（本番の画面には出さない）
  function setChoose(how){
    const a=SETS.ask;if(!a)return;
    const mine=setMine(),theirs=a.list;
    SETS.ask=null;
    if(how==='sheet')setApply(theirs);
    else if(how==='both'){const have=new Set(setKeyed(theirs).map(x=>x.id));setApply([...theirs,...setKeyed(mine).filter(x=>!have.has(x.id)).map(x=>x.r)].slice(0,300))}
    setKeep(a.to,theirs);renderSet();setSync(true)
  }
  function setSyncDraw(){
    if(!SETS)return;
    const linked=!!sheetLink(),on=setSyncOn(),time=t=>new Date(t).toLocaleTimeString('ja-JP',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
    const el=SETS.bar;
    if(el){
      const say=document.createElement('span'),nodes=[say];say.className='sheet-bar-say';
      if(!on)say.textContent='🔁 セトリは、この端末だけのものです';
      else if(SETS.ask){
        const n=SETS.ask.list.length,m=setMine().length;
        say.textContent='🔁 シートの「今日のセトリ」（'+(n?n+'曲':'空')+'）と、この端末のセトリ（'+m+'曲）が違います。どちらから始めますか？（選ぶまで、どちらも変えません）';
        nodes.push(rowBtn(n?'シートのセトリを使う':'空のセトリから始める','',()=>setChoose('sheet'),'この端末のセトリを、シートのセトリに入れ替えます'),
          rowBtn('この端末のセトリを使う','',()=>setChoose('mine'),'シートのセトリを、この端末のセトリに入れ替えます'));
        if(n)nodes.push(rowBtn('両方の曲を合わせる','',()=>setChoose('both'),'シートのセトリの後ろに、この端末だけにある曲を足します'))
      }else if(SETS.old)say.textContent='🔁 セトリをほかの端末とそろえるには、Apps Script を版'+SHEET_NOW+'に入れ替えます（「📗 管理シート」の「歌枠管理シートとつなぐ」に、コードと手順があります）。それまで、セトリはこの端末だけのものです';
      else if(SETS.err)say.textContent='🔁 セトリをそろえられませんでした：'+SETS.err+'（セトリはこの端末に残っています。つながったときに送ります）';
      else if(SETS.busy&&!SETS.ok)say.textContent='🔁 ほかの端末とセトリをそろえています…';
      else say.textContent='🔁 セトリを、シートを通してほかの端末とそろえています'+(SETS.ok?'（'+time(SETS.ok)+' に確認）':'');
      if(on&&!SETS.ask){const b=rowBtn(SETS.busy?'確認中…':'今すぐそろえる','',()=>setSync(true));b.disabled=SETS.busy;nodes.push(b)}
      nodes.push(rowBtn(on?'そろえるのをやめる':'ほかの端末とそろえる','',()=>{
        try{localStorage.setItem(SET_SYNC_LS,on?'0':'1')}catch(_){}
        SETS.ask=null;SETS.err='';clearTimeout(SETS.tm);setSyncDraw();if(!on)setSync(true)
      },'この端末だけの設定です'));
      el.hidden=!linked;
      el.classList.toggle('set-ask',on&&!!SETS.ask);
      // 文が変わっただけ（時刻など）なら、ボタンは作り直さない（押している途中のボタンが入れ替わらないように）
      const sig=nodes.slice(1).map(b=>b.textContent+b.disabled).join('|');
      if(el.dataset.sig===sig&&el.firstChild)el.firstChild.textContent=say.textContent;
      else{el.dataset.sig=sig;el.replaceChildren(...nodes)}
    }
  }

  SETS={busy:false,again:false,tm:0,last:0,ok:0,err:'',old:false,ask:null,want:new Map(),filling:false,fillAt:0,bar:E('setSyncBar')};
  setSyncDraw();
  // 見ているあいだは30秒ごと。画面に戻ってきたとき・ネットがつながったときはすぐ（5秒以内に読んでいれば省く）
  const setSeen=()=>!document.hidden||(SB.core.ownerDocument!==document&&!SB.core.ownerDocument.hidden);
  const setBack=()=>{if(setSeen()&&!SETS.busy&&Date.now()-SETS.last>(SETS.old?60000:5000))setSync()};
  setTimeout(()=>setSync(),1500);
  setInterval(()=>{if(setSeen()&&!SETS.old&&!SETS.busy&&Date.now()-SETS.last>=SET_POLL-2000)setSync()},SET_POLL/3);
  document.addEventListener('visibilitychange',setBack);
  window.addEventListener('focus',setBack);
  window.addEventListener('online',()=>setSync());
  window.__otonohaSetSync={merge:setMerge,now:()=>({mine:setMine(),base:state.setSync?.base||null,ask:!!SETS.ask,old:SETS.old,err:SETS.err,busy:SETS.busy}),run:()=>setSync(true)};
