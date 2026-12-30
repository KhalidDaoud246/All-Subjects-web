(()=>{
  const $=id=>document.getElementById(id);let key='',entries=[],cursor=null,previewUrl=null;
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const labels={pending:'بانتظار المراجعة',approved:'معتمدة ومنشورة',rejected:'مرفوضة'};
  async function call(action,options={}){const r=await fetch('/api/contributions?action='+action,{...options,headers:{Authorization:'Bearer '+key,...options.headers}});const data=await r.json();if(!r.ok)throw Error(data.error||'تعذّر الاتصال.');return data;}
  function render(){
    const filtered=entries.filter(x=>$('reviewFilter').value==='all'||x.status===$('reviewFilter').value).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
    $('reviewEntries').innerHTML=filtered.map(item=>`<article class="review-entry" data-entry="${item.id}"><h2>${esc(item.subject)}</h2><p>${labels[item.status]} · ${esc(new Date(item.createdAt).toLocaleDateString('ar-EG'))}</p><code>${item.id}</code><p>اسم المساهم: ${esc(item.name||'غير مذكور')}</p>${item.notes?'<p>ملاحظة للمراجعة: '+esc(item.notes)+'</p>':''}<div class="review-files">${item.files.map((file,i)=>`<button data-preview="${i}">${esc(file.name)} ↗</button>`).join('')}</div><div class="review-edit"><label>المادة<select data-field="topicId">${window.CATALOG.topics.map(t=>`<option value="${t.id}" ${t.id===item.topicId?'selected':''}>${esc(t.name)}</option>`).join('')}</select></label><label>السنة (فارغة = مجهولة)<input data-field="year" type="number" min="1980" max="${new Date().getFullYear()+1}" value="${item.year||''}"></label><label>النوع<select data-field="kind">${['فاينل','ميد ترم','عملي','شفوي','غير محدد'].map(k=>`<option ${k===item.kind?'selected':''}>${k}</option>`).join('')}</select></label></div><div class="review-decisions"><button class="contribute-button" data-decision="approved">${item.status==='approved'?'حفظ بيانات الامتحان':'اعتماد ونشر'}</button><button class="review-reject" data-decision="rejected">${item.status==='approved'?'إلغاء النشر':'رفض المساهمة'}</button></div></article>`).join('')||'<p>لا توجد مساهمات بهذه الحالة في الصفحات المحمّلة.</p>';
    $('reviewMore').hidden=!cursor;
  }
  async function load(more=false){try{$('reviewStatus').textContent='جارٍ تحميل المساهمات…';const data=await call('list'+(more&&cursor?'&cursor='+encodeURIComponent(cursor):''));entries=more?[...entries,...data.entries]:data.entries;cursor=data.cursor;$('reviewLogin').hidden=true;$('reviewWorkspace').hidden=false;$('reviewLogout').hidden=false;render();$('reviewStatus').textContent='';}catch(e){$('reviewStatus').textContent=e.message;}}
  $('reviewLogin').onsubmit=e=>{e.preventDefault();key=$('reviewKey').value;$('reviewKey').value='';load();};
  $('reviewLogout').onclick=()=>{key='';entries=[];cursor=null;$('reviewEntries').replaceChildren();$('reviewWorkspace').hidden=true;$('reviewLogin').hidden=false;$('reviewLogout').hidden=true;};
  $('reviewRefresh').onclick=()=>load();$('reviewMore').onclick=()=>load(true);$('reviewFilter').onchange=render;
  $('reviewEntries').onclick=async e=>{
    const button=e.target.closest('button'),card=button?.closest('[data-entry]');if(!card)return;
    const item=entries.find(x=>x.id===card.dataset.entry);button.disabled=true;
    try{
      if(button.dataset.preview!==undefined){
        const index=Number(button.dataset.preview),r=await fetch(`/api/contributions?action=asset&id=${item.id}&index=${index}`,{headers:{Authorization:'Bearer '+key}});
        if(!r.ok)throw Error('تعذّرت معاينة المرفق.');if(previewUrl)URL.revokeObjectURL(previewUrl);
        previewUrl=URL.createObjectURL(await r.blob());const el=document.createElement(item.files[index].type==='application/pdf'?'iframe':'img');
        el.src=el.tagName==='IFRAME'?'pdf-viewer.html?file='+encodeURIComponent(previewUrl):previewUrl;el.title='معاينة المساهمة';$('reviewPreviewBody').replaceChildren(el);$('reviewPreview').showModal();
      }else if(button.dataset.decision){
        const metadata=Object.fromEntries([...card.querySelectorAll('[data-field]')].map(el=>[el.dataset.field,el.value]));
        await call('review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:item.id,revision:item.revision,status:button.dataset.decision,metadata})});
        await load();$('reviewStatus').textContent=button.dataset.decision==='approved'?'تم الاعتماد. يظهر الامتحان في قسم مادته عند تحديث الموقع.':'تم رفض المساهمة وإخفاؤها عن الطلبة.';
      }
    }catch(error){$('reviewStatus').textContent=error.message;}finally{button.disabled=false;}
  };
  $('reviewPreviewClose').onclick=()=>$('reviewPreview').close();
  $('reviewPreview').addEventListener('close',()=>{$('reviewPreviewBody').replaceChildren();if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=null;});
  window.addEventListener('message',e=>{if(e.origin===location.origin&&e.source===$('reviewPreviewBody').querySelector('iframe')?.contentWindow&&e.data?.type==='waraqa-close-preview')$('reviewPreview').close();});
  call('config').then(config=>{if(config.local){$('reviewStatus').textContent='مراجعة محلية على جهازك.';load();}}).catch(()=>{$('reviewStatus').textContent='خدمة استقبال الامتحانات غير مفعّلة. راجع دليل CONTRIBUTIONS.txt.';});
})();
