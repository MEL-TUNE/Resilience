/* 歌枠管理シートとつなぐ：貼り付けで読み込む／Apps Script（ウェブアプリ）で読み書きする */

  // Apps Script のコードは別のファイル（otonoha-sheet.gs。build.py が隣に置く）。つなぐ欄を開いたときに読む（0.14.0。ページを軽くするため）
  let SHEET_GAS='';
  async function sheetGasLoad(){
    if(SHEET_GAS)return true;
    try{const r=await fetch('otonoha-sheet.gs',{cache:'no-cache'});if(!r.ok)throw 0;SHEET_GAS=await r.text()}
    catch(_){sheetSay('sheetGasInfo','コードを読み込めませんでした。インターネットにつながっているか確かめるか、オトノハと同じ場所の「otonoha-sheet.gs」を開いて写してください');return false}
    return true
  }
  E('sbSheet').addEventListener('toggle',()=>{if(E('sbSheet').open)sheetGasLoad()});
  const SHEET_LS='otonoha-sheet-link';
  // つなぎ先（URLと合言葉）はこのブラウザだけに置く。設定ファイル・書き出しには入れない
  function sheetLink(){try{const v=JSON.parse(localStorage.getItem(SHEET_LS)||'null');return v&&typeof v.url==='string'?v:null}catch(_){return null}}
  function sheetLinkSet(v){try{if(v)localStorage.setItem(SHEET_LS,JSON.stringify(v));else localStorage.removeItem(SHEET_LS);return true}catch(_){return false}}
  const sheetOk=u=>/^https:\/\/script\.google(usercontent)?\.com\/macros\/s\/[\w-]+\/exec$/.test(u);
  async function sheetCall(op,body){
    const l=sheetLink();
    if(!l)throw Error('先に、Apps Script のURLと合言葉を入れてください');
    let r;
    try{
      // 読むだけの操作は GET、書き込む操作は POST（中身が長くなるため）
      r=!['ping','read','sheet','history','set'].includes(op)
        ?await fetch(l.url,{method:'POST',body:JSON.stringify({op,key:l.key,...body}),redirect:'follow'})
        :await fetch(l.url+'?op='+encodeURIComponent(op)+'&key='+encodeURIComponent(l.key),{redirect:'follow'})
    }catch(_){throw Error('シートにつながりませんでした（URL・デプロイの「アクセスできるユーザー：全員」・ネットの接続をご確認ください）')}
    let j;
    try{j=JSON.parse(await r.text())}catch(_){throw Error('シートから読める返事が来ませんでした（URLがウェブアプリの「/exec」か、デプロイし直していないかをご確認ください）')}
    if(!j||j.ok!==true){const e=Error(j?.error||'シートで失敗しました');e.exists=!!j?.exists;e.conflict=!!j?.conflict;if(Array.isArray(j?.list))e.list=j.list;throw e}
    return j
  }

  // ---- 読み込み（貼り付け・Apps Script 共通）
  // songs:[{t,a,w,k,g}]（g＝ラベル。シートに「ラベル」で始まる見出しの列があるときだけ）  srcs:[{s,n,kind,key,u,by,f}]
  // sync＝Apps Script でシート全体を読んだとき：シートを正として、シートにある音源は中身を合わせ、シートから消えた音源は外す（0.11.18）
  function sheetImport(songs,srcs,sync){
    const n={songs:0,srcs:0,newSongs:0,skip:0,gone:0};
    const byKey=new Map();
    for(const r of repList())byKey.set(r.sk||r.title+'／'+r.artist,r);
    for(const x of songs||[]){
      const t=String(x.t||'').trim().slice(0,200),a=String(x.a||'').trim().slice(0,200);
      if(!t)continue;
      const had=repFind(t,a),r=repAdd(t,a);
      if(!r)break;
      if(!had)n.newSongs++;
      r.sk=String(x.k||t+'／'+a).slice(0,420);if(x.w)r.w=String(x.w).slice(0,200);if(x.g){const g=tagNorm(x.g);if(g)r.tag=g}
      byKey.set(r.sk,r);n.songs++
    }
    for(const x of srcs||[]){
      const key=String(x.s||'').trim();
      if(!x.n&&!x.u){n.skip++;continue}
      let r=byKey.get(key);
      if(!r&&key){const i=key.lastIndexOf('／');const t=i>0?key.slice(0,i):key,a=i>0?key.slice(i+1):'';const had=repFind(t,a);r=repAdd(t,a);if(r){if(!had)n.newSongs++;r.sk=key.slice(0,420);byKey.set(key,r)}}
      if(!r){n.skip++;continue}
      const u=x.u?okeNorm(x.u):'',f=/^https?:\/\//i.test(x.f||'')?String(x.f).slice(0,500):'';
      const src={u:u||'',n:String(x.n||''),by:String(x.by||''),k:String(x.key||''),kind:String(x.kind||''),f,kk:String(x.kk||''),ly:String(x.ly||'')};
      if(sync&&sheetSrcUpdate(r,src))continue;
      if(srcAdd(r,src)){n.srcs++;if(sync)r.srcs[r.srcs.length-1].sh=1}
    }
    if(sync)n.gone=sheetSrcSync(songs,srcs);
    saveNow();renderRep();renderSet();
    return n
  }
  // Googleスプレッドシートからコピーした表（タブ区切り。改行を含むセルは "…" で囲まれる）
  function tsvParse(text){
    const rows=[];let row=[],cell='',q=false;
    const s=String(text).replace(/\r\n?/g,'\n');
    for(let i=0;i<s.length;i++){
      const c=s[i];
      if(q){if(c==='"'){if(s[i+1]==='"'){cell+='"';i++}else q=false}else cell+=c;continue}
      if(c==='"'&&cell===''){q=true;continue}
      if(c==='\t'){row.push(cell);cell='';continue}
      if(c==='\n'){row.push(cell);rows.push(row);row=[];cell='';continue}
      cell+=c
    }
    if(cell!==''||row.length){row.push(cell);rows.push(row)}
    return rows.filter(r=>r.some(x=>x.trim()))
  }
  function sheetPasteRead(text){
    const rows=tsvParse(text);
    if(rows.length<2)throw Error('見出しの行と、曲の行をいっしょにコピーして貼り付けてください');
    const head=rows[0].map(x=>x.trim()),col=p=>head.findIndex(h=>h.startsWith(p)),c=(r,i)=>i<0?'':String(r[i]??'').trim();
    if(col('表示用曲名')>=0){
      const t=col('表示用曲名'),a=col('表示用アーティスト'),w=col('作品名'),k=col('選択用'),gl=col('ラベル');
      return {kind:'曲',songs:rows.slice(1).map(r=>({t:c(r,t),a:c(r,a),w:c(r,w),k:c(r,k),...(gl>=0?{g:c(r,gl)}:{})})).filter(x=>x.t)}
    }
    if(col('音源名')>=0){
      const s=col('曲（選ぶ）'),nm=col('音源名'),kind=col('種類'),key=col('キー'),u2=col('URL（共有IDなし'),u=col('URL（貼り付け'),by=col('提供者（選ぶ）'),f=col('音源ファイルの保存場所'),kk=col('キーの区分'),ly=col('動画内の歌詞表示');
      return {kind:'音源',srcs:rows.slice(1).map(r=>({s:c(r,s),n:c(r,nm),kind:c(r,kind),key:c(r,key),u:c(r,u2)||c(r,u),by:c(r,by),f:c(r,f),kk:c(r,kk),ly:c(r,ly)})).filter(x=>x.n||x.u)}
    }
    throw Error('「曲」タブか「音源」タブの見出し（表示用曲名／音源名）が見つかりません。見出しの行からコピーしてください')
  }
  const sheetSay=(id,t)=>{const el=E(id);if(el)el.textContent=t};
  const importText=n=>'曲 '+n.songs+'曲（新しく '+n.newSongs+'曲）・音源 '+n.srcs+'件を読み込みました'+(n.gone?'。シートから消えた音源 '+n.gone+'件を外しました':'')+(n.skip?'（読めなかった行 '+n.skip+'）':'');
  E('sheetPasteGo').onclick=()=>{
    try{
      const r=sheetPasteRead(E('sheetPaste').value),n=sheetImport(r.songs,r.srcs);
      sheetSay('sheetPasteInfo','「'+r.kind+'」タブから'+(r.kind==='曲'?'曲 '+n.songs+'曲（新しく '+n.newSongs+'曲）':'音源 '+n.srcs+'件（新しい曲 '+n.newSongs+'曲）')+'を読み込みました');
      E('sheetPaste').value=''
    }catch(e){sheetSay('sheetPasteInfo',e.message)}
  };

  // ---- Apps Script
  const SHEET_NEED=4,SHEET_NOW=7;
  const sheetOpenUrl=l=>l&&/^[\w-]{5,}$/.test(l.id||'')?'https://docs.google.com/spreadsheets/d/'+l.id+'/edit':'';
  // つなぎ先に、シートの名前・ID・Apps Script の版を覚えておく（つないだとき・確かめたとき）
  function sheetLinkInfo(j){const l=sheetLink();if(!l||!j)return;sheetLinkSet({...l,name:String(j.name||l.name||'').slice(0,200),id:String(j.id||l.id||'').slice(0,80),ver:Number(j.version)||l.ver||0,at:Date.now()})}
  function renderSheet(){
    const l=sheetLink();
    E('sheetUrl').value=l?.url||'';E('sheetKey').value=l?.key||'';
    sheetSay('sheetInfo',l?'つなぎ先を保存しています'+(l.name?'（'+l.name+'）':''):'まだつないでいません');
    E('sheetRead').disabled=E('sheetForget').disabled=!l;
    renderSheetBar()
  }
  // 歌枠ノートのいちばん上の帯：つながっているか、どのシートか。よく使う操作を1か所に
  function renderSheetBar(){
    const bar=E('sheetBar');if(!bar)return;
    const l=sheetLink(),say=document.createElement('span');say.className='sheet-bar-say';
    const jump=id=>{const d=E(id);if(d){songTabOf(d);d.open=true;d.scrollIntoView({block:'start',behavior:'smooth'})}};
    if(!l){
      say.textContent='📗 歌枠管理シート：まだつないでいません（つなぐと、曲リストで足した曲・音源がシートにも入ります）';
      bar.replaceChildren(say,rowBtn('🔗 つなぐ','',()=>jump('sbSheet')));return
    }
    say.textContent='📗 歌枠管理シート：'+(l.name||'つないでいます')+(l.ver&&l.ver<SHEET_NEED?'（Apps Script が版'+l.ver+'。版'+SHEET_NOW+'に入れ替えると、オープニング・エンディングも送れます）':l.ver&&l.ver<SHEET_NOW?'（Apps Script が版'+l.ver+'。版'+SHEET_NOW+'に入れ替えると、今日のセトリをほかの端末とそろえられます）':'');
    const open=sheetOpenUrl(l);
    bar.replaceChildren(say,
      open?rowBtn('シートを開く','',()=>window.open(open,'_blank','noopener'),'Googleスプレッドシートを新しいタブで開きます'):'',
      rowBtn('🔄 シートから読み込む','',()=>E('sheetRead').click(),'シートの曲・音源を、曲リストに読み込みます'),
      rowBtn('📝 シートを直す','',()=>{jump('sxBox')},'曲・音源・提供者・ラベルを、シートに足す・直す'),
      rowBtn('🔗 つなぎ先','',()=>jump('sbSheet')))
  }
  // 0.13.12：つなぎ先の合言葉を保存してあれば、その合言葉を書き込んだコードを写す（入れ替えのたびに書き直さなくて済むように）。ファイルに保存するほうには入れない
  function sheetGasMine(){
    const k=sheetLink()?.key;
    if(!k)return SHEET_GAS;
    const q=k.replace(/\\/g,'\\\\').replace(/'/g,"\\'").replace(/[\r\n]/g,'');
    return SHEET_GAS.replace("const OTONOHA_KEY = 'ここに合言葉';",()=>"const OTONOHA_KEY = '"+q+"';")
  }
  E('sheetGasCopy').onclick=async()=>{if(!await sheetGasLoad())return;const mine=!!sheetLink()?.key;copy(sheetGasMine());if(mine)sheetSay('sheetGasInfo','いまの合言葉を書き込んだコードを写しました（書き換えは要りません）。合言葉が入っているので、貼る先は Apps Script だけです（人や AI に渡すときは「コードをファイルに保存」のほうに、合言葉は入りません）')};
  E('sheetGasSave').onclick=async()=>{if(await sheetGasLoad())bridgeSave('otonoha-sheet.gs.txt',SHEET_GAS,'text/plain')};
  E('sheetSave').onclick=async()=>{
    const url=E('sheetUrl').value.trim(),key=E('sheetKey').value;
    if(!sheetOk(url)){sheetSay('sheetInfo','URLは「https://script.google.com/macros/s/…/exec」の形です（デプロイで出る「ウェブアプリ」のURL）');return}
    if(key.length<6){sheetSay('sheetInfo','合言葉は6文字以上にしてください（Apps Script の OTONOHA_KEY と同じもの）');return}
    if(!sheetLinkSet({url,key})){sheetSay('sheetInfo','このブラウザに保存できませんでした');return}
    sheetSay('sheetInfo','確かめています…');
    try{const j=await sheetCall('ping');sheetLinkInfo(j);renderSheet();sheetSay('sheetInfo','つながりました：'+(j.name||'スプレッドシート')+'（Apps Script 版'+(j.version||'?')+'）'+(j.version<SHEET_NEED?'。版'+SHEET_NOW+'に入れ替えると、オープニング・エンディングも送れます（下の手順）':j.version<SHEET_NOW?'。版'+SHEET_NOW+'に入れ替えると、今日のセトリをほかの端末とそろえられます（下の手順）':''));if(typeof sheetWarm==='function')sheetWarm(true);setSync(true)}
    catch(e){renderSheet();sheetSay('sheetInfo','保存しましたが、つながりませんでした：'+e.message)}
  };
  E('sheetRead').onclick=async()=>{
    sheetSay('sheetInfo','読み込んでいます…');
    try{const j=await sheetCall('read');const n=sheetImport(j.songs,j.srcs,true);sheetSay('sheetInfo',importText(n));toast(importText(n),5000);if(typeof sheetWarm==='function')sheetWarm(true);setSync(true)}
    catch(e){sheetSay('sheetInfo',e.message)}
  };
  E('sheetForget').onclick=e=>armed(e.currentTarget,'もう一度押すと、このブラウザからつなぎ先を消す',()=>{sheetLinkSet(null);renderSheet();setSyncDraw()});

  // ---- 配信ログへ：回ごとの記録から行を作る（時刻は、概要欄と同じもの）
  const tsSheet=sec=>{sec=Math.max(0,Math.floor(sec));const h=Math.floor(sec/3600),m=Math.floor(sec/60)%60,s=sec%60;return h?h+':'+String(m).padStart(2,'0')+':'+String(s).padStart(2,'0'):String(m).padStart(2,'0')+':'+String(s).padStart(2,'0')};
  // full＝オープニング・エンディング・足した行も入れる（Apps Script 版4から）
  function sheetRows(s,full){
    const info=state.sessInfo?.[s.id]||{},out=[];
    const song=x=>{
      const r=repFind(x.title,x.artist),t=Number.isFinite(x.ts)?x.ts:recTs(x,info);
      const src=usedSrc(x),by=src?provCanon(src.by):'';
      const name=src?(src.n||(x.title+' / '+(by||'カラオケ音源'))):'';
      return {t,kind:'曲',ts:tsSheet(t),tt:x.title,a:x.artist,k:r?.sk||x.title+'／'+x.artist,src:src?{n:name,u:src.u,by}:null}
    };
    for(const x of s.items)out.push(song(x));
    if(full){
      if(info.op!==0)out.push({t:-1,kind:'オープニング',ts:tsSheet(0)});
      for(const e of info.extra||[])out.push({t:e.ts,kind:'トーク・企画',ts:tsSheet(e.ts)});
      if(Number.isFinite(info.end))out.push({t:info.end+.5,kind:'エンディング',ts:tsSheet(info.end)});
      out.sort((a,b)=>a.t-b.t)
    }
    return out.map((x,i)=>({n:i+1,ts:x.ts,kind:x.kind,t:x.tt||'',a:x.a||'',k:x.k||'',src:x.src||null}))
  }
  const sheetDefaultId=s=>{const d=new Date(s.start);return d.getFullYear()+String(d.getMonth()+1).padStart(2,'0')+String(d.getDate()).padStart(2,'0')+'-'+String(d.getHours()).padStart(2,'0')+String(d.getMinutes()).padStart(2,'0')};
  function sheetBox(s,box){
    const info=state.sessInfo[s.id]||(state.sessInfo[s.id]={url:''});
    box.replaceChildren();
    const fld=(label,el)=>{const l=document.createElement('label');l.className='studio-field';l.append(label,el);return l};
    const id=document.createElement('input');id.maxLength=60;id.value=info.sheet?.id||sheetDefaultId(s);
    const say=document.createElement('p');say.className='studio-mini';say.setAttribute('aria-live','polite');
    const sent=()=>info.sheet?.at?'送った日時：'+localTime(info.sheet.at)+'（配信ID '+info.sheet.id+'）。':'';
    say.textContent=sent()+'時刻は、概要欄と同じものを送ります（手で入れた時刻。なければ、記録した時刻に「全体をずらす」を足したもの）。';
    const row=document.createElement('div');row.className='studio-row';
    const v4=()=>(sheetLink()?.ver||0)>=SHEET_NEED;
    const go=async replace=>{
      const c=sessOf(s.id);if(!c||!c.items.length){say.textContent='送る曲がありません';return}
      const sid=id.value.trim();if(!sid){say.textContent='配信IDを入れてください';return}
      const d=new Date(c.start);
      say.textContent='送っています…';send.disabled=again.disabled=true;
      try{
        // 版が分からないとき（前の版でつないだまま）は、先に確かめる
        if(!sheetLink()?.ver){try{sheetLinkInfo(await sheetCall('ping'));renderSheetBar()}catch(_){}}
        const j=await sheetCall('log',{stream:{id:sid,date:d.getFullYear()+'/'+(d.getMonth()+1)+'/'+d.getDate(),prof:c.prof||'',title:info.tt||'',addStream:true,dest:{yt:'YouTube',iriam:'IRIAM'}[state.okeDest]||info.dest||'',mon:info.mon||'',replace:!!replace},rows:sheetRows(c,v4())});
        info.sheet={id:sid,at:new Date().toISOString()};saveNow();
        const a=j.added||{};
        say.textContent=(a.replaced?'入れ替えました：':'送りました：')+'配信ログ '+(a.rows||0)+'行'+(a.songs?'・曲タブに新しい曲 '+a.songs+'曲（表記の状態「下書き・要確認」）':'')+(a.srcs?'・音源タブに新しい音源 '+a.srcs+'件':'')+'。'+(v4()?'':'（Apps Script が版'+(sheetLink()?.ver||'3以下')+'なので、オープニング・エンディングの行は送っていません）');
        again.hidden=!v4()
      }catch(e){say.textContent=(e.exists?'送りませんでした：':'')+e.message+(e.exists?(v4()?'（直したものに入れ替えるときは「送り直す」を押します）':'（配信IDを変えると送れます）'):'');if(e.exists)again.hidden=!v4()}
      send.disabled=again.disabled=false
    };
    const send=rowBtn('シートの配信ログへ送る','accent',()=>go(false));
    const again=rowBtn('送り直す（この配信IDの行を入れ替える）','',e=>armed(e.currentTarget,'もう一度押すと、シートの行を入れ替える',()=>go(true)),'時刻や音源を直したあと、シートの配信ログにある、この配信IDの行を消して、いまの内容を入れます');
    again.hidden=!(info.sheet?.at&&v4());
    const cp=rowBtn('配信ログ用にコピー（貼り付けで入れる）','',()=>{
      const c=sessOf(s.id);if(!c)return;const sid=id.value.trim()||sheetDefaultId(c);
      copy(sheetRows(c,true).map(x=>[sid,x.n,x.ts,x.kind,x.kind==='曲'?x.k:'',x.src?.n||''].map(v=>String(v).replace(/[\t\n]/g,' ')).join('\t')).join('\n'));
      say.textContent='コピーしました。シートの配信ログで、空いている行のA列（配信ID）を選んで貼り付けます。配信一覧に配信IDの行がないと、判定が出ません。'
    });
    row.append(send,again,cp);
    if(!sheetLink())send.disabled=true,send.title='「歌枠管理シートとつなぐ」で、Apps Script をつなぐと使えます';
    box.append(fld('配信ID（シートの配信ログの「配信ID」）',id),row,say)
  }
