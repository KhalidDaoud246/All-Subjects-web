/* Visibility-driven PDF previews. One renderer; bounded RAM + persistent IndexedDB. */
window.Waraqa = window.Waraqa || {};
Waraqa.Thumbnails = class {
  constructor() {
    this.cache=new Map();this.queue=[];this.active=null;this.observer=null;this.index=null;
    this.library=null;this.database=null;this.generation=0;
  }
  configure(index){this.reset();this.index=index;}
  key(path){const file=this.index?.byPath.get(path);return 'v2:'+path+':'+(file?.sha256||file?.date||'');}
  peek(path){const item=this.cache.get(this.key(path));if(!item)return null;item.used=Date.now();return item.url;}
  async db(){
    if(!this.database)this.database=new Promise(resolve=>{
      try{const request=indexedDB.open('waraqa-previews',1);
        request.onupgradeneeded=()=>request.result.createObjectStore('thumbs',{keyPath:'key'});
        request.onsuccess=()=>resolve(request.result);request.onerror=()=>resolve(null);request.onblocked=()=>resolve(null);
      }catch{resolve(null)}
    });return this.database;
  }
  async load(key){const db=await this.db();if(!db)return null;return new Promise(resolve=>{try{const req=db.transaction('thumbs').objectStore('thumbs').get(key);req.onsuccess=()=>resolve(req.result?.blob||null);req.onerror=()=>resolve(null)}catch{resolve(null)}})}
  async save(key,blob){
    const db=await this.db();if(!db)return;
    try{const tx=db.transaction('thumbs','readwrite'),store=tx.objectStore('thumbs');store.put({key,blob,used:Date.now()});
      const all=store.getAll();all.onsuccess=()=>{const entries=all.result.sort((a,b)=>b.used-a.used);for(const entry of entries.slice(100))store.delete(entry.key)};
    }catch{}
  }
  remember(key,blob){
    const previous=this.cache.get(key);if(previous)URL.revokeObjectURL(previous.url);
    const item={url:URL.createObjectURL(blob),used:Date.now()};this.cache.set(key,item);
    if(this.cache.size>40){const oldest=[...this.cache].sort((a,b)=>a[1].used-b[1].used)[0];URL.revokeObjectURL(oldest[1].url);this.cache.delete(oldest[0]);}
    return item.url;
  }
  apply(el,src){if(!el.isConnected)return;const img=document.createElement('img');img.className='pdf-thumb-img';img.src=src;img.alt='';el.querySelector('.preview-placeholder')?.remove();el.querySelector('.pdf-thumb-img')?.remove();el.prepend(img);el.classList.add('has-thumb');el.removeAttribute('data-pdf-url');}
  reset(){this.generation++;this.observer?.disconnect();this.queue=[];if(this.active?.doc){this.active.doc.destroy().catch(()=>{});}}
  observe(root,enabled=true){
    this.reset();if(!enabled||location.protocol==='file:')return;
    const enqueue=el=>{if(!this.queue.includes(el)){this.queue.push(el);this.pump();}};
    if('IntersectionObserver' in window){this.observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){this.observer.unobserve(entry.target);enqueue(entry.target)}},{rootMargin:'100px'});}
    for(const el of root.querySelectorAll('.card-preview.pdf[data-pdf-url]')) {
      if(this.observer)this.observer.observe(el);
      else{const r=el.getBoundingClientRect();if(r.top<innerHeight+100&&r.bottom>0)enqueue(el);}
    }
  }
  async pdf(){
    if(!this.library)this.library=import('../vendor/pdfjs/build/pdf.mjs').then(lib=>{lib.GlobalWorkerOptions.workerSrc=new URL('vendor/pdfjs/build/pdf.worker.mjs',document.baseURI).href;return lib;}).catch(e=>{this.library=null;throw e});
    return this.library;
  }
  async pump(){
    if(this.active)return;
    const el=this.queue.shift();if(!el)return;if(!el.isConnected){this.pump();return;}
    const path=el.dataset.pdfUrl;if(!path){this.pump();return;}
    const generation=this.generation,job={doc:null};this.active=job;
    const valid=()=>el.isConnected&&generation===this.generation;
    try{
      const key=this.key(path);let src=this.peek(path);
      if(!src){let blob=await this.load(key);if(!valid())return;
        if(!blob){const lib=await this.pdf();if(!valid())return;
          const loading=lib.getDocument({url:new URL(path,location.href).href,cMapUrl:'vendor/pdfjs/cmaps/',cMapPacked:true,standardFontDataUrl:'vendor/pdfjs/standard_fonts/',wasmUrl:'vendor/pdfjs/wasm/'});
          job.doc=loading;const doc=await loading.promise;if(!valid())return;
          const page=await doc.getPage(1),base=page.getViewport({scale:1}),viewport=page.getViewport({scale:Math.min(720/base.width,1000/base.height,1.5)});
          const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
          await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
          blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.78));if(!blob)return;await this.save(key,blob);
        }
        if(!valid())return;src=this.remember(key,blob);
      }
      if(valid())this.apply(el,src);
    }catch(e){if(valid())el.title='المعاينة المصغّرة غير متاحة؛ افتح الملف للمعاينة الكاملة.';}
    finally{if(job.doc){try{await job.doc.destroy()}catch{}}this.active=null;this.pump();}
  }
};
