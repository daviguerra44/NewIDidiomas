/* Shared rendering primitives. HTML slots accept only application-rendered markup. */
(()=>{'use strict';
 const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const classes=(...values)=>values.filter(Boolean).join(' ');
 const attributes=values=>Object.entries(values||{}).filter(([k,v])=>/^(?:data-[\w-]+|aria-[\w-]+|type|title|disabled|id|name)$/.test(k)&&v!==false&&v!=null).map(([k,v])=>v===true?` ${k}`:` ${k}="${escape(v)}"`).join('');
 const button=({labelHtml,variant='secondary',className='',attrs={}})=>{const kind=className.includes('edi-icon-btn')?'edi-icon-btn':className.includes('edi-text-btn')?'edi-text-btn':'edi-btn';return `<button${attributes({type:'button',...attrs})} class="${escape(classes(kind,variant==='primary'&&'primary',variant==='danger'&&'edi-btn-danger',className))}">${labelHtml}</button>`;};
 const heading=({titleHtml,descriptionHtml='',actionsHtml='',kickerHtml='',sticky=false})=>`<div class="edi-heading${sticky?' edi-heading-sticky':''}"><div class="edi-heading-copy">${kickerHtml?`<span class="edi-kicker">${kickerHtml}</span>`:''}<h1>${titleHtml}</h1>${descriptionHtml?`<p>${descriptionHtml}</p>`:''}</div>${actionsHtml?`<div class="edi-heading-actions">${actionsHtml}</div>`:''}</div>`;
 const panel=({titleHtml,bodyHtml,className='',actionHtml=''})=>`<section class="${escape(classes('edi-panel',className))}"><div class="edi-panel-heading"><h2>${titleHtml}</h2>${actionHtml}</div>${bodyHtml}</section>`;
 const stat=({labelHtml,valueHtml,captionHtml=''})=>`<article class="edi-stat"><span>${labelHtml}</span><strong>${valueHtml}</strong>${captionHtml?`<small>${captionHtml}</small>`:''}</article>`;
 const empty=({messageHtml,actionHtml=''})=>`<div class="edi-empty"><p>${messageHtml}</p>${actionHtml}</div>`;
 const searchIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg>';
 const clearIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
 const searchField=({label,placeholder=label,value='',labelVisible=false,attrs={}})=>`<div class="edi-search-field" data-myid-search>
   ${labelVisible?`<span class="edi-search-label">${escape(label)}</span>`:''}
   <div class="edi-search-control">${searchIcon}
     <input${attributes({...attrs,type:'search','aria-label':label})} placeholder="${escape(placeholder)}" value="${escape(value)}" autocomplete="off">
     <button type="button" class="edi-search-clear" aria-label="Limpar busca" ${value?'':'hidden'}>${clearIcon}</button>
   </div>
 </div>`;
 function bindSearch(input,onQuery){
   if(!input)return;
   const clear=input.closest('[data-myid-search]').querySelector('.edi-search-clear');
   const update=value=>{
     clear.hidden=!value;
     onQuery(value);
   };
   input.oninput=event=>update(event.target.value);
   input.onkeydown=event=>{
     if(event.key==='Enter'&&!event.isComposing&&input.closest('form'))event.preventDefault();
   };
   clear.onclick=()=>{
     input.value='';
     input.focus();
     update('');
   };
 }
 const normalizeSearch=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').trim();
 const list=({items,render,emptyHtml,className=''})=>items.length
   ?`<div class="${escape(classes('edi-list',className))}">${items.map(render).join('')}</div>`
   :emptyHtml;
 const emptyTableRow=(message,columns)=>`<tr><td colspan="${columns}" class="edi-list-empty">${empty({messageHtml:escape(message)})}</td></tr>`;
 const tableList=({columns,rowsHtml,bodyId='',label,className='',tableClass=''})=>`<div class="${escape(classes('edi-table-wrap',className))}" role="region" aria-label="${escape(label)}" tabindex="0">
   <table class="${escape(classes('edi-table',tableClass))}"><thead><tr>${columns.map(title=>`<th scope="col">${escape(title)}</th>`).join('')}</tr></thead>
   <tbody${attributes({id:bodyId||null})}>${rowsHtml}</tbody></table>
 </div>`;
 const field=({name,label,type='text',value='',required=false,options=[],min,max,step,placeholder=''})=>{const props=` name="${escape(name)}"${required?' required':''}${min!=null?` min="${escape(min)}"`:''}${max!=null?` max="${escape(max)}"`:''}${step!=null?` step="${escape(step)}"`:''}`;let input;if(type==='select')input=`<select${props}>${options.map(o=>`<option value="${escape(o.value)}" ${String(o.value)===String(value)?'selected':''}>${escape(o.label)}</option>`).join('')}</select>`;else if(type==='textarea')input=`<textarea${props}>${escape(value)}</textarea>`;else input=`<input type="${escape(type)}"${props} value="${escape(value)}" placeholder="${escape(placeholder)}">`;return `<label>${escape(label)}${input}</label>`;};
 const fields=items=>`<div class="edi-form-grid academy-form-grid">${items.map(field).join('')}</div>`;
 const loading=()=>'<div class="edi-pending" role="status"><span class="edi-pending-label">Abrindo seu painel</span><div aria-hidden="true" class="edi-pending-skeleton"><i></i><i></i><i></i></div></div>';
 let notificationOwner,notificationPanel,unreadNotices=0;
 const recentNotices=[];
 const noticeTime=new Intl.DateTimeFormat('pt-BR',{hour:'2-digit',minute:'2-digit'});
 function paintNotifications(){
   if(!notificationPanel?.isConnected)return;
   const counter=notificationPanel.querySelector('[data-notification-count]');
   counter.hidden=unreadNotices===0;
   counter.textContent=unreadNotices||'';
   notificationPanel.querySelector('summary').setAttribute('aria-label',unreadNotices?'Notificações, '+unreadNotices+' novas':'Notificações');
   notificationPanel.querySelector('[data-notification-history]').innerHTML=recentNotices.length
    ?'<ul>'+recentNotices.map(note=>'<li class="'+(note.error?'is-error':'')+'"><span>'+escape(note.text)+'</span><time datetime="'+note.at.toISOString()+'">'+noticeTime.format(note.at)+'</time></li>').join('')+'</ul>'
    :'<p>Nenhuma notificação recente.</p>';
 }
 function clearNotifications(){
   notificationOwner=undefined;
   recentNotices.length=0;
   unreadNotices=0;
   if(notificationPanel)notificationPanel.remove();
   notificationPanel=undefined;
 }
 function bindNotifications(host,owner,{pending=0,href=''}={}){
   if(!host||!owner)return;
   if(notificationOwner!==owner){clearNotifications();notificationOwner=owner;}
   if(notificationPanel?.parentElement!==host){
     notificationPanel=document.createElement('details');
     notificationPanel.className='edi-notifications';
     notificationPanel.innerHTML='<summary class="edi-icon-btn"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg><span data-notification-count hidden></span></summary><div class="edi-notification-panel"><h2>Notificações</h2><div data-notification-pending></div><div data-notification-history></div></div>';
     notificationPanel.ontoggle=()=>{if(notificationPanel?.open){unreadNotices=0;paintNotifications();}};
     notificationPanel.onkeydown=event=>{
       if(event.key==='Escape'&&notificationPanel?.open){notificationPanel.open=false;notificationPanel.querySelector('summary').focus();}
     };
     host.prepend(notificationPanel);
   }
   notificationPanel.querySelector('[data-notification-pending]').innerHTML=pending&&href
    ?'<a href="'+escape(href)+'">'+pending+' '+(pending===1?'pendência':'pendências')+'</a>':'';
   paintNotifications();
 }
 document.addEventListener('click',event=>{
   if(notificationPanel?.open&&!notificationPanel.contains(event.target))notificationPanel.open=false;
 });
 const noticeTimers=new WeakMap();
 const toast=(message,tone='success')=>{
   if(notificationOwner&&notificationPanel?.isConnected){
     const text=String(message??'').trim();
     if(text){
       recentNotices.unshift({text,at:new Date(),error:tone==='error'});
       recentNotices.length=Math.min(recentNotices.length,20);
       if(!notificationPanel.open)unreadNotices=Math.min(unreadNotices+1,20);
       paintNotifications();
     }
   }
   const dialog=document.querySelector('dialog.edi-dialog[open]');
   let region=dialog?.querySelector('[data-dialog-toast]');
   if(dialog&&!region){
     region=document.createElement('div');
     region.className='site-toast';region.dataset.dialogToast='';
     dialog.append(region);
   }
   region??=document.getElementById('toast');
   if(!region)return;
   const error=tone==='error',complete=tone==='complete';
   region.dataset.tone=error?'error':'neutral';
   region.setAttribute('aria-live',error?'assertive':'polite');
   const item=document.createElement('div');
   item.className='site-toast-content';
   if(complete)item.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" class="site-toast-check"><path d="m5 12 4 4L19 6" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
   const text=document.createElement('span');
   text.textContent=message;
   item.append(text);
   region.replaceChildren(item);
   region.classList.add('show');
   clearTimeout(noticeTimers.get(region));
   noticeTimers.set(region,setTimeout(()=>region.classList.remove('show'),complete?5200:4200));
 };
 const motionControl=()=>{
   const colorOnly=window.IDMotion?.get()==='color';
   return `<label>Feedback visual<select data-motion-setting><option value="system" ${colorOnly?'':'selected'}>Cor e movimento</option><option value="color" ${colorOnly?'selected':''}>Somente cor</option></select></label>`;
 };
 const gripIcon='<svg viewBox="0 0 16 16" width="15" height="15" fill="currentColor" aria-hidden="true"><circle cx="6" cy="3.5" r="1.2"/><circle cx="10" cy="3.5" r="1.2"/><circle cx="6" cy="8" r="1.2"/><circle cx="10" cy="8" r="1.2"/><circle cx="6" cy="12.5" r="1.2"/><circle cx="10" cy="12.5" r="1.2"/></svg>';
 const sortGrip=label=>`<button type="button" class="edi-icon-btn edi-sort-grip" data-sort-grip aria-label="Mover ${escape(label)}" title="Arrastar ou usar as teclas de seta">${gripIcon}</button>`;
 const orderNavigation=(items,stored)=>{
   const byId=new Map(items.map(item=>[item[0],item]));
   return [...new Set([...(Array.isArray(stored)?stored:[]),...byId.keys()])].flatMap(id=>byId.has(id)?[byId.get(id)]:[]);
 };
 const sortItems=root=>[...root.children].filter(node=>node.dataset.sortKey);
 const sortBounds=root=>new Map(sortItems(root).map(item=>[item.dataset.sortKey,item.getBoundingClientRect()]));
 function animateLayout(root,previous){
   if(window.IDMotion?.enabled()===false)return;
   for(const item of sortItems(root)){
     const old=previous.get(item.dataset.sortKey),next=item.getBoundingClientRect(),x=old?old.left-next.left:0,y=old?old.top-next.top:4;
     const resized=old&&Math.abs(old.width-next.width)>8;
     if((x||y||resized)&&item.animate)item.animate([{transform:`translate(${x}px,${y}px)`,opacity:resized ? .84 : old ? 1 : .55},{transform:'translate(0,0)',opacity:1}],
       {duration:175,easing:'cubic-bezier(.4,0,.2,1)'});
   }
 }
 const sortBindings=new WeakMap();
 function bindSortable(root,onOrder,{grid=false,onLayout,canDrag=()=>false}={}){
   if(!root)return;
   const bound=sortBindings.get(root);
   if(bound){bound.onOrder=onOrder;bound.onLayout=onLayout;bound.canDrag=canDrag;return;}
   const state={onOrder,onLayout,canDrag};sortBindings.set(root,state);
   const owner=target=>{const item=target?.closest?.('[data-sort-key]');return item?.parentElement===root?item:null};
   function move(source,target,after){
     const items=sortItems(root),order=items.map(item=>item.dataset.sortKey),before=order.join(',');
     const key=source.dataset.sortKey,targetKey=target.dataset.sortKey;
     order.splice(order.indexOf(key),1);order.splice(order.indexOf(targetKey)+(after?1:0),0,key);
     if(order.join(',')===before||state.onOrder(order)===false)return;
     const positions=sortBounds(root),byKey=new Map(items.map(item=>[item.dataset.sortKey,item]));
     for(const id of order)root.append(byKey.get(id));
     state.onLayout?.();
     animateLayout(root,positions);source.querySelector('[data-sort-grip]')?.focus({preventScroll:true});
   }
   root.addEventListener('keydown',event=>{
     if(!event.target.closest?.('[data-sort-grip]'))return;
     const step={ArrowUp:-1,ArrowLeft:-1,ArrowDown:1,ArrowRight:1}[event.key];
     if(!step)return;
     const source=owner(event.target),items=sortItems(root),target=items[items.indexOf(source)+step];
     if(target&&source){event.preventDefault();move(source,target,step>0);}
   });
   let drag=null,ignoreClickUntil=0;
   root.addEventListener('click',event=>{
     if(Date.now()<ignoreClickUntil){event.preventDefault();event.stopImmediatePropagation();}
   },true);
   root.addEventListener('pointerdown',event=>{
     const grip=event.target.closest?.('[data-sort-grip]'),source=owner(event.target);
     if(!source||event.button!==0||drag||event.target.closest?.('[data-widget-resize]'))return;
     if(!grip&&(!state.canDrag()||event.target.closest?.('button,input,select,textarea,summary,[contenteditable]')))return;
     drag={source,id:event.pointerId,x:event.clientX,y:event.clientY,initial:sortItems(root),origin:source.getBoundingClientRect(),tx:0,ty:0,started:false};
   });
   root.addEventListener('pointermove',event=>{
     if(!drag||event.pointerId!==drag.id)return;
     const {clientX:x,clientY:y}=event;
     if(!drag.started&&Math.hypot(x-drag.x,y-drag.y)<6)return;
     if(!drag.started){drag.started=true;root.setPointerCapture?.(event.pointerId);drag.source.dataset.sortDragging='';}
     event.preventDefault();
     const scrollBox=grid?document.scrollingElement:root,box=grid?{top:0,bottom:window.innerHeight}:root.getBoundingClientRect();
     if(scrollBox?.scrollBy){
       if(y<box.top+36)scrollBox.scrollBy(0,-12);
       else if(y>box.bottom-36)scrollBox.scrollBy(0,12);
     }
     const bounds=root.getBoundingClientRect();
     const source=drag.source;
     const candidates=sortItems(root).filter(item=>item!==drag.source).map(item=>{
       const rect=item.getBoundingClientRect();
       return {item,rect};
     });
     const target=x>=bounds.left&&x<=bounds.right&&candidates.find(({rect})=>x>=rect.left&&x<=rect.right&&y>=rect.top&&y<=rect.bottom);
     if(target){
       const {rect,item}=target,after=grid&&rect.width+12<bounds.width?x>rect.left+rect.width/2:y>rect.top+rect.height/2;
       const reference=after?item.nextElementSibling:item;
       if(reference!==source&&source.nextElementSibling!==reference){
         root.insertBefore(source,reference);state.onLayout?.();
       }
     }
     const rect=source.getBoundingClientRect();
     drag.tx+=drag.origin.left+x-drag.x-rect.left;drag.ty+=drag.origin.top+y-drag.y-rect.top;
     source.style.transform=`translate(${drag.tx}px,${drag.ty}px)`;
   },{passive:false});
   const finish=(event,commit)=>{
     if(!drag||event.pointerId!==drag.id)return;
     const {source,initial,started}=drag;drag=null;
     if(!started)return;
     ignoreClickUntil=Date.now()+300;
     delete source.dataset.sortDragging;source.style.removeProperty('transform');
     const order=sortItems(root).map(item=>item.dataset.sortKey);
     if(!commit||state.onOrder(order)===false)for(const item of initial)root.append(item);
     state.onLayout?.();
   };
   root.addEventListener('pointerup',event=>finish(event,true));
   root.addEventListener('pointercancel',event=>finish(event,false));
   root.addEventListener('lostpointercapture',event=>finish(event,false));
 }
 const avatarForm=(url,initials)=>`<form class="edi-avatar-form" data-academy-avatar enctype="multipart/form-data">
   <div class="edi-avatar-preview" data-avatar-preview>${url?`<img src="${escape(url)}" alt="Foto do perfil">`:`<span>${escape(initials)}</span>`}</div>
   <div class="edi-avatar-file"><label>Foto do perfil<input type="file" name="avatar" accept="image/png,image/jpeg,image/webp" required></label><small>JPG, PNG ou WebP, até 2 MB</small></div>
   <button type="submit" class="edi-btn primary">Salvar foto</button><p class="edi-form-status" role="status" aria-live="polite"></p>
 </form>`;
 function bindAcademyAvatar(form,onSaved){
   if(!form)return;
   const input=form.querySelector('input'),button=form.querySelector('button'),status=form.querySelector('[role=status]'),preview=form.querySelector('[data-avatar-preview]');
   input.addEventListener('change',()=>{
     const file=input.files?.[0];status.textContent='';if(!file)return;
     const valid=/^image\/(jpeg|webp|png)$/.test(file.type)&&file.size<=2*1024*1024;
     if(!valid){status.dataset.tone='error';status.textContent='Escolha JPG, PNG ou WebP de até 2 MB.';input.value='';return;}
     const url=URL.createObjectURL(file),image=document.createElement('img');
     image.alt='Prévia da foto';image.onload=image.onerror=()=>URL.revokeObjectURL(url);image.src=url;preview.replaceChildren(image);
   });
   form.onsubmit=async event=>{
     event.preventDefault();if(button.disabled||!input.files?.[0])return;
     status.textContent='';button.disabled=true;button.setAttribute('aria-busy','true');
     try{
       const response=await fetch('/api/myid/academy/avatar',{method:'POST',credentials:'same-origin',body:new FormData(form)});
       const result=await response.json();if(!response.ok)throw new Error(result.error||'Não foi possível salvar a foto.');
       if(!form.isConnected)return;
       onSaved(result.avatar);input.value='';toast('Foto atualizada.','complete');
     }catch(error){status.dataset.tone='error';status.textContent=error.message;}
     finally{button.disabled=false;button.removeAttribute('aria-busy')}
   };
 }

 const icons={book:'M3 4h7l2 2 2-2h7v16h-7l-2 2-2-2H3z M12 6v16',clock:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M12 7v5l3 2',file:'M6 2h8l5 5v15H6z M14 2v6h5 M9 13h7 M9 17h7',play:'M9 5l12 7-12 7z'};
 const icon=name=>`<svg class="edi-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
 const scoreTone=value=>value<7?'red':value<=8?'yellow':value<10?'green':'blue';
 const scoreNumber=(value,digits=2)=>Number(value).toLocaleString('pt-BR',{minimumFractionDigits:digits,maximumFractionDigits:digits});
 const pdfCover=(url)=>`<canvas class="edi-pdf-cover" aria-hidden="true" data-pdf-cover="${escape(url)}" hidden></canvas>${icon('file')}`;
 let pdfModule, previewQueue=Promise.resolve();
 const observedCovers=new WeakMap();
 async function renderPdfCover(canvas){
   if(!canvas.isConnected)return;
   const url=new URL(canvas.dataset.pdfCover,location.origin);
   if(url.origin!==location.origin||!/^\/(?:api\/(?:myid\/)?academy\/(?:file|template-file)\/|materials\/)/.test(url.pathname))return;
   const pdfjs=await (pdfModule??=import('/myid-pdf/pdf.min.mjs'));
   pdfjs.GlobalWorkerOptions.workerSrc='/myid-pdf/pdf.worker.min.mjs';
   const documentTask=pdfjs.getDocument({url:url.href,disableStream:true,disableAutoFetch:true,isEvalSupported:false});
   try{
     const pdf=await documentTask.promise,page=await pdf.getPage(1);
     if(!canvas.isConnected)return;
     const pageSize=page.getViewport({scale:1}), viewport=page.getViewport({scale:300/Math.max(pageSize.width,pageSize.height)});
     canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
     await page.render({canvas,viewport}).promise;
     canvas.hidden=false;
   }finally{await documentTask.destroy();}
 }
 const coverObserver=window.IntersectionObserver?new window.IntersectionObserver(entries=>{
   for(const {target,isIntersecting} of entries)if(isIntersecting){
     coverObserver.unobserve(target);
     const canvas=observedCovers.get(target);
     if(canvas)previewQueue=previewQueue.then(()=>renderPdfCover(canvas)).catch(()=>{});
   }
 }):null;
 function bindPdfCovers(root){
   if(!coverObserver||!root)return;
   for(const canvas of root.querySelectorAll('[data-pdf-cover]')){
     const card=canvas.parentElement;
     if(observedCovers.has(card))continue;
     observedCovers.set(card,canvas);coverObserver.observe(card);
   }
 }
 const courseCard=({title,category='Inglês',color='crimson',bodyHtml,className=''})=>
   `<article class="${escape(classes('edi-course-tile',className))}"><div class="edi-course-cover color-${escape(color)}"><span>${escape(category)}</span><strong>${escape(title)}</strong><span class="course-cover-icon">${icon('book')}</span></div><div class="edi-course-body">${bodyHtml}</div></article>`;
 const materialCard=({title,type,section,href,linkAttrs='',artHtml='',metaHtml='',actionsHtml=''})=>{
   const label={pdf:'PDF',video:'Vídeo',link:'Link'}[type]||'Material';
   const anchor=(body,cls='')=>`<a href="${escape(href)}" ${linkAttrs} class="${cls}">${body}</a>`;
   return `<article class="edi-resource">${anchor((artHtml||icon('file'))+(type==='video'?'<span class="edi-play">'+icon('play')+'</span>':''),'edi-resource-art '+(type==='video'?'video':''))}
     <div class="edi-resource-info"><div class="edi-resource-meta"><span>${label}${section?' · '+escape(section):''}</span>${metaHtml}</div>${anchor('<h3>'+escape(title)+'</h3>')}
     <div class="edi-resource-actions">${actionsHtml}</div></div></article>`;
 };
 function performanceCard({title='Report Card',titleHtml,kicker='Seu desempenho',value=null,scores=[],insightsHtml='',actionHtml='',caption='Média geral',status='',emptyMessage='Suas notas aparecerão aqui assim que forem registradas.',digits=2,className=''}){
   const available=Number.isFinite(value),color=available?scoreTone(value):'none',points=available?Math.min(10,Math.max(0,value))*42.1:0;
   const meter=`<div class="edi-gauge tone-${color}"><svg viewBox="0 0 160 160" role="img" aria-label="${available?'Média '+scoreNumber(value,digits)+' de 10':'Sem média'}"><circle class="gauge-track" cx="80" cy="80" r="67"/><circle class="gauge-value" cx="80" cy="80" r="67" stroke-dasharray="${points} 421" style="--ring-value:${points}"/></svg><div><strong>${available?scoreNumber(value,digits):'—'}</strong><span>de 10 pontos</span></div></div>`;
   const chart=scores.length?`<div class="edi-criteria">${scores.map((entry,index)=>{
     const measured=Number.isFinite(entry.value),tone=measured?scoreTone(entry.value):'none';
     return `<div style="--stagger:${index*85}ms"><div><span>${entry.labelHtml||escape(entry.label)}</span><strong class="tone-${tone}">${measured?scoreNumber(entry.value,digits):'—'}</strong></div><div class="edi-score-track"><i class="tone-${tone}" style="width:${measured?Math.min(10,Math.max(0,entry.value))*10:0}%"></i><span class="edi-target-line"></span></div></div>`;
   }).join('')}</div>`:empty({messageHtml:escape(emptyMessage)});
   return `<section class="${escape(classes('edi-panel edi-performance edi-performance-hero',className))}"><div class="edi-panel-heading"><div>${kicker?'<span class="edi-kicker">'+escape(kicker)+'</span>':''}<h2>${titleHtml||escape(title)}</h2></div>${actionHtml}</div>
     ${available||insightsHtml?`<div class="edi-performance-body"><div class="edi-gauge-wrap">${meter}${status?'<span class="edi-grade-tag tone-'+color+'">'+escape(status)+'</span>':''}<small>${escape(caption)}</small></div>${chart}${insightsHtml?'<aside class="edi-performance-insights">'+insightsHtml+'</aside>':''}</div>`:empty({messageHtml:escape(emptyMessage)})}</section>`;
 }
 function nextLessonCard({date,title,detail,actionsHtml='',controls='',emptyMessage='Nenhuma aula marcada.'}={}){
   const valid=date&&Number.isFinite(new Date(date).getTime()),when=valid?new Date(date):null;
   const format=options=>when.toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo',...options});
   const time=valid?when.toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'}):'';
   return `<section class="edi-next-live"><div class="edi-next-orbit" aria-hidden="true"></div><div class="edi-panel-heading"><span class="edi-kicker">PRÓXIMA AULA</span>${icon('clock')}${controls}</div>
     ${valid?`<div class="edi-next-date"><strong>${format({day:'2-digit'})}</strong><div><span>${format({month:'long'})}</span><b>${format({weekday:'long'})} · ${time}</b></div></div><h3>${escape(title)}</h3><p>${escape(detail)}</p><div class="edi-class-countdown" data-countdown="${when.toISOString()}"></div><div class="edi-current-actions">${actionsHtml}</div>`:empty({messageHtml:escape(emptyMessage)})}</section>`;
 }
 const calendarCard=({calendarHtml,countsHtml='',actionHtml='',titleHtml='Calendário'})=>panel({titleHtml,actionHtml,className:'edi-attendance-preview',bodyHtml:calendarHtml+(countsHtml?'<div class="edi-attendance-counts">'+countsHtml+'</div>':'')});
 const attendanceCounts=rows=>[['present','Presenças'],['absent','Faltas'],['justified','Justificadas']].map(([status,label])=>`<div class="attendance-${status}"><strong>${rows.filter(item=>item.status===status).length}</strong><span>${label}</span></div>`).join('');
 const courseAccess=({title,detail,actionHtml})=>`<section class="edi-panel edi-course-access"><div><div class="edi-kicker">SEU CURSO</div><h2>${escape(title)}</h2><p>${escape(detail)}</p></div>${actionHtml}</section>`;
 const widgetBoard=({items,className='',id=''})=>`<div class="${escape(classes('edi-widget-board',className))}"${id?' id="'+escape(id)+'"':''}>${items.join('')}</div>`;
 const overviewWidgets=({performance,next,calendar,course})=>widgetBoard({className:'edi-overview-widgets',items:[
   performance,widgetBoard({className:'edi-overview-lower',items:[next,calendar]}),course
 ]});
 const resizeEdges=[['se','inferior direita'],['n','superior'],['s','inferior'],['w','esquerda'],['e','direita']];
 const widgetSlot=({id,label,html,size})=>`<div class="edi-widget-slot academy-widget-slot" data-sort-key="${escape(id)}" data-widget-slot="${escape(id)}" data-width="${size.width}" data-height="${size.height}">
   ${html}${resizeEdges.map(([edge,name])=>`<button type="button" class="edi-widget-resize" data-widget-resize="${edge}" ${edge==='se'?'':'tabindex="-1"'} aria-label="Redimensionar ${escape(label)} pela borda ${name}"></button>`).join('')}</div>`;
 const boardBindings=new WeakMap();
 const bounded=(value,min,max)=>Math.max(min,Math.min(max,value));
 function layoutWidgets(root){
   const width=root.clientWidth;
   if(!width)return;
   const columns=width>=610?24:1,rows=Array(columns).fill(1);
   root.dataset.masonry='true';root.style.setProperty('--widget-columns',String(columns));
   for(const slot of sortItems(root)){
     const span=bounded(Math.round(Number(slot.dataset.width)/100*columns),Math.ceil(286/Math.max(286,width)*columns),columns);
     let column=0,row=Infinity;
     for(let start=0;start<=columns-span;start++){
       const candidate=Math.max(...rows.slice(start,start+span));
       if(candidate<row){row=candidate;column=start}
     }
     slot.style.gridColumn=(column+1)+' / span '+span;
     slot.style.setProperty('--edi-widget-min-height',Number(slot.dataset.height||0)+'px');
     const height=Math.max(Number(slot.dataset.height||0),slot.firstElementChild?.offsetHeight||0);
     const steps=Math.max(1,Math.ceil((height+12)/4));
     slot.style.gridRow=row+' / span '+steps;
     rows.fill(row+steps,column,column+span);
   }
 }
 function bindWidgetBoard(root,settings){
   let state=boardBindings.get(root);
   if(!state){
     state={settings,observed:new Set(),observer:window.ResizeObserver?new window.ResizeObserver(()=>layoutWidgets(root)):null};
     boardBindings.set(root,state);state.observer?.observe(root);
     const dimensions=slot=>({width:Number(slot.dataset.width),height:Number(slot.dataset.height)});
     let frame=null;
     const setDimensions=(slot,size,defer=false)=>{
       slot.dataset.width=String(size.width);slot.dataset.height=String(size.height);
       if(defer&&window.requestAnimationFrame){
         if(frame===null)frame=window.requestAnimationFrame(()=>{frame=null;layoutWidgets(root)});
       }else layoutWidgets(root);
     };
     const save=(slot,previous,size)=>{
       if(state.settings.onResize(slot.dataset.widgetSlot,size)===false)setDimensions(slot,previous);
     };
     let drag=null;
     const handleOf=event=>event.target.closest?.('[data-widget-resize]');
     root.addEventListener('pointerdown',event=>{
       const handle=handleOf(event),slot=handle?.closest('[data-widget-slot]');
       if(!slot||!state.settings.canEdit()||event.button!==0||drag)return;
       event.preventDefault();handle.focus({preventScroll:true});
       drag={slot,edge:handle.dataset.widgetResize,previous:dimensions(slot),height:slot.firstElementChild.offsetHeight||0,x:event.clientX,y:event.clientY,id:event.pointerId};
       slot.dataset.widgetResizing='';handle.setPointerCapture?.(event.pointerId);
     });
     root.addEventListener('pointermove',event=>{
       if(!drag||event.pointerId!==drag.id||!root.clientWidth)return;
       const dx=(event.clientX-drag.x)*(drag.edge==='w'?-1:drag.edge.includes('e')?1:0);
       const dy=(event.clientY-drag.y)*(drag.edge==='n'?-1:drag.edge.includes('s')?1:0);
       const minWidth=Math.ceil(286/Math.max(286,root.clientWidth)*100);
       const width=root.clientWidth>=610&&dx?bounded(Math.round(drag.previous.width+100*dx/root.clientWidth),minWidth,100):drag.previous.width;
       const height=dy?bounded(Math.round(drag.height+dy),0,1200):drag.previous.height;
       if(width!==Number(drag.slot.dataset.width)||height!==Number(drag.slot.dataset.height))setDimensions(drag.slot,{width,height},true);
     });
     const finish=(event,commit)=>{
       if(!drag||event.pointerId!==drag.id)return;
       const {slot,previous}=drag,size=dimensions(slot);drag=null;
       delete slot.dataset.widgetResizing;
       if(!commit)setDimensions(slot,previous);
       else if(size.width!==previous.width||size.height!==previous.height)save(slot,previous,size);
     };
     root.addEventListener('pointerup',event=>finish(event,true));
     root.addEventListener('pointercancel',event=>finish(event,false));
     root.addEventListener('lostpointercapture',event=>finish(event,false));
     root.addEventListener('keydown',event=>{
       const slot=handleOf(event)?.closest('[data-widget-slot]');
       if(!slot||!state.settings.canEdit()||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(event.key))return;
       event.preventDefault();
       const previous=dimensions(slot),size={...previous};
       if(event.key==='Home'){size.width=50;size.height=0}
       else if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
         if(root.clientWidth<610)return;
         const min=Math.ceil(286/root.clientWidth*100);
         size.width=bounded(previous.width+(event.key==='ArrowRight'?5:-5),min,100);
       } else size.height=bounded((previous.height||slot.firstElementChild.offsetHeight||0)+(event.key==='ArrowDown'?24:-24),0,1200);
       setDimensions(slot,size);save(slot,previous,size);
     });
   }
   state.settings=settings;
   bindSortable(root,settings.onOrder,{grid:true,onLayout:()=>layoutWidgets(root),canDrag:settings.canEdit});
   const panels=new Set(sortItems(root).map(slot=>slot.firstElementChild).filter(Boolean));
   for(const panel of state.observed)if(!panels.has(panel))state.observer?.unobserve(panel);
   for(const panel of panels)if(!state.observed.has(panel))state.observer?.observe(panel);
   state.observed=panels;layoutWidgets(root);
 }
 function releaseWidgetBoard(root){
   const state=root&&boardBindings.get(root);
   state?.observer?.disconnect();
 }

 let countdownTimer;
 function bindCountdowns(root){
   globalThis.clearInterval?.(countdownTimer);
   const elements=[...root.querySelectorAll('[data-countdown]')];
   if(!elements.length)return;
   const update=()=>{
     if(elements.every(item=>!item.isConnected)){globalThis.clearInterval?.(countdownTimer);return}
     for(const el of elements){
       const minutes=Math.max(0,Math.floor((Date.parse(el.dataset.countdown)-Date.now())/60000));
       el.innerHTML=[[Math.floor(minutes/1440),'dias'],[Math.floor(minutes/60)%24,'horas'],[minutes%60,'minutos']].map(([number,label])=>`<span><b>${String(number).padStart(2,'0')}</b><small>${label}</small></span>`).join('<i>:</i>');
     }
   };
   update();countdownTimer=globalThis.setInterval?.(update,60000);
 }
 const stopCountdowns=()=>globalThis.clearInterval?.(countdownTimer);

 const customSelects=new WeakSet();
 function bindSelects(root){
   if(!globalThis.HTMLElement?.prototype.showPopover)return;
   for(const select of root.querySelectorAll('select:not([multiple]):not([size])')){
     if(customSelects.has(select))continue;
     customSelects.add(select);
     const wrap=document.createElement('span'),trigger=document.createElement('button'),menu=document.createElement('div');
     wrap.className='edi-select';trigger.type='button';trigger.className='edi-select-trigger';
     trigger.setAttribute('aria-haspopup','listbox');trigger.setAttribute('aria-expanded','false');
     menu.className='edi-select-menu';menu.setAttribute('popover','auto');menu.setAttribute('role','listbox');
     const label=select.getAttribute('aria-label')||[...(select.labels?.[0]?.childNodes||[])].filter(node=>node.nodeType===3).map(node=>node.textContent).join(' ').trim()||'Selecionar';
     menu.setAttribute('aria-label',label);
     select.before(wrap);wrap.append(select,trigger,menu);select.dataset.customSelect='';select.tabIndex=-1;select.setAttribute('aria-hidden','true');
     const opened=()=>menu.matches(':popover-open');
     const sync=()=>{
       const value=select.selectedOptions[0]?.label||'Selecione';
       trigger.disabled=select.matches(':disabled');trigger.textContent=value;trigger.setAttribute('aria-label',label+': '+value);
     };
     const move=(index)=>{
       const options=[...menu.querySelectorAll('[role="option"]:not(:disabled)')];
       options[Math.min(options.length-1,Math.max(0,index))]?.focus();
     };
     function open(){
       sync();
       menu.replaceChildren(...[...select.options].filter(option=>!option.hidden).map(option=>{
         const item=document.createElement('button');
         item.type='button';item.textContent=option.label;item.disabled=option.disabled||option.parentElement?.disabled===true||false;item.tabIndex=-1;
         item.setAttribute('role','option');item.setAttribute('aria-selected',String(option.selected));
         item.onclick=()=>{menu.hidePopover();select.selectedIndex=option.index;trigger.removeAttribute('aria-invalid');sync();trigger.focus();select.dispatchEvent(new Event('input',{bubbles:true}));select.dispatchEvent(new Event('change',{bubbles:true}))};
         return item;
       }));
       const rect=trigger.getBoundingClientRect(),width=Math.min(Math.max(152,rect.width),innerWidth-16);
       const spaceBelow=innerHeight-rect.bottom-8,spaceAbove=rect.top-8,above=spaceBelow<170&&spaceAbove>spaceBelow;
       menu.style.width=width+'px';menu.style.left=Math.max(8,Math.min(rect.left,innerWidth-width-8))+'px';
       menu.style.top=above?'auto':Math.max(8,rect.bottom+4)+'px';menu.style.bottom=above?innerHeight-rect.top+4+'px':'auto';
       menu.style.maxHeight=Math.min(280,Math.max(48,above?spaceAbove:spaceBelow))+'px';
       menu.showPopover();(menu.querySelector('[aria-selected="true"]:not(:disabled)')||menu.querySelector('button:not(:disabled)'))?.focus();
     }
     trigger.onclick=()=>{if(opened())menu.hidePopover();else open()};
     trigger.onkeydown=event=>{if(['ArrowDown','ArrowUp'].includes(event.key)){event.preventDefault();if(!opened())open()}};
     menu.addEventListener('toggle',()=>trigger.setAttribute('aria-expanded',String(opened())));
     menu.onkeydown=event=>{
       const items=[...menu.querySelectorAll('button:not(:disabled)')],index=items.indexOf(event.target);
       if(event.key==='Escape'){event.preventDefault();menu.hidePopover();trigger.focus();return}
       if(event.key==='Tab'){menu.hidePopover();trigger.focus();return}
       const target={ArrowDown:index+1,ArrowUp:index-1,Home:0,End:items.length-1}[event.key];
       if(target!==undefined){event.preventDefault();move(target)}
       else if(event.key.length===1&&event.key.trim()){const match=[...items.slice(index+1),...items.slice(0,index+1)].find(item=>item.textContent.trim().toLocaleLowerCase('pt-BR').startsWith(event.key.toLocaleLowerCase('pt-BR')));if(match){event.preventDefault();match.focus()}}
     };
     select.addEventListener('change',sync);
     select.addEventListener('invalid',event=>{event.preventDefault();trigger.setAttribute('aria-invalid','true');trigger.focus();toast(select.validationMessage,'error')});
     new MutationObserver(sync).observe(select,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled','selected','label']});
     queueMicrotask(sync);
   }
 }
 window.MyIDUI=Object.freeze({escape,attributes,button,heading,panel,stat,empty,searchField,bindSearch,normalizeSearch,list,tableList,emptyTableRow,field,fields,loading,toast,bindNotifications,clearNotifications,motionControl,sortGrip,bindSortable,sortBounds,animateLayout,avatarForm,bindAcademyAvatar,courseCard,materialCard,pdfCover,bindPdfCovers,performanceCard,nextLessonCard,calendarCard,attendanceCounts,courseAccess,overviewWidgets,bindCountdowns,stopCountdowns,bindSelects,scoreTone,scoreNumber,widgetBoard,widgetSlot,bindWidgetBoard,releaseWidgetBoard,orderNavigation});
})();
