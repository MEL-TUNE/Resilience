/* 動画の収録：WebCodecs で1コマずつ圧縮して WebM にまとめる収録（0.11.14）
   Android の Chrome では、描いた絵（canvas）を MediaRecorder で動画にすると、画質の設定を上げても、
   絵が崩れてぐちゃぐちゃになることがある（端末の圧縮の部品との相性。作者の GALAXY で、高画質でも最高画質でも崩れた）。
   ここでは、描き終えたコマを1枚ずつ VideoEncoder に渡し、画質（ビットレート）・キーフレームの間隔・画質優先を自分で指定して圧縮し、
   音は AudioEncoder（Opus）で圧縮して、WebM（Matroska）の形に自分で並べる。
   61-capture.js からは MediaRecorder と同じ形（state・mimeType・start・stop・requestData・ondataavailable・onstop・onerror）で使う。
   ほかのファイルから先に呼ばれることがあるので、関数宣言だけにする（定数は関数の中） */

  // この仕組みが使えるか（VideoEncoder・AudioEncoder・音の流れを1つずつ受け取る MediaStreamTrackProcessor）
  function vcSupported(){
    return typeof VideoEncoder==='function'&&typeof AudioEncoder==='function'&&typeof VideoFrame==='function'&&typeof MediaStreamTrackProcessor==='function'
  }
  function vcIsAndroid(){return /Android/i.test(navigator.userAgent||'')}
  // どちらで収録するか：auto＝Android だけ WebCodecs／webcodecs＝いつも／mediarecorder＝いつもブラウザ標準
  function vcWant(){
    const e=state.vidEngine||'auto';
    if(!vcSupported())return false;
    return e==='webcodecs'||((e==='auto'||e==='xmp4')&&vcIsAndroid())
  }

  // ---- EBML（WebM の入れ物）を書くための小さな道具
  function vcBytes(n,len){const a=new Uint8Array(len);for(let i=len-1;i>=0;i--){a[i]=n&255;n=Math.floor(n/256)}return a}
  function vcUint(n){let len=1;while(len<8&&n>=2**(8*len))len++;return vcBytes(n,len)}
  function vcSize(n){
    // 大きさの書き方（先頭のビットで長さを表す）
    for(let len=1;len<=8;len++){if(n<2**(7*len)-1){const b=vcBytes(n,len);b[0]|=1<<(8-len);return b}}
    throw new Error('too big')
  }
  function vcCat(list){let n=0;for(const x of list)n+=x.length;const out=new Uint8Array(n);let o=0;for(const x of list){out.set(x,o);o+=x.length}return out}
  function vcId(hex){const a=[];for(let i=0;i<hex.length;i+=2)a.push(parseInt(hex.slice(i,i+2),16));return new Uint8Array(a)}
  function vcEl(hex,data){
    const d=data instanceof Uint8Array?data:Array.isArray(data)?vcCat(data):typeof data==='string'?new TextEncoder().encode(data):vcUint(data);
    return vcCat([vcId(hex),vcSize(d.length),d])
  }
  function vcFloat(hex,v){const b=new Uint8Array(8);new DataView(b.buffer).setFloat64(0,v);return vcCat([vcId(hex),vcSize(8),b])}

  // ---- 収録の本体
  function VcRecorder(opt){
    this.state='inactive';
    this.mimeType='video/webm';
    this.ondataavailable=null;this.onstop=null;this.onerror=null;
    this.o=opt;
    this.ve=null;this.ae=null;this.areader=null;
    this.t0=0;this.lastFrameAt=-1e9;this.frameN=0;this.dropped=0;this.warned=false;
    this.vcodec='';this.headerDone=false;this.opusHead=null;
    this.pend=[];this.clusterAt=0;this.bounds=[];this.lastTs={v:-1,a:-1};
    this.audioSamples=0;this.audioRate=48000;this.audioCh=2;
    this.closing=false;this.failed=false
  }
  VcRecorder.prototype.fail=function(msg){
    if(this.failed)return;
    this.failed=true;
    try{this.onerror&&this.onerror({error:new Error(msg)})}catch(_){}
  };
  VcRecorder.prototype.start=function(){
    this.state='recording';
    this.t0=performance.now();
    vcActive=this;
    this.init().catch(e=>this.fail('この端末では WebCodecs の収録を始められませんでした（'+(e?.message||e)+'）'))
  };
  VcRecorder.prototype.init=async function(){
    const o=this.o,w=o.canvas.width,h=o.canvas.height;
    // 画質優先・可変のビットレートで、使える形式を順に試す（VP9 → VP8）
    const base={width:w,height:h,bitrate:o.bitrate,framerate:o.fps,bitrateMode:'variable',latencyMode:'quality'};
    let cfg=null;
    // Android では、端末の圧縮の部品（ハードウェア）を避け、ソフトウェアで圧縮するほうを先に試す。
    // 崩れの元が端末の部品だった場合に、同じ崩れをくり返さないため（その代わり、間に合わないときはコマを間引く）
    const hws=vcIsAndroid()?['prefer-software','no-preference']:['no-preference','prefer-software'];
    for(const [codec,name] of [['vp09.00.31.08','V_VP9'],['vp09.00.40.08','V_VP9'],['vp8','V_VP8']]){
      for(const hw of hws){
        const c={...base,codec,hardwareAcceleration:hw};
        try{const s=await VideoEncoder.isConfigSupported(c);if(s&&s.supported){cfg=c;this.vcodec=name;break}}catch(_){}
        // latencyMode・bitrateMode を受け付けない作りのために、外した形も試す
        const c2={width:w,height:h,bitrate:o.bitrate,framerate:o.fps,codec,hardwareAcceleration:hw};
        try{const s=await VideoEncoder.isConfigSupported(c2);if(s&&s.supported){cfg=c2;this.vcodec=name;break}}catch(_){}
      }
      if(cfg)break
    }
    if(!cfg)throw new Error('使える映像の形式がありません');
    this.w=w;this.h=h;
    this.ve=new VideoEncoder({output:(chunk)=>this.onVideo(chunk),error:e=>this.fail('映像の圧縮でエラー：'+(e?.message||e))});
    this.ve.configure(cfg);
    // 音：収録用の音の流れ（効果音・BGM・マイクを混ぜたもの）を、少しずつ受け取って Opus にする
    if(o.audioTrack){
      const st=o.audioTrack.getSettings?.()||{};
      this.audioRate=st.sampleRate||48000;this.audioCh=Math.min(2,st.channelCount||2);
      const acfg={codec:'opus',sampleRate:this.audioRate,numberOfChannels:this.audioCh,bitrate:o.abitrate||192000};
      let ok=false;try{ok=(await AudioEncoder.isConfigSupported(acfg)).supported}catch(_){}
      if(!ok&&this.audioRate!==48000){acfg.sampleRate=48000;try{ok=(await AudioEncoder.isConfigSupported(acfg)).supported}catch(_){}}
      if(!ok)throw new Error('音の圧縮（Opus）に対応していません');
      this.ae=new AudioEncoder({output:(chunk,meta)=>this.onAudio(chunk,meta),error:e=>this.fail('音の圧縮でエラー：'+(e?.message||e))});
      this.ae.configure(acfg);
      this.audioCfgRate=acfg.sampleRate;
      const proc=new MediaStreamTrackProcessor({track:o.audioTrack});
      this.areader=proc.readable.getReader();
      this.pumpAudio()
    }
    this.ready=true
  };
  VcRecorder.prototype.pumpAudio=async function(){
    const rd=this.areader;
    for(;;){
      let x;try{x=await rd.read()}catch(_){break}
      if(x.done)break;
      const ad=x.value;
      if(this.state!=='recording'||!this.ae||this.ae.state!=='configured'){ad.close();if(this.state!=='recording')break;continue}
      try{
        // 音の時刻は、受け取った量から数える（映像の時刻と同じ「収録を始めてから」の時間）
        let frame=ad;
        if(ad.sampleRate!==this.audioCfgRate||ad.numberOfChannels!==this.audioCh)frame=vcConvertAudio(ad,this.audioCfgRate,this.audioCh);
        const ts=Math.round(this.audioSamples/frame.sampleRate*1e6);
        this.audioSamples+=frame.numberOfFrames;
        const fixed=vcRetime(frame,ts);
        this.ae.encode(fixed);
        fixed.close();if(frame!==ad)frame.close()
      }catch(e){this.fail('音の受け取りでエラー：'+(e?.message||e))}
      ad.close()
    }
  };
  // 1コマ：描き終えたあと、60-frame.js から呼ばれる
  VcRecorder.prototype.frame=function(now){
    if(this.state!=='recording'||!this.ready||!this.ve||this.ve.state!=='configured')return;
    const gap=1000/this.o.fps;
    if(now-this.lastFrameAt<gap*.8)return;
    this.lastFrameAt=now;
    // 圧縮が追いつかないときは、このコマを見送る（たまり続けてメモリを使い切らないように）
    if(this.ve.encodeQueueSize>4){
      this.dropped++;
      if(this.dropped>=this.o.fps*3&&!this.warned){this.warned=true;toast('この端末では圧縮が間に合わないため、コマを間引いて収録しています。設定の「映像のなめらかさ」を15fpsにすると、なめらかになります',9000)}
      return
    }
    const ts=Math.round((now-this.t0)*1000);
    let vf=null;
    try{
      vf=new VideoFrame(this.o.canvas,{timestamp:ts,duration:Math.round(gap*1000)});
      const key=this.frameN%Math.max(1,Math.round(this.o.fps*2))===0;
      this.ve.encode(vf,{keyFrame:key});
      this.frameN++
    }catch(e){this.fail('映像の受け取りでエラー：'+(e?.message||e))}
    finally{vf&&vf.close()}
  };
  VcRecorder.prototype.onVideo=function(chunk){
    const d=new Uint8Array(chunk.byteLength);chunk.copyTo(d);
    const ms=Math.round(chunk.timestamp/1000),key=chunk.type==='key';
    if(key)this.bounds.push(ms);
    this.pend.push({t:1,ms,key,d});
    this.lastTs.v=ms;
    this.flush(false)
  };
  VcRecorder.prototype.onAudio=function(chunk,meta){
    if(!this.opusHead){
      const desc=meta?.decoderConfig?.description;
      if(desc){this.opusHead=new Uint8Array(desc instanceof ArrayBuffer?desc:desc.buffer.slice(desc.byteOffset,desc.byteOffset+desc.byteLength))}
    }
    const d=new Uint8Array(chunk.byteLength);chunk.copyTo(d);
    const ms=Math.round(chunk.timestamp/1000);
    this.pend.push({t:2,ms,key:true,d});
    this.lastTs.a=ms;
    this.flush(false)
  };
  VcRecorder.prototype.header=function(){
    const tracks=[vcEl('AE',[vcEl('D7',1),vcEl('73C5',1),vcEl('83',1),vcEl('86',this.vcodec),vcEl('E0',[vcEl('B0',this.w),vcEl('BA',this.h)])])];
    if(this.ae){
      const head=this.opusHead||vcOpusHead(this.audioCh,this.audioCfgRate);
      tracks.push(vcEl('AE',[vcEl('D7',2),vcEl('73C5',2),vcEl('83',2),vcEl('86','A_OPUS'),vcEl('63A2',head),vcEl('E1',[vcFloat('B5',48000),vcEl('9F',this.audioCh)])]))
    }
    const ebml=vcEl('1A45DFA3',[vcEl('4286',1),vcEl('42F7',1),vcEl('42F2',4),vcEl('42F3',8),vcEl('4282','webm'),vcEl('4287',4),vcEl('4285',2)]);
    // 長さ（Duration）は、収録を止めるまで分からないので、同じ大きさ（11バイト）の空き（Void）を置いておき、書き出すときに vcPatchDur で書き込む
    const info=vcEl('1549A966',[vcEl('2AD7B1',1000000),vcEl('4D80','otonoha'),vcEl('5741','otonoha'),new Uint8Array([0xEC,0x89,0,0,0,0,0,0,0,0,0])]);
    // Segment は大きさを「不明」にして、あとから続きを書き足せるようにする
    return vcCat([ebml,vcId('18538067'),new Uint8Array([1,255,255,255,255,255,255,255]),info,vcEl('1654AE6B',tracks)])
  };
  // たまったコマを、キーフレームの区切りごとに1つの Cluster にして出す
  VcRecorder.prototype.flush=function(all){
    const out=[];
    const emit=(end)=>{
      const take=[],keep=[];
      for(const c of this.pend)(c.ms<end?take:keep).push(c);
      this.pend=keep;
      if(!take.length)return;
      take.sort((a,b)=>a.ms-b.ms||a.t-b.t);
      const start=this.clusterAt;
      const blocks=take.map(c=>{
        let rel=Math.max(0,c.ms-start);if(rel>32767)rel=32767;
        const hd=new Uint8Array(4);hd[0]=0x80|c.t;hd[1]=(rel>>8)&255;hd[2]=rel&255;hd[3]=c.key?0x80:0;
        return vcEl('A3',vcCat([hd,c.d]))
      });
      out.push(vcEl('1F43B675',[vcEl('E7',start),...blocks]))
    };
    if(!this.headerDone){
      // 最初の区切りまでは、音の設定（OpusHead）が届くのを待つ
      if(!all&&!(this.bounds.length>=2&&(!this.ae||this.opusHead||this.lastTs.a>0)))return;
      out.push(this.header());this.headerDone=true
    }
    // 次の区切り（キーフレーム）を、映像も音もその先まで進んでから閉じる
    while(this.bounds.length>=2){
      const next=this.bounds[1],slow=this.ae?Math.min(this.lastTs.v,this.lastTs.a):this.lastTs.v;
      if(!all&&slow<next+250)break;
      emit(next);this.clusterAt=next;this.bounds.shift()
    }
    if(all){
      // 残りを、32秒を超えないように区切って出す
      while(this.pend.length){const end=this.clusterAt+30000;emit(end);this.clusterAt=end}
    }
    if(out.length&&this.ondataavailable)try{this.ondataavailable({data:new Blob(out,{type:'video/webm'})})}catch(_){}
  };
  VcRecorder.prototype.requestData=function(){};
  VcRecorder.prototype.stop=function(){
    if(this.state==='inactive'||this.closing)return;
    this.closing=true;this.state='inactive';
    this.durMs=Math.max(0,performance.now()-this.t0);
    if(vcActive===this)vcActive=null;
    (async()=>{
      try{if(this.areader)await this.areader.cancel().catch(()=>{})}catch(_){}
      try{if(this.ve&&this.ve.state==='configured')await this.ve.flush()}catch(_){}
      try{if(this.ae&&this.ae.state==='configured')await this.ae.flush()}catch(_){}
      try{this.flush(true)}catch(e){this.fail('動画のまとめでエラー：'+(e?.message||e))}
      try{this.ve&&this.ve.state!=='closed'&&this.ve.close()}catch(_){}
      try{this.ae&&this.ae.state!=='closed'&&this.ae.close()}catch(_){}
      try{this.onstop&&this.onstop()}catch(_){}
    })()
  };
  // 収録した WebM（このファイルで作ったもの）に、長さを書き込む。空き（Void）が見つからなければ、そのまま返す
  async function vcPatchDur(blob,durMs){
    try{
      if(!blob||!durMs)return blob;
      const head=new Uint8Array(await blob.slice(0,512).arrayBuffer());
      for(let i=0;i+11<=head.length;i++){
        if(head[i]!==0xEC||head[i+1]!==0x89)continue;
        let z=true;for(let k=2;k<11;k++)if(head[i+k]!==0){z=false;break}
        if(!z)continue;
        const d=new Uint8Array(11);d[0]=0x44;d[1]=0x89;d[2]=0x88;new DataView(d.buffer).setFloat64(3,durMs);
        const fixed=head.slice(0,i+11);fixed.set(d,i);
        return new Blob([fixed,blob.slice(i+11)],{type:blob.type})
      }
    }catch(_){}
    return blob
  }
  // Opus の識別ヘッダー（エンコーダーがくれないときに作る）
  function vcOpusHead(ch,rate){
    const b=new Uint8Array(19),v=new DataView(b.buffer);
    b.set(new TextEncoder().encode('OpusHead'),0);b[8]=1;b[9]=ch;v.setUint16(10,312,true);v.setUint32(12,rate,true);v.setUint16(16,0,true);b[18]=0;
    return b
  }
  // AudioData の時刻を付け直す（中身は同じ）
  function vcRetime(ad,ts){
    const n=ad.numberOfFrames,ch=ad.numberOfChannels,buf=new Float32Array(n*ch);
    for(let c=0;c<ch;c++)ad.copyTo(buf.subarray(c*n,(c+1)*n),{planeIndex:c,format:'f32-planar'});
    return new AudioData({format:'f32-planar',sampleRate:ad.sampleRate,numberOfFrames:n,numberOfChannels:ch,timestamp:ts,data:buf})
  }
  // 音の速さ（サンプリング周波数）と、チャンネルの数を合わせる（直線でつなぐ簡単な変換）
  function vcConvertAudio(ad,rate,chOut){
    const n=ad.numberOfFrames,chIn=ad.numberOfChannels,src=[];
    for(let c=0;c<chIn;c++){const a=new Float32Array(n);ad.copyTo(a,{planeIndex:c,format:'f32-planar'});src.push(a)}
    const m=Math.max(1,Math.round(n*rate/ad.sampleRate)),out=new Float32Array(m*chOut);
    for(let c=0;c<chOut;c++){
      const s=src[Math.min(c,chIn-1)];
      for(let i=0;i<m;i++){const p=i*(n-1)/Math.max(1,m-1),k=Math.floor(p),f=p-k;out[c*m+i]=s[k]*(1-f)+(s[Math.min(n-1,k+1)]||0)*f}
    }
    return new AudioData({format:'f32-planar',sampleRate:rate,numberOfFrames:m,numberOfChannels:chOut,timestamp:ad.timestamp,data:out})
  }
  // 60-frame.js から、描き終えるたびに呼ばれる
  var vcActive=null;
  function vcFrame(now){if(vcActive)vcActive.frame(now)}
