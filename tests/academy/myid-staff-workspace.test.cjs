const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),{parseHTML,DOMParser}=require('linkedom');
async function test(role,entry='overview',saved=new Map()){
 const staff=fs.readFileSync('site/academy.html','utf8').match(/<body>([\s\S]*?)<\/body>/)[1];
 const page=fs.readFileSync('site/index.html','utf8').replace('<!--myid-staff-template-->',()=>'<template id="myid-staff-template">'+staff+'</template>');
 const {document,Event}=parseHTML(page);
 const selectPrototype=Object.getPrototypeOf(document.createElement('select'));
 const readSelection=Object.getOwnPropertyDescriptor(selectPrototype,'value').get;
 Object.defineProperty(selectPrototype,'value',{configurable:true,get:readSelection,set(value){
   for(const option of this.options)option.toggleAttribute('selected',option.value===value);
 }});
 const data={user:{id:'user-'+role,name:'Conta ID',email:role+'@example.test',role},courses:[],users:[],programs:[],enrollments:[],lessons:[],materials:[],assignments:[],submissions:[],attendance:[],grades:[],evaluations:[]};
 if(entry!=='overview'){
   data.courses.push({id:'preteens',title:'Preteens 1',weekdays:'[1,3]'}, {id:'advanced',title:'Advanced 2',weekdays:'[2,4]'});
   data.enrollments.push({course_id:'advanced',student_id:'s1',student_name:'Primeiro aluno',status:'active'},
     {course_id:'advanced',student_id:'s2',student_name:'Segundo aluno',status:'active'});
   data.lessons.push({id:'l1',course_id:'advanced',title:'Aula 1',scheduled_at:'2026-11-21T15:00:00Z',duration_minutes:75,sequence:1},
     {id:'l2',course_id:'advanced',title:'Aula 2',scheduled_at:'2026-11-24T15:00:00Z',duration_minutes:75,sequence:2});
   data.evaluationMonths={advanced:['2026-10','2026-11']};
   data.evaluations.push({course_id:'advanced',student_id:'s1',period:'2026-11',comment:'Enviado'});
   data.tasks=[{id:'evaluation-a',title:'Evaluation de novembro',kind:'evaluation',course_id:'advanced',status:'pending',due_at:'2026-12-01T03:00:00Z',evaluation_month:'2026-11'},{id:'report-a',title:'Report Card da turma',kind:'report_card',course_id:'advanced',status:'pending',due_at:'2026-11-30T15:00:00Z'}];
 }
 let clock=entry.startsWith('attendance')||entry==='tasks'?Date.parse('2026-11-26T17:00:00.000Z'):Date.now();
 const testDate=class extends Date{static now(){return clock}};
 if(entry.startsWith('attendance')){
   data.lessons.find(lesson=>lesson.id==='l2').attendance_opens_at=new Date(clock-1).toISOString();
   data.lessons.push({id:'future',course_id:'advanced',title:'Encontro em andamento',scheduled_at:new Date(clock-20*60000).toISOString(),
     attendance_opens_at:new Date(clock+90*60000).toISOString(),duration_minutes:10,sequence:3});
 }
 if(entry==='library')data.materials.push({id:'lesson-review',title:'Lição de revisão',course_id:'advanced',kind:'pdf'},{id:'lesson-exam',title:'Prova oral',course_id:'advanced',kind:'pdf'});
 if(role==='teacher'&&entry==='overview'){
   data.courses.push({id:'teacher-class',title:'Turma do professor',status:'active',meeting_url:'https://meet.google.com/abc-defg-hij'});
   data.lessons.push({id:'teacher-next',course_id:'teacher-class',status:'scheduled',title:'Unit 1 Preview Class',scheduled_at:new Date(Date.now()+86400000).toISOString()});
 }
 if(role==='admin')data.users.push({id:'new-teacher',name:'Professora Nova',email:'nova@example.test',role:'teacher',active:1});
 if(entry.startsWith('student-profile/')&&role==='admin')data.users.push({id:'s2',name:'Segundo aluno',email:'student@example.test',role:'student'});
 if(role==='admin'&&entry==='overview'){
   data.courses.push({id:'a',title:'Turma A',status:'active'},{id:'b',title:'Turma B',status:'active'},{id:'c',title:'Turma encerrada',status:'archived'});
   data.enrollments.push(...['a','b','c'].map(course_id=>({course_id,student_id:'s1',student_name:'Aluno teste',status:'active'})));
   data.grades.push(...[10,10,10].map(score=>({course_id:'a',student_id:'s1',score,max_score:10})),
     {course_id:'b',student_id:'s1',score:6,max_score:10},{course_id:'b',student_id:'s1',score:0,max_score:10,report_card_id:'draft'},
     {course_id:'c',student_id:'s1',score:0,max_score:10});
   data.lessons.push({id:'meeting-a',course_id:'a'},{id:'meeting-archived',course_id:'c'});
   data.attendance.push({student_id:'s1',lesson_id:'meeting-a',status:'present'},{student_id:'s1',lesson_id:'meeting-archived',status:'absent'});
 }
 const preferences=new Map();
 const store=saved;store.set('myid-login-mode',role);
 let deferAttendance=false,releaseAttendance,attendanceRequests=0;
 let termsWrite=null,attendanceWrite=null,reads=0,navigations=0,authReads=0,fragmentReads=0;
 let allowExit=true;const confirmations=[];
 const location={hash:'#/my-id',replace(){navigations++},assign(){navigations++},reload(){navigations++}};
 const window={addEventListener(){},scrollTo(){},MyID:{render(){throw Error('Staff must render in the role workspace')}},IDTheme:{set(mode){document.documentElement.dataset.theme=mode}}};
 const context=vm.createContext({document,window,Event,DOMParser,CSS:{escape:value=>value,supports:()=>true},location,console,confirm:message=>{confirmations.push(message);return allowExit},FormData,URL,URLSearchParams,sessionStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},localStorage:{getItem:k=>preferences.get(k)||'dark',setItem:(k,v)=>preferences.set(k,v)},Date:testDate,setTimeout,clearTimeout,fetch:async (url,options)=>{if(url.includes('/cep/'))return {ok:true,json:async()=>({street:'Praça de Teste',neighborhood:'Centro',city:'Cidade Exemplo',state:'SP'})};if(/\/data(?:\?|$)/.test(url))reads++;if(url.endsWith('/auth'))authReads++;if(url.includes('fragment=1'))fragmentReads++;if(url.endsWith('/terms'))termsWrite=JSON.parse(options.body);if(url.endsWith('/attendance-batch')){attendanceRequests++;attendanceWrite=JSON.parse(options.body);if(deferAttendance)await new Promise(resolve=>{releaseAttendance=resolve});return {ok:true,json:async()=>({ok:true})}}return {ok:true,text:async()=>fs.readFileSync('site/academy.html','utf8'),json:async()=>url.endsWith('/auth')?{user:data.user}:url.includes('/student-record/')?{student:{name:'Segundo aluno',email:'student@example.test'},details:{postalCode:'00000-000'},revision:0}:url.endsWith('/terms')?{id:'term-test',updatedCourses:1,lessonUpdates:[]}:data}}});
 // Run the inline route decision before the application and its session request.
 const boot=document.querySelector('head script:not([src])').textContent;
 location.hash='';
 vm.runInContext(boot, context);
 assert(!document.documentElement.classList.contains('myid-route-boot'));
 location.hash='#/my-id/workspace/'+entry;
 vm.runInContext(boot, context);
 assert(document.documentElement.classList.contains('myid-route-boot'));
 assert.match(document.querySelector('head style').textContent,/myid-route-boot #public-site/);
 const append=document.body.append.bind(document.body);document.body.append=(node)=>{append(node);if(node.tagName==='SCRIPT'&&node.src.includes('academy.js')){vm.runInContext(fs.readFileSync('public/academy.js','utf8'),context);node.onload();}};
 vm.runInContext(fs.readFileSync('public/myid-ui.js','utf8'),context);vm.runInContext(fs.readFileSync('public/content.js','utf8'),context);vm.runInContext(fs.readFileSync('public/integrated.js','utf8'),context);
 assert(document.querySelector('#public-site').hidden);
 assert(!document.querySelector('#portal').hidden);
 assert(!document.documentElement.classList.contains('myid-route-boot'));
 await new Promise(r=>setTimeout(r,25));
 assert(document.querySelector('#portal').classList.contains('myid-portal'));
 assert.equal(authReads,0,'a saved staff route can authenticate and fetch data in one call');
 assert.equal(fragmentReads,0,'the staff shell is already in the page');
 assert.equal(reads,1,'only one initial staff data request');
 assert(document.querySelector('#portal .edi-app .edi-sidebar .edi-nav'));
 assert(document.querySelector('#portal .edi-main header.edi-topbar'));
 assert(!document.querySelector('#academy-app').hidden);
 assert(document.querySelector('#myid-staff-styles').getAttribute('href').includes('myid-staff.css'));
 assert(!document.querySelector('link[href*="academy.css"]'));
 assert.equal(document.querySelector('.edi-logo strong').textContent,'MyID');
 const notifications=document.querySelector('.edi-notifications');
 assert(notifications,'staff header has the same notification center');
 window.MyIDUI.toast('Presença salva.','complete');
 assert.match(notifications.querySelector('[data-notification-history]').textContent,/Presença salva/);
 assert.equal(notifications.querySelector('[data-notification-count]').textContent,'1');
 if(entry!=='overview'){
   const heading=()=>document.querySelector('.edi-heading h1').textContent;
   if(entry==='grades?turma=advanced&aluno=s2'){
     assert.equal(heading(),'Report Card da turma Advanced 2');
     assert.equal(document.querySelector('#report-card-form h2').textContent,'Segundo aluno');
     document.querySelector('[data-view="overview"]').dispatchEvent(new Event('click',{bubbles:true,cancelable:true}));
     const task=document.querySelector('a.academy-task[data-context-view="grades"]');
     assert.match(task.getAttribute('href'),/turma=advanced/);
     assert(!document.querySelector('[data-action="complete-task"]'));
     task.dispatchEvent(new Event('click',{bubbles:true,cancelable:true}));
     assert.equal(heading(),'Report Card da turma Advanced 2');
     assert.equal(document.querySelector('#report-card-form h2').textContent,'Segundo aluno');
   }
   if(entry==='tasks'){
     const activateAt=clock+3600000;
   data.lessons.push({id:'task-lesson',course_id:'advanced',scheduled_at:new Date(clock).toISOString(),attendance_opens_at:new Date(activateAt).toISOString()});
   data.tasks.push({id:'attendance-task-lesson',kind:'attendance',status:'pending',title:'Chamada da aula',lesson_id:'task-lesson',course_id:'advanced',due_at:new Date(activateAt).toISOString()});
   const navigate=view=>document.querySelector('[data-view="'+view+'"]').click();
   navigate('overview');navigate('tasks');
   assert(!document.querySelector('a.academy-task[data-context-view="attendance"]'));
   clock=activateAt;
   navigate('overview');navigate('tasks');
   assert(document.querySelector('a.academy-task[data-context-view="attendance"]'));
   const target=document.querySelector('a.academy-task[data-context-view="evaluation"]');
     assert.match(target.getAttribute('href'),/turma=advanced&mes=2026-11&pendencia=1/);
     target.dispatchEvent(new Event('click',{bubbles:true,cancelable:true}));
     assert.equal(heading(),'Evaluation da turma Advanced 2');
     assert.equal(document.querySelector('#evaluation-month option[selected]').value,'2026-11');
     assert.equal(document.querySelector('#evaluation-form h2').textContent,'Segundo aluno');
   }
   if(entry==='grades'){
     assert.equal(heading(),'Report Card da turma Advanced 2');
     assert.equal(document.querySelector('#report-card-form h2').textContent,'Segundo aluno');
   }
   if(entry.startsWith('student-profile/')){
     assert.equal(Boolean(document.querySelector('[data-context-view="student-record"]')),role==='admin');
     assert(document.querySelector('.edi-overview-widgets .edi-performance-hero'));
     assert(document.querySelector('.edi-overview-widgets .edi-next-live'));
     assert.equal(document.querySelector('.edi-attendance-preview h2').textContent,'Calendário');
   }
   if(entry.startsWith('student-record/')){
     assert.equal(Boolean(document.querySelector('.academy-person-sheet')),role==='admin');
     if(role==='admin'){
       assert(!document.querySelector('#academy-person-record form'));
       assert.equal(document.querySelector('[data-field="postalCode"] dd').textContent,'00000-000');
       document.querySelector('[data-record-edit]').dispatchEvent(new Event('click',{bubbles:true,cancelable:true}));
       assert.equal(document.querySelector('.academy-record-page [name="postalCode"]').value,'00000-000');
       assert.equal(document.querySelector('.academy-record-page [name="cpf"]').getAttribute('inputmode'),'numeric');
       document.querySelector('[data-record-cancel]').dispatchEvent(new Event('click',{bubbles:true,cancelable:true}));
       assert(!document.querySelector('#academy-person-record form'));
     }
   }
   if(entry==='library'){
     assert(!document.querySelector('#library-course option[selected]'));
     const search=document.querySelector('#library-search'),clear=search.closest('[data-myid-search]').querySelector('.edi-search-clear');
     assert.equal(search.type,'search');assert(clear.hidden);
     search.value='licao';search.dispatchEvent(new Event('input',{bubbles:true}));
     assert.equal(document.querySelectorAll('#library-results .edi-resource').length,1);assert(!clear.hidden);
     clear.click();assert.equal(document.querySelectorAll('#library-results .edi-resource').length,2);assert(clear.hidden);
   }
   if(entry.startsWith('attendance')){
     assert.equal(heading(),'Presença da turma Advanced 2');
     assert.equal(document.querySelector('.academy-plan-day.is-selected').dataset.lesson,'l2');
     document.querySelector('[data-action="mark-attendance"][data-student="s1"][data-status="late"]').click();
     allowExit=false;
     const selector=document.querySelector('#attendance-lesson');
     selector.value='l1';selector.onchange();
     assert.equal(selector.value,'l2','Canceling a lesson change restores the lesson selector');

     const save=document.querySelector('[data-action="save-attendance"]');
     const mark=(id,status)=>document.querySelector(`[data-action="mark-attendance"][data-student="${id}"][data-status="${status}"]`);
     const feedback=()=>document.querySelector('#attendance-feedback').textContent;
     const table=save.closest('.edi-panel').querySelector('table');
     deferAttendance=true;save.click();
     assert.deepEqual(attendanceWrite,{lessonId:'l2',entries:[{studentId:'s1',status:'late'}]});
     assert(save.disabled);assert.match(feedback(),/Salvando chamada/);
     mark('s1','absent').click();mark('s2','present').click();
     save.dispatchEvent(new Event('click',{bubbles:true}));
     assert.equal(attendanceRequests,1);
     releaseAttendance();await new Promise(resolve=>setImmediate(resolve));
     assert.equal(table,document.querySelector('.academy-table'),'Saving and settling preserves the roster DOM');
     assert.equal(mark('s1','absent').getAttribute('aria-pressed'),'true');
     assert.equal(mark('s2','present').getAttribute('aria-pressed'),'true');
     assert.match(feedback(),/novas alterações/);assert(!save.disabled);

     deferAttendance=false;save.click();await new Promise(resolve=>setImmediate(resolve));
     assert.deepEqual(attendanceWrite,{lessonId:'l2',entries:[{studentId:'s1',status:'absent'},{studentId:'s2',status:'present'}]});
     assert(save.disabled);assert.match(feedback(),/Chamada salva/);

     selector.value='future';selector.onchange();
     assert.equal(document.querySelector('.academy-plan-day.is-selected').dataset.lesson,'future');
     assert(!mark('s1','late').disabled);
     assert(!document.querySelector('[data-action="attendance-all"]').disabled);
     mark('s1','late').click();
     assert.equal(mark('s1','late').getAttribute('aria-pressed'),'true');
     document.querySelector('[data-action="save-attendance"]').click();
     await new Promise(resolve=>setImmediate(resolve));
     assert.deepEqual(attendanceWrite,{lessonId:'future',entries:[{studentId:'s1',status:'late'}]});
     const currentSelector=document.querySelector('#attendance-lesson');
     currentSelector.value='l2';currentSelector.onchange();
   }
   return;
 }
 if(role==='teacher'){
   assert(!document.querySelector('[data-view="enrollments"]'));
   const next=document.querySelector('[data-widget-slot="next"]');
   assert(next.textContent.includes('Unit 1 Preview Class'));
   assert.match(next.querySelector('a[data-context-view="attendance"]').getAttribute('href'),/turma=teacher-class&aula=teacher-next/);
   assert(next.querySelector('a[href="https://meet.google.com/abc-defg-hij"]'));
   assert(document.querySelector('[data-widget-edit]'));
   assert(!document.querySelector('[data-widget-add="people"]'));
   document.querySelector('[data-widget-edit]').dispatchEvent(new Event('click',{bubbles:true,cancelable:true}));
   document.querySelector('[data-widget-add="calendar"]').dispatchEvent(new Event('click',{bubbles:true,cancelable:true}));
   assert(document.querySelector('[data-widget-slot="calendar"]'));
   assert(preferences.has('myid-teacher-overview:user-teacher'));
   document.querySelector('[data-view="evaluation"]').dispatchEvent(new Event('click',{bubbles:true,cancelable:true}));assert.equal(document.querySelector('.edi-heading h1').textContent,'Evaluation da turma Turma do professor');assert(!document.querySelector('[data-action="new-evaluation"]'));}
 else{assert(document.querySelector('[data-view="enrollments"]'));assert(document.querySelector('summary[aria-label="Editar atalhos"]'));assert(!document.querySelector('[data-action="new-course"]'));document.querySelector('[data-view="courses"]').dispatchEvent(new Event('click',{bubbles:true,cancelable:true}));assert(document.querySelector('[data-action="new-course"]'));document.querySelector('[data-view="enrollments"]').dispatchEvent(new Event('click',{bubbles:true,cancelable:true}));assert.equal(document.querySelector('.edi-heading h1').textContent,'Usuários');assert(document.querySelector('[data-action="new-student"]'));assert(document.querySelector('[data-action="new-teacher"]'));assert.match(document.querySelector('a[data-context-view="teacher-record"]').getAttribute('href'),/teacher-record\/new-teacher\?editar=1/);}
 if(role==='admin'){
   document.querySelector('[data-view="overview"]').dispatchEvent(new Event('click',{bubbles:true,cancelable:true}));
   const performance=document.querySelector('.academy-overview-performance');
   assert.equal(performance.querySelector('.edi-gauge strong').textContent,'8,0');
   assert.deepEqual([...performance.querySelectorAll('.academy-overview-indicators dd')].map(el=>el.textContent),['2','1','100%']);
   assert(!performance.textContent.includes('Turma encerrada'));
   const shortcut=document.querySelector('[data-overview-option="shortcuts"][value="grades"]');
   shortcut.checked=true;shortcut.dispatchEvent(new Event('change',{bubbles:true}));
   assert(document.querySelector('.academy-quick-row a[data-context-view="grades"]'));
   assert.equal(document.querySelector('.academy-overview-performance'),performance);
   const activeShortcut=document.querySelector('[data-overview-option="shortcuts"][value="grades"]');
   activeShortcut.checked=false;activeShortcut.dispatchEvent(new Event('change',{bubbles:true}));
   assert(!document.querySelector('.academy-quick-row a[data-context-view="grades"]'));
   const editWidgets=document.querySelector('[data-widget-edit]'),overview=document.querySelector('.academy-admin-overview');
   assert.equal(overview.dataset.editingWidgets,'false');
   assert(document.querySelector('[data-widget-slot="analysis"] .academy-widget-home-link[data-context-view="analytics"]'));
   assert(!document.querySelector('[data-widget-slot="analysis"]').textContent.includes('Ver análise'));
   assert(document.querySelector('[data-action="new-task"][aria-label="Adicionar pendência"]'));
   editWidgets.dispatchEvent(new Event('click',{bubbles:true,cancelable:true}));
   assert.equal(overview.dataset.editingWidgets,'true');
   const packed=document.querySelector('#academy-overview-widgets');
   Object.defineProperty(packed,'clientWidth',{value:1000});
   for(const [id,height] of [['analysis',220],['classes',240],['tasks',90]])Object.defineProperty(packed.querySelector('[data-widget-slot="'+id+'"]').firstElementChild,'offsetHeight',{value:height});
   document.querySelector('[data-widget-add="attendance"]').dispatchEvent(new Event('click',{bubbles:true,cancelable:true}));
   const grid=document.querySelector('#academy-overview-widgets'),classes=grid.querySelector('[data-widget-slot="classes"]'),analysis=grid.querySelector('[data-widget-slot="analysis"]');
   const pending=grid.querySelector('[data-widget-slot="tasks"]'),added=grid.querySelector('[data-widget-slot="attendance"]');
   const firstRow=slot=>Number(slot.style.gridRow.split(' ')[0]);
   assert.equal(firstRow(classes),firstRow(pending));
   assert.equal(added.style.gridColumn,pending.style.gridColumn);
   assert(firstRow(added)<firstRow(classes)+50);
   assert(document.querySelector('[data-widget-slot="attendance"] .academy-widget-links'));
   grid.getBoundingClientRect=()=>({left:0,right:700,top:0,bottom:300,width:700});
   analysis.getBoundingClientRect=()=>({left:0,right:700,top:0,bottom:100,width:700,height:100});
   classes.getBoundingClientRect=()=>({left:0,right:345,top:110,bottom:210,width:345,height:100});
   document.elementFromPoint=()=>analysis;
   const surface=classes.firstElementChild;
   const pointer=(type,x,y)=>Object.assign(new Event(type,{bubbles:true,cancelable:true}),{pointerId:1,pointerType:'touch',button:0,clientX:x,clientY:y});
   surface.dispatchEvent(pointer('pointerdown',250,130));
   surface.dispatchEvent(pointer('pointermove',250,20));
   assert.equal(grid.querySelector('[data-widget-slot]').dataset.widgetSlot,'classes','Reorder happens while the pointer is held');
   assert.match(classes.style.transform,/translate/);
   assert(!grid.querySelector('[data-sort-target]'));
   surface.dispatchEvent(pointer('pointerup',250,20));
   assert.equal(grid.querySelector('[data-widget-slot]').dataset.widgetSlot,'classes');
   const handle=added.querySelector('[data-widget-resize]');
   Object.defineProperty(added.firstElementChild,'offsetHeight',{value:160});
   handle.dispatchEvent(pointer('pointerdown',440,150));
   handle.dispatchEvent(pointer('pointermove',670,240));
   handle.dispatchEvent(pointer('pointerup',670,240));
   assert.deepEqual(JSON.parse(preferences.get('myid-admin-overview:user-admin')).sizes.attendance,{width:73,height:250});
   assert.match(added.style.gridColumn,/span 18$/);
   assert.equal(added.style.getPropertyValue('--edi-widget-min-height'),'250px');
   const left=added.querySelector('[data-widget-resize=w]');
   left.dispatchEvent(pointer('pointerdown',440,150));
   left.dispatchEvent(pointer('pointermove',400,150));
   left.dispatchEvent(pointer('pointerup',400,150));
   assert.equal(JSON.parse(preferences.get('myid-admin-overview:user-admin')).sizes.attendance.width,77);
   editWidgets.dispatchEvent(new Event('click',{bubbles:true,cancelable:true}));
   assert.equal(overview.dataset.editingWidgets,'false');
   document.querySelector('[data-action="collapse-sidebar"]').dispatchEvent(new Event('click',{bubbles:true,cancelable:true}));
   assert(document.querySelector('#academy-app').classList.contains('sidebar-collapsed'));
   document.querySelector('[data-view="settings"]').dispatchEvent(new Event('click',{bubbles:true,cancelable:true}));
   assert(document.querySelector('[data-motion-setting]'));
   assert.equal(document.querySelector('#academy-app').dataset.sidebarEditing,'false');
   document.querySelector('[data-action="edit-sidebar-order"]').dispatchEvent(new Event('click',{bubbles:true,cancelable:true}));
   assert.equal(document.querySelector('#academy-app').dataset.sidebarEditing,'true');
   const gripNav=document.querySelector('#academy-nav [data-sort-key="courses"] [data-sort-grip]');
   gripNav.dispatchEvent(Object.assign(new Event('keydown',{bubbles:true,cancelable:true}),{key:'ArrowUp'}));
   assert(!document.querySelector('[data-reorder]'));
   const navigation=[...document.querySelectorAll('#academy-nav [data-view]')].map(link=>link.dataset.view);
   assert(navigation.indexOf('courses')<navigation.indexOf('programs'));
   document.querySelector('[data-action="finish-sidebar-order"]').dispatchEvent(new Event('click',{bubbles:true,cancelable:true}));
   assert.equal(document.querySelector('#academy-app').dataset.sidebarEditing,'false');
   context.window.MyIDUI.toast('Report Card concluído.','complete');
   assert(document.querySelector('#toast .site-toast-check'));
   context.window.MyIDUI.toast('Não foi possível salvar.','error');
   assert.equal(document.querySelector('#toast').dataset.tone,'error');
   assert(!document.querySelector('#toast .site-toast-check'));
   document.querySelector('[data-view="enrollments"]').dispatchEvent(new Event('click',{bubbles:true,cancelable:true}));
   assert(document.querySelector('.edi-heading-sticky [data-action="new-student"]'));
   assert(document.querySelector('.edi-heading-sticky [data-action="new-teacher"]'));
   for(const [id,label] of [['new-student','Cadastrar aluno'],['new-teacher','Cadastrar professor']]){
     document.querySelector('[data-action="'+id+'"]').dispatchEvent(new Event('click',{bubbles:true,cancelable:true}));
     assert.equal(document.querySelector('.edi-heading h1').textContent,label);
     const form=document.querySelector('#academy-registration');
     for(const field of ['name','email','password','phone','postalCode','street','number','addressComplement','fatherName','fatherPhone','motherName','motherPhone','rg','cpf'])assert(form.querySelector('[name="'+field+'"]'),field);
     assert.equal(Boolean(form.querySelector('.academy-enrollment-selection')),id==='new-student');
     if(id==='new-student'){
       const input=(name,value)=>{const field=form.querySelector('[name="'+name+'"]');field.value=value;field.dispatchEvent(new Event('input',{bubbles:true}));return field};
       const cpf=input('cpf','12345678901');
       assert.equal(cpf.value,'123.456.789-01');
       assert.equal(cpf.getAttribute('aria-invalid'),'true');
       assert.match(document.querySelector('#toast').textContent,/CPF inválido/);
       input('cpf','12345678909');
       assert.equal(cpf.value,'123.456.789-09');
       assert(!cpf.hasAttribute('aria-invalid'));
       assert.equal(input('rg','12345678901234').value,'123.456.789-01');
       input('number','15');input('postalCode','01001000');
       await new Promise(resolve=>setTimeout(resolve,0));
       assert.equal(form.querySelector('[name="street"]').value,'Praça de Teste, Centro, Cidade Exemplo – SP');
       assert.equal(form.querySelector('[name="number"]').value,'15');
       input('postalCode','01002000');input('street','Endereço manual');
       await new Promise(resolve=>setTimeout(resolve,0));
       assert.equal(form.querySelector('[name="street"]').value,'Endereço manual');
       allowExit=false;
       document.querySelector('[data-view="enrollments"]').dispatchEvent(new Event('click',{bubbles:true,cancelable:true}));
       assert.equal(document.querySelector('#academy-registration'),form);
       assert.match(confirmations.at(-1),/dados não salvos/);
       assert.equal(window.MyIDAcademy.guardRegistrationHash('#/outro'),true);
       allowExit=true;
     }
     document.querySelector('[data-view="enrollments"]').dispatchEvent(new Event('click',{bubbles:true,cancelable:true}));
   }
   const profile=document.querySelector('a[data-context-view="teacher-profile"]');
   assert.match(profile.getAttribute('href'),/teacher-profile\/new-teacher/);
   profile.dispatchEvent(new Event('click',{bubbles:true,cancelable:true}));
   assert.match(document.querySelector('.academy-person-hero').textContent,/Professora Nova/);
   assert.match(document.querySelector('#academy-view').textContent,/Nenhuma turma atribuída/);
   document.querySelector('[data-view="planning"]').dispatchEvent(new Event('click',{bubbles:true,cancelable:true}));
   document.querySelector('a[data-context-view="planning-edit"]').dispatchEvent(new Event('click',{bubbles:true,cancelable:true}));
   const form=document.querySelector('#planning-form'),readCount=reads;
   const saveButton=form.querySelector('[data-action="save-plan"]');
   assert.equal(form.querySelectorAll('[data-action="save-plan"]').length,1);
   form.querySelector('[name="name"]').value='Primeiro semestre';
   form.reportValidity=()=>true;
   allowExit=false;
   document.querySelector('[data-view="overview"]').click();
   assert.match(confirmations.at(-1),/planejamento/);assert.equal(document.querySelector('#planning-form'),form);
   allowExit=true;
   form.querySelector('[name="startDate"]').value='2027-04-01';
   form.querySelector('[name="endDate"]').value='2027-06-30';
   form.querySelector('[data-tab="holidays"]').dispatchEvent(new Event('click',{bubbles:true,cancelable:true}));
   assert(!form.querySelector('#planning-holidays').hidden);
   form.querySelector('[name="holidayYear"]').value='2027';
   form.querySelector('[data-action="load-holidays"]').dispatchEvent(new Event('click',{bubbles:true,cancelable:true}));
   await new Promise(resolve=>setTimeout(resolve,25));
   form.querySelector('[data-tab="1-3"]').dispatchEvent(new Event('click',{bubbles:true,cancelable:true}));
   assert.equal(form.querySelector('#planning-output h2').textContent,'Segunda e quarta');
   assert(form.querySelector('#planning-holidays').hidden);
   const selectDate=date=>form.querySelector('[data-action="plan-date"][data-date="'+date+'"]').dispatchEvent(new Event('click',{bubbles:true,cancelable:true}));
   assert.equal(form.querySelectorAll('[data-action="plan-date"]').length,0);
   form.querySelector('[data-action="toggle-calendar-edit"]').dispatchEvent(new Event('click',{bubbles:true,cancelable:true}));
   selectDate('2027-04-05');
   selectDate('2027-04-06');
   form.querySelector('[data-tab="2-4"]').dispatchEvent(new Event('click',{bubbles:true,cancelable:true}));
   assert.equal(form.querySelector('#planning-output h2').textContent,'Terça e quinta');
   assert.equal(form.querySelector('[data-action="save-plan"]'),saveButton);
   form.querySelector('[data-action="toggle-calendar-edit"]').dispatchEvent(new Event('click',{bubbles:true,cancelable:true}));
   selectDate('2027-04-01');
   selectDate('2027-04-02');
   form.querySelector('[data-action="save-plan"]').dispatchEvent(new Event('click',{bubbles:true,cancelable:true}));
   await new Promise(resolve=>setTimeout(resolve,25));
   assert(termsWrite.excludedDates.includes('2027-04-21'));
   assert.equal(form.querySelector('[name="id"]').value,'term-test');
   assert.deepEqual(termsWrite.courseTemplateIds,[]);
   assert.equal(termsWrite.calendarMoves['1-3']['2027-04-05'],'2027-04-06');
   assert.equal(termsWrite.calendarMoves['2-4']['2027-04-01'],'2027-04-02');
   assert.equal(form,document.querySelector('#planning-form'));
   assert.equal(navigations,0);
   assert.equal(reads,readCount);
   assert.equal(form.querySelector('#planning-note').dataset.tone,'success');
 }
 console.log(role+': mounts inside existing MyID portal, shared sidebar/header/components, role-specific menus and actions');
}
(async()=>{await test('teacher');await test('admin');const saved=new Map();await test('teacher','grades?turma=advanced&aluno=s2',saved);await test('teacher','grades',saved);await test('teacher','attendance?turma=advanced&aula=l2',saved);await test('teacher','attendance',saved);await test('teacher','tasks',saved);await test('admin','tasks');await test('admin','library');await test('admin','student-profile/s2');await test('teacher','student-profile/s2');await test('admin','student-record/s2');await test('teacher','student-record/s2');console.log('Workspace: F5 preserves class, student and lesson, and a task opens its own class.')})().catch(e=>{console.error(e);process.exitCode=1});
