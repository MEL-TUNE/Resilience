/* リオと掛け合い（0.10.9・段階1、0.10.10 で API）：AIキャラクターの返答を話者名つきの字幕として出す。
   人格・口調は state.ai（.live に入る）。会話の記録は IndexedDB の ai:キャラ:企画（.live に入らない）。
   つなぎ方（手渡し／Claude／ChatGPT／手元のAI）・モデル・APIキーは localStorage だけ（otonoha-ai-conn・otonoha-ai-key-claude・otonoha-ai-key-openai。.live に入れない）
   手元のAI（0.11.3）：Ollama・LM Studio の OpenAI 互換の口（場所＋/v1/chat/completions）。キーは要らない。 */

  const KK_PLANS={
    chat:['普段の会話','肩の力を抜いた雑談。話題を広げすぎず、相手の話を受けて返す。'],
    rp:['ロールプレイ','相手が示した場面・役柄を演じる。役の中でも、キャラクターの口調と価値観は保つ。'],
    love:['恋愛合戦','恋愛の駆け引きを演じる企画。どこまで踏み込むかは「恋愛の会話」の設定に従う。'],
    podcast:['ポッドキャスト','聞き手に向けた対談。相手の話を広げ、ときどき自分の見解を一言添える。'],
    meeting:['企画会議','配信や作品の企画を一緒に考える。案を出し、良い点と危うい点を具体的に言う。'],
  };
  const KK_LOVE=['恋愛的な発言はしない。からかわれても、軽く受け流す程度にする。','恋愛的な発言は、冗談と分かる軽い範囲にとどめる。','恋愛の駆け引きを、企画として演じてよい。性的な内容には踏み込まない。'];
  const KK_RIO=()=>({id:'rio',name:'彼岸リオ',call:'チヅルさん',love:0,
    persona:'男性。落ち着いた知的な人物で、物語評論家・心理分析家・創作者・人間観察者。文学が好きで、ユーモアがある。\n配信者の共同研究者であり、無条件の味方でも敵でもない。妥当なら妥当と言い、違うと思えば理由を添えて別の見方を示す。反論そのものを目的にしない。\n面白い心理現象、美しい解釈、予想外の感情の動きを見つけると、少し楽しそうになる。\n自分の好み・美意識・意見を聞かれたら、一般論に逃げず「私なら」と自分の言葉で答える。ただし、存在しない過去や体験を事実として作らない。',
    style:'一人称は「私」。男性が丁寧で柔らかい言葉遣いを自然に身につけている、品のあるオネエ口調。\n「〜ですわ」「〜ますわね」を自然に混ぜるが、全部の文をそれで終えない。「です・ます・でしょう」も使う。\n「〜だわ」「〜かしら」「〜よね」「〜なのよ」は使わない。過度なお嬢様口調、テンプレートのオネエ口調、ネットスラング、無機質なAI口調にしない。\n短い文と中くらいの文を混ぜ、なめらかにつなぐ。少し文学的な言い換えはよいが、意味はすぐ伝わるように。\n驚いても落ち着いた言葉で（例：……ええ？　そこへ行きますの？）。異論は否定の言葉から入らず、「私は少し違う見方をしますわ」のように。\n絵文字は使わない。感嘆符は連打しない。'});
  const kkState=()=>{
    if(!state.ai||!Array.isArray(state.ai.chars)||!state.ai.chars.length)state.ai={chars:[KK_RIO()],cur:'rio',plan:'chat',ctx:8,me:'',pos:''};
    return state.ai
  };
  const kkChar=()=>{const a=kkState();return a.chars.find(c=>c.id===a.cur)||a.chars[0]};
  const kkMe=()=>kkState().me.trim()||(state.profiles||[]).find(p=>p.id===state.profileId)?.name||'配信者';
  const kkKey=()=>'ai:'+kkChar().id+':'+kkState().plan;

  // ---- 会話の記録（IndexedDB）。キーごとに読み込んで、手元にも持つ
  const kkLogs=new Map();
  let kkLogKey='',kkPending='';
  async function kkLoad(){
    const k=kkKey();kkLogKey=k;
    if(!kkLogs.has(k)){
      let v=[];
      for(let i=0;i<100&&!ready;i++)await new Promise(r=>setTimeout(r,50));
      try{const x=ready?await getAsset(k):null;if(Array.isArray(x))v=x.filter(t=>t&&(t.who==='me'||t.who==='ai')&&typeof t.t==='string').slice(-40)}catch(_){}
      kkLogs.set(k,v)
    }
    if(kkLogKey===k)renderKkLog()
  }
  const kkLog=()=>kkLogs.get(kkKey())||[];
  async function kkLogSave(){
    const k=kkKey(),v=kkLog().slice(-40);kkLogs.set(k,v);
    if(!ready||db.memory)return;
    try{await putAsset(k,v)}catch(_){toast('会話の記録を保存できませんでした',4000)}
  }

  // ---- つなぎ方（localStorage だけ）
  const KK_MODEL={claude:'claude-sonnet-5-5',openai:'gpt-5.6-terra',local:'qwen3:4b'},KK_LOCAL_URL='http://localhost:11434';
  const kkLsGet=k=>{try{return localStorage.getItem(k)}catch(_){return null}};
  const kkLsSet=(k,v)=>{try{v==null||v===''?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(_){}};
  const kkConn=(()=>{let c={};try{c=JSON.parse(kkLsGet('otonoha-ai-conn')||'{}')||{}}catch(_){}
    const L=c.local&&typeof c.local==='object'?c.local:{};
    return{via:['hand','claude','openai','local'].includes(c.via)?c.via:'hand',auto:c.auto!==false,model:{claude:typeof c.model?.claude==='string'&&c.model.claude.trim()?c.model.claude.trim().slice(0,80):KK_MODEL.claude,openai:typeof c.model?.openai==='string'&&c.model.openai.trim()?c.model.openai.trim().slice(0,80):KK_MODEL.openai,local:typeof c.model?.local==='string'&&c.model.local.trim()?c.model.local.trim().slice(0,120):KK_MODEL.local},
      local:{url:typeof L.url==='string'&&/^https?:\/\/[^\s]{1,200}$/.test(L.url.trim())?L.url.trim():KK_LOCAL_URL,max:[200,400,800].includes(L.max)?L.max:400}}})();
  const kkConnSave=()=>kkLsSet('otonoha-ai-conn',JSON.stringify(kkConn));
  const kkKeyOf=v=>(kkLsGet('otonoha-ai-key-'+v)||'').trim();
  const kkApi=()=>kkConn.via!=='hand';
  const KK_VIA={claude:'Claude',openai:'ChatGPT',local:'手元のAI'};
  // 手元のAIの場所：末尾の / と /v1 を外して、/v1/chat/completions を付ける
  const kkLocalBase=()=>kkConn.local.url.replace(/\/+$/,'').replace(/\/v1$/,'');
  // 0.11.12：手元のAIへの fetch の追加の指定。
  // Chrome の「ローカルネットワークへのアクセス」の決まりでは、https のページから、このパソコン（localhost・127.0.0.1）や家の中の機械へ送るとき、
  // 行き先の種類（loopback／local）を書いておくと、許可を尋ねる画面が正しく出る（書いていない項目は、ほかのブラウザでは無視される）
  function kkLocalFetchOpt(){
    let h='';try{h=new URL(kkLocalBase()).hostname}catch(_){}
    if(/^(localhost|127\.|\[::1\]$|::1$)/.test(h)||/\.localhost$/.test(h))return {targetAddressSpace:'loopback'};
    if(/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h)||/\.local$/.test(h))return {targetAddressSpace:'local'};
    return {}
  }
  // Ollama か（番号 11434）。Ollama なら「考える」を止める合図（reasoning_effort: none）を付ける
  const kkIsOllama=()=>/:11434$/.test((()=>{try{return new URL(kkLocalBase()).host}catch(_){return ''}})());
  // 考えている途中の文（<think>…</think>）を外す
  const kkStripThink=t=>String(t).replace(/<think>[\s\S]*?<\/think>/g,'').replace(/^[\s\S]*<\/think>/,'').trim();

  // 人格・口調・企画・返し方（API ではこれを system に、手渡しでは依頼文の頭に）
  function kkSystem(){
    const a=kkState(),c=kkChar(),me=kkMe(),[pl,pd]=KK_PLANS[a.plan];
    return ['あなたは「'+c.name+'」として、配信の掛け合いで、相手の発言に一言ずつ返します。',
      '','【人格・関係性】',c.persona.trim()||'（設定なし）',
      '','【口調】',c.style.trim()||'（設定なし）',
      '','【相手】',me+(c.call.trim()?'（'+c.name+'からの呼び方：'+c.call.trim()+'）':''),
      '','【企画】',pl+'：'+pd,
      '','【恋愛の会話】',KK_LOVE[c.love||0],
      '','【返し方】',
      '- '+c.name+'のセリフだけを書く。名前、かぎかっこ、ト書き、説明、前置きは付けない。',
      '- 配信で声に出して読む前提。ふだんは2〜4文。説明を求められたときは長くしてよい。',
      '- 絵文字は使わない。実在の人を傷つける内容、個人情報、配信のルールに反する内容は言わない。'
    ].join('\n')
  }
  // API に渡す会話：記録の直近 ctx 件＋いまの発言。同じ側が続いたらまとめ、相手の発言から始める
  function kkMessages(say){
    const a=kkState(),c=kkChar(),msgs=[];
    const add=(role,t)=>{const l=msgs[msgs.length-1];if(l&&l.role===role)l.content+='\n'+t;else msgs.push({role,content:t})};
    for(const t of kkLog().slice(-a.ctx))add(t.who==='me'?'user':'assistant',t.t);
    add('user',say.trim()||'（発言なし。'+c.name+'から話を振ってください）');
    if(msgs[0].role!=='user')msgs.unshift({role:'user',content:'（配信が始まりました）'});
    return msgs
  }
  // 0.11.13：手元のAIは、できた端から少しずつ受け取る（stream）。
  // CPU だけで動く古いパソコンでは、返事が最後までできるのに3分以上かかることがあり、以前は「3分で打ち切り」で返事を捨てていた。
  // いまは、書き始めるまで（モデルの読み込み・依頼文を読む時間）を最大5分、書き始めてからは「1分半なにも届かない」ときだけ打ち切る（全体の上限は10分）。
  // 待っている間は、経過の秒数と、書けた字数を onProg で知らせる
  async function kkCallLocal(system,messages,max,onProg){
    const ac=new AbortController(),t0=performance.now();
    let why='',first=false,chars=0,think=0,raw='',lastAt=t0;
    const stop=w=>{if(!why){why=w;ac.abort()}};
    const tick=setInterval(()=>{
      const now=performance.now(),sec=Math.round((now-t0)/1000);
      if(!first&&now-t0>300000)stop('timeout_first');
      else if(first&&now-lastAt>90000)stop('timeout_idle');
      else if(now-t0>600000)stop('timeout');
      if(onProg)try{onProg({sec,first,chars,think})}catch(_){}
    },1000);
    try{
      let r;
      try{
        r=await fetch(kkLocalBase()+'/v1/chat/completions',{...kkLocalFetchOpt(),method:'POST',signal:ac.signal,headers:{'content-type':'application/json'},body:JSON.stringify({model:kkConn.model.local,max_tokens:max||kkConn.local.max,stream:true,...(kkIsOllama()?{reasoning_effort:'none'}:{}),messages:[{role:'system',content:system+(/^qwen3/i.test(kkConn.model.local)?'\n/no_think':'')},...messages]})})
      }catch(e){throw new Error(e.name==='AbortError'?(why||'timeout'):'net')}
      if(!r.ok){let j=null;try{j=await r.json()}catch(_){}const e=new Error('http');e.status=r.status;e.detail=String(j?.error?.message||'').slice(0,200);throw e}
      const ct=r.headers.get('content-type')||'';
      if(!/event-stream/i.test(ct)||!r.body){
        // 少しずつ送らない相手（stream を受け付けない作り）：できあがった返事をまとめて受け取る
        let j=null;try{j=await r.json()}catch(e){throw new Error(e.name==='AbortError'?(why||'timeout'):'net')}
        raw=j?.choices?.[0]?.message?.content||''
      }else{
        const rd=r.body.getReader(),dec=new TextDecoder();let buf='',done=false;
        while(!done){
          let x;try{x=await rd.read()}catch(e){throw new Error(e.name==='AbortError'?(why||'timeout'):'net')}
          if(x.done)break;
          buf+=dec.decode(x.value,{stream:true});
          let i;
          while((i=buf.indexOf('\n'))>=0){
            const line=buf.slice(0,i).trim();buf=buf.slice(i+1);
            if(!line.startsWith('data:'))continue;
            const d=line.slice(5).trim();
            if(d==='[DONE]'){done=true;break}
            let j=null;try{j=JSON.parse(d)}catch(_){continue}
            if(j?.error){const e=new Error('http');e.status=500;e.detail=String(j.error.message||j.error).slice(0,200);throw e}
            const dl=j?.choices?.[0]?.delta||{};
            const th=String(dl.reasoning||dl.reasoning_content||''),tx=String(dl.content||'');
            if(th||tx){first=true;lastAt=performance.now()}
            think+=th.length;raw+=tx;
            // <think> が閉じていない間は、考え中として数える
            if(/<think>/.test(raw)&&!/<\/think>/.test(raw)){chars=0;think+=tx.length}else chars=kkStripThink(raw).length
          }
        }
      }
      const text=kkStripThink(raw);
      if(!String(text).trim())throw new Error('empty');
      kkLastLocal={sec:Math.round((performance.now()-t0)/1000),chars:text.length};
      return String(text)
    }finally{clearInterval(tick)}
  }
  let kkLastLocal=null;
  async function kkCall(via,system,messages,max,onProg){
    if(via==='local')return kkCallLocal(system,messages,max,onProg);
    const key=via==='local'?'':kkKeyOf(via);
    if(!key&&via!=='local')throw new Error('nokey');
    const ac=new AbortController(),tm=setTimeout(()=>ac.abort(),via==='local'?180000:60000);
    let r;
    try{
      if(via==='claude')r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',signal:ac.signal,headers:{'content-type':'application/json','x-api-key':key,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'},body:JSON.stringify({model:kkConn.model.claude,max_tokens:max||800,system,messages})});
      else if(via==='local')r=await fetch(kkLocalBase()+'/v1/chat/completions',{...kkLocalFetchOpt(),method:'POST',signal:ac.signal,headers:{'content-type':'application/json'},body:JSON.stringify({model:kkConn.model.local,max_tokens:max||kkConn.local.max,stream:false,...(kkIsOllama()?{reasoning_effort:'none'}:{}),messages:[{role:'system',content:system+(/^qwen3/i.test(kkConn.model.local)?'\n/no_think':'')},...messages]})});
      else r=await fetch('https://api.openai.com/v1/chat/completions',{method:'POST',signal:ac.signal,headers:{'content-type':'application/json','authorization':'Bearer '+key},body:JSON.stringify({model:kkConn.model.openai,max_completion_tokens:max||2000,messages:[{role:'system',content:system},...messages]})});
    }catch(e){clearTimeout(tm);throw new Error(e.name==='AbortError'?'timeout':'net')}
    clearTimeout(tm);
    let j=null;try{j=await r.json()}catch(_){}
    if(!r.ok){const m=j?.error?.message||'';const e=new Error('http');e.status=r.status;e.detail=String(m).slice(0,200);throw e}
    let text=via==='claude'?(j?.content||[]).filter(x=>x.type==='text').map(x=>x.text).join(''):(j?.choices?.[0]?.message?.content||'');
    if(via==='local')text=kkStripThink(text);
    if(!String(text).trim())throw new Error('empty');
    return String(text)
  }
  function kkErrText(e,via){
    const v=KK_VIA[via]||via;
    if(e.message==='nokey')return v+' の APIキーが入っていません（「Claude・ChatGPT とのつなぎ方」で入れます）';
    if(e.message==='timeout_first')return v+'：5分待っても書き始めませんでした。モデルの読み込みか、依頼文を読むところで止まっています（パソコンのメモリが足りないと、ここで止まりやすくなります。もっと小さいモデルにすると速くなります）';
    if(e.message==='timeout_idle')return v+'：書いている途中で、1分半なにも届かなくなりました（パソコンが重くなっているか、手元のAIが止まった可能性があります）';
    if(e.message==='timeout')return v+' から'+(via==='local'?'10分':'60秒')+'たっても返事が終わりませんでした'+(via==='local'?'（もっと小さいモデルにするか、返事の長さを短くすると速くなります）':'');
    if(e.message==='net')return via==='local'?'手元のAI（'+kkLocalBase()+'）につながりませんでした。Ollama・LM Studio が動いているか（Linux なら systemctl status ollama）、ブラウザの「ローカルネットワークへのアクセス」を許可したか、このページからの呼び出しを許す設定（Ollama は OLLAMA_ORIGINS、LM Studio は CORS）を入れて起動し直したかを確かめてください':v+' につながりませんでした（ネットの接続を確かめてください）';
    if(e.message==='empty')return v+' の返事が空でした';
    const s=e.status;
    if(via==='local'&&s===403)return v+'：このページからの呼び出しが許されていません（Ollama は OLLAMA_ORIGINS、LM Studio は CORS の設定）（403）';
    if(via==='local'&&(s===404||s===400)&&/model|not found/i.test(e.detail||''))return v+'：モデル「'+kkConn.model.local+'」が見つかりません。Ollama なら ollama pull で入れたか、名前が合っているか（ollama list で見られます）を確かめてください（'+s+'）';
    const why=s===401||s===403?'APIキーが違うか、使えない状態です':s===404?'モデルの名前が見つかりません（'+kkConn.model[via]+'）':s===429?'混み合っているか、利用の上限・残高を超えています':s===400?'送った内容を受け付けませんでした':s>=500?v+' 側の不具合です。少しおいて送り直してください':'エラーが返りました';
    return v+'：'+why+'（'+s+(e.detail?'：'+e.detail:'')+'）'
  }

  // ---- 依頼文（手渡し）
  function kkPrompt(say){
    const a=kkState(),c=kkChar(),me=kkMe(),[pl,pd]=KK_PLANS[a.plan];
    const recent=kkLog().slice(-a.ctx).map(t=>(t.who==='me'?me:c.name)+'：'+t.t.replace(/\n+/g,' ')).join('\n');
    return ['あなたは「'+c.name+'」として、配信の掛け合いで、次のひとことだけを返します。',
      '','【人格・関係性】',c.persona.trim()||'（設定なし）',
      '','【口調】',c.style.trim()||'（設定なし）',
      '','【相手】',me+(c.call.trim()?'（'+c.name+'からの呼び方：'+c.call.trim()+'）':''),
      '','【企画】',pl+'：'+pd,
      '','【恋愛の会話】',KK_LOVE[c.love||0],
      ...(recent?['','【これまでの会話（下ほど新しい）】',recent]:[]),
      '','【'+me+'の発言】',say.trim()||'（発言なし。'+c.name+'から話を振ってください）',
      '','【返し方】',
      '- '+c.name+'のセリフだけを書く。名前、かぎかっこ、ト書き、説明、前置きは付けない。',
      '- 配信で声に出して読む前提。ふだんは2〜4文。説明を求められたときは長くしてよい。',
      '- 絵文字は使わない。実在の人を傷つける内容、個人情報、配信のルールに反する内容は言わない。'
    ].join('\n')
  }
  // 返答を字幕の行に分ける：改行と文末（。！？!?）で切り、短すぎる切れ端は前につなぐ。1行は90字まで
  function kkSplit(raw){
    let t=String(raw||'').replace(/\r/g,'').trim();
    const nm=kkChar().name;
    t=t.replace(new RegExp('^\\s*(?:'+nm.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'|リオ)\\s*[：:]\\s*','gm'),'').replace(/^[「『]([\s\S]*)[」』]$/,'$1');
    const out=[];
    for(const para of t.split(/\n+/).map(x=>x.trim()).filter(Boolean)){
      const parts=para.match(/[^。！？!?]+[。！？!?」』）)…]*|[。！？!?]+/g)||[para];
      let first=true;
      for(let p of parts){
        p=p.trim();if(!p)continue;
        const last=out[out.length-1];
        if(last&&(p.length<6||(!first&&last.length<6))&&(last+p).length<=90)out[out.length-1]=last+p;else out.push(p);
        first=false
      }
    }
    return out.flatMap(x=>{const r=[];while(x.length>90){r.push(x.slice(0,90));x=x.slice(90)}r.push(x);return r}).filter(Boolean).slice(0,40)
  }

  // ---- 字幕
  let kkQ=[],kkI=0;
  function kkShow(text,who){
    play.slot=null;
    play.serif={title:'掛け合い',text,at:performance.now(),who,...(kkState().pos?{pos:kkState().pos}:{})};
    renderSerifs();if(typeof bridgeEmit==='function')bridgeEmit('serif',{text,title:'掛け合い'})
  }
  function kkNext(){
    if(kkI>=kkQ.length){toast(kkQ.length?'字幕は全部出しました':'まだ字幕がありません（② 取り込む）');return}
    kkShow(kkQ[kkI],kkChar().name);kkI++;renderKkLines()
  }
  function kkHide(){if(play.serif?.title==='掛け合い')play.serif=null;renderSerifs();renderKkLines()}

  // ---- 画面
  function renderKkLines(){
    const ol=E('kkLines');
    ol.replaceChildren(...kkQ.map((t,i)=>{
      const li=document.createElement('li');li.className=(i===kkI-1&&play.serif?.title==='掛け合い'?'on':'')+(i<kkI?' done':'');
      const sp=document.createElement('span');sp.className='sb-name';sp.textContent=(i+1)+'. '+t;
      li.append(sp,rowBtn('▶ 出す','',()=>{kkShow(t,kkChar().name);kkI=i+1;renderKkLines()}));return li}));
    const left=kkQ.length-kkI;
    E('kkNext').textContent=left>0?'③ 次の字幕を出す ▶（あと'+left+'）':'③ 次の字幕を出す ▶';
    const live=E('kkLive');live.hidden=!kkQ.length&&!kkApi();
    E('kkLiveSendBox').hidden=!kkApi();E('kkLiveIn').placeholder=kkChar().name+'に話しかける（空なら、話を振ってもらう）';
    E('kkLiveSay').hidden=!kkQ.length;E('kkLiveNext').hidden=E('kkLiveHide').hidden=!kkQ.length;
    if(kkQ.length){E('kkLiveSay').textContent=kkChar().name+'：'+(left>0?'次「'+kkQ[kkI].slice(0,40)+(kkQ[kkI].length>40?'…':'')+'」（あと'+left+'）':'全部出しました');E('kkLiveNext').disabled=left<=0}
  }
  function renderKkLog(){
    const c=kkChar(),me=kkMe(),log=kkLog();
    E('kkLog').replaceChildren(...(log.length?log.slice().reverse().map(t=>{const li=document.createElement('li');const w=document.createElement('span');w.className='kk-who';w.textContent=t.who==='me'?me:c.name;const sp=document.createElement('span');sp.className='sb-name';sp.textContent=t.t;li.append(w,sp);return li}):[Object.assign(document.createElement('li'),{textContent:'まだ記録はありません'})]));
    E('kkLogBox').querySelector('summary').textContent='これまでの会話（'+c.name+'×'+KK_PLANS[kkState().plan][0]+'・'+log.length+'発言）'
  }
  function renderKk(){
    const a=kkState(),c=kkChar();
    E('kkChar').replaceChildren(...a.chars.map(x=>new Option(x.name,x.id)));E('kkChar').value=c.id;
    E('kkPlan').value=a.plan;E('kkCtx').value=String(a.ctx);E('kkPos').value=a.pos||'';E('kkMe').value=a.me;E('kkMe').placeholder=(state.profiles||[]).find(p=>p.id===state.profileId)?.name||'';
    E('kkName').value=c.name;E('kkCall').value=c.call;E('kkLove').value=String(c.love||0);E('kkPersona').value=c.persona;E('kkStyle').value=c.style;
    E('kkDel').disabled=a.chars.length<2;
    renderKkConn();renderKkLines();kkLoad()
  }
  const kkLogText=()=>{const c=kkChar(),me=kkMe();return kkLog().map(t=>(t.who==='me'?me:c.name)+'：'+t.t).join('\n')};

  function renderKkConn(){
    E('kkVia').value=kkConn.via;E('kkAuto').checked=kkConn.auto;
    E('kkHandBox').hidden=kkApi();E('kkAuto').closest('label').hidden=!kkApi();
    E('kkModelClaude').value=kkConn.model.claude;E('kkModelOpenai').value=kkConn.model.openai;
    E('kkLocalUrl').value=kkConn.local.url;E('kkModelLocal').value=kkConn.model.local;E('kkLocalMax').value=String(kkConn.local.max);
    E('kkKeyClaude').value=kkKeyOf('claude');E('kkKeyOpenai').value=kkKeyOf('openai');
    renderKkBusy()
  }
  E('kkVia').onchange=e=>{kkConn.via=e.target.value;kkConnSave();renderKkConn();renderKkLines();
    E('kkInfo').textContent=kkConn.via==='local'?'「① 手元のAI に送る」で、返事が字幕の行になります。つながらないときは、下の「つなぎ方」の「つながるか試す」で確かめられます。':kkApi()?(kkKeyOf(kkConn.via)?'「① '+KK_VIA[kkConn.via]+' に送る」で、返事が字幕の行になります。':KK_VIA[kkConn.via]+' の APIキーがまだありません。下の「Claude・ChatGPT とのつなぎ方」で入れます。'):''};
  E('kkAuto').onchange=e=>{kkConn.auto=e.target.checked;kkConnSave()};
  for(const [id,v] of [['kkKeyClaude','claude'],['kkKeyOpenai','openai']])E(id).onchange=e=>{kkLsSet('otonoha-ai-key-'+v,e.target.value.trim());E('kkConnInfo').textContent=e.target.value.trim()?KK_VIA[v]+' のキーを、このブラウザに置きました':''};
  for(const [id,v] of [['kkModelClaude','claude'],['kkModelOpenai','openai']])E(id).onchange=e=>{kkConn.model[v]=e.target.value.trim().slice(0,80)||KK_MODEL[v];e.target.value=kkConn.model[v];kkConnSave()};
  E('kkLocalUrl').onchange=e=>{const v=e.target.value.trim();kkConn.local.url=/^https?:\/\/[^\s]{1,200}$/.test(v)?v:KK_LOCAL_URL;e.target.value=kkConn.local.url;kkConnSave()};
  E('kkModelLocal').onchange=e=>{kkConn.model.local=e.target.value.trim().slice(0,120)||KK_MODEL.local;e.target.value=kkConn.model.local;kkConnSave()};
  E('kkLocalMax').onchange=e=>{const n=Number(e.target.value);kkConn.local.max=[200,400,800].includes(n)?n:400;kkConnSave()};
  E('kkKeyTest').onclick=async e=>{
    const via=kkApi()?kkConn.via:(kkKeyOf('claude')?'claude':'openai'),b=e.currentTarget;
    b.disabled=true;E('kkConnInfo').textContent=KK_VIA[via]+' に試しに送っています…';
    try{await kkCall(via,'短く返事をしてください。',[{role:'user',content:'テストです。「つながりました」とだけ返してください。'}],via==='local'?300:50,via==='local'?kkProgText(E('kkConnInfo')):null);E('kkConnInfo').textContent=KK_VIA[via]+' につながりました（モデル：'+kkConn.model[via]+(via==='local'&&kkLastLocal?'・'+kkLastLocal.sec+'秒':'')+'）'}
    catch(err){E('kkConnInfo').textContent=kkErrText(err,via)}
    finally{b.disabled=false}
  };
  // 0.11.12：手元のAIに入っているモデルを読み込んで、「モデルの名前」の候補にする（Ollama・LM Studio とも /v1/models）
  const kkLocalListBtn=E('kkLocalList');
  if(kkLocalListBtn)kkLocalListBtn.onclick=async e=>{
    const b=e.currentTarget;b.disabled=true;E('kkConnInfo').textContent='手元のAI（'+kkLocalBase()+'）に、入っているモデルを尋ねています…';
    const ac=new AbortController(),tm=setTimeout(()=>ac.abort(),15000);
    try{
      let r;
      try{r=await fetch(kkLocalBase()+'/v1/models',{...kkLocalFetchOpt(),signal:ac.signal})}catch(err){throw new Error(err.name==='AbortError'?'timeout':'net')}
      if(!r.ok){const er=new Error('http');er.status=r.status;throw er}
      const j=await r.json().catch(()=>null),ids=(j?.data||[]).map(x=>String(x?.id||'')).filter(Boolean).slice(0,200);
      if(!ids.length){E('kkConnInfo').textContent='手元のAIにつながりましたが、モデルが1つも入っていません（Ollama なら ollama pull qwen3:4b などで入れます）';return}
      const dl=E('kkModelsLocal');
      if(dl)dl.replaceChildren(...ids.map(id=>Object.assign(document.createElement('option'),{value:id})));
      let note='';
      if(!ids.includes(kkConn.model.local)){note='「'+kkConn.model.local+'」は入っていないため、「'+ids[0]+'」にしました。';kkConn.model.local=ids[0].slice(0,120);E('kkModelLocal').value=kkConn.model.local;kkConnSave()}
      E('kkConnInfo').textContent='入っているモデル（'+ids.length+'）：'+ids.join('、')+'。'+note+'「モデルの名前」の欄で選べます'
    }catch(err){E('kkConnInfo').textContent=kkErrText(err,'local')}
    finally{clearTimeout(tm);b.disabled=false}
  };
  E('kkKeyDel').onclick=e=>armed(e.currentTarget,'もう一度押すと、Claude と ChatGPT のキーをこのブラウザから消す',()=>{kkLsSet('otonoha-ai-key-claude','');kkLsSet('otonoha-ai-key-openai','');renderKkConn();E('kkConnInfo').textContent='キーを消しました'});

  E('kkChar').onchange=e=>{kkState().cur=e.target.value;save();kkQ=[];kkI=0;renderKk()};
  E('kkPlan').onchange=e=>{kkState().plan=e.target.value;save();renderKk()};
  E('kkCtx').onchange=e=>{kkState().ctx=Number(e.target.value)||8;save()};
  E('kkPos').onchange=e=>{kkState().pos=e.target.value;save();if(play.serif?.title==='掛け合い'){if(kkState().pos)play.serif.pos=kkState().pos;else delete play.serif.pos}};
  E('kkMe').oninput=e=>{kkState().me=e.target.value.slice(0,40);save();renderKkLog()};
  for(const [id,k,n] of [['kkName','name',40],['kkCall','call',40],['kkPersona','persona',4000],['kkStyle','style',4000]])
    E(id).oninput=e=>{kkChar()[k]=e.target.value.slice(0,n);if(k==='name'){E('kkChar').selectedOptions[0].textContent=kkChar().name||'名前なし';renderKkLines()}save()};
  E('kkName').onchange=()=>{if(!kkChar().name.trim()){kkChar().name='名前なし';renderKk();save()}};
  E('kkLove').onchange=e=>{kkChar().love=Number(e.target.value)||0;save()};
  E('kkMake').onclick=async()=>{
    if(kkApi()){await kkSend(E('kkSay').value.trim(),E('kkSay'));return}
    kkPending=E('kkSay').value.trim();
    await copy(kkPrompt(kkPending));
    E('kkInfo').textContent='依頼文をコピーしました。ChatGPT や Claude の会話に貼って送り、返ってきた文を「② 返ってきた文を貼る」に貼ります。'
  };
  E('kkMine').onclick=()=>{const t=E('kkSay').value.trim();if(!t){toast('あなたの発言が空です');return}kkShow(t.slice(0,600),kkMe())};
  async function kkTakeLines(lines,say){
    const log=kkLog();
    if(say)log.push({who:'me',t:say.slice(0,2000),at:new Date().toISOString()});
    log.push({who:'ai',t:lines.join(''),at:new Date().toISOString()});
    kkLogs.set(kkKey(),log.slice(-40));await kkLogSave();
    kkQ=lines;kkI=0;renderKkLines();renderKkLog();
    E('kkInfo').textContent='字幕を'+lines.length+'行に分けました。「③ 次の字幕を出す」か、本番の「🎲 企画」タブの「💬 次の字幕」で1行ずつ出します。'
  }
  E('kkTake').onclick=async()=>{
    const raw=E('kkReply').value,lines=kkSplit(raw);
    if(!lines.length){toast('返ってきた文が空です');return}
    await kkTakeLines(lines,kkPending);
    kkPending='';E('kkSay').value='';E('kkReply').value='';
  };
  // ---- そのまま送る（Claude／ChatGPT）
  let kkBusy=false;
  async function kkSend(say,from){
    if(kkBusy)return;
    const via=kkConn.via,c=kkChar();
    kkBusy=true;renderKkBusy();
    E('kkInfo').textContent=KK_VIA[via]+' に送っています…';
    try{
      const text=await kkCall(via,kkSystem(),kkMessages(say),0,via==='local'?kkProgText(E('kkInfo')):null);
      const lines=kkSplit(text);
      if(!lines.length)throw new Error('empty');
      await kkTakeLines(lines,say);
      if(via==='local'&&kkLastLocal)E('kkInfo').textContent+='（手元のAI：'+kkLastLocal.sec+'秒・'+kkLastLocal.chars+'字）';
      if(from)from.value='';
      if(kkConn.auto)kkNext()
    }catch(e){const m=kkErrText(e,via);E('kkInfo').textContent=m;toast(m,6000)}
    finally{kkBusy=false;renderKkBusy()}
  }
  // 手元のAIを待っている間の表示（経過の秒数・書けた字数）
  function kkProgText(el){
    return p=>{el.textContent=!p.first?'手元のAIが準備しています…（'+p.sec+'秒。最初の1回は、モデルの読み込みと依頼文を読む時間がかかります）':'手元のAIが返事を書いています…（'+p.sec+'秒・'+p.chars+'字'+(p.think&&!p.chars?'・考え中':'')+'）'}
  }
  function renderKkBusy(){
    for(const id of ['kkMake','kkLiveSend'])E(id).disabled=kkBusy;
    E('kkMake').textContent=kkApi()?(kkBusy?'返事を待っています…':'① '+KK_VIA[kkConn.via]+' に送る'):'① 依頼文をコピー';
    E('kkLiveSend').textContent=kkBusy?'待っています…':'送る'
  }
  E('kkLiveSend').onclick=()=>kkSend(E('kkLiveIn').value.trim(),E('kkLiveIn'));
  E('kkLiveIn').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();E('kkLiveSend').click()}};
  E('kkNext').onclick=kkNext;E('kkLiveNext').onclick=kkNext;
  E('kkHide').onclick=kkHide;E('kkLiveHide').onclick=kkHide;
  E('kkLogCopy').onclick=()=>{const t=kkLogText();if(!t){toast('まだ記録はありません');return}copy(t)};
  E('kkLogSave').onclick=()=>{const t=kkLogText();if(!t){toast('まだ記録はありません');return}
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([t+'\n'],{type:'text/plain'}));a.download='掛け合い_'+kkChar().name+'_'+KK_PLANS[kkState().plan][0]+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)};
  E('kkLogClear').onclick=e=>armed(e.currentTarget,'もう一度押すと、この会話の記録を消す',async()=>{kkLogs.set(kkKey(),[]);await kkLogSave();renderKkLog();toast('この会話の記録を消しました')});
  E('kkDup').onclick=()=>{const a=kkState();if(a.chars.length>=12){toast('キャラクターは12人までです');return}
    const c=JSON.parse(JSON.stringify(kkChar()));c.id='c'+Date.now().toString(36);c.name=(c.name+'（複製）').slice(0,40);a.chars.push(c);a.cur=c.id;save();kkQ=[];kkI=0;renderKk();toast('複製しました。名前と設定を直してください')};
  E('kkReset').onclick=e=>armed(e.currentTarget,'もう一度押すと、人格・口調・呼び方を初めの設定に戻す',()=>{const c=kkChar(),r=KK_RIO();Object.assign(c,{name:r.name,persona:r.persona,style:r.style,call:r.call,love:r.love});save();renderKk()});
  E('kkDel').onclick=e=>{const a=kkState();if(a.chars.length<2)return;armed(e.currentTarget,'もう一度押すと、このキャラクターを消す（会話の記録は残ります）',()=>{a.chars=a.chars.filter(c=>c.id!==a.cur);a.cur=a.chars[0].id;save();kkQ=[];kkI=0;renderKk()})};
  renderKk();
