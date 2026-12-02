/* 動画の収録：X（旧Twitter）にそのまま載せられる MP4 で録る（0.11.17）
   映像はブラウザの H.264 の圧縮部品（VideoEncoder）、音はブラウザの AAC の圧縮部品（AudioEncoder）で、収録しながら圧縮する。
   アプリが持つのは「MP4 の形に並べる」部分だけで、圧縮の部品（コーデック）は同梱しない（配布するものに他人のライブラリを含まない）。
   ・収録中は、数秒ごとの区切り（fragmented MP4：moof＋mdat）で途中保存する（61-capture.js の途中保存がそのまま使える）。
   ・書き出すとき（62-videos.js の videoBlob）に mp4Faststart で、目次（moov）を先頭に置いた、細切れでない MP4 に並べ直す。
     中身のデータは読み込まずに、元の Blob の一部をそのまま並べる（メモリをほとんど使わない）。
   ・AAC で圧縮できない環境（デスクトップの Linux、Firefox など）や、H.264 を使えない環境では、この方法は使わない（61-capture.js で別の方法に）。
   ・Android では、端末の圧縮の部品で絵が崩れたことがあるため、「自動」のときはソフトウェアで圧縮できる場合だけ使う。
   VcRecorder（61v-webcodecs.js）の、コマの受け取り（frame）と音の受け取り（pumpAudio）・止め方（stop）を借りる。
   ほかのファイルから先に呼ばれることがあるので、関数宣言だけにする（定数は関数の中） */

  // ---- 小さな道具（MP4 の箱）
  function m4u32(n){const b=new Uint8Array(4);new DataView(b.buffer).setUint32(0,n>>>0);return b}
  function m4u16(n){const b=new Uint8Array(2);new DataView(b.buffer).setUint16(0,n&65535);return b}
  function m4u64(n){const b=new Uint8Array(8),v=new DataView(b.buffer);v.setUint32(0,Math.floor(n/4294967296));v.setUint32(4,n>>>0);return b}
  function m4str(s){return new TextEncoder().encode(s)}
  function m4box(type,...parts){
    const body=vcCat(parts.flat().map(p=>p instanceof Uint8Array?p:new Uint8Array(p)));
    return vcCat([m4u32(body.length+8),m4str(type),body])
  }
  function m4full(type,ver,flags,...parts){return m4box(type,new Uint8Array([ver,(flags>>16)&255,(flags>>8)&255,flags&255]),...parts)}
  function m4matrix(){return vcCat([0x00010000,0,0,0,0x00010000,0,0,0,0x40000000].map(m4u32))}
  function m4ftyp(brands){return m4box('ftyp',m4str('isom'),m4u32(512),...brands.map(m4str))}
  function m4mvhd(dur,nextId){return m4full('mvhd',0,0,m4u32(0),m4u32(0),m4u32(1000),m4u32(dur),m4u32(0x00010000),m4u16(0x0100),new Uint8Array(10),m4matrix(),new Uint8Array(24),m4u32(nextId))}
  function m4tkhd(id,dur,w,h,audio){return m4full('tkhd',0,3,m4u32(0),m4u32(0),m4u32(id),m4u32(0),m4u32(dur),new Uint8Array(8),m4u16(0),m4u16(0),m4u16(audio?0x0100:0),m4u16(0),m4matrix(),m4u32(w*65536),m4u32(h*65536))}
  function m4mdhd(scale,dur){return m4full('mdhd',0,0,m4u32(0),m4u32(0),m4u32(scale),m4u32(dur),m4u16(0x55c4),m4u16(0))}
  function m4hdlr(audio){return m4full('hdlr',0,0,m4u32(0),m4str(audio?'soun':'vide'),new Uint8Array(12),m4str(audio?'SoundHandler':'VideoHandler'),new Uint8Array(1))}
  function m4dinf(){return m4box('dinf',m4full('dref',0,0,m4u32(1),m4full('url ',0,1)))}
  function m4avc1(w,h,avcC){
    const name=new Uint8Array(32);
    return m4box('avc1',new Uint8Array(6),m4u16(1),new Uint8Array(16),m4u16(w),m4u16(h),m4u32(0x00480000),m4u32(0x00480000),m4u32(0),m4u16(1),name,m4u16(0x0018),m4u16(0xffff),
      m4box('avcC',avcC),m4box('pasp',m4u32(1),m4u32(1)))
  }
  function m4desc(tag,body){return vcCat([new Uint8Array([tag,body.length]),body])}
  function m4mp4a(rate,ch,asc,br){
    const dsi=m4desc(5,asc);
    const dcd=m4desc(4,vcCat([new Uint8Array([0x40,0x15,0,0,0]),m4u32(br),m4u32(br),dsi]));
    const es=m4desc(3,vcCat([m4u16(2),new Uint8Array([0]),dcd,m4desc(6,new Uint8Array([2]))]));
    return m4box('mp4a',new Uint8Array(6),m4u16(1),new Uint8Array(8),m4u16(ch),m4u16(16),m4u16(0),m4u16(0),m4u32(rate*65536),m4full('esds',0,0,es))
  }
  // AAC の設定（AudioSpecificConfig）：エンコーダーがくれないときに作る（AAC LC）
  function m4asc(rate,ch){
    const fi=[96000,88200,64000,48000,44100,32000,24000,22050,16000,12000,11025,8000].indexOf(rate);
    const f=fi<0?3:fi;
    return new Uint8Array([(2<<3)|(f>>1),((f&1)<<7)|(ch<<3)])
  }
  function m4stbl(stsd,{stts=[],stss=null,stsc=[],stsz=[],stco=[]}={}){
    const big=stco.some(o=>o>=4294967296);
    return m4box('stbl',m4full('stsd',0,0,m4u32(1),stsd),
      m4full('stts',0,0,m4u32(stts.length),...stts.flatMap(([n,d])=>[m4u32(n),m4u32(d)])),
      ...(stss?[m4full('stss',0,0,m4u32(stss.length),...stss.map(m4u32))]:[]),
      m4full('stsc',0,0,m4u32(stsc.length),...stsc.flatMap(([f,n])=>[m4u32(f),m4u32(n),m4u32(1)])),
      m4full('stsz',0,0,m4u32(0),m4u32(stsz.length),...stsz.map(m4u32)),
      big?m4full('co64',0,0,m4u32(stco.length),...stco.map(m4u64)):m4full('stco',0,0,m4u32(stco.length),...stco.map(m4u32)))
  }
  function m4trak(t,tables,dur,mvDur){
    const audio=t.audio;
    return m4box('trak',m4tkhd(t.id,mvDur,audio?0:t.w,audio?0:t.h,audio),
      m4box('mdia',m4mdhd(t.scale,dur),m4hdlr(audio),
        m4box('minf',audio?m4full('smhd',0,0,m4u16(0),m4u16(0)):m4full('vmhd',0,1,new Uint8Array(8)),m4dinf(),m4stbl(t.stsd,tables))))
  }

  // ---- 使えるか（収録を始めるときに調べる）。返すのは、使う映像の設定と音の設定、使えなければ null
  async function m4Probe(w,h,bitrate,fps,allowHw){
    if(typeof VideoEncoder!=='function'||typeof AudioEncoder!=='function'||typeof VideoFrame!=='function'||typeof MediaStreamTrackProcessor!=='function')return null;
    if(w%2||h%2)return null;
    let acfg=null;
    for(const rate of [48000,44100]){
      const c={codec:'mp4a.40.2',sampleRate:rate,numberOfChannels:2,bitrate:160000};
      try{if((await AudioEncoder.isConfigSupported(c)).supported){acfg=c;break}}catch(_){}
    }
    if(!acfg)return null;
    const hws=allowHw?(vcIsAndroid()?['prefer-software','no-preference']:['no-preference','prefer-software']):['prefer-software'];
    for(const codec of ['avc1.640028','avc1.4d0028','avc1.42e028','avc1.640032']){
      for(const hw of hws){
        for(const c of [{codec,width:w,height:h,bitrate,framerate:fps,bitrateMode:'variable',latencyMode:'quality',avc:{format:'avc'},hardwareAcceleration:hw},
                        {codec,width:w,height:h,bitrate,framerate:fps,avc:{format:'avc'},hardwareAcceleration:hw}]){
          try{if((await VideoEncoder.isConfigSupported(c)).supported)return {vcfg:c,acfg}}catch(_){}
        }
      }
    }
    return null
  }

  // ---- 収録の本体（VcRecorder と同じ形で 61-capture.js から使う）
  function Mp4Recorder(opt,probe){
    VcRecorder.call(this,opt);
    this.mimeType='video/mp4';
    this.probe=probe;
    this.avcC=null;this.asc=null;this.seq=0;this.aDecode=0
  }
  Mp4Recorder.prototype=Object.create(VcRecorder.prototype);
  Mp4Recorder.prototype.constructor=Mp4Recorder;
  Mp4Recorder.prototype.init=async function(){
    const o=this.o,{vcfg,acfg}=this.probe;
    this.w=vcfg.width;this.h=vcfg.height;
    this.ve=new VideoEncoder({output:(chunk,meta)=>this.onVideo(chunk,meta),error:e=>this.fail('映像の圧縮でエラー：'+(e?.message||e))});
    this.ve.configure(vcfg);
    if(o.audioTrack){
      this.audioRate=acfg.sampleRate;this.audioCh=2;this.audioCfgRate=acfg.sampleRate;this.abr=acfg.bitrate;
      this.ae=new AudioEncoder({output:(chunk,meta)=>this.onAudio(chunk,meta),error:e=>this.fail('音の圧縮でエラー：'+(e?.message||e))});
      this.ae.configure(acfg);
      const proc=new MediaStreamTrackProcessor({track:o.audioTrack});
      this.areader=proc.readable.getReader();
      this.pumpAudio()
    }
    this.ready=true
  };
  function m4bytes(desc){return desc?new Uint8Array(desc instanceof ArrayBuffer?desc.slice(0):desc.buffer.slice(desc.byteOffset,desc.byteOffset+desc.byteLength)):null}
  Mp4Recorder.prototype.onVideo=function(chunk,meta){
    if(!this.avcC){const d=m4bytes(meta?.decoderConfig?.description);if(d&&d.length)this.avcC=d}
    const d=new Uint8Array(chunk.byteLength);chunk.copyTo(d);
    const us=chunk.timestamp,ms=Math.round(us/1000),key=chunk.type==='key';
    if(key)this.bounds.push(ms);
    this.pend.push({t:1,ms,us,key,d});
    this.lastTs.v=ms;
    this.flush(false)
  };
  Mp4Recorder.prototype.onAudio=function(chunk,meta){
    if(!this.asc){const d=m4bytes(meta?.decoderConfig?.description);if(d&&d.length)this.asc=d}
    const d=new Uint8Array(chunk.byteLength);chunk.copyTo(d);
    const ms=Math.round(chunk.timestamp/1000);
    // AAC は1つが1024サンプル。届いた長さがあればそれを使う
    const n=chunk.duration?Math.round(chunk.duration*this.audioCfgRate/1e6):1024;
    this.pend.push({t:2,ms,us:chunk.timestamp,key:true,d,n:n>0?n:1024});
    this.lastTs.a=ms;
    this.flush(false)
  };
  // 最初の区切り：目次の元（moov＋mvex）。目印の 'otnh' を入れておき、書き出すときに並べ直す対象だと分かるようにする
  Mp4Recorder.prototype.header=function(){
    const tracks=[{id:1,scale:90000,w:this.w,h:this.h,stsd:m4avc1(this.w,this.h,this.avcC)}];
    if(this.ae)tracks.push({id:2,audio:true,scale:this.audioCfgRate,stsd:m4mp4a(this.audioCfgRate,this.audioCh,this.asc||m4asc(this.audioCfgRate,this.audioCh),this.abr||160000)});
    const moov=m4box('moov',m4mvhd(0,tracks.length+1),...tracks.map(t=>m4trak(t,{},0,0)),
      m4box('mvex',...tracks.map(t=>m4full('trex',0,0,m4u32(t.id),m4u32(1),m4u32(0),m4u32(0),m4u32(0)))));
    return vcCat([m4ftyp(['isom','iso6','avc1','mp41','otnh']),moov])
  };
  Mp4Recorder.prototype.fragment=function(take,nextVus,lastGapUs){
    const v=take.filter(c=>c.t===1).sort((a,b)=>a.us-b.us),a=take.filter(c=>c.t===2).sort((x,y)=>x.us-y.us);
    const q=us=>Math.round(us*0.09);
    const vs=v.map((c,i)=>{const nx=i+1<v.length?v[i+1].us:(nextVus!=null?nextVus:c.us+lastGapUs);return {size:c.d.length,dur:Math.max(1,q(nx)-q(c.us)),flags:c.key?0x02000000:0x01010000}});
    const as=a.map(c=>({size:c.d.length,dur:c.n,flags:0x02000000}));
    const traf=(id,base,ver,list,off)=>m4box('traf',m4full('tfhd',0,0x020000,m4u32(id)),m4full('tfdt',1,0,m4u64(base)),
      m4full('trun',0,0x000701,m4u32(list.length),m4u32(off),...list.flatMap(s=>[m4u32(s.dur),m4u32(s.size),m4u32(s.flags)])));
    const vBase=v.length?q(v[0].us):0,aBase=this.aDecode;
    const build=(offV,offA)=>m4box('moof',m4full('mfhd',0,0,m4u32(++this.seq)),...(v.length?[traf(1,vBase,1,vs,offV)]:[]),...(a.length&&this.ae?[traf(2,aBase,1,as,offA)]:[]));
    const probe=build(0,0);this.seq--;
    const vBytes=vs.reduce((n,s)=>n+s.size,0),aBytes=as.reduce((n,s)=>n+s.size,0);
    const moof=build(probe.length+8,probe.length+8+vBytes);
    this.aDecode+=as.reduce((n,s)=>n+s.dur,0);
    return [moof,m4u32(vBytes+aBytes+8),m4str('mdat'),...v.map(c=>c.d),...a.map(c=>c.d)]
  };
  Mp4Recorder.prototype.flush=function(all){
    const out=[];
    const gapUs=Math.round(1e6/(this.o.fps||30));
    const emit=(end)=>{
      const take=[],keep=[];
      for(const c of this.pend)(c.ms<end?take:keep).push(c);
      this.pend=keep;
      if(!take.length)return;
      const nv=keep.filter(c=>c.t===1).reduce((m,c)=>m==null||c.us<m?c.us:m,null);
      out.push(...this.fragment(take,nv,gapUs))
    };
    if(!this.headerDone){
      if(!all&&!(this.avcC&&this.bounds.length>=2&&(!this.ae||this.asc||this.lastTs.a>0)))return;
      if(!this.avcC){if(all)this.fail('映像の設定（avcC）を受け取れませんでした');return}
      out.push(this.header());this.headerDone=true
    }
    while(this.bounds.length>=2){
      const next=this.bounds[1],slow=this.ae?Math.min(this.lastTs.v,this.lastTs.a):this.lastTs.v;
      if(!all&&slow<next+250)break;
      emit(next);this.clusterAt=next;this.bounds.shift()
    }
    if(all){while(this.pend.length){const end=this.clusterAt+30000;emit(end);this.clusterAt=end}}
    if(out.length&&this.ondataavailable)try{this.ondataavailable({data:new Blob(out,{type:'video/mp4'})})}catch(_){}
  };

  // ---- 書き出すとき：細切れの MP4（このファイルで作ったもの）を、目次が先頭の MP4 に並べ直す。ほかのものはそのまま返す
  async function mp4Faststart(blob){
    try{
      if(!blob||blob.size<16)return blob;
      const rd=async(o,n)=>new DataView(await blob.slice(o,o+n).arrayBuffer());
      const kids=(buf,o,end)=>{const out=[];const dv=new DataView(buf.buffer,buf.byteOffset,buf.byteLength);while(o+8<=end){const n=dv.getUint32(o),t=String.fromCharCode(buf[o+4],buf[o+5],buf[o+6],buf[o+7]);if(n<8||o+n>end)break;out.push({t,o,n});o+=n}return out};
      // 先頭の箱を順に見る
      const top=[];let o=0;
      while(o+8<=blob.size){
        const h=await rd(o,16);if(h.byteLength<8)break;
        let n=h.getUint32(0);const t=String.fromCharCode(h.getUint8(4),h.getUint8(5),h.getUint8(6),h.getUint8(7));let hl=8;
        if(n===1){if(h.byteLength<16)break;n=h.getUint32(8)*4294967296+h.getUint32(12);hl=16}
        if(n<8||o+n>blob.size)break;
        top.push({t,o,n,hl});o+=n
      }
      const ftyp=top[0];
      if(!ftyp||ftyp.t!=='ftyp')return blob;
      const fb=new Uint8Array(await blob.slice(0,ftyp.n).arrayBuffer());
      if(!new TextDecoder().decode(fb).includes('otnh'))return blob;
      const mv=top.find(b=>b.t==='moov');if(!mv)return blob;
      const mb=new Uint8Array(await blob.slice(mv.o,mv.o+mv.n).arrayBuffer());
      // 目次の元から、トラックごとの設定（stsd）・時間の単位・大きさを取り出す
      const tracks={};
      for(const tk of kids(mb,8,mb.length).filter(b=>b.t==='trak')){
        const tkb=mb.subarray(tk.o,tk.o+tk.n),tv=new DataView(tkb.buffer,tkb.byteOffset,tkb.byteLength);
        const kk=kids(tkb,8,tkb.length),tkhd=kk.find(b=>b.t==='tkhd'),mdia=kk.find(b=>b.t==='mdia');if(!tkhd||!mdia)continue;
        const id=tv.getUint32(tkhd.o+20),w=tv.getUint32(tkhd.o+tkhd.n-8)/65536,h=tv.getUint32(tkhd.o+tkhd.n-4)/65536;
        const mk=kids(tkb,mdia.o+8,mdia.o+mdia.n),mdhd=mk.find(b=>b.t==='mdhd'),hdlr=mk.find(b=>b.t==='hdlr'),minf=mk.find(b=>b.t==='minf');
        const scale=tv.getUint32(mdhd.o+20),audio=String.fromCharCode(...tkb.subarray(hdlr.o+16,hdlr.o+20))==='soun';
        const stbl=kids(tkb,minf.o+8,minf.o+minf.n).find(b=>b.t==='stbl');
        const stsd=kids(tkb,stbl.o+8,stbl.o+stbl.n).find(b=>b.t==='stsd');
        tracks[id]={id,w,h,scale,audio,stsd:tkb.slice(stsd.o+16,stsd.o+stsd.n),samples:[],chunks:[]}
      }
      // 区切り（moof）ごとに、どのデータがどこにあるかを集める
      const ranges=[];let total=0;
      for(let i=0;i<top.length;i++){
        const b=top[i];if(b.t!=='moof')continue;
        const md=top[i+1];if(!md||md.t!=='mdat')break;
        const fbuf=new Uint8Array(await blob.slice(b.o,b.o+b.n).arrayBuffer()),fv=new DataView(fbuf.buffer);
        const dataStart=md.o+md.hl,dataEnd=md.o+md.n;
        ranges.push({from:dataStart,to:dataEnd,at:total});
        const map=x=>ranges[ranges.length-1].at+(x-dataStart);
        for(const tf of kids(fbuf,8,fbuf.length).filter(k=>k.t==='traf')){
          const ks=kids(fbuf,tf.o+8,tf.o+tf.n),tfhd=ks.find(k=>k.t==='tfhd'),trun=ks.find(k=>k.t==='trun');if(!tfhd||!trun)continue;
          const tr=tracks[fv.getUint32(tfhd.o+12)];if(!tr)continue;
          const flags=fv.getUint32(trun.o+8)&0xffffff,cnt=fv.getUint32(trun.o+12);let p=trun.o+16,off=0;
          if(flags&1){off=fv.getInt32(p);p+=4}if(flags&4)p+=4;
          let pos=b.o+off;const startPos=pos,first=tr.samples.length;
          for(let s=0;s<cnt;s++){
            const dur=flags&0x100?fv.getUint32(p):0;if(flags&0x100)p+=4;
            const size=flags&0x200?fv.getUint32(p):0;if(flags&0x200)p+=4;
            const sf=flags&0x400?fv.getUint32(p):0x02000000;if(flags&0x400)p+=4;if(flags&0x800)p+=4;
            if(pos+size>dataEnd)break;
            tr.samples.push({dur,size,key:!(sf&0x00010000)});pos+=size
          }
          if(tr.samples.length>first)tr.chunks.push({at:map(startPos),n:tr.samples.length-first})
        }
        total+=dataEnd-dataStart
      }
      const list=Object.values(tracks).filter(t=>t.samples.length);
      if(!list.length)return blob;
      const durOf=t=>t.samples.reduce((n,s)=>n+s.dur,0);
      const mvDur=Math.max(...list.map(t=>Math.round(durOf(t)*1000/t.scale)));
      const tablesOf=(t,base)=>{
        const stts=[];for(const s of t.samples){const l=stts[stts.length-1];if(l&&l[1]===s.dur)l[0]++;else stts.push([1,s.dur])}
        const stsc=[];t.chunks.forEach((c,i)=>{const l=stsc[stsc.length-1];if(!l||l[1]!==c.n)stsc.push([i+1,c.n])});
        return {stts,stss:t.audio?null:t.samples.map((s,i)=>s.key?i+1:0).filter(Boolean),stsc,stsz:t.samples.map(s=>s.size),stco:t.chunks.map(c=>base+c.at)}
      };
      const ft=m4ftyp(['isom','iso2','avc1','mp41']);
      const make=base=>m4box('moov',m4mvhd(mvDur,list.length+1),...list.map(t=>m4trak(t,tablesOf(t,base),durOf(t),mvDur)));
      const big=total+8>4294967295;
      let moov=make(0);
      const mdatHead=big?vcCat([m4u32(1),m4str('mdat'),m4u64(total+16)]):vcCat([m4u32(total+8),m4str('mdat')]);
      const base=ft.length+moov.length+mdatHead.length;
      moov=make(base);
      // stco と co64 で大きさが変わったときのために、もう一度
      if(ft.length+moov.length+mdatHead.length!==base)moov=make(ft.length+moov.length+mdatHead.length);
      return new Blob([ft,moov,mdatHead,...ranges.map(r=>blob.slice(r.from,r.to))],{type:'video/mp4'})
    }catch(_){return blob}
  }
