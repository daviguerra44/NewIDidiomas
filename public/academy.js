(()=>{'use strict';
const UI=window.MyIDUI;
const q=(s,r=document)=>r.querySelector(s),qa=(s,r=document)=>[...r.querySelectorAll(s)],esc=v=>String(v??'').replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
const fmtDate=(v,opts={day:'2-digit',month:'short',year:'numeric'})=>v?new Date(v).toLocaleDateString('pt-BR',opts):'—';
const fmtTime=v=>v?new Date(v).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):'';
const tone=UI.scoreTone;
const normalize=g=>g.max_score?g.score/g.max_score*10:0;
let data=null,view=window.__MYID_STAFF_VIEW__||'overview',courseId=view==='course'?window.__MYID_STAFF_RECORD__||'':'',courseTemplateId=view==='course-template'?window.__MYID_STAFF_RECORD__||'':'',studentId=['student-profile','enrollment-student','student-record'].includes(view)?window.__MYID_STAFF_RECORD__||'':'',busy=false,attendanceLesson='',reportStudentIndex=0,evaluationStudentIndex=0,attendanceDraft=new Map(),attendanceDirty=false;
const login=q('#academy-login'),app=q('#academy-app'),screen=q('#academy-view'),dialog=q('#academy-dialog'),dialogBody=q('#academy-dialog-body');
const checkMark='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" aria-hidden="true"><path d="m5 12 4 4L19 6" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const toast=UI.toast;
function taskFeedback(kind,cid,completed,fallback,lessonId=''){
  if(!completed){toast(fallback,kind==='report_card'?'complete':'success');return}
  const title=(data.tasks||[]).find(task=>task.kind===kind&&task.course_id===cid&&(kind!=='report_card'||Number(task.report_period||1)===reportPeriod)&&(!lessonId||task.id==='attendance-'+lessonId))?.title;
  const names={attendance:'Chamada',report_card:'Report Card da turma',evaluation:'Evaluation da turma'};
  toast('Você concluiu a pendência: '+(title||names[kind])+'.','complete');
}
async function api(path,options={}){const response=await fetch('/api/myid/academy/'+path,{credentials:'same-origin',...options,headers:{...(options.body instanceof FormData?{}:{'Content-Type':'application/json'}),...(options.headers||{})}});let payload={};try{payload=await response.json()}catch{}if(!response.ok)throw Object.assign(new Error(payload.error||'Não foi possível concluir a operação.'),{status:response.status});return payload}
function setTheme(mode){if(window.IDTheme)window.IDTheme.set(mode);else document.documentElement.dataset.theme=mode;try{localStorage.setItem('myid-theme',mode)}catch{toast('O navegador não permitiu salvar esta preferência.','error')}}
function staffIcon(name){const paths={overview:'M3 10l9-7 9 7v10H3z M9 20v-7h6v7',courses:'M4 5h16v14H4z M4 10h16 M9 10v9',programs:'M3 4h7l2 2 2-2h7v16h-7l-2 2-2-2H3z M12 6v16',library:'M3 6h7l2 3h9v11H3z',attendance:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M12 7v5l3 2',grades:'M4 20V11 M10 20V4 M16 20v-7 M22 20H2',evaluation:'M6 2h8l5 5v15H6z M14 2v6h5 M9 13h7 M9 17h7',tasks:'M4 4h16v16H4z M8 12l3 3 5-6',assignments:'M5 12l4 4L20 5',analytics:'M3 17l5-5 4 3 7-9 M15 6h4v4',enrollments:'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M2 21v-2a7 7 0 0 1 14 0v2 M17 4a3 3 0 0 1 0 6 M18 14a5 5 0 0 1 4 5v2'};return '<svg class="edi-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+(paths[name]||paths.overview)+'"/></svg>';}

function staffProfile(){
  const role={admin:'Administrador',teacher:'Professor',student:'Aluno'}[data.user.role];
  return heading('','Meu perfil')+`<div class="edi-account-pane">${panel('Foto do perfil',UI.avatarForm(data.user.avatar_url,initials(data.user.name)),'full')}
    ${panel('Dados da conta',`<form class="academy-form" id="profile-form"><div class="academy-form-grid"><label>Nome completo<input name="name" type="text" autocomplete="name" value="${esc(data.user.name)}" required></label><label>E-mail<input name="email" type="email" autocomplete="email" value="${esc(data.user.email)}" required></label></div><details class="edi-account-security"><summary>Segurança da conta</summary><label>Senha atual<input name="currentPassword" type="password" autocomplete="current-password"></label><label>Nova senha<input name="password" type="password" minlength="10" autocomplete="new-password"></label><small>Confirme a senha atual para mudar o e-mail ou a senha.</small></details><button class="academy-primary edi-btn primary" type="submit">Salvar perfil</button></form>`,'wide')}
    ${panel('Acesso',`<div class="academy-row"><span>Tipo de conta</span><strong>${role}</strong></div>`,'narrow')}</div>`;
}
let editingSidebar=false;
function staffSettings(){let theme='system';try{theme=localStorage.getItem('myid-theme')||theme}catch{}return heading('','Configurações')+`<div class="edi-account-pane">${panel('Aparência',`<label class="edi-check-label">Tema<select id="staff-theme-select"><option value="light" ${theme==='light'?'selected':''}>Claro</option><option value="dark" ${theme==='dark'?'selected':''}>Escuro</option><option value="system" ${!['light','dark'].includes(theme)?'selected':''}>Usar preferência do sistema</option></select></label>${UI.motionControl()}`,'wide')}${panel('Barra lateral',btn('edit-sidebar-order',editingSidebar?'Concluir edição':'Editar ordem do menu'),'narrow')}${panel('Privacidade',`<a class="edi-btn" href="/#/privacidade">Privacidade e cookies</a>`,'full')}</div>`;}
document.addEventListener('change',e=>{if(e.target.id==='staff-theme-select')setTheme(e.target.value);});
const staffNav=[['overview','Visão geral'],['tasks','Pendências'],['enrollments','Usuários','admin'],['programs','Cursos','admin'],
  ['courses','Turmas'],['planning','Planejamento','admin'],['library','Materiais'],['attendance','Presença'],
  ['grades','Report Card'],['evaluation','Evaluation'],['analytics','Análise das turmas']];
const adminRoutes=new Set([...staffNav.filter(([, ,role])=>role==='admin').map(([id])=>id),'enrollment-student','course-template',
  'planning-edit','student-record','teacher-record','new-student','new-teacher']);
const roleCanOpen=(role,route)=>role==='admin'||!adminRoutes.has(route);
function enrollmentCourseChips(studentId){const active=(data.enrollments||[]).filter(item=>item.student_id===studentId&&item.status==='active');return active.length?`<div class="academy-enrollment-chips">${active.map(item=>`<span>${esc(item.course_title||data.courses.find(c=>c.id===item.course_id)?.title||'Turma')}</span>`).join('')}</div>`:'<small>Sem turma ativa</small>'}
function enrollmentsPage(){const students=(data.users||[]).filter(user=>user.role==='student'&&Number(user.active)!==0),teachers=(data.users||[]).filter(user=>user.role==='teacher');return heading('','Usuários','',addAction('new-student','Novo aluno')+addAction('new-teacher','Novo professor',false),true)+`<div class="academy-users-layout">${panel('Alunos',students.length?`<div class="academy-enrollment-list">${students.map(student=>`<article class="academy-enrollment-row"><button class="academy-student-link" data-action="open-student" data-student="${student.id}"><strong>${esc(student.name)}</strong><small>${esc(student.email)}</small></button>${enrollmentCourseChips(student.id)}<button class="edi-btn" data-action="manage-enrollment" data-student="${student.id}">Gerenciar matrícula</button></article>`).join('')}</div>`:empty('Nenhum aluno cadastrado.'),'academy-user-students')}${panel('Professores',teachers.length?rows(teachers,teacher=>`<div class="academy-row"><div>${staffLink('teacher-profile',teacher.name,{record:teacher.id})}<small>${esc(teacher.email)}</small></div>${staffLink('teacher-record','Editar ficha',{record:teacher.id,editar:'1'},'edi-btn')}</div>`):empty('Nenhum professor cadastrado.'),'academy-user-teachers')}</div>`;}
function programsPage(){
  const templates=data.courseTemplates||[];
  const cards=templates.map(item=>{
    const total=data.courses.filter(c=>c.course_template_id===item.id).length;
    return workspaceTile(item.title,[item.language,total+' '+(total===1?'turma':'turmas')],staffLink('course-template','Ver plano',{record:item.id},'edi-btn'),'academy-program-tile');
  });
  return heading('','Cursos','',addAction('new-program','Novo curso'),true)+(cards.length?`<div class="academy-course-grid academy-program-grid">${cards.join('')}</div>`:empty('Nenhum curso cadastrado.'));
}
function courseTemplatePage(){const template=(data.courseTemplates||[]).find(x=>x.id===courseTemplateId),items=(data.lessonTemplates||[]).filter(x=>x.course_template_id===courseTemplateId),materials=(data.templateMaterials||[]).filter(m=>m.course_template_id===courseTemplateId);if(!template)return programsPage();return heading('CURSO',template.title,`${template.lesson_count} encontros-modelo · o conteúdo é compartilhado com as turmas.`,btn('go-view','Cursos','data-id="programs"')+btn('edit-template','Editar plano',`data-id="${template.id}"`)+btn('new-template-material','Adicionar material',`data-id="${template.id}"`,'academy-btn primary'))+`<div class="academy-grid">${panel('Plano de aulas',`<div class="academy-curriculum">${items.map(item=>`<div class="academy-curriculum-row"><span>${String(item.sequence).padStart(2,'0')}</span><div><strong>${esc(item.title)}</strong><small>${esc(item.summary)}</small></div><span class="academy-badge">${item.kind==='class'?'Aula':({oral_exam:'Prova oral',written_exam:'Prova escrita',star_event:'Star Event'}[item.kind]||esc(item.kind))}</span></div>`).join('')}</div>`,'wide')}${panel('Informações',`<div class="academy-list"><div class="academy-row"><span>Turmas vinculadas</span><strong>${data.courses.filter(c=>c.course_template_id===template.id).length}</strong></div><div class="academy-row"><span>Duração por encontro</span><strong>75 min</strong></div><div class="academy-row"><span>Materiais-base</span><strong>${materials.length}</strong></div></div><p class="academy-helper">Ao editar uma aula, as ocorrências futuras das turmas são atualizadas. Notas e presenças já lançadas são preservadas.</p>`,'narrow')}${panel('Materiais-base',materials.length?rows(materials,m=>`<div class="academy-row"><div><strong>${esc(m.title)}</strong><small>${esc(m.kind)} · ${esc(m.description||'Material do curso')}</small></div><a class="edi-btn" href="/api/myid/academy/template-file/${encodeURIComponent(m.id)}" target="_blank" rel="noopener">Abrir material</a></div>`):empty('Nenhum material-base publicado.'),'full')}</div>${panel('Área de perigo',`<div class="academy-danger-actions"><div><strong>Excluir curso</strong><p>Remove o curso do catálogo. O histórico das turmas é preservado.</p></div>${btn('archive-template','Excluir curso',`data-id="${esc(template.id)}"`,'edi-btn danger')}</div>`,'academy-danger-zone')}`;}
async function archiveTemplate(id){
  const template=data.courseTemplates.find(item=>item.id===id);
  if(!template||!confirm('Excluir o curso '+template.title+' do catálogo?'))return;
  const challenge=await api('template-archive-challenge',{method:'POST',body:JSON.stringify({courseTemplateId:id})});
  openForm('Excluir curso',`<label class="academy-confirm-check"><input type="checkbox" name="acknowledged" required> Confirmo a remoção do curso do catálogo</label><label>Digite <strong>${esc(challenge.word)}</strong><input name="word" required autocomplete="off" spellcheck="false"></label><button class="edi-btn danger">Excluir curso</button>`,fields=>api('template-archive',{method:'POST',body:JSON.stringify({courseTemplateId:id,...challenge,word:fields.get('word').trim().toUpperCase(),acknowledged:fields.has('acknowledged')})}),()=>navigateStaff('programs'));
}
function editCourseTemplate(id=courseTemplateId){const template=data.courseTemplates.find(x=>x.id===id),items=data.lessonTemplates.filter(x=>x.course_template_id===id);if(!template)return;const kinds=[['class','Aula'],['oral_exam','Prova oral'],['written_exam','Prova escrita'],['star_event','Star Event']];openForm('Editar '+esc(template.title),`<label>Descrição do curso<textarea name="description">${esc(template.description)}</textarea></label><div class="academy-template-editor">${items.map(item=>`<fieldset><legend>${String(item.sequence).padStart(2,'0')}</legend><label>Título<input name="title-${item.id}" value="${esc(item.title)}" required></label><label>Tipo<select name="kind-${item.id}">${kinds.map(([value,label])=>`<option value="${value}" ${item.kind===value?'selected':''}>${label}</option>`).join('')}</select></label><label>Objetivo<textarea name="summary-${item.id}">${esc(item.summary)}</textarea></label></fieldset>`).join('')}</div><button class="academy-primary edi-btn primary">Salvar e atualizar turmas</button>`,f=>api('course-templates',{method:'POST',body:JSON.stringify({courseTemplateId:id,description:f.get('description'),lessons:items.map(item=>({id:item.id,title:f.get('title-'+item.id),kind:f.get('kind-'+item.id),summary:f.get('summary-'+item.id)}))})}));}
function openTemplateMaterial(id=courseTemplateId){const template=data.courseTemplates.find(x=>x.id===id),lessons=data.lessonTemplates.filter(x=>x.course_template_id===id);if(!template)return;openForm('Material-base · '+esc(template.title),`<input type="hidden" name="courseTemplateId" value="${template.id}"><label>Aula do curso<select name="lessonTemplateId"><option value="">Material geral</option>${lessons.map(l=>`<option value="${l.id}">${String(l.sequence).padStart(2,'0')} · ${esc(l.title)}</option>`).join('')}</select></label><div class="academy-form-grid"><label>Formato<select name="kind"><option value="pdf">PDF</option><option value="video">Vídeo</option><option value="link">Link</option></select></label><label>Título<input name="title" required></label></div><label>Descrição<textarea name="description"></textarea></label><label>Arquivo PDF ou vídeo<input name="file" type="file" accept="application/pdf,video/*"></label><label>Ou link HTTPS<input name="externalUrl" type="url" placeholder="https://..."></label><button class="academy-primary edi-btn primary">Publicar para o curso</button>`,f=>api('template-materials',{method:'POST',body:f}));}
function availablePlans(templateId){
  return (data.terms||[]).filter(term=>term.active&&(termCourseIds(term).includes(templateId)||term.course_template_ids===null))
    .sort((a,b)=>Number(b.course_template_ids!==null)-Number(a.course_template_ids!==null)||a.start_date.localeCompare(b.start_date));
}
function planOption(term){return `<option value="${esc(term.id)}">${esc(term.name)} · ${formatPlanDate(term.start_date)} a ${formatPlanDate(term.end_date)}</option>`;}
function groupsForPlan(term){
  if(!term)return [];
  try{return JSON.parse(term.calendar_groups||'null')??defaultPlanGroups}catch{return []}
}
function classCalendarFields(){
  return `<label>Planejamento<select name="planningId" data-class-plan required></select></label>
    <label>Calendário<select name="calendarGroup" data-class-group required></select></label>
    <label>Início<input name="startDate" type="date" required></label><p class="academy-helper" data-class-calendar-note></p>`;
}
function bindClassCalendar(plansForCourse,{preferred='',classroom=null}={}){
  const form=q('#academy-form'),courseSelect=q('[name="courseTemplateId"]',form),plan=q('[data-class-plan]',form),group=q('[data-class-group]',form);
  const date=q('[name="startDate"]',form),submit=q('[type="submit"]',form),note=q('[data-class-calendar-note]',form);
  let plans=[],lastPlan;
  const updateNote=()=>{
    const term=plans.find(item=>item.id===plan.value),selected=groupsForPlan(term).find(item=>calendarGroupKey(item.days)===group.value);
    if(!term){note.textContent=classroom?'Sem planejamento vinculado.':'Vincule este curso a um planejamento com calendário.';return}
    if(classroom){note.textContent='A mudança de calendário afeta as aulas futuras.';return}
    if(!selected||!date.value){note.textContent='';return}
    let excluded=[];try{excluded=JSON.parse(term.excluded_dates||'[]')}catch{}
    const count=plannedDates(date.value,term.end_date,selected.days,excluded).length;
    note.textContent=count===35?'35 encontros disponíveis neste período.':`${count} de 35 encontros disponíveis. Escolha um início mais cedo ou outro calendário.`;
  };
  const updateCalendar=()=>{
    const term=plans.find(item=>item.id===plan.value),groups=groupsForPlan(term),oldGroup=group.value||calendarGroupKey(classroom?JSON.parse(classroom.weekdays||'[]'):[]);
    group.innerHTML=groups.map(item=>`<option value="${calendarGroupKey(item.days)}">${esc(item.title)}</option>`).join('')||'<option value="">Nenhum calendário disponível</option>';
    group.value=groups.some(item=>calendarGroupKey(item.days)===oldGroup)?oldGroup:groups[0]?calendarGroupKey(groups[0].days):'';
    date.min=term?.start_date||'';date.max=term?.end_date||'';
    if(term?.id!==lastPlan||!date.value){
      const existingDate=classroom?.start_date;
      date.value=term?(existingDate>=term.start_date&&existingDate<=term.end_date?existingDate:term.start_date):classroom?.start_date||'';
    }
    lastPlan=term?.id;
    submit.disabled=(!term&&!classroom)||Boolean(term&&!groups.length);
    if(classroom){plan.required=false;group.required=Boolean(term);date.required=Boolean(term)}
    updateNote();
  };
  const refreshPlans=()=>{
    plans=plansForCourse(courseSelect?.value);
    const today=schoolDay(new Date()),current=plans.find(item=>item.id===preferred)||(!classroom&&(plans.find(item=>item.end_date>=today)||plans[0]));
    plan.innerHTML=(classroom?'<option value="">Manter calendário atual</option>':'<option value="">Selecione o planejamento</option>')+plans.map(planOption).join('');
    if(current)plan.value=current.id;
    updateCalendar();
  };
  courseSelect?.addEventListener('change',refreshPlans);plan.addEventListener('change',updateCalendar);group.addEventListener('change',updateNote);date.addEventListener('change',updateNote);refreshPlans();
}
function openNewCourse(preferredPlan=''){
  const requested=(data.terms||[]).find(term=>term.id===preferredPlan);
  const templates=(data.courseTemplates||[]).filter(item=>availablePlans(item.id).some(term=>groupsForPlan(term).length)&&(!requested||availablePlans(item.id).includes(requested)));
  const teachers=(data.users||[]).filter(item=>item.role==='teacher'&&Number(item.active)!==0);
  if(!templates.length){openForm('Prepare o calendário','<p>Vincule um curso a um planejamento com calendário antes de criar a turma.</p>'+staffLink('planning','Abrir Planejamento',{},'edi-btn primary'),()=>{},undefined,{refresh:false});return}
  if(!teachers.length){openForm('Cadastre um professor','<p>Uma turma precisa de um professor responsável.</p>'+staffLink('new-teacher','Cadastrar professor',{},'edi-btn primary'),()=>{},undefined,{refresh:false});return}
  openForm('Nova turma',`<label>Curso<select name="courseTemplateId">${templates.map(t=>`<option value="${esc(t.id)}">${esc(t.title)}</option>`).join('')}</select></label>
    ${classCalendarFields()}<label>Professor responsável<select name="teacherId">${teachers.map(t=>`<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</select></label>
    <label>Horário<input name="startTime" type="time" value="15:20" required></label>
    <button type="submit" class="edi-btn primary">Criar turma</button>`,fields=>api('courses',{method:'POST',body:JSON.stringify(Object.fromEntries(fields))}),
    result=>{courseId=result.id;view='course';globalThis.history?.replaceState(null,'',staffPath(view,{record:courseId}));});
  bindClassCalendar(templateId=>availablePlans(templateId),{preferred:preferredPlan});
}
function enrollmentChoices(selected=[],compact=false){
  const chosen=new Set(selected),classes=data.courses.filter(item=>item.status==='active');
  if(!classes.length)return empty('Nenhuma turma ativa.');
  const levels=[...new Set(classes.map(item=>item.level||'').filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR',{numeric:true}));
  return `<fieldset class="academy-enrollment-picker${compact?' academy-enrollment-compact':''}"><legend>Selecionar turmas</legend>
    <div class="academy-enrollment-filters">${UI.searchField({label:'Buscar turma',placeholder:'Turma, professor ou horário',labelVisible:true,attrs:{'data-enrollment-search':true}})}
    <label>Nível<select data-enrollment-level><option value="">Todos os níveis</option>${levels.map(level=>`<option>${esc(level)}</option>`).join('')}</select></label></div>
    <div class="academy-enrollment-count" data-enrollment-count aria-live="polite"></div>
    <div class="academy-enrollment-options">${classes.map(item=>`<label data-enrollment-option data-level="${esc(item.level||'')}" data-search="${esc([item.title,item.teacher_name,item.start_time,item.level,weekdays(item.weekdays)].join(' '))}">
      <input type="checkbox" name="courseIds" value="${esc(item.id)}" ${chosen.has(item.id)?'checked':''}><span><strong>${esc(item.title)}</strong><small>${esc(item.teacher_name||'Sem professor')} ${item.start_time?'· '+esc(item.start_time):''}</small></span></label>`).join('')}</div>
    <p class="academy-helper" data-enrollment-empty hidden>Nenhuma turma corresponde à busca.</p></fieldset>`;
}
function bindEnrollmentPicker(form) {
  const picker=q('.academy-enrollment-picker',form);
  if(!picker)return;
  const search=q('[data-enrollment-search]',picker),level=q('[data-enrollment-level]',picker),items=qa('[data-enrollment-option]',picker);
  const refresh=()=>{
    const terms=UI.normalizeSearch(search.value).split(/\s+/).filter(Boolean);
    let visible=0,selected=0;
    for(const item of items){
      if(q('input',item).checked)selected++;
      item.hidden=Boolean(level.value&&item.dataset.level!==level.value)||!terms.every(term=>UI.normalizeSearch(item.dataset.search).includes(term));
      if(!item.hidden)visible++;
    }
    q('[data-enrollment-count]',picker).textContent=selected===1?'1 turma selecionada':selected+' turmas selecionadas';
    q('[data-enrollment-empty]',picker).hidden=visible>0;
  };
  UI.bindSearch(search,refresh);picker.addEventListener('change',refresh);refresh();
}
let registrationClass='';
function openStudentCreate(selected=[]){navigateStaff('new-student',false,{turma:selected[0]||''})}
function openTeacherCreate(){navigateStaff('new-teacher')}
function recordSections(role){
  const student=role==='student';
  return [
    ['contact','Contato',[['phone',student?'Telefone do aluno':'Telefone do professor','type="tel" autocomplete="tel" maxlength="32"']]],
    ['address','Endereço',[
      ['postalCode','CEP','type="text" inputmode="numeric" autocomplete="postal-code" maxlength="9" pattern="[0-9]{5}-?[0-9]{3}" placeholder="_____-___" data-cep aria-describedby="academy-cep-feedback"'],
      ['street','Endereço','type="text" autocomplete="address-line1" maxlength="140"'],
      ['number','Número','type="text" maxlength="20"'],
      ['addressComplement','Complemento','type="text" autocomplete="address-line2" maxlength="150"'],
    ]],
    ['family',student?'Responsáveis':'Filiação',[
      ['fatherName','Nome completo do pai','type="text" autocomplete="section-father name" maxlength="160"'],
      ['fatherPhone','Telefone do pai','type="tel" autocomplete="section-father tel" maxlength="32"'],
      ['motherName','Nome completo da mãe','type="text" autocomplete="section-mother name" maxlength="160"'],
      ['motherPhone','Telefone da mãe','type="tel" autocomplete="section-mother tel" maxlength="32"'],
    ]],
    ['documents','Documentos',[
      ['rg','RG','type="text" maxlength="14" placeholder="___.___.___-__" data-rg'],
      ['cpf','CPF','type="text" inputmode="numeric" maxlength="14" placeholder="___.___.___-__" data-cpf aria-describedby="academy-cpf-feedback"'],
    ]],
  ];
}
function personRecordFields(role,details={}){
  return recordSections(role).map(([group,label,fields])=>`<fieldset class="academy-record-group" data-record-group="${group}"><legend>${label}</legend><div class="academy-form-grid">${fields.map(([key,title,attrs])=>{
    const raw=details[key]||'',value=key==='cpf'?formatDocument(String(raw).replace(/\D/g,'')):raw;
    const feedback=key==='cpf'?'cpf':key==='postalCode'?'cep':'';
    return `<label data-field="${key}">${title}<input name="${key}" ${attrs} value="${esc(value)}">${feedback?`<small id="academy-${feedback}-feedback" class="academy-field-feedback" aria-live="polite"></small>`:''}</label>`;
  }).join('')}</div></fieldset>`).join('');
}
function formatDocument(raw){
  return [raw.slice(0,3),raw.slice(3,6),raw.slice(6,9),raw.slice(9,11)].reduce((text,part,index)=>part?text+(index===0?'':index===3?'-':'.')+part:text,'');
}
function validCpf(cpf){
  if(!/^\d{11}$/.test(cpf)||/^(\d)\1{10}$/.test(cpf))return false;
  const digit=size=>[...cpf.slice(0,size)].reduce((sum,value,index)=>sum+Number(value)*(10-size+index),0)%11%10;
  return digit(9)===Number(cpf[9])&&digit(10)===Number(cpf[10]);
}
function bindDocumentMask(input,normalize,update){
  if(!input)return;
  const format=()=>{
    const position=input.selectionStart,fromEnd=position===input.value.length;
    const before=normalize(input.value.slice(0,position??input.value.length)).length;
    const raw=normalize(input.value).slice(0,11);
    input.value=formatDocument(raw);
    if(!fromEnd&&input.setSelectionRange){const next=formatDocument(raw.slice(0,before)).length;input.setSelectionRange(next,next)}
    update?.(raw);
  };
  input.addEventListener('input',format);
  input.addEventListener('paste',event=>{
    const text=event.clipboardData?.getData('text');
    if(!text)return;
    event.preventDefault();
    const start=input.selectionStart??0,end=input.selectionEnd??input.value.length;
    input.value=input.value.slice(0,start)+normalize(text)+input.value.slice(end);
    format();
  });
}
function bindCep(form){
  const postal=q('[data-cep]',form),address=q('[name="street"]',form),feedback=q('#academy-cep-feedback',form);
  if(!postal||!address||!feedback)return;
  let requested='',sequence=0;
  const notice=(message,tone='neutral')=>{feedback.dataset.tone=tone;feedback.textContent=message};
  async function lookup(){
    const cep=postal.value.replace(/\D/g,'').slice(0,8);
    postal.value=cep.length>5?cep.slice(0,5)+'-'+cep.slice(5):cep;
    if(cep.length!==8){requested='';sequence++;notice('');return;}
    if(cep===requested)return;
    const token=++sequence,original=address.value;
    requested=cep;notice('Buscando endereço…');
    try{
      const result=await api('cep/'+cep);
      if(token!==sequence||!form.isConnected)return;
      if(address.value!==original){notice('CEP localizado. O endereço digitado foi mantido.');return;}
      const city=[result.city,result.state].filter(Boolean).join(' – ');
      if(!result.street){notice(city?'CEP de '+city+'. Preencha o endereço.':'Preencha o endereço manualmente.');return;}
      const parts=[result.street,result.neighborhood,city].filter(Boolean);
      address.value=parts.reduce((value,part)=>value?(value.length+part.length+2<=140?value+', '+part:value):part,'');
      notice('Endereço preenchido pelo CEP.');
    }catch(error){if(token===sequence&&form.isConnected)notice(error.message,'error')}
  }
  postal.addEventListener('input',()=>void lookup());
  postal.addEventListener('blur',()=>void lookup());
}
function bindRecordFields(form){
  const cpf=q('[data-cpf]',form),feedback=q('#academy-cpf-feedback',form);
  let notified='';
  function checkCpf(raw,complete=false){
    const message=!raw?'':raw.length<11?'CPF incompleto. Informe os 11 números.':validCpf(raw)?'':'CPF inválido. Confira os números digitados.';
    const show=Boolean(message&&(complete||raw.length===11));
    cpf.setCustomValidity?.(message);
    if(show)cpf.setAttribute('aria-invalid','true');else cpf.removeAttribute('aria-invalid');
    if(feedback){feedback.dataset.tone='error';feedback.textContent=show?message:''}
    if(show&&notified!==message+'|'+raw){notified=message+'|'+raw;toast(message,'error')}
    if(!show)notified='';
  }
  bindDocumentMask(cpf,value=>value.replace(/\D/g,''),raw=>checkCpf(raw));
  cpf?.addEventListener('blur',()=>checkCpf(cpf.value.replace(/\D/g,''),true));
  cpf?.addEventListener('invalid',()=>checkCpf(cpf.value.replace(/\D/g,''),true));
  bindDocumentMask(q('[data-rg]',form),value=>value.toUpperCase().replace(/[^A-Z0-9]/g,''));
  bindCep(form);
}
function personRecordView(role,person,details){
  const dt=(key,label,value)=>`<div data-field="${key}"><dt>${label}</dt><dd>${value?esc(value):'<span class="academy-record-empty">—</span>'}</dd></div>`;
  const groups=recordSections(role).map(([group,label,fields])=>`<section data-record-group="${group}"><h3>${label}</h3><dl class="academy-record-values">${fields.map(([key,title])=>{
    const raw=details[key]||'',value=key==='cpf'?String(raw).replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/,'$1.$2.$3-$4'):raw;
    return dt(key,title,value);
  }).join('')}</dl></section>`).join('');
  return `<section class="edi-panel academy-person-sheet"><div class="academy-record-read-header"><div><h2>${esc(person.name)}</h2><p>${role==='student'?'Aluno':'Professor'}</p></div><button type="button" class="edi-btn" data-record-edit>Editar ficha</button></div>
    <section data-record-group="identity"><h3>Identificação</h3><dl class="academy-record-values">${dt('name','Nome completo',person.name)}${dt('email','E-mail',person.email)}</dl></section>${groups}</section>`;
}
function registrationPage(role){
  const student=role==='student',title=student?'Cadastrar aluno':'Cadastrar professor';
  return heading('',title,'',staffLink('enrollments','Voltar a usuários',{},'edi-btn'))
    +`<form class="edi-panel academy-form academy-record-page academy-registration academy-person-sheet" id="academy-registration" data-registration-role="${role}" autocomplete="off">
      <fieldset class="academy-record-group academy-registration-wide" data-record-group="identity"><legend>Identificação e acesso</legend><div class="academy-form-grid">
        <label>Nome completo<input name="name" type="text" autocomplete="name" maxlength="160" required></label><label>E-mail<input name="email" type="email" autocomplete="email" maxlength="200" required></label>
        <label>Senha inicial<input name="password" type="password" minlength="10" maxlength="200" autocomplete="new-password" required><small>Mínimo de 10 caracteres</small></label>
      </div></fieldset>
      ${personRecordFields(role)}
      ${student?`<section class="academy-registration-wide academy-enrollment-selection">${enrollmentChoices(registrationClass?[registrationClass]:[])}</section>`:''}
      <div class="academy-record-save"><span class="edi-form-status" role="status" aria-live="polite"></span><button type="submit" class="edi-btn primary">${title}</button></div>
    </form>`;
}
let registrationDraft=null;
function registrationSnapshot(form){
  return JSON.stringify(qa('input[name]',form).map(input=>input.type==='checkbox'?Boolean(input.checked):input.value||''));
}
function hasRegistrationDraft(){
  return Boolean(registrationDraft?.form.isConnected&&registrationSnapshot(registrationDraft.form)!==registrationDraft.initial);
}
function allowRegistrationExit(){
  if(!hasRegistrationDraft())return true;
  if(!confirm('Você perderá os dados não salvos do cadastro. Tem certeza de que quer sair?'))return false;
  registrationDraft=null;return true;
}
function guardRegistrationHash(hash){
  if(!hasRegistrationDraft()&&!hasPlanningDraft())return false;
  const route=staffPath(view,{turma:view==='new-student'?registrationClass:'',record:view==='planning-edit'?planningId:''});
  if('/'+hash===route||(allowRegistrationExit()&&allowPlanningExit()))return false;
  globalThis.history?.replaceState(null,'',route);
  return true;
}
function bindRegistration(){
  const form=q('#academy-registration');
  if(!form||data.user.role!=='admin')return;
  bindEnrollmentPicker(form);bindRecordFields(form);
  registrationDraft={form,initial:registrationSnapshot(form)};
  const button=q('[type=submit]',form),status=q('[role=status]',form),role=form.dataset.registrationRole;
  form.onsubmit=async event=>{
    event.preventDefault();if(button.disabled)return;
    button.disabled=true;button.setAttribute('aria-busy','true');status.textContent='';delete status.dataset.tone;
    try{
      const fields=new FormData(form),{name,email,password,...record}=Object.fromEntries(fields);
      delete record.courseIds;
      const {id}=await api('users',{method:'POST',body:JSON.stringify({name,email,password,record,role,courseIds:fields.getAll('courseIds')})});
      if(registrationDraft?.form===form)registrationDraft=null;
      if(!form.isConnected)return;
      const fresh=await api('data').catch(()=>null);
      if(!form.isConnected)return;
      if(fresh?.user?.id===data.user.id)data=fresh;
      navigateStaff(role+'-record',false,{record:id});
      toast(role==='student'?'Aluno cadastrado.':'Professor cadastrado.','complete');
    }catch(error){
      if(form.isConnected){status.dataset.tone='error';status.textContent=error.message;if(error.message.includes('CPF'))toast(error.message,'error')}
    }finally{button.disabled=false;button.removeAttribute('aria-busy')}
  };
}
function studentEnrollmentPage(){
  const student=(data.users||[]).find(item=>item.id===studentId&&item.role==='student');
  const back=staffLink('enrollments','Usuários',{},'edi-btn');
  if(!student)return heading('','Matrículas','',back)+empty('Aluno não encontrado.');
  const selected=(data.enrollments||[]).filter(item=>item.student_id===studentId&&item.status==='active').map(item=>item.course_id);
  return heading('','Gerenciar matrícula','',back+staffLink('student-profile','Ver perfil',{record:student.id},'edi-btn'))
    +`<form id="student-enrollment-form" class="academy-enrollment-page">
      <section class="edi-panel academy-enrollment-identity"><h2>${esc(student.name)}</h2><p>${esc(student.email)}</p></section>
      <section class="edi-panel academy-enrollment-selection">${enrollmentChoices(selected)}
      <p class="academy-enrollment-hint">Retirar uma turma pausa o vínculo e preserva o histórico.</p></section>
      <div class="academy-enrollment-save"><p class="edi-form-status" role="status" aria-live="polite"></p><button class="edi-btn primary" type="submit">Salvar matrículas</button></div></form>`;
}
function bindStudentEnrollment(){
  const form=q('#student-enrollment-form');
  if(!form)return;
  bindEnrollmentPicker(form);
  form.onsubmit=async event=>{
    event.preventDefault();
    const submit=q('[type="submit"]',form),status=q('[role="status"]',form);
    if(submit.disabled)return;
    const selected=new FormData(form).getAll('courseIds');
    submit.disabled=true;status.textContent='Salvando…';
    try{
      await api('enrollment-manage',{method:'POST',body:JSON.stringify({studentId,courseIds:selected})});
      if(view==='enrollment-student')await load(true);
      toast('Matrículas salvas.');
    }catch(error){status.textContent=error.message;toast(error.message,'error')}
    finally{submit.disabled=false}
  };
}
function openEnrollmentManager(id){navigateStaff('enrollment-student',false,{record:id});}

function newProgram(title='',language='Inglês'){
  openForm('Adicionar curso',`<label>Nome do curso<input name="title" value="${esc(title)}" maxlength="100" required></label><label>Idioma<input name="language" value="${esc(language)}" maxlength="40" required></label><label>Descrição<textarea name="description" maxlength="2000"></textarea></label><p class="academy-helper">O plano vem com 35 encontros que você pode editar.</p><button class="edi-btn primary">Criar curso</button>`,f=>api('programs',{method:'POST',body:JSON.stringify(Object.fromEntries(f))}),result=>{courseTemplateId=result.id;view='course-template';globalThis.history?.replaceState(null,'',staffPath(view,{record:result.id}))});
}
function homeworkGrade(id){const a=data.assignments.find(x=>x.id===id)||data.assignments.find(x=>x.course_id===courseId);if(!a){toast('Nenhum dever publicado nesta turma.','error');return;}openForm('Corrigir · '+esc(a.title),`<label>Aluno<select name="studentId">${courseStudents(a.course_id).map(s=>`<option value="${s.student_id}">${esc(s.student_name)}</option>`).join('')}</select></label><label>Nota (máximo ${a.max_score})<input name="score" type="number" min="0" max="${a.max_score}" step=".1" required></label><label>Feedback<textarea name="feedback"></textarea></label><button class="academy-primary edi-btn primary">Publicar nota de homework</button>`,f=>api('homework-grades',{method:'POST',body:JSON.stringify({...Object.fromEntries(f),assignmentId:a.id})}));}
document.addEventListener('click',e=>{const roster=e.target.closest('[data-roster-link]');if(roster){e.preventDefault();q('#academy-roster')?.focus();q('#academy-roster')?.scrollIntoView({block:'nearest'});return}const b=e.target.closest('[data-action]');if(!b)return;if(data?.user.role==='admin'){if(b.dataset.action==='new-student'){const cid=b.dataset.course;if(dialog.open)dialog.close();openStudentCreate(cid?[cid]:[]);}if(b.dataset.action==='new-teacher')openTeacherCreate();if(b.dataset.action==='manage-enrollment')openEnrollmentManager(b.dataset.student);}if(b.dataset.action==='new-program')newProgram(b.dataset.title||'',b.dataset.language||'Inglês');if(b.dataset.action==='grade-homework')homeworkGrade(b.dataset.id);if(b.dataset.action==='go-attendance'){view='attendance';render();}});
function initials(name){return name.split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase()}
function closeAccountMenu(){const menu=q('#academy-account-menu');if(!menu)return;menu.hidden=true;qa('[data-action="account-menu"]').forEach(button=>button.setAttribute('aria-expanded','false'))}
function toggleAccountMenu(trigger){const menu=q('#academy-account-menu');if(!menu)return;const opening=menu.hidden;closeAccountMenu();if(opening){menu.hidden=false;qa('[data-action="account-menu"]').forEach(button=>button.setAttribute('aria-expanded','true'));menu.querySelector('[role="menuitem"]')?.focus();}else trigger?.focus()}
function renderShell(){
   const user=data.user,nav=q('#academy-nav'),items=navItems(),order=items.map(([id])=>id).join(',');
   UI.bindNotifications(q('.edi-topbar-right',app),user.id,{pending:pendingTasks().length,href:staffPath('tasks')});
   if(nav.dataset.order!==order){
     nav.innerHTML=items.map(([id,title])=>`<div class="edi-nav-item" data-sort-key="${id}"><a href="/#/my-id/workspace/${id}" data-view="${id}" title="${esc(title)}">${staffIcon(id)}<span>${title}</span></a>${UI.sortGrip(title)}</div>`).join('');
     nav.dataset.order=order;
   }
   app.dataset.sidebarEditing=String(editingSidebar);const done=q('[data-action="finish-sidebar-order"]');if(done)done.hidden=!editingSidebar;
   UI.bindSortable(nav,ids=>{if(!editingSidebar||!writePreference('myid-staff-nav',ids))return false;nav.dataset.order=ids.join(',');return true},{canDrag:()=>editingSidebar});
   const collapsed=readPreference('myid-staff-collapsed',false)===true;
   app.classList.toggle('sidebar-collapsed',collapsed);const sidebarToggle=q('[data-action="collapse-sidebar"]');sidebarToggle?.setAttribute('aria-expanded',String(!collapsed));sidebarToggle?.setAttribute('aria-label',collapsed?'Expandir menu lateral':'Recolher menu lateral');
   if(q('#academy-profile').textContent!==user.name){
     q('#academy-profile').innerHTML='<strong>'+esc(user.name)+'</strong>';
   }
   const avatar=q('#academy-side-avatar');
   const avatarMarkup=user.avatar_url?`<img src="${esc(user.avatar_url)}" alt="">`:esc(initials(user.name));
   if(avatar.innerHTML!==avatarMarkup)avatar.innerHTML=avatarMarkup;
   for(const link of qa('a[data-view]',nav)){
     const sections={'planning-edit':'planning','enrollment-student':'enrollments','student-record':'enrollments','teacher-record':'enrollments','new-student':'enrollments','new-teacher':'enrollments','course-template':'programs',course:'courses',lesson:'courses',curriculum:'courses','class-calendar':'courses','teacher-profile':user.role==='admin'?'enrollments':'courses'};
     const current=(sections[view]||view)===link.dataset.view;
     link.classList.toggle('is-active',current);
     if(current)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
   }
 }
const plusIcon='<svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true"><path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
function addAction(action,label,primary=true){return btn(action,plusIcon+' '+label,'',primary?'edi-btn primary':'edi-btn')}
function heading(kicker,title,subtitle='',actions='',sticky=true){return UI.heading({titleHtml:esc(title),descriptionHtml:esc(subtitle),actionsHtml:actions,sticky});}
function classHeading(label,classroom,actions=''){
  return heading('',classroom?`${label} da turma ${classroom.title}`:label,'',actions);
}
function btn(action,label,extra='',cls=''){return UI.button({labelHtml:label,className:cls,variant:cls.includes('primary')?'primary':cls.includes('danger')?'danger':'secondary',attrs:{'data-action':action}}).replace('>',' '+extra+'>');}
function stat(label,value,caption){return UI.stat({labelHtml:esc(label),valueHtml:esc(value),captionHtml:esc(caption)});}
function panel(title,body,cls='',action=''){return UI.panel({titleHtml:title,bodyHtml:body,className:'academy-panel '+cls,actionHtml:action});}
const course=id=>data.courses.find(x=>x.id===id)||data.courses[0];
const courseStudents=id=>data.enrollments.filter(x=>x.course_id===id&&x.status==='active');
const lessons=id=>data.lessons.filter(x=>x.course_id===id&&x.status!=='cancelled').sort((a,b)=>new Date(a.scheduled_at)-new Date(b.scheduled_at));
const grades=(cid,sid)=>data.grades.filter(x=>(!cid||x.course_id===cid)&&(!sid||x.student_id===sid));
const average=(list)=>{if(!list.length)return null;const weights=list.reduce((n,g)=>n+(g.weight||1),0);return list.reduce((n,g)=>n+normalize(g)*(g.weight||1),0)/weights};
function grade(value){return value===null?'<span class="academy-badge">Sem notas</span>':`<strong class="academy-grade tone-${tone(value)}">${value.toFixed(1)}</strong>`}
function empty(text){return UI.empty({messageHtml:esc(text)});}
function rows(items,render){return UI.list({items,render,emptyHtml:empty('Nada por aqui ainda.'),className:'academy-list'})}
function workspaceTile(title,details,action,variant=''){
  const planning=variant==='academy-planning-tile';
  return UI.courseCard({title,category:planning?'Planejamento':'Curso',color:planning?'green':'violet',className:variant,
    bodyHtml:`<div class="edi-catalog-details">${details.map(detail=>`<span>${esc(detail)}</span>`).join('')}</div><div class="edi-course-buttons">${action}</div>`});

}
function classCard(c,{studentId='',enrollment,gradeValue}={}){
  const actions=staffLink('course','Acessar turma',{record:c.id},'edi-btn primary')+(studentId?linkIcon('grades','Report Card',{turma:c.id,aluno:studentId},staffIcon('grades')):'');
  const staffCount=c.student_count??courseStudents(c.id).length;
  const status=({draft:'Rascunho',completed:'Concluída',archived:'Encerrada'})[c.status]||'';
  const details=enrollment?'Matrícula <strong>'+esc(enrollment)+'</strong>':staffCount+' '+(staffCount===1?'aluno':'alunos')+' · '+lessons(c.id).length+'/35 encontros';
  return UI.courseCard({title:c.title,category:c.language||'Inglês',color:c.color||'crimson',className:'edi-class-tile',bodyHtml:`
    <div class="edi-class-summary">
      <span>${esc(c.teacher_name||'A definir')}</span>
      <span>${esc([weekdays(c.weekdays),c.start_time].filter(Boolean).join(' · '))}</span>
      <small>${details}</small>${status?'<span class="edi-status">'+status+'</span>':''}${Number.isFinite(gradeValue)?grade(gradeValue):''}
    </div><div class="edi-course-buttons">${actions}</div>`});
}
function linkIcon(target,label,selection,icon){
  return `<a class="edi-icon-btn" data-context-view="${target}" href="${esc(staffPath(target,selection))}" aria-label="${esc(label)}" title="${esc(label)}">${icon}</a>`;
}
function courseCards(items=data.courses,context={}){
  return items.length?`<div class="academy-course-grid">${items.map(item=>classCard(item,context[item.id])).join('')}</div>`:empty('Nenhuma turma cadastrada.');
}
function taskTarget(kind){return {report_card:'grades',evaluation:'evaluation',attendance:'attendance',material:'library'}[kind]||'overview'}
function taskList(items){
  return rows(items,task=>{
    const admin=data.user.role==='admin',complete=task.status==='completed',scheduled=task.status==='scheduled',deadline=Date.parse(task.due_at),now=Date.now(),overdue=!complete&&deadline<now,soon=!complete&&!overdue&&deadline-now<=86400000;
    const selection={turma:task.course_id,periodo:task.kind==='report_card'?String(task.report_period||1):'',aula:task.kind==='attendance'?task.id.replace(/^attendance-/,''):'',mes:task.kind==='evaluation'?task.evaluation_month||'':'',pendencia:task.kind==='evaluation'&&!complete?'1':''};
    if(scheduled)return `<div class="academy-row academy-task"><div><strong>${esc(task.title)}</strong><small>${esc(task.course_title)} · ${esc(task.teacher_name||'')} · Liberação ${fmtDate(task.release_at)} às ${fmtTime(task.release_at)}</small></div>${task.id.startsWith('evaluation-month-')?'<span class="academy-badge">Automática</span>':btn('cancel-staff-task','Cancelar','data-id="'+esc(task.id)+'"')}</div>`;
    return `<a class="academy-row academy-task ${overdue?'overdue':complete?'complete':soon?'soon':'pending'}" href="${esc(staffPath(taskTarget(task.kind),selection))}" data-context-view="${taskTarget(task.kind)}">
      <div><strong>${esc(task.title)}</strong><small>${esc(task.course_title||'Geral')}${admin&&task.teacher_name?' · '+esc(task.teacher_name):''} · ${complete?'Concluída em '+fmtDate(task.completed_at):'Prazo '+fmtDate(task.due_at)}</small></div>
      <div class="academy-task-actions"><span class="academy-badge ${overdue?'red':complete?'green':'yellow'}">${complete?checkMark+'Concluída':admin?(overdue?'Prazo vencido':'Atribuída'):overdue?'Atrasada':soon?'Próximo prazo':'Pendente'}</span></div>
    </a>`;
  });
}
function attendanceTaskOpensAt(lesson){
  if(!lesson||lesson.status==='cancelled')return NaN;
  const authoritative=Date.parse(lesson.attendance_opens_at);
  return Number.isFinite(authoritative)?authoritative:Date.parse(lesson.scheduled_at)+Number(lesson.duration_minutes||75)*60000;
}
const attendanceHasEnded=lesson=>attendanceTaskOpensAt(lesson)<=Date.now();
const taskIsVisible=task=>task.kind!=='attendance'||attendanceHasEnded(data.lessons.find(lesson=>'attendance-'+lesson.id===task.id));
function pendingTasks(){
  return (data.tasks||[]).filter(item=>item.status==='pending'&&taskIsVisible(item)).sort((a,b)=>Date.parse(a.due_at)-Date.parse(b.due_at));
}
function tasksPage(){
  const pending=pendingTasks(),complete=(data.tasks||[]).filter(item=>item.status==='completed'&&taskIsVisible(item)).sort((a,b)=>String(b.completed_at).localeCompare(String(a.completed_at)));
  const admin=data.user.role==='admin';
  const scheduled=(data.tasks||[]).filter(item=>item.status==='scheduled').sort((a,b)=>String(a.release_at).localeCompare(String(b.release_at)));
  return heading('','Pendências','',admin?addAction('new-task','Nova tarefa'):'',true)
    +`<div class="academy-task-page">${panel(admin?'Atribuídas aos professores':'A fazer',pending.length?taskList(pending):empty('Nenhuma pendência.'))}
    ${admin?panel('Agendadas',scheduled.length?taskList(scheduled):empty('Nenhuma tarefa agendada.')):''}<details class="edi-panel academy-task-history"><summary>Concluídas <span class="academy-badge green">${complete.length}</span></summary>${complete.length?taskList(complete):empty('Nenhuma tarefa concluída.')}</details></div>`;
}
const adminShortcuts=[['planning','Planejar semestre'],['enrollments','Usuários'],['analytics','Análise das turmas'],['programs','Cursos'],['courses','Turmas'],['library','Materiais'],['attendance','Presença'],['grades','Report Card'],['evaluation','Evaluation'],['tasks','Pendências']];
const adminWidgets=[['next','Próxima aula'],['analysis','Desempenho das turmas'],['classes','Turmas'],['tasks','Pendências'],['programs','Cursos'],
  ['calendar','Calendário'],['materials','Materiais'],['people','Usuários'],['attendance','Presença'],['planning','Planejamento']];
const teacherShortcuts=adminShortcuts.filter(([id])=>['courses','library','attendance','grades','evaluation','analytics','tasks'].includes(id));
const teacherWidgets=adminWidgets.filter(([id])=>['next','classes','tasks','analysis','calendar','materials','attendance'].includes(id));
const staffRole=()=>['admin','teacher'].includes(data?.user.role);
const overviewKey=()=>data.user.role==='admin'?'myid-admin-overview':'myid-teacher-overview';
const overviewWidgets=()=>data.user.role==='admin'?adminWidgets:teacherWidgets;
const overviewShortcuts=()=>data.user.role==='admin'?adminShortcuts:teacherShortcuts;
function readPreference(key,fallback){
  try{return JSON.parse(localStorage.getItem(key+':'+data.user.id))??fallback}catch{return fallback}
}
function writePreference(key,value){
  try{localStorage.setItem(key+':'+data.user.id,JSON.stringify(value));return true}
  catch{toast('O navegador não permitiu salvar esta preferência.','error');return false}
}
function overviewPreferences(){
  const admin=data.user.role==='admin',stored=readPreference(overviewKey(),{});
  const defaults=admin?['analysis','classes','tasks']:['next','tasks','classes'];
  const widgets=Array.isArray(stored.widgets)?stored.widgets:defaults;
  const allowed=new Set(overviewWidgets().map(([id])=>id));
  const shortcuts=Array.isArray(stored.shortcuts)?stored.shortcuts:admin?['planning','enrollments','analytics']:['attendance','grades','evaluation'];
  return {shortcuts:shortcuts.filter(id=>overviewShortcuts().some(([key])=>key===id)),
    widgets:[...new Set((stored.layoutVersion>=2?widgets:[...widgets,...defaults.filter(id=>id!=='analysis')]).filter(id=>allowed.has(id)))],
    sizes:Object.fromEntries([...allowed].map(id=>{
      const current=stored.sizes?.[id],wasWide=Array.isArray(stored.wide)?stored.wide.includes(id):admin&&id==='analysis';
      return [id,{width:Number.isFinite(current?.width)?Math.min(100,Math.max(25,current.width)):wasWide?100:50,
        height:Number.isFinite(current?.height)?Math.min(1200,Math.max(0,current.height)):0}];
    })),layoutVersion:3};
}
function navItems(){
  const role=data.user.role;
  const items=staffNav.filter(([id])=>roleCanOpen(role,id)).map(([id,label])=>[id,id==='analytics'&&role==='teacher'?'Análise da turma':label]);
  return UI.orderNavigation(items,readPreference('myid-staff-nav',[]));
}
function activeClassPerformance(selected='',include=()=>true){
  const active=data.courses.filter(item=>(selected?item.id===selected:item.status==='active')&&include(item));
  const classes=new Map(active.map(item=>[item.id,{...item,roster:new Set(),grades:[],present:0,registered:0}]));
  const students=new Set();
  for(const enrollment of data.enrollments){
    const classroom=classes.get(enrollment.course_id);
    if(!classroom||enrollment.status!=='active')continue;
    classroom.roster.add(enrollment.student_id);
    students.add(enrollment.student_id);
  }
  const published=new Set((data.reportCards||[]).filter(item=>item.status==='published').map(item=>item.id));
  for(const entry of data.grades){
    const classroom=classes.get(entry.course_id);
    if(classroom?.roster.has(entry.student_id)&&(!entry.report_card_id||published.has(entry.report_card_id)))classroom.grades.push(entry);
  }
  const lessonsById=new Map(data.lessons.filter(lesson=>lesson.status!=='cancelled').map(lesson=>[lesson.id,lesson.course_id]));
  let present=0,registered=0;
  for(const entry of data.attendance){
    const classroom=classes.get(lessonsById.get(entry.lesson_id));
    if(!classroom?.roster.has(entry.student_id))continue;
    classroom.registered++;registered++;
    if(entry.status==='present'||entry.status==='late'){classroom.present++;present++}
  }
  const results=[...classes.values()].map(classroom=>({...classroom,average:average(classroom.grades)}));
  const graded=results.filter(classroom=>classroom.average!==null);
  return {classes:results,graded:graded.length,students:students.size,
    average:graded.length?graded.reduce((sum,classroom)=>sum+classroom.average,0)/graded.length:null,
    frequency:registered?Math.round(100*present/registered):null,registered};
}
const overviewNumber=number=>UI.scoreNumber(number,1);
function classPerformancePanel(metrics,widgetTitle='',controls=''){
  const {classes,students,average:mean,frequency}=metrics;
  const indicators=`<dl class="academy-overview-indicators"><div><dt>Turmas</dt><dd>${classes.filter(item=>item.status==='active').length}</dd></div><div><dt>Alunos</dt><dd>${students}</dd></div><div><dt>Presença</dt><dd>${frequency===null?'—':frequency+'%'}</dd></div></dl>`;
  return UI.performanceCard({title:'Desempenho das turmas',titleHtml:widgetTitle,kicker:'',value:mean,digits:1,
    scores:classes.map(item=>({labelHtml:staffLink('course',item.title,{record:item.id}),value:item.average})),
    insightsHtml:indicators,actionHtml:controls,emptyMessage:'As turmas ativas aparecem aqui.',className:'academy-overview-performance'});
}
function overviewPicker(kind,label,items,selected,open=false){
  return `<details class="academy-overview-picker"${open?' open':''}><summary title="${label}" aria-label="${label}">${kind==='shortcuts'?'<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>':'Widgets'}</summary><div class="academy-overview-options"><strong>${label}</strong>
    ${items.map(([id,name])=>`<label><input type="checkbox" data-overview-option="${kind}" value="${id}" ${selected.includes(id)?'checked':''}> <span>${name}</span></label>`).join('')}</div></details>`;
}
function adminQuickAccess(shortcuts,open=false){
  return `<nav class="academy-quick-row" aria-label="Acesso Rápido"><strong>Acesso Rápido</strong>
    ${overviewShortcuts().filter(([id])=>shortcuts.includes(id)).map(([target,label])=>staffLink(target,label,{},'edi-btn')).join('')}
    ${overviewPicker('shortcuts','Editar atalhos',overviewShortcuts(),shortcuts,open)}</nav>`;
}
function overviewCalendar(activeLessons,student=''){
  const today=schoolDay(new Date()),month=today.slice(0,7),{first,total,title}=gridMonth(month),byDate=new Map();
  for(const lesson of activeLessons){
    const date=schoolDay(lesson.scheduled_at);
    if(date.startsWith(month)&&!byDate.has(date))byDate.set(date,lesson);
  }
  const attendance=new Map(student?data.attendance.filter(item=>item.student_id===student).map(item=>[item.lesson_id,item.status]):[]);
  const weekdays=['DOM','SEG','TER','QUA','QUI','SEX','SÁB'].map(day=>`<span>${day}</span>`).join('');
  const days=Array.from({length:total},(_,index)=>{
    const day=index+1,date=month+'-'+String(day).padStart(2,'0'),lesson=byDate.get(date),modifiers=date===today?'is-today':date>today?'is-future':'';
    if(!lesson)return `<span class="edi-calendar-day calendar-no-lesson ${modifiers}">${day}</span>`;
    const status=attendance.get(lesson.id)||'unmarked',context={turma:lesson.course_id,aula:lesson.id};
    return `<a href="${esc(staffPath('lesson',context))}" data-context-view="lesson" class="edi-calendar-day is-scheduled attendance-${esc(status)} ${modifiers}" aria-label="${esc(fmtDate(lesson.scheduled_at)+' · '+lesson.title)}"><span>${day}</span>${status==='unmarked'?'<i class="calendar-class-dot" aria-hidden="true"></i>':'<i aria-hidden="true">'+({present:'✓',absent:'×'}[status]||'–')+'</i>'}</a>`;
  }).join('');
  return `<div class="edi-mini-calendar"><span class="edi-calendar-month-label">${esc(title)}</span><div class="edi-calendar-weekdays">${weekdays}</div><div class="edi-calendar-grid mini">${'<span class="calendar-spacer"></span>'.repeat(first)}${days}</div></div>`;
}
function workspaceNextLesson(classes,controls='',studentView=false){
  const byId=new Map(classes.filter(item=>item.status==='active').map(item=>[item.id,item]));
  const lesson=data.lessons.filter(item=>byId.has(item.course_id)&&item.status==='scheduled'&&Date.parse(item.scheduled_at)>=Date.now()).sort((a,b)=>Date.parse(a.scheduled_at)-Date.parse(b.scheduled_at))[0];
  if(!lesson)return UI.nextLessonCard({controls});
  const classroom=byId.get(lesson.course_id), context={turma:classroom.id,aula:lesson.id};
  const meet=classroom.meeting_url?`<a class="edi-btn" href="${esc(classroom.meeting_url)}" target="_blank" rel="noopener">Link do Meet</a>`:'';
  const actions=studentView?staffLink('lesson','Acessar aula',context,'edi-btn primary')+staffLink('class-calendar','Ver calendário',context,'edi-btn'):
    staffLink('attendance','Fazer chamada',context,'edi-btn primary')+staffLink('lesson','Abrir aula',context,'edi-btn')+meet;
  return UI.nextLessonCard({date:lesson.scheduled_at,title:classroom.title,detail:studentView?classroom.teacher_name:lesson.title,actionsHtml:actions,controls});
}
const widgetVisibleRoutes={next:'courses',analysis:'analytics',classes:'courses',tasks:'tasks',programs:'programs',calendar:'attendance',materials:'library',people:'enrollments',attendance:'attendance',planning:'planning'};
let editingWidgets=false;
function widgetPanel(id,metrics,controls){
  const active=data.courses.filter(item=>item.status==='active').slice(0,2);
  const list=(items,row,missing)=>items.length?'<ul class="academy-widget-links">'+items.map(item=>'<li>'+row(item)+'</li>').join('')+'</ul>':empty(missing);
  const titleLink=label=>staffLink(widgetVisibleRoutes[id],label,{},'academy-widget-home-link');
  const layout=(title,body,extra='')=>panel(titleLink(title),body,'academy-widget-panel',extra+controls);
  switch(id){
    case'next':return workspaceNextLesson(data.courses,controls);
    case'analysis':return classPerformancePanel(metrics,titleLink('Desempenho das turmas'),controls);
    case'classes':return layout('Turmas',courseCards(active));
    case'tasks':{const items=pendingTasks().slice(0,3);return layout(data.user.role==='admin'?'Pendências das turmas':'Pendências',items.length?taskList(items):empty('Nenhuma pendência.'),data.user.role==='admin'?UI.button({labelHtml:plusIcon,className:'edi-icon-btn academy-task-add',attrs:{'data-action':'new-task','aria-label':'Adicionar pendência',title:'Adicionar pendência'}}):'');}
    case'programs':return layout('Cursos',list((data.courseTemplates||[]).slice(0,5),item=>staffLink('course-template',item.title,{record:item.id})+`<small>${item.lesson_count||35} encontros</small>`,'Nenhum curso disponível.'));
    case'calendar':{
      const activeIds=new Set(data.courses.filter(item=>item.status==='active').map(item=>item.id));
      const scheduled=data.lessons.filter(item=>activeIds.has(item.course_id)&&item.status!=='cancelled'&&Number.isFinite(Date.parse(item.scheduled_at)));
      return UI.calendarCard({titleHtml:titleLink('Calendário'),calendarHtml:overviewCalendar(scheduled),actionHtml:controls});
    }
    case'materials':return layout('Materiais',materialCards(libraryCatalog().files.slice(0,3)));
    case'people':return layout('Usuários',list((data.users||[]).filter(item=>['teacher','student'].includes(item.role)&&Number(item.active)!==0).slice(0,5),item=>staffLink(item.role==='teacher'?'teacher-profile':'student-profile',item.name,{record:item.id})+`<small>${item.role==='teacher'?'Professor':'Aluno'}</small>`,'Nenhum usuário ativo.'));
    case'attendance':return layout('Presença',list(metrics.classes.slice(0,5),item=>staffLink('attendance',item.title,{turma:item.id})+`<small>${item.registered?Math.round(item.present*100/item.registered)+'%':'Sem registros'}</small>`,'Nenhuma turma ativa.'));
    case'planning':return layout('Planejamento',list((data.terms||[]).filter(item=>item.active).slice(0,5),item=>staffLink('planning-edit',item.name,{record:item.id})+`<small>${formatPlanDate(item.start_date)} a ${formatPlanDate(item.end_date)}</small>`,'Nenhum planejamento ativo.'));
    default:return '';
  }
}
function widgetSlot(id,prefs,metrics){
  const label=overviewWidgets().find(([key])=>key===id)[1];
  const remove=UI.button({labelHtml:'<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="m5 5 6 6m0-6-6 6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
    className:'edi-icon-btn',attrs:{'data-widget-remove':id,'aria-label':'Remover '+label,title:'Remover widget'}});
  const controls=`<div class="academy-widget-controls">${UI.sortGrip(label)}${remove}</div>`;
  return UI.widgetSlot({id,label,html:widgetPanel(id,metrics,controls),size:prefs.sizes[id]});
}
function widgetOptions(prefs){
  const available=overviewWidgets().filter(([id])=>!prefs.widgets.includes(id));
  return available.map(([id,label])=>`<button type="button" class="edi-btn academy-widget-add-option" data-widget-add="${id}">${plusIcon} ${label}</button>`).join('')||'<span>Todos os widgets estão visíveis.</span>';
}
function workspaceOverviewWidgets(){
  const prefs=overviewPreferences(),metrics=activeClassPerformance();
  const actions=`<div id="academy-quick-access">${adminQuickAccess(prefs.shortcuts)}</div><div class="academy-overview-actions"><button type="button" class="edi-btn" data-widget-edit aria-pressed="${editingWidgets}">${editingWidgets?'Concluir edição':'Editar widgets'}</button><details class="academy-overview-picker academy-widget-picker"><summary>${plusIcon} Widget</summary><div id="academy-widget-options" class="academy-overview-options"><strong>Adicionar widget</strong><div id="academy-widget-choices">${widgetOptions(prefs)}</div></div></details></div>`;
  return `<section class="academy-admin-overview" data-editing-widgets="${editingWidgets}">${heading('','Visão geral','',actions)}${UI.widgetBoard({id:'academy-overview-widgets',className:'academy-widget-grid',items:prefs.widgets.map(id=>widgetSlot(id,prefs,metrics))})}</section>`;
}
let observedGrid=null;
function bindOverviewWidgets(){
  const grid=q('#academy-overview-widgets');
  if(grid!==observedGrid){UI.releaseWidgetBoard(observedGrid);observedGrid=grid}
  if(!grid)return;
  UI.bindWidgetBoard(grid,{
    canEdit:()=>editingWidgets&&staffRole(),
    onOrder:order=>editingWidgets&&writePreference(overviewKey(),{...overviewPreferences(),widgets:order}),
    onResize:(id,size)=>{
      const prefs=overviewPreferences();
      prefs.sizes[id]=size;
      return writePreference(overviewKey(),prefs);
    }
  });
}

document.addEventListener('change',event=>{
  const input=event.target;
  if(input.dataset.overviewOption!=='shortcuts'||!staffRole()||!overviewShortcuts().some(([id])=>id===input.value))return;
  const prefs=overviewPreferences(),selected=new Set(prefs.shortcuts);
  if(input.checked)selected.add(input.value);else selected.delete(input.value);
  prefs.shortcuts=[...selected];
  if(!writePreference(overviewKey(),prefs)){input.checked=!input.checked;return}
  const quick=q('#academy-quick-access');
  for(const shortcut of qa('a[data-context-view]',quick))if(!selected.has(shortcut.dataset.contextView))shortcut.remove();
  if(input.checked){const nav=q('.academy-quick-row',quick);nav.querySelector('details').insertAdjacentHTML('beforebegin',staffLink(input.value,overviewShortcuts().find(([id])=>id===input.value)[1],{},'edi-btn academy-shortcut-enter'))}
});
document.addEventListener('click',event=>{
  const originalPicker=event.target.closest?.('.academy-overview-picker');
  const edit=event.target.closest?.('[data-widget-edit]');
  if(edit&&staffRole()){
    editingWidgets=!editingWidgets;
    const overview=q('.academy-admin-overview');
    overview.dataset.editingWidgets=String(editingWidgets);
    edit.textContent=editingWidgets?'Concluir edição':'Editar widgets';edit.setAttribute('aria-pressed',String(editingWidgets));
    if(!editingWidgets)q('.academy-widget-picker',overview).open=false;
  }
  const control=event.target.closest?.('[data-widget-add],[data-widget-remove]');
  if(control&&editingWidgets&&staffRole()){
    const prefs=overviewPreferences(),grid=q('#academy-overview-widgets'),id=control.dataset.widgetAdd||control.dataset.widgetRemove;
    if(!grid||!overviewWidgets().some(([key])=>key===id))return;
    const positions=UI.sortBounds(grid),slot=q(`[data-widget-slot="${id}"]`,grid);
    if(control.dataset.widgetAdd&&slot)return;
    prefs.widgets=control.dataset.widgetAdd?[...prefs.widgets,id]:prefs.widgets.filter(key=>key!==id);
    if(!writePreference(overviewKey(),prefs))return;
    if(control.dataset.widgetAdd){
      grid.insertAdjacentHTML('beforeend',widgetSlot(id,prefs,activeClassPerformance()));
      if(originalPicker)originalPicker.open=false;
      q(`[data-widget-slot="${id}"] [data-sort-grip]`,grid)?.focus({preventScroll:true});
    }else{
      slot?.remove();q('[data-widget-edit]')?.focus({preventScroll:true});
    }
    q('#academy-widget-choices').innerHTML=widgetOptions(prefs);
    UI.bindCountdowns(screen);bindOverviewWidgets();UI.animateLayout(grid,positions);
  }
  for(const picker of qa('.academy-overview-picker[open]'))if(picker!==originalPicker)picker.open=false;
});
document.addEventListener('keydown',event=>{
  if(event.key!=='Escape')return;
  const picker=event.target.closest?.('.academy-overview-picker[open]');
  if(!picker)return;
  picker.open=false;picker.querySelector('summary').focus();
});
function teacherOverview(){return workspaceOverviewWidgets()}
function categories(){return Object.fromEntries((data.gradeSettings||[]).map(x=>[x.category,x.label]))}
function bar(label,value){return `<div class="academy-bar tone-${tone(value)}"><div class="academy-bar-label"><span>${esc(label)}</span><strong>${value.toFixed(1)}</strong></div><div class="academy-bar-track"><i style="--value:${value*10}%"></i></div></div>`}
function coursesPage(){return heading('','Turmas','',data.user.role==='admin'?addAction('new-course','Nova turma'):'',true)+courseCards()}
function coursePage(){
  const classroom=data.courses.find(item=>item.id===courseId);
  if(!classroom)return heading('','Turma')+empty('Turma não encontrada.');
  const classes=lessons(classroom.id),students=courseStudents(classroom.id),admin=data.user.role==='admin';
  const context={turma:classroom.id};
  const period=(data.terms||[]).find(term=>term.id===classroom.planning_id);
  const settings=admin&&classroom.status==='active'?btn('edit-class-settings','Editar',`data-course="${esc(classroom.id)}"`):'';
  const group=groupsForPlan(period).find(item=>calendarGroupKey(item.days)===calendarGroupKey(JSON.parse(classroom.weekdays||'[]')));
  const planningInfo=`<div><dt>Planejamento</dt><dd>${period?(admin?staffLink('planning-edit',period.name,{record:period.id}):esc(period.name)):'Sem vínculo'}</dd></div>`;
  const courseLink=classroom.course_template_id?(admin?staffLink('course-template',classroom.level,{record:classroom.course_template_id}):staffLink('curriculum',classroom.level,context)):'';
  const roster=rows(students,person=>`<div class="academy-row">${staffLink('student-profile',person.student_name,{record:person.student_id})}${grade(average(grades(classroom.id,person.student_id)))}</div>`);
  const curriculum=rows(classes,lesson=>`<a class="academy-row academy-lesson-link" href="${esc(staffPath('lesson',{...context,aula:lesson.id}))}" data-context-view="lesson"><span class="academy-row-icon">${lesson.sequence}</span><div><strong>${esc(lesson.title)}</strong><small>${fmtDate(lesson.scheduled_at)} · ${fmtTime(lesson.scheduled_at)} · ${lesson.duration_minutes} min</small></div><span class="academy-badge">${lesson.calendar_override?'Remarcada':lesson.status==='completed'?'Realizada':'Ver aula'}</span></a>`);
  return heading('',classroom.title,'',staffLink('courses','Todas as turmas',{},'edi-btn')+(admin?btn('new-enrollment','Matricular aluno',`data-course="${esc(classroom.id)}"`,'edi-btn primary'):''))+`<div class="academy-course-layout">
    <div>${panel('Aulas',curriculum,'',admin?btn('new-lesson','Adicionar aula',`data-course="${esc(classroom.id)}"`):'')}${panel('Materiais da turma',materialCards(data.materials.filter(item=>item.course_id===classroom.id)))}</div>
    <aside>${panel('Informações',`<dl class="academy-detail-list"><div><dt>Curso</dt><dd>${courseLink||esc(classroom.level)}</dd></div><div><dt>Calendário</dt><dd>${esc(group?.title||weekdays(classroom.weekdays))}</dd></div><div><dt>Professor</dt><dd>${staffLink('teacher-profile',classroom.teacher_name||'Ver professor',{record:classroom.teacher_id})}</dd></div><div><dt>Alunos</dt><dd><a href="#academy-roster" data-roster-link>${students.length} alunos</a></dd></div>${planningInfo}</dl>`,'',settings)}
    <section id="academy-roster" tabindex="-1">${panel('Alunos da turma',roster)}</section>
    ${panel('Operações da turma',`<div class="academy-related-links">${staffLink('class-calendar','Calendário',context)}${staffLink('attendance','Presença',context)}${staffLink('grades','Report Card',context)}${staffLink('evaluation','Evaluation',context)}${staffLink('analytics','Análise da turma',context)}</div>`)}
    </aside></div>${admin?panel('Área de perigo',`<div class="academy-danger-actions"><div><strong>Excluir turma</strong><p>Remove a turma dos painéis ativos e mantém o histórico.</p></div>${btn('archive-class','Excluir turma',`data-course="${esc(classroom.id)}"`,'edi-btn danger')}</div>`,'academy-danger-zone'):''}`;
}
function editClassSettings(id){
  const classroom=data.courses.find(item=>item.id===id),teachers=(data.users||[]).filter(item=>item.role==='teacher'&&Number(item.active)!==0);
  if(!classroom||!teachers.length)return toast('Cadastre um professor ativo para alterar esta turma.','error');
  const options=teachers.map(item=>`<option value="${esc(item.id)}" ${classroom.teacher_id===item.id?'selected':''}>${esc(item.name)}</option>`).join('');
  openForm('Editar turma',`<div class="academy-form-section"><label>Professor<select name="teacherId" required><option value="">Selecione um professor</option>${options}</select></label>
    <label>Link do Meet<input name="meetingUrl" type="url" value="${esc(classroom.meeting_url||'')}" maxlength="500" placeholder="https://meet.google.com/"></label></div>
    <fieldset class="academy-form-section"><legend>Calendário da turma</legend>${classCalendarFields()}<label>Horário<input name="startTime" type="time" value="${esc(classroom.start_time)}" required></label><small>O novo horário vale para as aulas futuras sem remarcação ou registros.</small></fieldset><button type="submit" class="edi-btn primary">Salvar turma</button>`,fields=>api('class-settings',{method:'POST',body:JSON.stringify({courseId:id,...Object.fromEntries(fields)})}));
  bindClassCalendar(()=>availablePlans(classroom.course_template_id),{preferred:classroom.planning_id,classroom});
}
function lessonPage(){
  const classroom=data.courses.find(item=>item.id===courseId);
  const lesson=data.lessons.find(item=>item.id===lessonId&&item.course_id===classroom?.id);
  if(!lesson)return heading('','Aula')+empty('Aula não encontrada.');
  const context={turma:classroom.id};
  const move=data.user.role==='admin'&&lesson.status==='scheduled'?btn('move-lesson','Remarcar aula',`data-lesson="${esc(lesson.id)}"`)+btn('cancel-lesson','Excluir aula',`data-lesson="${esc(lesson.id)}"`,'edi-btn danger'):'';
  return heading('',`Aula ${lesson.sequence} · ${lesson.title}`,'',staffLink('course',classroom.title,{record:classroom.id},'edi-btn')+move)
    +`<div class="academy-grid">${panel('Aula',`<p>${fmtDate(lesson.scheduled_at)} · ${fmtTime(lesson.scheduled_at)} · ${lesson.duration_minutes} min</p>${lesson.summary?`<p>${esc(lesson.summary)}</p>`:''}${staffLink('attendance','Abrir chamada',{...context,aula:lesson.id},'edi-btn')}`,'wide')}${panel('Materiais da aula',materialCards(data.materials.filter(item=>item.lesson_id===lesson.id)),'full')}</div>`;
}
function profileHeader(name,role,email,detail=''){
  return `<div class="academy-student-hero academy-person-hero"><div class="academy-student-avatar">${esc(initials(name))}</div><div><span>${esc(role)}</span><h2>${esc(name)}</h2>${email?`<p>${esc(email)}</p>`:''}</div>${detail}</div>`;
}
function teacherProfilePage(){
  const teacher=(data.users||[]).find(item=>item.id===teacherRecord&&item.role==='teacher');
  const classes=data.courses.filter(item=>item.teacher_id===teacherRecord);
  const name=teacher?.name||classes[0]?.teacher_name;
  if(!name)return heading('','Professor')+empty('Professor não encontrado neste painel.');
  const active=classes.filter(item=>item.status==='active');
  const studentIds=new Set(data.enrollments.filter(item=>item.status==='active'&&active.some(classroom=>classroom.id===item.course_id)).map(item=>item.student_id));
  const back=data.user.role==='admin'?staffLink('enrollments','Usuários',{},'edi-btn'):staffLink('courses','Turmas',{},'edi-btn');
  const linked=rows(classes,item=>`<div class="academy-row"><div>${staffLink('course',item.title,{record:item.id})}<small>${weekdays(item.weekdays)}</small></div><span class="academy-badge">${courseStudents(item.id).length} alunos</span></div>`);
  return heading('','Perfil do professor','',back)+(data.user.role==='admin'&&teacher?personProfileTabs('teacher',teacher.id,'teacher-profile'):'')+profileHeader(name,'Professor',teacher?.email||'')
    +`<div class="academy-stats edi-stat-grid academy-profile-stats">${stat('Turmas ativas',active.length,'')}${stat('Alunos',studentIds.size,'matrículas ativas')}</div>`
    +panel('Turmas do professor',classes.length?linked:empty('Nenhuma turma atribuída.'));
}
function curriculumPage(){
  const classroom=data.courses.find(item=>item.id===courseId);
  if(!classroom)return empty('Curso não encontrado.');
  const items=(data.lessonTemplates||[]).filter(item=>item.course_template_id===classroom.course_template_id);
  const occurrences=lessons(classroom.id);
  return heading('',classroom.level||'Curso','',staffLink('course',classroom.title,{record:classroom.id},'edi-btn'))
    +panel('Plano do curso',rows(items,item=>{const lesson=occurrences.find(l=>l.lesson_template_id===item.id);return lesson
      ?staffLink('lesson',`${item.sequence} · ${item.title}`,{turma:classroom.id,aula:lesson.id},'academy-row')
      :`<div class="academy-row">${item.sequence} · ${esc(item.title)}</div>`;}),'full');
}
function classCalendarPage(){
  const classroom=data.courses.find(item=>item.id===courseId);
  if(!classroom)return empty('Turma não encontrada.');
  const classes=lessons(classroom.id);
  const admin=data.user.role==='admin';
  const first=classes[0]&&schoolDay(classes[0].scheduled_at),last=classes.length&&schoolDay(classes.at(-1).scheduled_at);
  const editing=admin&&calendarEditing==='class:'+classroom.id;
  const restore=admin?btn('standardize-class','Reaplicar planejamento',`data-course="${esc(classroom.id)}"`):'';
  return classHeading('Calendário',classroom,staffLink('course','Voltar à turma',{record:classroom.id},'edi-btn')+(admin?btn('toggle-calendar-edit',editing?'Encerrar edição':'Editar calendário',`data-scope="class:${esc(classroom.id)}"`,'edi-btn primary'):''))
    +(admin?panel('Planejamento',`<div class="academy-danger-actions"><p>Reaplique o calendário do semestre às aulas futuras, preservando remarcações e chamadas registradas.</p>${restore}</div>`,'academy-calendar-source'):'')+(first?
    panel('Aulas agendadas',`<div class="academy-months" data-class-calendar="${esc(classroom.id)}" data-editing="${editing}">${editing?'<p class="planner-edit-notice" role="status">Edição ativa. Arraste uma aula futura ou abra a aula para escolher outra data.</p>':''}${monthKeys(first,last).map(key=>monthGrid(key,classes,[],true,'',editing?'class':'view')).join('')}</div>`,'full')
    :empty('Nenhuma aula agendada.'));
}
async function archiveClass(id) {
  const classroom=data.courses.find(item=>item.id===id);if(!classroom)return;
  if(!confirm('Excluir a turma '+classroom.title+' da lista ativa? O histórico acadêmico será preservado.'))return;
  const challenge=await api('course-archive-challenge',{method:'POST',body:JSON.stringify({courseId:id})});
  openForm('Confirmar exclusão',`<p>Para excluir ${esc(classroom.title)}, digite <strong>${esc(challenge.word)}</strong>.</p><label>Palavra de confirmação<input name="word" required autocomplete="off" spellcheck="false"></label><button class="edi-btn danger">Excluir turma</button>`,
    f=>api('course-archive',{method:'POST',body:JSON.stringify({courseId:id,word:f.get('word'),expires:challenge.expires,signature:challenge.signature})}),
    ()=>{view='courses';globalThis.history?.replaceState(null,'',staffPath(view))});
}
function standardizeClass(id){
  const classroom=data.courses.find(item=>item.id===id);if(!classroom)return;
  const templates=data.courseTemplates||[];
  const current=classroom.course_template_id||templates.find(item=>item.title===classroom.level)?.id;
  let days=[];try{days=JSON.parse(classroom.weekdays)}catch{}
  openForm('Reaplicar planejamento',`<p>Aulas realizadas, chamadas e remarcações individuais serão preservadas.</p>
    <label>Plano do curso<select name="courseTemplateId" required><option value="">Selecione o curso</option>${templates.map(item=>`<option value="${esc(item.id)}" ${current===item.id?'selected':''}>${esc(item.title)}</option>`).join('')}</select></label>
    <div class="academy-form-grid"><label>Data de início<input type="date" name="startDate" value="${esc(classroom.start_date)}" required></label><label>Horário<input type="time" name="startTime" value="${esc(classroom.start_time)}" required></label></div>
    <fieldset class="academy-task-fields"><legend>Dias</legend><div class="academy-checks">${['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'].map((day,index)=>`<label><input type="checkbox" name="weekday" value="${index}" ${days.includes(index)?'checked':''}>${day}</label>`).join('')}</div></fieldset>
    <button class="edi-btn primary">Aplicar 35 encontros</button>`,f=>api('class-standardize',{method:'POST',body:JSON.stringify({...Object.fromEntries(f),courseId:id,weekdays:f.getAll('weekday').map(Number)})}));
}
function moveLesson(id,date=''){
  const lesson=data.lessons.find(item=>item.id===id);
  if(!lesson)return;
  openForm('Remarcar aula',`<p>${esc(lesson.title)}</p><label>Nova data<input type="date" name="date" value="${esc(date||schoolDay(lesson.scheduled_at))}" required></label><button class="edi-btn primary">Salvar data</button>`,
    f=>api('lesson-calendar',{method:'POST',body:JSON.stringify({lessonId:id,date:f.get('date')})}));
}
function schoolDay(stamp){
  return new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(stamp));
}
function weekdays(raw){let days=[];try{days=JSON.parse(raw)}catch{}return days.map(n=>['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'][n]).join(' e ')||'A definir'}
function materialUrl(m){return `/api/myid/academy/${m.course_template_id&&!m.course_id?'template-file':'file'}/${encodeURIComponent(m.id)}`}
function materialCards(items=data.materials){
  if(!items.length)return empty('Nenhum material publicado.');
  return `<div class="edi-resource-grid academy-library-grid">${items.map(material=>{
    const source=material.external_url||materialUrl(material),type=material.kind;
    const art=type==='pdf'?`${UI.pdfCover(materialUrl(material))}`:'';
    const remove=data.user.role==='admin'&&material.course_id&&!material.id.startsWith('inherited-')?
      UI.button({labelHtml:'Excluir',variant:'danger',className:'edi-text-btn',attrs:{'data-action':'delete-material','data-id':material.id}}):'';
    const open=`<a class="edi-text-btn" href="${esc(source)}" target="_blank" rel="noopener">${({pdf:'Ler material',video:'Assistir'})[type]||'Abrir material'}</a>`;
    return UI.materialCard({title:material.title,type,section:material.catalogLabel,href:source,linkAttrs:'target="_blank" rel="noopener"',artHtml:art,actionsHtml:open+remove});
  }).join('')}</div>`;
}
let libraryCourse='';
function libraryCatalog(){
  const courses=new Map((data.courseTemplates||[]).map(item=>[item.id,item.title]));
  const classes=new Map(data.courses.map(item=>[item.id,item]));
  const key=item=>item.course_template_id||'level:'+item.level;
  for(const classroom of classes.values())if(!courses.has(key(classroom)))courses.set(key(classroom),classroom.level||classroom.title);
  const files=new Map((data.templateMaterials||[]).map(item=>[item.id,{...item,catalogCourse:item.course_template_id}]));
  for(const item of data.materials){
    const classroom=classes.get(item.course_id);
    const prefix='inherited-'+item.course_id+'-',id=item.id.startsWith(prefix)?item.id.slice(prefix.length):item.id;
    if(classroom&&!files.has(id))files.set(id,{...item,catalogCourse:key(classroom)});
  }
  return {courses,files:[...files.values()].map(item=>({...item,catalogLabel:courses.get(item.catalogCourse)}))};
}
function libraryResults(query=''){
  const value=UI.normalizeSearch(query);
  return materialCards(libraryCatalog().files.filter(item=>(!libraryCourse||item.catalogCourse===libraryCourse)
    &&UI.normalizeSearch(item.title+' '+(item.description||'')).includes(value)));
}
function libraryPage(){
  const {courses}=libraryCatalog();
  if(!courses.has(libraryCourse))libraryCourse='';
  const options=[...courses].sort(([,a],[,b])=>a.localeCompare(b,'pt-BR',{numeric:true})).map(([id,title])=>`<option value="${esc(id)}" ${libraryCourse===id?'selected':''}>${esc(title)}</option>`).join('');
  return heading('','Materiais','',data.user.role==='admin'?addAction('new-material','Adicionar material'):'',true)
    +`<div class="academy-toolbar edi-search-toolbar">${UI.searchField({label:'Buscar material',attrs:{id:'library-search','aria-controls':'library-results'}})}<select id="library-course" aria-label="Filtrar curso"><option value="">Todos os cursos</option>${options}</select></div><div id="library-results">${libraryResults()}</div>`;
}
const attendanceLabels={present:'Presente',absent:'Falta',late:'Atrasado',justified:'Justificado'};
const attendanceTone=status=>status==='present'?'green':status==='absent'?'red':'yellow';
let attendanceSaving=false;
function selectedAttendanceLesson(){
  return data.lessons.find(lesson=>lesson.id===attendanceLesson&&lesson.course_id===courseId);
}
function attendanceStatus(lessonId,studentId){
  return attendanceDraft.get(`${lessonId}:${studentId}`)||
    data.attendance.find(row=>row.lesson_id===lessonId&&row.student_id===studentId)?.status;
}
function attendancePage(){
  if(data.user.role==='student')return calendarPage();
  const c=course(courseId),ls=lessons(c?.id),students=courseStudents(c?.id);
  const selected=ls.find(l=>l.id===attendanceLesson)||ls[0];
  attendanceLesson=selected?.id||'';
  const lead=classHeading('Presença',c)+selectors('attendance-course',c?.id);
  if(!c)return lead+empty('Crie uma turma primeiro.');
  const disabled=selected?'':'disabled';
  const rowsHtml=students.map(student=>{
    const id=student.student_id,status=attendanceStatus(attendanceLesson,id);
    const actions=Object.entries(attendanceLabels).map(([value,label])=>`<button type="button" class="edi-btn ${status===value?'active':''}" data-action="mark-attendance" data-student="${esc(id)}" data-status="${value}" aria-pressed="${status===value}" ${disabled}>${label}</button>`).join('');
    return `<tr>
      <td><button class="academy-student-link" data-action="open-student" data-student="${esc(id)}"><strong>${esc(student.student_name)}</strong><small>${esc(student.student_email)}</small></button></td>
      <td><span class="academy-badge ${attendanceTone(status)}">${attendanceLabels[status]||'Sem registro'}</span></td>
      <td><div class="academy-attendance-actions">${actions}</div></td>
    </tr>`;
  }).join('');
  const roster=UI.tableList({columns:['Aluno','Status','Ação'],label:'Chamada da turma',rowsHtml,tableClass:'academy-table',className:'academy-table-wrap'});
  const save=`<div class="attendance-save-bar"><span id="attendance-feedback" class="academy-save-note" role="status"></span><button type="button" class="edi-btn primary" data-action="save-attendance" aria-describedby="attendance-feedback" disabled>Salvar chamada</button></div>`;
  const toolbar=`<div class="academy-toolbar attendance-toolbar"><select id="attendance-lesson" aria-label="Selecionar aula">${ls.map(l=>`<option value="${esc(l.id)}" ${l.id===selected?.id?'selected':''}>${fmtDate(l.scheduled_at)} · ${esc(l.title)}</option>`).join('')}</select>${selected&&students.length?btn('attendance-all','Marcar todos presentes',disabled):''}</div>`;
  return lead+lessonCalendar(ls,selected?.id)+toolbar+panel(selected?`${selected.sequence} · ${esc(selected.title)}`:'Chamada',students.length?roster+save:empty('Inclua alunos nesta turma.'),'full');
}
function selectors(id,value,all=false,extra='',classes=data.courses){return `<div class="academy-toolbar"><select id="${id}" aria-label="Selecionar turma">${all?'<option value="">Todas as turmas</option>':''}${classes.map(c=>`<option value="${esc(c.id)}" ${value===c.id?'selected':''}>${esc(c.title)}</option>`).join('')}</select>${extra}</div>`}
let reportPeriod=1;
function reportCard(cid,sid){
  return (data.reportCards||[]).find(item=>item.course_id===cid&&item.student_id===sid&&Number(item.period||1)===reportPeriod);
}
function reportStatus(card){return card?.status==='published'?['Enviado','green']:card?.status==='ready'?['Concluído','yellow']:['Rascunho','red']}
function reportSettings(){return (data.gradeSettings||[]).filter(item=>reportPeriod===2||item.category!=='star_event')}
function reportPeriods(){
  return `<div class="report-periods" aria-label="Etapa do semestre">${[1,2].map(period=>`<button type="button" class="edi-btn" data-action="report-period" data-period="${period}" aria-pressed="${period===reportPeriod}">Report Card ${period}</button>`).join('')} </div>`;
}
function gradesPage(){
  const classroom=course(courseId),title=classHeading('Report Card',classroom,data.user.role==='admin'?btn('grade-settings','Configurar critérios'):'')
    +selectors('grade-course',classroom?.id)+reportPeriods();
  if(data.user.role==='student'){
    const card=reportCard(classroom?.id,data.user.id);
    if(!card)return title+empty('O boletim desta etapa ainda não foi enviado.');
    const entries=grades(classroom.id,data.user.id).filter(item=>item.report_card_id===card.id);
    return title+`<div class="academy-grid">${panel('Média',`<div class="academy-gauge" style="--value:${(average(entries)||0)*10}"><div>${grade(average(entries))}<span>média ponderada</span></div></div>`,'narrow')}${panel('Critérios',gradeTable(entries),'wide')}${panel('Comentário',`<p>${esc(card.comment)}</p>`,'full')}</div>`;
  }
  const students=courseStudents(classroom?.id);
  if(!students.length)return title+empty('Inclua alunos nesta turma.');
  reportStudentIndex=Math.min(reportStudentIndex,students.length-1);
  const student=students[reportStudentIndex],card=reportCard(classroom.id,student.student_id),settings=reportSettings(),locked=card?.status==='published';
  const values=Object.fromEntries((card?grades(classroom.id,student.student_id).filter(item=>item.report_card_id===card.id):[]).map(item=>[item.category,item.score]));
  const [status,tone]=reportStatus(card);
  const remaining=students.filter(person=>!['ready','published'].includes(reportCard(classroom.id,person.student_id)?.status)).length;
  return title+`<div class="report-workspace"><aside class="report-students">${students.map((person,i)=>{
    const [text,color]=reportStatus(reportCard(classroom.id,person.student_id));
    return `<button data-action="report-student" data-index="${i}" class="${i===reportStudentIndex?'active':''}"><span>${esc(person.student_name)}</span><small class="academy-badge ${color}">${text}</small></button>`;
  }).join('')}</aside><form id="report-card-form" class="edi-panel report-form" data-locked="${locked}">
  <div class="academy-panel-head"><div><h2>${staffLink('student-profile',student.student_name,{record:student.student_id})}</h2><small>${reportStudentIndex+1} de ${students.length}</small></div><span id="report-save-state" class="academy-badge ${tone}">${status}</span></div>
  <div class="report-score-grid">${settings.map(setting=>`<label>${esc(setting.label)}<span>máx. ${setting.max_score} · peso ${setting.weight}</span><input name="score-${setting.category}" type="number" min="0" max="${setting.max_score}" step="any" value="${values[setting.category]??''}" ${locked?'readonly':''}></label>`).join('')}</div>
  <label>Comentário<textarea name="comment" maxlength="3000" ${locked?'readonly':''}>${esc(card?.comment||'')}</textarea></label>
  <div class="report-actions"><button type="button" class="edi-btn" data-action="report-prev" ${reportStudentIndex===0?'disabled':''}>Anterior</button><button type="button" class="edi-btn" data-action="report-next" ${locked&&reportStudentIndex===students.length-1?'disabled':''}>${locked?'Próximo':reportStudentIndex===students.length-1?'Salvar aluno':'Salvar e próximo'}</button></div>
  </form></div><div class="report-publish-bar"><span>${remaining?remaining+' a concluir':students.every(person=>reportCard(classroom.id,person.student_id)?.status==='published')?'Turma enviada':''}</span><button type="button" class="edi-btn primary" data-action="publish-class" ${students.every(person=>reportCard(classroom.id,person.student_id)?.status==='published')?'disabled':''}>Publicar turma</button></div>`;
}
function gradeTable(list){return list.length?`<div class="academy-table-wrap"><table class="academy-table edi-table"><thead><tr><th>Critério</th><th>Avaliação</th><th>Nota</th><th>Data</th></tr></thead><tbody>${list.map(g=>`<tr><td>${esc(categories()[g.category]||g.category)}</td><td>${esc(g.title)}</td><td>${grade(normalize(g))}</td><td>${fmtDate(g.graded_at)}</td></tr>`).join('')}</tbody></table></div>`:empty('Nenhuma nota publicada.')}
let evaluationMonth='';
const monthLabel=month=>/^\d{4}-(0[1-9]|1[0-2])$/.test(month||'')?new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(month+'-01T12:00:00Z')):month;
function evaluationPage(){
  const classroom=course(courseId),headingHtml=classHeading('Evaluation',classroom),title=headingHtml+selectors('evaluation-course',classroom?.id);
  const items=data.evaluations.filter(item=>item.course_id===classroom?.id&&(data.user.role!=='student'||item.student_id===data.user.id));
  const criteria=[['fluency','Fluência'],['pronunciation','Pronúncia'],['vocabulary','Vocabulário'],['grammar','Gramática'],['participation','Participação'],['homework','Homework']];
  const cards=rows=>rows.map(item=>panel(esc(monthLabel(item.period)),`<div class="academy-bars">${criteria.map(([key,label])=>bar(label,Number(item[key]))).join('')}</div><p class="academy-evaluation-comment">${esc(item.comment)}</p>`,'wide')).join('');
  if(data.user.role==='student')return title+(items.length?`<div class="academy-grid">${cards(items)}</div>`:empty('Nenhuma avaliação publicada.'));
  const students=courseStudents(classroom?.id),allowedMonths=data.evaluationMonths?.[classroom?.id]||[];
  const months=[...new Set([...allowedMonths,...items.map(item=>item.period).filter(period=>/^\d{4}-(0[1-9]|1[0-2])$/.test(period))])].sort();
  if(!students.length)return title+empty('Inclua alunos nesta turma.');
  if(!months.length)return title+empty('Defina o período da turma para lançar o Evaluation mensal.');
  const thisMonth=schoolDay(new Date()).slice(0,7);
  if(!months.includes(evaluationMonth))evaluationMonth=[...months].reverse().find(month=>month<thisMonth)||months[0];
  const monthItems=items.filter(item=>item.period===evaluationMonth),byStudent=new Map(monthItems.map(item=>[item.student_id,item]));
  evaluationStudentIndex=Math.min(evaluationStudentIndex,students.length-1);
  const student=students[evaluationStudentIndex],current=byStudent.get(student.student_id),completed=students.filter(item=>byStudent.has(item.student_id)).length;
  const readOnly=Boolean(current)||!allowedMonths.includes(evaluationMonth);
  const monthPicker=`<select id="evaluation-month" aria-label="Mês do Evaluation">${months.map(month=>`<option value="${month}" ${month===evaluationMonth?'selected':''}>${esc(monthLabel(month))}</option>`).join('')}</select><span class="academy-badge ${completed===students.length?'green':''}">${completed} de ${students.length} lançados</span>`;
  return headingHtml+selectors('evaluation-course',classroom?.id,false,monthPicker)+`<div class="report-workspace"><aside class="report-students">${students.map((person,index)=>`<button data-action="evaluation-student" data-index="${index}" class="${index===evaluationStudentIndex?'active':''}"><span>${esc(person.student_name)}</span><small>${byStudent.has(person.student_id)?'Enviado':'Pendente'}</small></button>`).join('')}</aside>
  <form id="evaluation-form" class="edi-panel report-form"><input type="hidden" name="period" value="${evaluationMonth}"><div class="academy-panel-head"><div><h2>${staffLink('student-profile',student.student_name,{record:student.student_id})}</h2><small>${evaluationStudentIndex+1} de ${students.length}</small></div><span class="academy-badge ${current?'green':''}">${current?'Preenchida':'Pendente'}</span></div>
  <div class="report-score-grid">${criteria.map(([name,label])=>`<label>${label}<span>0 a 10</span><input name="${name}" type="number" min="0" max="10" step=".1" value="${current?.[name]??''}" ${readOnly?'readonly':'required'}></label>`).join('')}</div>
  <label>Feedback do professor<textarea name="comment" ${readOnly?'readonly':''}>${esc(current?.comment||'')}</textarea></label><div class="report-actions"><button type="button" class="edi-btn" data-action="evaluation-prev" ${evaluationStudentIndex===0?'disabled':''}>Anterior</button><button type="button" class="edi-btn primary" data-action="evaluation-next" ${readOnly?'data-sent="true"':''} ${readOnly&&evaluationStudentIndex===students.length-1?'disabled':''}>${readOnly?'Próximo':evaluationStudentIndex===students.length-1?'Enviar Evaluation':'Enviar e próximo'}</button></div></form></div>`;
}

function assignmentPage(){const c=course(courseId),items=data.assignments.filter(x=>x.course_id===c?.id);return heading('DEVERES DE CASA',data.user.role==='admin'?'Uma tarefa por aula. Um próximo passo claro.':'Seu próximo passo começa aqui.','Atividades, prazos, entregas e feedback.',data.user.role==='admin'?btn('new-assignment','+ Criar dever','','academy-btn primary'):'')+selectors('assignment-course',c?.id)+panel('Atividades',items.length?`<div class="academy-list">${items.map(a=>{const submission=data.submissions.find(s=>s.assignment_id===a.id&&s.student_id===data.user.id);return `<div class="academy-row"><div class="academy-row-main"><span class="academy-row-icon">✓</span><div><strong>${esc(a.title)}</strong><small>${esc(a.instructions)} · prazo ${fmtDate(a.due_at)}</small></div></div>${data.user.role==='student'?(submission?.status==='submitted'?'<span class="academy-badge green">Entregue</span>':btn('submit-assignment','Marcar como entregue',`data-id="${a.id}"`)):`<button class="academy-btn edi-btn" data-action="grade-homework" data-id="${a.id}">Corrigir homework</button><span class="academy-badge">${data.submissions.filter(s=>s.assignment_id===a.id&&s.status!=='pending').length}/${data.submissions.filter(s=>s.assignment_id===a.id).length} entregas</span>`}</div>`}).join('')}</div>`:empty('Nenhum dever cadastrado.'),'full')}
function calendarPage(){const c=course(courseId),ls=lessons(c?.id),now=new Date(),year=now.getFullYear(),month=now.getMonth(),first=new Date(year,month,1).getDay(),total=new Date(year,month+1,0).getDate();let cells=Array(first).fill('<span></span>');for(let day=1;day<=total;day++){const dayLessons=ls.filter(l=>{const d=new Date(l.scheduled_at);return d.getFullYear()===year&&d.getMonth()===month&&d.getDate()===day}),attendance=dayLessons.map(l=>data.attendance.find(a=>a.lesson_id===l.id&&a.student_id===data.user.id)).find(Boolean);cells.push(`<div class="academy-day ${dayLessons.length?'has-class':''} ${attendance?.status||''}"><strong>${day}</strong>${dayLessons.length?`<span class="dot"></span><small>${esc(dayLessons[0].title)}</small>`:''}</div>`)}return heading('CALENDÁRIO','Aulas, presença e faltas.','Você sabe o que vem pela frente e o que já aconteceu.')+selectors('calendar-course',c?.id)+`<div class="academy-grid">${panel(now.toLocaleDateString('pt-BR',{month:'long',year:'numeric'}),`<div class="academy-calendar">${['DOM','SEG','TER','QUA','QUI','SEX','SÁB'].map(x=>`<span>${x}</span>`).join('')}${cells.join('')}</div>`,'wide')}${panel('Resumo de presença',`<div class="academy-list"><div class="academy-row"><span>Presentes</span><strong>${data.attendance.filter(a=>a.student_id===data.user.id&&a.status==='present').length}</strong></div><div class="academy-row"><span>Faltas</span><strong class="tone-red">${data.attendance.filter(a=>a.student_id===data.user.id&&a.status==='absent').length}</strong></div><div class="academy-row"><span>Justificadas</span><strong class="tone-yellow">${data.attendance.filter(a=>a.student_id===data.user.id&&a.status==='justified').length}</strong></div></div>`,'narrow')}</div>`}
let analyticsFilters={professor:'',dias:'',curso:''};
const analyticsCourseKey=item=>item.course_template_id||item.level;
function analyticsDaysKey(item){
  try{return [...new Set(JSON.parse(item.weekdays))].sort().join(',')}catch{return ''}
}
function matchesAnalytics(item){
  return (!analyticsFilters.professor||analyticsFilters.professor===item.teacher_id)
    &&(!analyticsFilters.dias||analyticsFilters.dias===analyticsDaysKey(item))
    &&(!analyticsFilters.curso||analyticsFilters.curso===analyticsCourseKey(item));
}
function analyticsControls(){
  const classes=data.courses.filter(item=>item.status==='active');
  const select=(key,title,first,items)=>`<select aria-label="${title}" data-analytics-filter="${key}"><option value="">${first}</option>${
    [...new Map(items.filter(([id])=>id))].sort(([,a],[,b])=>a.localeCompare(b,'pt-BR',{numeric:true})).map(([id,label])=>
      `<option value="${esc(id)}" ${analyticsFilters[key]===id?'selected':''}>${esc(label)}</option>`).join('')
  }</select>`;
  const teachers=data.user.role==='admin'?select('professor','Professor','Todos os professores',classes.map(item=>[item.teacher_id,item.teacher_name||'Professor'])):'';
  const days=select('dias','Dias de aula','Todos os dias',classes.map(item=>[analyticsDaysKey(item),weekdays(item.weekdays)]));
  const programs=select('curso','Curso','Todos os cursos',classes.map(item=>[analyticsCourseKey(item),item.level||item.title]));
  return selectors('analytics-course',courseId,true,teachers+days+programs,classes.filter(matchesAnalytics));
}
function analyticsPage(){
  if(courseId&&!data.courses.some(item=>item.id===courseId&&item.status==='active'&&matchesAnalytics(item)))courseId='';
  const metrics=activeClassPerformance(courseId,matchesAnalytics);
  const ids=new Set(metrics.classes.map(item=>item.id));
  const students=[...new Map(data.enrollments.filter(item=>ids.has(item.course_id)&&item.status==='active').map(item=>[item.student_id,item])).values()];
  const entries=metrics.classes.flatMap(item=>item.grades),labels=categories();
  const criteria=Object.entries(labels).map(([category,label])=>{
    const scores=entries.filter(entry=>entry.category===category);
    return {label,value:scores.length?scores.reduce((sum,entry)=>sum+normalize(entry),0)/scores.length:null};
  }).filter(item=>item.value!==null);
  const lessonsById=new Map(data.lessons.filter(item=>item.status!=='cancelled'&&ids.has(item.course_id)).map(item=>[item.id,item.course_id]));
  const byId=new Map(metrics.classes.map(item=>[item.id,item]));
  const counts=new Map();
  for(const item of data.attendance){
    if(!byId.get(lessonsById.get(item.lesson_id))?.roster.has(item.student_id))continue;
    const attendance=counts.get(item.student_id)||{present:0,total:0};
    attendance.total++;
    if(item.status==='present'||item.status==='late')attendance.present++;
    counts.set(item.student_id,attendance);
  }
  const report=students.map(person=>{
    const countsForStudent=counts.get(person.student_id);
    return {person,average:average(entries.filter(item=>item.student_id===person.student_id)),
      rate:countsForStudent?Math.round(countsForStudent.present*100/countsForStudent.total):null};
  });
  const watch=report.filter(item=>item.average!==null&&item.average<7||item.rate!==null&&item.rate<75);
  const rateLabel=rate=>rate===null?'—':rate+'%';
  return (courseId?classHeading('Análise',data.courses.find(item=>item.id===courseId)):heading('','Análise das turmas'))+analyticsControls()+classPerformancePanel(metrics)
    +`<div class="academy-grid academy-analysis-details">${panel('Média por critério',`<div class="academy-bars academy-criteria-bars">${criteria.length?criteria.map(x=>bar(x.label,x.value)).join(''):empty('Nenhuma nota registrada.')}</div>`,'wide')}
    ${panel('Acompanhamento',watch.length?rows(watch,({person,average:mean,rate})=>`<button class="academy-row academy-student-row" data-action="open-student" data-student="${esc(person.student_id)}"><div><strong>${esc(person.student_name)}</strong><small>Média ${mean===null?'—':overviewNumber(mean)} · presença ${rateLabel(rate)}</small></div><span class="academy-badge red">Acompanhar</span></button>`):empty('Nenhum aluno abaixo dos critérios de acompanhamento.'),'narrow')}
    ${panel('Alunos',`<div class="academy-table-wrap"><table class="academy-table edi-table"><thead><tr><th>Aluno</th><th>Média</th><th>Presença</th><th>Situação</th></tr></thead><tbody>${report.map(({person,average:mean,rate})=>`<tr><td><button class="academy-student-link" data-action="open-student" data-student="${esc(person.student_id)}">${esc(person.student_name)}</button></td><td>${grade(mean)}</td><td>${rateLabel(rate)}</td><td><span class="academy-badge ${mean===null?'':tone(mean)}">${mean===null?'Sem notas':mean>=7?'Na média':'Atenção'}</span></td></tr>`).join('')}</tbody></table></div>`,'full')}</div>`;
}
function personProfileTabs(role,record,selected){
  return `<nav class="academy-student-tabs" aria-label="Dados cadastrais">${[[role+'-profile','Perfil'],[role+'-record','Ficha cadastral']].map(([target,label])=>staffLink(target,label,{record},'edi-btn'+(selected===target?' is-current':'')).replace(' data-context-view=',(selected===target?' aria-current="page"':'')+' data-context-view=')).join('')}</nav>`;
}
let previewClass='',previewStudent='';
function studentProfilePage(){
  const enrollment=data.enrollments.find(item=>item.student_id===studentId),student=(data.users||[]).find(item=>item.id===studentId);
  if(!studentId||(!student&&!enrollment))return analyticsPage();
  const name=enrollment?.student_name||student?.name||'Aluno';
  if(previewStudent!==studentId){previewStudent=studentId;previewClass=''}
  const enrolled=new Map(data.enrollments.filter(item=>item.student_id===studentId&&item.status==='active').map(item=>[item.course_id,item]));
  const classes=data.courses.filter(item=>enrolled.has(item.id)&&item.status!=='archived');
  const published=new Set((data.reportCards||[]).filter(item=>item.status==='published').map(item=>item.id));
  const scoresFor=id=>grades(id,studentId).filter(item=>!item.report_card_id||published.has(item.report_card_id));
  const classroom=classes.find(item=>item.id===previewClass)||classes.find(item=>scoresFor(item.id).length)||classes[0];
  const selected=classroom?.id||'',scores=selected?scoresFor(selected):[];
  const weighted=scores.reduce((sum,score)=>sum+Number(score.weight||1),0);
  const mean=weighted?scores.reduce((sum,score)=>sum+normalize(score)*Number(score.weight||1),0)/weighted:null;
  const options=classes.length?`<select id="staff-preview-course" aria-label="Curso em destaque">${classes.map(item=>`<option value="${esc(item.id)}" ${selected===item.id?'selected':''}>${esc(item.title)}</option>`).join('')}</select>`:'';
  const profileTabs=data.user.role==='admin'&&student?.role==='student'?personProfileTabs('student',student.id,'student-profile'):'';
  const criterion=scores.map(item=>({label:item.title||categories()[item.category],value:normalize(item)}));
  const ordered=[...criterion].sort((a,b)=>b.value-a.value);
  const insight=(label,item)=>item?`<article><span>${label}</span><strong>${esc(item.label)}</strong><b class="tone-${tone(item.value)}">${UI.scoreNumber(item.value)}</b></article>`:'';
  const activeLessons=selected?lessons(selected).filter(item=>item.status!=='cancelled'&&Number.isFinite(Date.parse(item.scheduled_at))):[];
  const lessonIds=new Set(activeLessons.map(item=>item.id)),attendance=data.attendance.filter(item=>item.student_id===studentId&&lessonIds.has(item.lesson_id));
  const enrollmentId=enrolled.get(selected)?.id,context={turma:selected,aluno:studentId};
  const controls=(selected?staffLink('grades','Report Card',context,'edi-btn')+staffLink('evaluation','Evaluation',context,'edi-btn'):'')+options;
  const dashboard=UI.overviewWidgets({
    performance:UI.performanceCard({title:classroom?.title,value:mean,scores:criterion,caption:'Nota oficial do Report Card',
      insightsHtml:insight('SEU PONTO FORTE',ordered[0])+insight('ONDE CONCENTRAR ESFORÇOS',ordered.at(-1)),
      actionHtml:selected?staffLink('grades','Report Card completo',context,'edi-text-btn'):''}),
    next:workspaceNextLesson(classes,'',true),
    calendar:UI.calendarCard({calendarHtml:overviewCalendar(activeLessons,studentId),countsHtml:UI.attendanceCounts(attendance),
      actionHtml:selected?staffLink('class-calendar','Abrir',context,'edi-text-btn'):''}),
    course:UI.courseAccess({title:classroom?.title||'Meus cursos',detail:classroom?[classroom.teacher_name,enrollmentId?'Matrícula '+enrollmentId:''].filter(Boolean).join(' · '):'',
      actionHtml:selected?staffLink('course','Entrar no curso',{record:selected},'edi-btn primary'):''})
  });
  const cards=Object.fromEntries(classes.map(item=>[item.id,{studentId,enrollment:enrolled.get(item.id)?.id,gradeValue:average(scoresFor(item.id))}]));
  return heading('',name,'',controls)+profileTabs+dashboard+panel('Turmas',courseCards(classes,cards),'edi-profile-classroom-panel');
}
function staffRecordPage(role){
  const id=role==='student'?studentId:teacherRecord;
  return heading('','Ficha cadastral')+personProfileTabs(role,id,role+'-record')
    +'<div id="academy-person-record" aria-busy="true"><p role="status">Carregando ficha…</p></div>';
}
async function mountPersonRecord(){
  const role=view==='student-record'?'student':'teacher',id=role==='student'?studentId:teacherRecord;
  const host=q('#academy-person-record'),route=role+'-record/'+encodeURIComponent(id);
  if(!host||view!==role+'-record'||data.user.role!=='admin')return;
  host.setAttribute('aria-busy','true');
  try{
    const result=await api(route);
    if(!host.isConnected)return;
    const person=result[role];let revision=result.revision,details=result.details;
    function showRecord(){
      host.innerHTML=personRecordView(role,person,details);
      q('[data-record-edit]',host).onclick=showEditor;
    }
    function showEditor(){
      host.innerHTML=`<form class="edi-panel academy-form academy-record-page academy-person-sheet" autocomplete="off">
        <div class="academy-record-read-header"><div><h2>Editar ficha</h2><p>${esc(person.name)} · ${esc(person.email)}</p></div></div>
        ${personRecordFields(role,details)}
        <div class="academy-record-save"><span class="edi-form-status" role="status" aria-live="polite"></span><button type="button" class="edi-btn" data-record-cancel>Cancelar</button><button type="submit" class="edi-btn primary">Salvar ficha</button></div></form>`;
      const form=q('form',host),button=q('[type=submit]',form),status=q('[role=status]',form),cancel=q('[data-record-cancel]',form);
      bindRecordFields(form);UI.bindSelects(form);
      cancel.onclick=()=>{showRecord();q('[data-record-edit]',host)?.focus()};
      q('input',form)?.focus();
      form.onsubmit=async event=>{
        event.preventDefault();if(button.disabled)return;
        button.disabled=true;cancel.disabled=true;button.setAttribute('aria-busy','true');status.textContent='';delete status.dataset.tone;
        try{
          const changes=Object.fromEntries(new FormData(form));
          const saved=await api(route,{method:'PUT',body:JSON.stringify({...changes,revision})});
          revision=saved.revision;details={...details,...changes};
          if(host.isConnected){showRecord();toast('Ficha cadastral salva.','complete');q('[data-record-edit]',host)?.focus();}
        }catch(error){if(host.isConnected){status.dataset.tone='error';status.textContent=error.message;if(error.message.includes('CPF'))toast(error.message,'error')}}
        finally{button.disabled=false;cancel.disabled=false;button.removeAttribute('aria-busy')}
      };
    }
    if(role==='teacher'&&routeSelection().editar==='1')showEditor();else showRecord();
  }catch(error){
    if(host.isConnected)host.innerHTML=`<p class="site-inline-feedback" data-tone="error" role="alert">${esc(error.message)}</p>${btn('retry-student-record','Tentar novamente')}`;
  }finally{host.removeAttribute('aria-busy')}
}
function easter(year){const a=year%19,b=Math.floor(year/100),c=year%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),month=Math.floor((h+l-7*m+114)/31),day=(h+l-7*m+114)%31+1;return new Date(Date.UTC(year,month-1,day))}
function addDays(date,days){const next=new Date(date);next.setUTCDate(next.getUTCDate()+days);return next}
function isoDay(date){return date.toISOString().slice(0,10)}
function brazilHolidays(year){const e=easter(year);return [...new Set([`${year}-01-01`,`${year}-04-21`,`${year}-05-01`,`${year}-09-07`,`${year}-10-12`,`${year}-11-02`,`${year}-11-15`,`${year}-11-20`,`${year}-12-25`,isoDay(addDays(e,-48)),isoDay(addDays(e,-47)),isoDay(addDays(e,-2)),isoDay(addDays(e,60))])].sort()}
function plannedDates(start,end,weekdaysList,excluded,count=35){const date=new Date(start+'T12:00:00Z'),last=new Date(end+'T12:00:00Z'),skip=new Set(excluded),wanted=new Set(weekdaysList),out=[];while(date<=last&&out.length<count){if(wanted.has(date.getUTCDay())&&!skip.has(isoDay(date)))out.push(isoDay(date));date.setUTCDate(date.getUTCDate()+1)}return out}
let calendarEditing='',planPick=null,calendarDrag=null,planningId=window.__MYID_STAFF_VIEW__==='planning-edit'?window.__MYID_STAFF_RECORD__||'':'',planningTab='details';
const planField=(form,name)=>q('[name="'+name+'"]',form);
function readPlanning(form){
  const start=planField(form,'startDate').value,end=planField(form,'endDate').value;
  let moves={};try{moves=JSON.parse(planField(form,'calendarMoves').value)}catch{}
  return {start,end,excluded:[...new Set(planField(form,'excludedDates').value.split(/\s+/).filter(Boolean))],moves,name:planField(form,'name').value};
}
let planningDraft=null;
function planningSnapshot(form){
  const model=readPlanning(form);
  return JSON.stringify({model,groups:Object.values(planningGroups),courses:qa('[name="courseTemplateId"]:checked',form).map(input=>input.value)});
}
function hasPlanningDraft(){
  return Boolean(planningDraft?.form.isConnected&&planningSnapshot(planningDraft.form)!==planningDraft.initial);
}
function allowPlanningExit(){
  if(!hasPlanningDraft())return true;
  if(!confirm('Há alterações no planejamento. Deseja sair sem salvar?'))return false;
  planningDraft=null;return true;
}
function termCourseIds(term){
  if(!term?.course_template_ids)return [];
  try{return JSON.parse(term.course_template_ids)||[]}catch{return []}
}
function formatPlanDate(date){
  return /^\d{4}-\d{2}-\d{2}$/.test(date||'')?date.split('-').reverse().join('/'):date||'';
}
function planningPage(){
  const terms=data.terms||[];
  const cards=terms.map(term=>{
    const total=termCourseIds(term).length;
    const scope=term.course_template_ids===null?'Todos os cursos':total?total+(total===1?' curso vinculado':' cursos vinculados'):'Sem cursos vinculados';
    const calendars=groupsForPlan(term).map(group=>group.title);
    return workspaceTile(term.name,[formatPlanDate(term.start_date)+' a '+formatPlanDate(term.end_date),scope,...calendars],staffLink('planning-edit','Abrir planejamento',{record:term.id},'edi-btn'),'academy-planning-tile');
  });
  cards.push(`<a class="academy-course-card edi-course-tile academy-planning-tile academy-planning-new" href="${esc(staffPath('planning-edit'))}" data-context-view="planning-edit">
    <svg width="42" height="42" viewBox="0 0 48 48" fill="none" aria-hidden="true"><path d="M24 8v32M8 24h32" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>
    <h2>Criar planejamento</h2></a>`);
  return heading('','Planejamento')+`<p class="semester-guide">Defina o período, vincule os cursos e configure os calendários que poderão ser usados nas turmas.</p><div class="academy-course-grid academy-term-grid">${cards.join('')}</div>`;
}
let planningGroups={};
const defaultPlanGroups=[{title:'Segunda e quarta',days:[1,3]},{title:'Terça e quinta',days:[2,4]}];
const calendarGroupKey=days=>[...days].sort((a,b)=>a-b).join('-');
const planTabs=()=>[['details','Período e cursos'],['holidays','Feriados e folgas'],...Object.entries(planningGroups).map(([key,group])=>[key,group.title])];
function renderPlanTabs(){
  return planTabs().map(([key,label])=>`<button type="button" class="edi-btn" data-action="plan-tab" data-tab="${key}" aria-pressed="${key===planningTab}">${esc(label)}</button>`).join('')
    +'<button type="button" class="edi-btn" data-action="new-plan-group" aria-label="Adicionar calendário" title="Adicionar calendário">+</button>';
}
function addPlanGroup(){
  const days=['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'];
  openForm('Adicionar calendário',`<label>Nome<input name="title" maxlength="60" placeholder="Ex. Sábado" required></label><fieldset><legend>Dias da semana</legend><div class="academy-checks">${days.map((day,index)=>`<label><input type="checkbox" name="day" value="${index}"><span>${day}</span></label>`).join('')}</div></fieldset><button class="edi-btn primary">Adicionar calendário</button>`,form=>{
    const selected=form.getAll('day').map(Number),key=calendarGroupKey(selected),title=form.get('title').trim();
    if(!selected.length||!title)throw new Error('Informe o nome e selecione os dias.');
    if(planningGroups[key])throw new Error('Já existe um calendário com esses dias.');
    if(Object.keys(planningGroups).length>=12)throw new Error('O planejamento permite até 12 grades.');
    planningGroups[key]={title,days:selected};return key;
  },key=>{q('.planner-tabs').innerHTML=renderPlanTabs();switchPlanTab(key)},{refresh:false});
}
function removePlanGroup(key){
  const group=planningGroups[key],form=q('#planning-form');
  if(!group||!form||!confirm('Excluir a grade '+group.title+' deste planejamento?'))return;
  const word=['CALENDÁRIO','PERÍODO','SEMESTRE'][crypto.getRandomValues(new Uint8Array(1))[0]%3];
  openForm('Excluir grade',`<p>As remarcações desta grade serão removidas ao salvar o planejamento.</p><label class="academy-confirm-check"><input type="checkbox" name="acknowledged" required> Confirmo a exclusão da grade</label><label>Digite <strong>${word}</strong><input name="word" required autocomplete="off"></label><button class="edi-btn danger">Excluir grade</button>`,fields=>{
    if(fields.get('word').trim().toUpperCase()!==word)throw new Error('Confira a palavra de confirmação.');
    const {moves}=readPlanning(form);delete moves[key];delete planningGroups[key];
    planField(form,'calendarMoves').value=JSON.stringify(moves);
  },()=>{q('.planner-tabs').innerHTML=renderPlanTabs();switchPlanTab('details')},{refresh:false});
}
function planningEditor(){
  const term=(data.terms||[]).find(item=>item.id===planningId);
  const back=staffLink('planning','Planejamentos',{},'edi-btn');
  if(planningId&&!term)return heading('','Planejamento','',back)+empty('Planejamento não encontrado.');
  const [currentYear,currentMonth]=schoolDay(new Date()).split('-').map(Number);
  const second=currentMonth>=2&&currentMonth<=7;
  const year=currentMonth>=8?currentYear+1:currentYear;
  const start=term?.start_date||year+(second?'-08-01':'-02-01'),end=term?.end_date||year+(second?'-12-31':'-06-30');
  let excluded=[],groups=defaultPlanGroups,moves={};try{excluded=JSON.parse(term?.excluded_dates||'[]');groups=JSON.parse(term?.calendar_groups||'null')??defaultPlanGroups;moves=JSON.parse(term?.calendar_moves||'{}')}catch{}
  planningGroups=Object.fromEntries(groups.map(group=>[calendarGroupKey(group.days),group]));
  if(moves['S/Q']){moves['1-3']??=moves['S/Q'];delete moves['S/Q']}if(moves['T/Q']){moves['2-4']??=moves['T/Q'];delete moves['T/Q']}
  if(!planTabs().some(([key])=>key===planningTab))planningTab='details';
  const selected=new Set(termCourseIds(term));
  const courses=(data.courseTemplates||[]).map(item=>`<label><input type="checkbox" name="courseTemplateId" value="${esc(item.id)}" ${selected.has(item.id)?'checked':''}><span>${esc(item.title)}</span></label>`).join('');
  return heading('',term?.name||'Novo planejamento','',back)+`<form id="planning-form" class="planner-editor">
    <input type="hidden" name="id" value="${esc(term?.id||'')}"><input type="hidden" name="calendarMoves" value="${esc(JSON.stringify(moves))}">
    <div class="planner-toolbar"><nav class="planner-tabs" aria-label="Seções do planejamento">${renderPlanTabs()}</nav></div>
    <section id="planning-details" class="edi-panel planner-section">
      <div class="academy-form-grid"><label>Nome do período<input name="name" placeholder="Ex. Primeiro semestre de ${year}" value="${esc(term?.name||'')}" required></label>
      <label>Início<input name="startDate" type="date" value="${esc(start)}" required></label><label>Fim<input name="endDate" type="date" value="${esc(end)}" required></label></div>
      <fieldset class="planner-courses"><legend>Cursos vinculados</legend>
      <p>O calendário vale para as turmas dos cursos selecionados que começam neste período.</p>${term&&term.course_template_ids===null?'<p>Este calendário anterior estava sem escopo. Selecione os cursos para migrá-lo.</p>':''}
      <div class="academy-checks">${courses||'<p>Nenhum curso cadastrado.</p>'}</div></fieldset>
    </section>
    <div id="planning-output" class="planning-calendars"></div>
    <section id="planning-holidays" class="edi-panel planner-section" hidden>
      <div class="edi-panel-heading"><h2>Adicionar feriados e folgas</h2></div><p>As folgas valem para todos os calendários deste planejamento.</p>
      <div class="academy-holiday-actions"><div><label>Data<input type="date" name="holidayDate"></label>${btn('add-planning-day','Adicionar folga')}</div>
      <div><label>Ano<input type="number" name="holidayYear" min="1900" max="2200" value="${esc(start.slice(0,4))}"></label>${btn('load-holidays','Adicionar feriados nacionais')}</div></div>
      <label>Datas sem aula<textarea name="excludedDates" rows="3" placeholder="Uma data por linha">${esc(excluded.join('\n'))}</textarea></label>
    </section>
    <div class="planner-feedback academy-planner-save"><p id="planning-note" role="status" aria-live="polite"></p><button class="edi-btn primary" type="button" data-action="save-plan">Salvar calendário</button></div>
    </form>`;
}
function switchPlanTab(tab){
  if(!planTabs().some(([key])=>key===tab))return;
  if(planningTab!==tab){calendarEditing='';planPick=null}planningTab=tab;
  for(const button of qa('[data-action="plan-tab"]'))button.setAttribute('aria-pressed',String(button.dataset.tab===tab));
  q('#planning-details').hidden=tab!=='details';
  q('#planning-holidays').hidden=tab!=='holidays';
  updatePlanningPreview();
}
function monthKeys(start,end){
  const out=[],cursor=new Date(start+'T12:00:00Z'),last=new Date(end+'T12:00:00Z');
  cursor.setUTCDate(1);
  while(cursor<=last&&out.length<18){out.push(cursor.toISOString().slice(0,7));cursor.setUTCMonth(cursor.getUTCMonth()+1)}
  return out;
}
function gridMonth(key){
  const [year,month]=key.split('-').map(Number);
  return {first:new Date(Date.UTC(year,month-1,1)).getUTCDay(),total:new Date(Date.UTC(year,month,0)).getUTCDate(),
    title:new Date(Date.UTC(year,month-1,1)).toLocaleDateString('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'})};
}
function calendarIndex(dates){
  return new Map(dates.map((item,index)=>typeof item==='string'
    ?[item,{sequence:index+1}]:[item.day||schoolDay(item.scheduled_at),{sequence:item.sequence,lesson:item.id?item:null,origin:item.origin}]));
}
function monthGrid(key,dates,excluded,interactive=false,selectedId='',mode='',scope='',start='',end=''){
  const {first,total,title}=gridMonth(key),index=calendarIndex(dates),skips=new Set(excluded);
  const cells=Array(first).fill('<span class="academy-calendar-empty"></span>');
  for(let day=1;day<=total;day++){
    const date=key+'-'+String(day).padStart(2,'0'),entry=index.get(date),lesson=entry?.lesson;
    const editable=Boolean(['holidays','moves'].includes(mode)&&date>=start&&date<=end);
    const selected=Boolean(lesson&&lesson.id===selectedId||planPick?.scope===scope&&planPick?.date===date);
    const action=editable?'plan-date':interactive&&lesson?mode==='class'||mode==='view'?'open-calendar-lesson':'select-attendance-lesson':'';
    const draggable=Boolean(mode==='moves'&&entry||mode==='class'&&lesson?.status==='scheduled');
    const tag=action?'button':'div';
    const details=[date,entry?'Aula '+entry.sequence:'',skips.has(date)?'Feriado ou folga':''].filter(Boolean).join(' · ');
    cells.push(`<${tag} class="academy-plan-day ${entry?'has-class':''} ${skips.has(date)?'is-excluded':''} ${selected?'is-selected':''}"
      ${action?`type="button" data-action="${action}" aria-label="${details}"`:''} data-date="${date}" data-origin="${entry?.origin||''}" data-lesson="${esc(lesson?.id||'')}" data-plan-group="${esc(scope)}" ${draggable?'draggable="true"':''}><strong>${day}</strong>${entry?`<span>${entry.sequence}</span>`:''}</${tag}>`);
  }
  return `<section class="academy-month"><h3>${esc(title)}</h3><div class="academy-month-grid">${['D','S','T','Q','Q','S','S'].map(label=>`<b>${label}</b>`).join('')}${cells.join('')}</div></section>`;
}
function plannedGroup(model,key){
  const group=planningGroups[key];
  return plannedDates(model.start,model.end,group.days,model.excluded).map((origin,index)=>({origin,day:model.moves[key]?.[origin]||origin,sequence:index+1}));
}
function planCalendar(key,model,mode){
  const items=plannedGroup(model,key),title=esc(planningGroups[key].title);
  const actions=`<button type="button" class="edi-btn" data-action="print-plan" data-group="${key}">Gerar PDF</button><button type="button" class="edi-btn" data-action="image-plan" data-group="${key}">Baixar PNG</button>`;
  return `<article class="edi-panel academy-plan"><div class="academy-panel-head"><div><h2>${title}</h2><span class="academy-badge">${items.length}/35 encontros</span></div><div class="planning-actions">${btn('toggle-calendar-edit',mode==='moves'?'Encerrar edição':'Editar calendário',`data-scope="${esc(key)}"`)}${actions}${btn('delete-plan-group','Excluir grade',`data-group="${esc(key)}"`,'edi-btn danger')}</div></div>
    ${mode==='moves'?'<p class="planner-edit-notice" role="status">Edição ativa. Selecione uma aula e a nova data, ou arraste. Salve para aplicar.</p>':''}<div class="academy-months">${monthKeys(model.start,model.end).map(month=>monthGrid(month,items,model.excluded,false,'',mode,key,model.start,model.end)).join('')}</div></article>`;
}
function updatePlanningPreview(form=q('#planning-form')){
  const output=q('#planning-output');if(!form||!output)return;
  if(planningTab==='details'){output.innerHTML='';return}
  const model=readPlanning(form);
  if(!model.start||!model.end||model.start>model.end){output.innerHTML=empty('Confira as datas em Período e cursos.');return}
  if(planningTab==='holidays'){
    const editing=calendarEditing==='holidays';
    output.innerHTML=`<div class="edi-panel academy-plan"><div class="academy-panel-head"><h2>Feriados e folgas</h2>${btn('toggle-calendar-edit',editing?'Encerrar edição':'Editar calendário','data-scope="holidays"')}</div>${editing?'<p class="planner-edit-notice" role="status">Selecione um dia para marcar ou retirar a folga. Salve para aplicar.</p>':''}<div class="academy-months">${monthKeys(model.start,model.end).map(month=>monthGrid(month,[],model.excluded,false,'',editing?'holidays':'','holidays',model.start,model.end)).join('')}</div></div>`;
    return;
  }
  output.innerHTML=planCalendar(planningTab,model,calendarEditing===planningTab?'moves':'');
}
function editPlanDate(cell){
  const form=q('#planning-form'),mode=planningTab==='holidays'?'holidays':'moves',model=readPlanning(form),{date,planGroup:scope,origin}=cell.dataset;
  if(mode==='holidays'){
    const dates=new Set(model.excluded);
    if(dates.has(date))dates.delete(date);else dates.add(date);
    planField(form,'excludedDates').value=[...dates].sort().join('\n');
    for(const group of Object.values(model.moves))for(const key of Object.keys(group))if(key===date||group[key]===date)delete group[key];
    prunePlanMoves(form,model.moves);
  }else if(mode==='moves'){
    if(planPick?.scope===scope){const picked=planPick;planPick=null;movePlanDate(scope,picked.origin,date);}
    else if(origin)planPick={scope,origin,date};
  }
  updatePlanningPreview(form);
  qa('[data-action="plan-date"]').find(item=>item.dataset.planGroup===scope&&item.dataset.date===date)?.focus();
}
function prunePlanMoves(form,moves=readPlanning(form).moves){
  const model=readPlanning(form);
  for(const [key,group] of Object.entries(moves)){
    if(!planningGroups[key])continue;
    const base=new Set(plannedDates(model.start,model.end,planningGroups[key].days,model.excluded));
    for(const [origin,destination] of Object.entries(group))if(!base.has(origin)||destination<model.start||destination>model.end||model.excluded.includes(destination))delete group[origin];
  }
  planField(form,'calendarMoves').value=JSON.stringify(moves);
}
function movePlanDate(key,origin,destination){
  const form=q('#planning-form'),model=readPlanning(form);
  if(destination<model.start||destination>model.end||model.excluded.includes(destination))return toast('Escolha um dia do semestre fora dos feriados.','error');
  if(plannedGroup(model,key).some(item=>item.origin!==origin&&item.day===destination))return toast('Já há uma aula nessa data.','error');
  model.moves[key]||={};
  if(origin===destination)delete model.moves[key][origin];else model.moves[key][origin]=destination;
  planField(form,'calendarMoves').value=JSON.stringify(model.moves);
  updatePlanningPreview(form);
  toast('Data alterada. Salve o planejamento.');
}
document.addEventListener('dragstart',event=>{
  const cell=event.target.closest('.academy-plan-day[draggable="true"]');
  if(!cell||!event.dataTransfer)return;
  calendarDrag={...cell.dataset,classId:cell.closest('[data-class-calendar]')?.dataset.classCalendar};
  event.dataTransfer.effectAllowed='move';
  event.dataTransfer.setData('text/plain',cell.dataset.date);
});
document.addEventListener('dragend',()=>{calendarDrag=null});
function validCalendarDrop(cell){return cell&&calendarDrag&&(calendarDrag.classId?cell.closest('[data-class-calendar]')?.dataset.classCalendar===calendarDrag.classId:cell.dataset.planGroup===calendarDrag.planGroup&&Boolean(cell.dataset.action));}
document.addEventListener('dragover',event=>{if(validCalendarDrop(event.target.closest('.academy-plan-day')))event.preventDefault()});
document.addEventListener('drop',event=>{
  const cell=event.target.closest('.academy-plan-day');
  if(!validCalendarDrop(cell))return;
  event.preventDefault();
  const source=calendarDrag;calendarDrag=null;planPick=null;
  if(source.date===cell.dataset.date)return;
  if(source.classId)moveLesson(source.lesson,cell.dataset.date);else movePlanDate(source.planGroup,source.origin,cell.dataset.date);
});
function planningCanvas(model,key){
  const months=monthKeys(model.start,model.end),items=calendarIndex(plannedGroup(model,key)),skips=new Set(model.excluded);
  const canvas=document.createElement('canvas');canvas.width=1654;canvas.height=1170;
  const ctx=canvas.getContext('2d'),cols=months.length<=2?2:months.length<=6?3:4,rows=Math.max(1,Math.ceil(months.length/cols));
  const margin=50,gap=20,top=168,width=(canvas.width-margin*2-gap*(cols-1))/cols,height=(canvas.height-top-margin-gap*(rows-1))/rows;
  ctx.fillStyle='#fff7fb';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle='#85062f';ctx.fillRect(0,0,canvas.width,112);
  ctx.fillStyle='#ffffff';ctx.font='bold 42px Arial';ctx.fillText(planningGroups[key].title,margin,54,canvas.width*.54);
  ctx.font='19px Arial';ctx.fillText(formatPlanDate(model.start)+' a '+formatPlanDate(model.end),margin,84);
  ctx.fillStyle='#85062f';ctx.font='bold 18px Arial';ctx.fillText(items.size+' de 35 encontros',margin,143);
  ctx.fillStyle='#ffffff';
  ctx.textAlign='right';ctx.font='24px Arial';ctx.fillText(model.name,canvas.width-margin,56,canvas.width*.37);ctx.textAlign='left';
  for(const [i,month] of months.entries()){
    const x=margin+i%cols*(width+gap),y=top+Math.floor(i/cols)*(height+gap),{first,total,title}=gridMonth(month),column=(width-22)/7,row=(height-57)/6;
    ctx.beginPath();ctx.roundRect(x,y,width,height,14);ctx.fillStyle='#ffffff';ctx.fill();ctx.strokeStyle='#e7c5d0';ctx.stroke();
    ctx.fillStyle='#85062f';ctx.font='bold 20px Arial';ctx.fillText(title,x+11,y+24);
    ctx.font='14px Arial';ctx.textAlign='center';
    ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'].forEach((label,day)=>ctx.fillText(label,x+11+(day+.5)*column,y+44));
    for(let day=1;day<=total;day++){
      const date=month+'-'+String(day).padStart(2,'0'),entry=items.get(date),skip=skips.has(date),position=first+day-1;
      const dx=x+11+position%7*column,dy=y+51+Math.floor(position/7)*row;
      ctx.fillStyle=skip?'#f7d7a4':entry?'#a80b42':'#f8f0f4';ctx.beginPath();ctx.roundRect(dx+2,dy+2,column-4,row-4,5);ctx.fill();
      ctx.fillStyle=entry&&!skip?'white':'#351d2b';ctx.font='bold '+Math.min(22,row*.45)+'px Arial';ctx.fillText(String(day),dx+column/2,dy+row*(entry&&row>43?.48:.63));
      if(entry&&row>43){ctx.font='14px Arial';ctx.fillText('Aula '+entry.sequence,dx+column/2,dy+row*.8);}
    }
    ctx.textAlign='left';
  }
  ctx.fillStyle='#5d2942';ctx.font='17px Arial';for(const [i,[color,label]] of [['#a80b42','Encontro de aula'],['#f7d7a4','Feriado ou folga']].entries()){const x=margin+i*220;ctx.fillStyle=color;ctx.fillRect(x,canvas.height-31,14,14);ctx.fillStyle='#5d2942';ctx.fillText(label,x+22,canvas.height-19);}
  return canvas;
}
function exportPlanning(key,print=false){
  const form=q('#planning-form');if(!form||!planningGroups[key]||!form.reportValidity())return;
  const model=readPlanning(form);
  if(!monthKeys(model.start,model.end).length)return toast('Confira o período do semestre.','error');
  const canvas=planningCanvas(model,key),filename=planningGroups[key].title.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||key;
  if(!print){
    canvas.toBlob(blob=>{
      if(!blob)return toast('Não foi possível gerar a imagem.','error');
      const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='planejamento-'+filename+'.png';link.click();
      setTimeout(()=>URL.revokeObjectURL(url),2000);
    },'image/png');
    return;
  }
  const sheet=document.createElement('div');sheet.className='planning-print-sheet';sheet.hidden=true;
  const image=document.createElement('img');image.alt=planningGroups[key].title;sheet.append(image);document.body.append(sheet);
  const previousTitle=document.title;
  const cleanup=()=>{sheet.remove();document.body.classList.remove('printing-single-plan');document.title=previousTitle};
  image.onload=()=>{document.title='Planejamento - '+filename;document.body.classList.add('printing-single-plan');window.addEventListener('afterprint',cleanup,{once:true});window.print()};
  image.onerror=cleanup;image.src=canvas.toDataURL('image/png');
}
function lessonCalendar(items,selectedId){if(!items.length)return '';const months=[...new Set(items.map(x=>schoolDay(x.scheduled_at).slice(0,7)))];return `<div class="edi-panel attendance-calendar"><div class="academy-panel-head"><h2>Calendário da turma</h2><span class="academy-save-note">Selecione uma aula</span></div><div class="academy-months">${months.map(key=>monthGrid(key,items,[],true,selectedId)).join('')}</div></div>`}
function openTask(){
  const due=new Date(Date.now()+7*86400000);
  due.setHours(18,0,0,0);
  const local=new Date(due.getTime()-due.getTimezoneOffset()*60000).toISOString().slice(0,16);
  const kinds=`<fieldset class="academy-task-fields"><legend>Tipo de tarefa</legend><div class="academy-checks"><label><input type="checkbox" name="kinds" value="report_card">Report Card</label><label><input type="checkbox" name="kinds" value="evaluation">Evaluation</label></div></fieldset>`;
  openForm('Nova tarefa',`<p class="academy-helper">Cada tarefa será atribuída ao professor da turma selecionada.</p>${enrollmentChoices([],true)}${kinds}<label>Etapa do Report Card<select name="reportPeriod"><option value="1">Report Card 1</option><option value="2">Report Card 2</option></select></label><label>Liberar em<input name="releaseAt" type="datetime-local"><small>Se vazio, a tarefa aparece imediatamente. O Evaluation mensal entra no primeiro dia do mês seguinte.</small></label><label>Prazo<input name="dueAt" type="datetime-local" value="${local}" required></label><label>Título<input name="title" placeholder="Opcional"></label><button class="edi-btn primary">Atribuir tarefa</button>`,f=>api('staff-tasks',{method:'POST',body:JSON.stringify({courseIds:f.getAll('courseIds'),kinds:f.getAll('kinds'),reportPeriod:f.get('reportPeriod'),releaseAt:f.get('releaseAt'),dueAt:f.get('dueAt'),title:f.get('title')})}));
}
function openGradeSettings(){openForm('Critérios do Report Card',`<div class="grade-settings">${(data.gradeSettings||[]).map(x=>`<fieldset><legend>${esc(x.label)}</legend><input type="hidden" name="category" value="${x.category}"><label>Nota máxima<input name="maxScore" type="number" min="1" max="100" value="${x.max_score}"></label><label>Peso<input name="weight" type="number" min="1" max="10" value="${x.weight}"></label></fieldset>`).join('')}</div><button class="edi-btn primary">Salvar critérios</button>`,()=>{const rows=qa('fieldset',q('#academy-form')).map(row=>({category:q('[name="category"]',row).value,maxScore:q('[name="maxScore"]',row).value,weight:q('[name="weight"]',row).value}));return api('grade-settings',{method:'POST',body:JSON.stringify({items:rows})})})}
async function saveReportCard(){
  const classroom=course(courseId),student=courseStudents(classroom?.id)[reportStudentIndex],form=q('#report-card-form');
  if(!classroom||!student||!form||form.dataset.locked==='true')return;
  if(!form.reportValidity())throw new Error('Confira o intervalo permitido para cada nota.');
  const scores=Object.fromEntries(reportSettings().map(setting=>[setting.category,form.elements['score-'+setting.category].value]).filter(([,value])=>value!==''));
  return api('report-cards',{method:'POST',body:JSON.stringify({courseId:classroom.id,studentId:student.student_id,period:reportPeriod,scores,comment:form.elements.comment.value.trim()})});
}
async function saveReportAction(button,publish){
  if(busy)return;
  const targetCourse=courseId,targetPeriod=reportPeriod,targetStudent=reportStudentIndex;
  busy=true;button.disabled=true;button.setAttribute('aria-busy','true');
  try{
    const saved=await saveReportCard();
    if(publish){
      await api('report-card-publish-class',{method:'POST',body:JSON.stringify({courseId:targetCourse,period:targetPeriod})});
      await load(true);
      toast('Report Card da turma enviado.','complete');
    }else{
      if(view==='grades'&&courseId===targetCourse&&reportPeriod===targetPeriod&&reportStudentIndex===targetStudent)reportStudentIndex=Math.min(courseStudents(courseId).length-1,reportStudentIndex+1);
      if(saved?.card&&Array.isArray(saved.grades)){
        data.reportCards=(data.reportCards||[]).filter(card=>card.id!==saved.card.id).concat(saved.card);
        data.grades=data.grades.filter(grade=>grade.report_card_id!==saved.card.id).concat(saved.grades);
        if(view==='grades'&&courseId===targetCourse)render(true);
      }else if(saved)await load(true);
      if(saved)toast(saved.status==='ready'?'Report Card concluído.':'Rascunho salvo.',saved.status==='ready'?'complete':'success');
    }
  }finally{busy=false;button.disabled=false;button.removeAttribute('aria-busy')}
}
async function saveEvaluation(){const c=course(courseId),students=courseStudents(c?.id),student=students[evaluationStudentIndex],form=q('#evaluation-form');if(!c||!student||!form)return;const payload=Object.fromEntries(new FormData(form));if(!form.reportValidity())throw new Error('Revise as notas da Evaluation.');return api('evaluations',{method:'POST',body:JSON.stringify({...payload,courseId:c.id,studentId:student.student_id})});}
async function saveEvaluationAction(button){
  if(busy)return;
  if(button.dataset.sent==='true'){evaluationStudentIndex++;render(true);return}
  const targetCourse=courseId,targetMonth=evaluationMonth;
  busy=true;button.disabled=true;button.setAttribute('aria-busy','true');
  try{
    const saved=await saveEvaluation();
    if(view==='evaluation'&&courseId===targetCourse&&evaluationMonth===targetMonth)evaluationStudentIndex=Math.min(courseStudents(courseId).length-1,evaluationStudentIndex+1);
    if(saved?.evaluation){
      data.evaluations.push(saved.evaluation);
      if(saved.taskCompleted)for(const task of data.tasks||[])if(task.kind==='evaluation'&&task.course_id===targetCourse&&task.evaluation_month===targetMonth){task.status='completed';task.completed_at=saved.evaluation.published_at;}
      if(view==='evaluation'&&courseId===targetCourse)render(true);
    }else if(saved)await load(true);
    if(saved?.taskCompleted)toast('Evaluation de '+monthLabel(targetMonth)+' concluído para a turma.','complete');
    else toast('Evaluation salva.','complete');
  }finally{busy=false;button.disabled=false;button.removeAttribute('aria-busy')}
}
const classViews=new Set(['grades','evaluation','attendance','analytics','library','course','lesson','curriculum','class-calendar']);
let lessonId='',workspaceTarget=null,teacherRecord=['teacher-profile','teacher-record'].includes(window.__MYID_STAFF_VIEW__)?window.__MYID_STAFF_RECORD__||'':'';
function viewSelections(){
  try{return JSON.parse(sessionStorage.getItem('myid-staff-views:'+data.user.id)||'{}')||{}}catch{return {}}
}
function restoreSelection(explicit={}){
  if(!data||!classViews.has(view))return;
  const selection={...viewSelections()[view],...explicit};
  if(view==='library'){libraryCourse=selection.curso||'';return}
  const selected=data.courses.find(item=>item.id===selection.turma);
  courseId=selected?.id||(['analytics','library'].includes(view)?'':data.courses[0]?.id||'');
  const students=courseStudents(courseId);
  const index=Math.max(0,students.findIndex(item=>item.student_id===selection.aluno));
  if(view==='grades'){reportStudentIndex=index;reportPeriod=Number(selection.periodo)===2?2:1;}
  if(view==='evaluation'){
    evaluationStudentIndex=index;evaluationMonth=selection.mes||'';
    if(explicit.pendencia==='1'){
      const sent=new Set(data.evaluations.filter(item=>item.course_id===courseId&&item.period===evaluationMonth).map(item=>item.student_id));
      evaluationStudentIndex=Math.max(0,students.findIndex(item=>!sent.has(item.student_id)));
    }
  }
  if(view==='analytics')analyticsFilters={professor:data.user.role==='admin'?selection.professor||'':'',dias:selection.dias||'',curso:selection.curso||''};
  if(view==='attendance')attendanceLesson=selection.aula||'';
  if(view==='lesson')lessonId=selection.aula||'';
}
function routeSelection(){
  const hash=(location.hash||'').split('?')[1];
  return hash?Object.fromEntries(new URLSearchParams(hash)):{};
}
function rememberSelection(){
  if(!classViews.has(view))return;
  const students=courseStudents(courseId);
  const person=view==='grades'?students[reportStudentIndex]?.student_id:view==='evaluation'?students[evaluationStudentIndex]?.student_id:'';
  const lesson=view==='attendance'?attendanceLesson:view==='lesson'?lessonId:'';
  const selection=view==='library'?{curso:libraryCourse}:{turma:courseId||'',aluno:person||'',aula:lesson||'',...(view==='grades'?{periodo:String(reportPeriod)}:view==='evaluation'?{mes:evaluationMonth}:view==='analytics'?analyticsFilters:{})};
  try{sessionStorage.setItem('myid-staff-views:'+data.user.id,JSON.stringify({...viewSelections(),[view]:selection}))}catch{}
  if((location.hash||'').split('?')[0].split('/')[3]===view){
    const url=staffPath(view,view==='course'?{record:courseId}:selection);
    if('/'+location.hash!==url)globalThis.history?.replaceState(null,'',url);
  }
}
function staffPath(target,selection={}){
  const query=new URLSearchParams();
  for(const [key,value] of Object.entries(selection))if(value&&key!=='record')query.set(key,value);
  const record=selection.record?'/'+encodeURIComponent(selection.record):'';
  return '/#/my-id/workspace/'+target+record+(query.toString()?'?'+query:'');
}
function staffLink(target,label,selection={},className='academy-context-link'){
  return `<a class="${className}" href="${esc(staffPath(target,selection))}" data-context-view="${target}">${esc(label)}</a>`;
}
function render(preserveScroll=false){if(!data)return;const scrollY=preserveScroll?window.scrollY:0;const formScroll=preserveScroll?q('.report-form')?.scrollTop:0;const rosterScroll=preserveScroll?q('.report-students')?.scrollTop:0;if(view==='users')view='enrollments';if(!roleCanOpen(data.user.role,view))view='overview';renderShell();let html;switch(view){case'tasks':html=tasksPage();break;case'profile':html=staffProfile();break;case'settings':html=staffSettings();break;case'enrollments':html=enrollmentsPage();break;case'enrollment-student':html=studentEnrollmentPage();break;case'programs':html=programsPage();break;case'planning':html=planningPage();break;case'planning-edit':html=planningEditor();break;case'course-template':html=courseTemplatePage();break;case'courses':html=coursesPage();break;case'course':html=coursePage();break;case'lesson':html=lessonPage();break;case'teacher-profile':html=teacherProfilePage();break;case'curriculum':html=curriculumPage();break;case'class-calendar':html=classCalendarPage();break;case'library':html=libraryPage();break;case'attendance':html=attendancePage();break;case'calendar':html=calendarPage();break;case'grades':html=gradesPage();break;case'evaluation':html=evaluationPage();break;case'assignments':html=assignmentPage();break;case'analytics':html=analyticsPage();break;case'student-profile':html=studentProfilePage();break;case'student-record':html=staffRecordPage('student');break;case'teacher-record':html=staffRecordPage('teacher');break;case'new-student':html=registrationPage('student');break;case'new-teacher':html=registrationPage('teacher');break;default:html=teacherOverview()}screen.innerHTML=html;if(['student-record','teacher-record'].includes(view))void mountPersonRecord();rememberSelection();bindView();bindRegistration();UI.bindSelects(app);UI.bindPdfCovers(screen);bindOverviewWidgets();UI.bindCountdowns(screen);UI.bindAcademyAvatar(q('[data-academy-avatar]',screen),url=>{data.user.avatar_url=url;renderShell()});bindStudentEnrollment();if(view==='planning-edit'&&q('#planning-form')){const form=q('#planning-form');switchPlanTab(planningTab);planningDraft={form,initial:planningSnapshot(form)};form.onsubmit=event=>{event.preventDefault();void savePlanning(event.currentTarget)};}if(formScroll&&q('.report-form'))q('.report-form').scrollTop=formScroll;if(rosterScroll&&q('.report-students'))q('.report-students').scrollTop=rosterScroll;window.scrollTo(0,scrollY)}
let workspaceRequest;
async function load(preserveScroll=false){
  const initial=!data;
  if(initial)screen.innerHTML=UI.loading();
  const boot=initial?window.__MYID_STAFF_BOOT__:null;
  if(boot){
    delete window.__MYID_STAFF_BOOT__;
    const result=await boot.bootstrap;
    if(result.error)throw Object.assign(new Error(result.error),{status:result.status});
    if(!['teacher','admin'].includes(result.value?.user?.role))throw Object.assign(new Error('Acesse novamente com sua conta da equipe.'),{status:401});
    data=result.value;
  }else{
    workspaceRequest??=api('data').finally(()=>{workspaceRequest=null;});
    data=await workspaceRequest;
  }
  if(initial){const selection=workspaceTarget||routeSelection();if(view==='new-student')registrationClass=selection.turma||'';restoreSelection(view==='course'&&courseId?{...selection,turma:courseId}:selection);workspaceTarget=null}
  render(preserveScroll);
}
function navigateStaff(next,preserveScroll=false,selection={}){
  if(hasRegistrationDraft()&&next===view&&(next!=='new-student'||(selection.turma||'')===registrationClass))return true;
  if(hasPlanningDraft()&&next===view&&(selection.record||'')===planningId)return true;
  if(!allowRegistrationExit()||!allowPlanningExit())return false;
  if(attendanceDirty&&view==='attendance'&&!confirm('Há alterações de presença não salvas. Deseja sair sem salvar?'))return false;
  attendanceDraft.clear();attendanceDirty=false;
  view=next;
  if(view!=='overview')editingWidgets=false;
  if(view==='planning-edit'){planningId=selection.record||'';planningTab='details';}
  if(selection.record&&view==='course-template')courseTemplateId=selection.record;
  if(selection.record&&['student-profile','enrollment-student','student-record'].includes(view))studentId=selection.record;
  if(['teacher-profile','teacher-record'].includes(view))teacherRecord=selection.record||'';
  if(view==='new-student')registrationClass=selection.turma||'';
  restoreSelection(view==='course'&&selection.record?{...selection,turma:selection.record}:selection);
  const record={course:courseId,'course-template':courseTemplateId,'student-profile':studentId,'enrollment-student':studentId,'student-record':studentId,'teacher-profile':teacherRecord,'teacher-record':teacherRecord,'planning-edit':planningId}[view];
  globalThis.history?.replaceState(null,'',staffPath(view,{...selection,record}));
  closeAccountMenu();app.classList.remove('sidebar-open');q('.edi-mobile-menu')?.setAttribute('aria-expanded','false');if(data.scope==='overview'&&view!=='overview'){void load(preserveScroll).catch(showLoadError);return true;}render(preserveScroll);return true;
}
document.addEventListener('click',event=>{
  const link=event.target.closest('[data-context-view]');
  if(!link||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  event.preventDefault();
  if(dialog.open&&dialog.contains(link))dialog.close();
  const hash=new URL(link.href,location.origin||'https://example.test').hash;
  const [path,query]=hash.split('?');
  const record=path.split('/')[4];
  navigateStaff(link.dataset.contextView,false,{...Object.fromEntries(new URLSearchParams(query)),record:record?decodeURIComponent(record):''});
});
function bindView(){paintAttendanceFeedback();const preview=q('#staff-preview-course');if(preview)preview.onchange=()=>{previewClass=preview.value;render(true)};qa('[data-view]').forEach(b=>b.onclick=e=>{e.preventDefault();e.stopPropagation();navigateStaff(b.dataset.view)});[['attendance-course','attendance'],['grade-course','grades'],['evaluation-course','evaluation'],['assignment-course','assignments'],['calendar-course','calendar'],['analytics-course','analytics']].forEach(([id,page])=>{const el=q('#'+id);if(el)el.onchange=()=>{if(page==='attendance'&&attendanceDirty&&!confirm('Há alterações de presença não salvas. Deseja trocar de turma?')){el.value=courseId;return}courseId=el.value;attendanceDraft.clear();attendanceDirty=false;attendanceLesson='';reportStudentIndex=0;evaluationStudentIndex=0;view=page;globalThis.history?.replaceState(null,'',staffPath(page));render(true)}});for(const select of qa('[data-analytics-filter]'))select.onchange=()=>{analyticsFilters[select.dataset.analyticsFilter]=select.value;render(true)};const evaluationSelect=q('#evaluation-month');if(evaluationSelect)evaluationSelect.onchange=()=>{evaluationMonth=evaluationSelect.value;render(true)};const lessonSelect=q('#attendance-lesson');if(lessonSelect)lessonSelect.onchange=()=>renderAttendanceRows(lessonSelect.value);const search=q('#library-search'),libraryPicker=q('#library-course');if(search&&libraryPicker){const refresh=()=>{q('#library-results').innerHTML=libraryResults(search.value);UI.bindPdfCovers(q('#library-results'))};UI.bindSearch(search,refresh);libraryPicker.onchange=()=>{libraryCourse=libraryPicker.value;rememberSelection();refresh()};}const profile=q('#profile-form');if(profile)profile.onsubmit=async e=>{e.preventDefault();try{const values=Object.fromEntries(new FormData(profile));const result=await api('profile',{method:'POST',body:JSON.stringify(values)});if(result.reauthenticate){sessionStorage.removeItem('myid-login-mode');location.replace('/#/entrar');return;}data.user={...data.user,name:values.name,email:values.email};render();toast('Perfil atualizado.')}catch(err){toast(err.message,'error')}}}
async function savePlanning(form){
  const button=q('[data-action="save-plan"]',form),status=q('#planning-note',form);
  if(button.disabled)return;
  const model=readPlanning(form);
  if(!model.name.trim()||!model.start||!model.end||model.start>model.end){switchPlanTab('details');toast('Confira o nome e as datas do período.','error');return}
  const payload={id:planField(form,'id').value,name:model.name,startDate:model.start,endDate:model.end,excludedDates:model.excluded,calendarMoves:model.moves,calendarGroups:Object.values(planningGroups),courseTemplateIds:qa('[name="courseTemplateId"]:checked',form).map(input=>input.value)};
  const savedSnapshot=planningSnapshot(form);
  button.disabled=true;
  status.dataset.tone='pending';status.textContent='Salvando planejamento…';
  try{
    const result=await api('terms',{method:'POST',body:JSON.stringify(payload)});
    planField(form,'id').value=result.id;
    if(planningDraft?.form===form)planningDraft.initial=savedSnapshot;
    const savedTerm={id:result.id,name:payload.name,start_date:payload.startDate,end_date:payload.endDate,excluded_dates:JSON.stringify(payload.excludedDates),calendar_moves:JSON.stringify(payload.calendarMoves),calendar_groups:JSON.stringify(payload.calendarGroups),course_template_ids:JSON.stringify(payload.courseTemplateIds),active:1};
    data.terms=[savedTerm,...(data.terms||[]).filter(term=>term.id!==result.id)].sort((a,b)=>b.start_date.localeCompare(a.start_date));
    if(view==='planning-edit'&&q('#planning-form')===form){planningId=result.id;globalThis.history?.replaceState(null,'',staffPath(view,{record:planningId}));q('.edi-heading h1').textContent=payload.name;}
    const dates=new Map((result.lessonUpdates||[]).map(item=>[item.id,item.stamp]));
    for(const lesson of data.lessons)if(dates.has(lesson.id)){
      lesson.scheduled_at=dates.get(lesson.id);
      delete lesson.attendance_opens_at;
    }
    for(const task of data.tasks||[]){const id=task.id.slice('attendance-'.length);if(task.kind==='attendance'&&task.status==='pending'&&dates.has(id))task.due_at=dates.get(id)}
    const message=!payload.courseTemplateIds.length?'Planejamento salvo sem cursos vinculados.':'Planejamento salvo · '+result.updatedCourses+' turmas recalculadas'+(result.skippedCourses?' · '+result.skippedCourses+' sem ajuste':'');
    status.dataset.tone='success';status.textContent=message;
    toast(message);
  }catch(error){
    status.dataset.tone='error';status.textContent=error.message;
    toast(error.message,'error');
  }finally{button.disabled=false}
}

document.addEventListener('input',event=>{if(event.target.closest('#planning-form')){const form=event.target.closest('#planning-form');if(event.target.name!=='name')prunePlanMoves(form);updatePlanningPreview(form)}});
function renderAttendanceRows(lessonId){
  if(lessonId===attendanceLesson)return;
  if(attendanceDirty&&!confirm('Há alterações de presença não salvas. Deseja trocar de aula?')){
    q('#attendance-lesson').value=attendanceLesson;
    return;
  }
  attendanceLesson=lessonId;attendanceDraft.clear();attendanceDirty=false;
  globalThis.history?.replaceState(null,'',staffPath('attendance'));render(true);
}
function paintAttendanceRow(studentId){
  const mark=q(`[data-action="mark-attendance"][data-student="${CSS.escape(studentId)}"]`),row=mark?.closest('tr');
  if(!row)return;
  const status=attendanceStatus(attendanceLesson,studentId),badge=q('.academy-badge',row);
  badge.className='academy-badge '+attendanceTone(status);
  badge.textContent=attendanceLabels[status]||'Sem registro';
  for(const button of qa('[data-action="mark-attendance"]',row)){
    const active=button.dataset.status===status;
    button.classList.toggle('active',active);
    button.setAttribute('aria-pressed',String(active));
  }
}
function paintAttendanceFeedback(message=''){
  const save=q('[data-action="save-attendance"]'),note=q('#attendance-feedback');
  if(view!=='attendance'||!save||!note)return;
  const lesson=selectedAttendanceLesson();
  save.disabled=!lesson||!attendanceDirty||Boolean(attendanceSaving);
  save.textContent=attendanceSaving?'Salvando…':'Salvar chamada';
  const feedback=!lesson?'Selecione uma aula.':attendanceSaving?
    'Salvando chamada…':message||(attendanceDirty?'Alterações não salvas':'Sem alterações');
  if(note.textContent!==feedback)note.textContent=feedback;
}
function markAttendance(studentId,status){
  attendanceDraft.set(`${attendanceLesson}:${studentId}`,status);
  attendanceDirty=true;
  paintAttendanceRow(studentId);
}
async function saveAttendance(){
  if(attendanceSaving||!attendanceDirty)return;
  const lessonId=attendanceLesson,cid=courseId,owner=data;
  const prefix=lessonId+':';
  const entries=[...attendanceDraft].filter(([key])=>key.startsWith(prefix))
    .map(([key,status])=>({studentId:key.slice(prefix.length),status}));
  if(!entries.length)return;
  attendanceSaving=true;
  paintAttendanceFeedback();
  const stillViewing=()=>data===owner&&view==='attendance'&&courseId===cid&&attendanceLesson===lessonId;
  let message='';
  try{
    const result=await api('attendance-batch',{method:'POST',body:JSON.stringify({lessonId,entries})});
    for(const entry of entries){
      const found=owner.attendance.find(row=>row.lesson_id===lessonId&&row.student_id===entry.studentId);
      if(found)found.status=entry.status;
      else owner.attendance.push({lesson_id:lessonId,student_id:entry.studentId,status:entry.status});
    }
    if(result.taskCompleted){
      const task=(owner.tasks||[]).find(item=>item.id==='attendance-'+lessonId);
      if(task){task.status='completed';task.completed_at=new Date().toISOString();}
    }
    if(stillViewing()){
      for(const {studentId,status} of entries){
        const key=prefix+studentId;
        if(attendanceDraft.get(key)===status)attendanceDraft.delete(key);
        paintAttendanceRow(studentId);
      }
      attendanceDirty=attendanceDraft.size>0;
      message=attendanceDirty?'Há novas alterações para salvar.':result.taskCompleted?'Chamada concluída':'Chamada salva';
      taskFeedback('attendance',cid,result.taskCompleted&&attendanceHasEnded(selectedAttendanceLesson()),'Chamada salva.',lessonId);
    }
  }catch(error){
    if(stillViewing()){message='Não foi possível salvar a chamada.';toast(error.message,'error');}
  }finally{
    attendanceSaving=false;
    paintAttendanceFeedback(stillViewing()?message:'');
  }
}
function openForm(title,body,onSubmit,afterSave,{refresh=true}={}){dialogBody.innerHTML='<h2>'+title+'</h2><form class="academy-form" id="academy-form">'+body+'</form>';dialog.showModal();bindDependentFields();UI.bindSelects(dialog);const form=q('#academy-form');bindEnrollmentPicker(form);const file=form.querySelector('input[type="file"]'),titleInput=form.querySelector('[name="title"]');if(file&&titleInput)file.addEventListener('change',()=>{if(!titleInput.value&&file.files?.[0])titleInput.value=file.files[0].name.replace(/\.[^.]+$/,'')});form.onsubmit=async e=>{e.preventDefault();if(busy)return;const submit=form.querySelector('button[type="submit"],button:not([type])');busy=true;const label=submit?.textContent;if(submit){submit.disabled=true;submit.textContent='Salvando…';}try{const result=await onSubmit(new FormData(form));afterSave?.(result);dialog.close();if(refresh)await load(true);toast('Tudo salvo.')}catch(err){toast(err.message,'error');}finally{busy=false;if(submit){submit.disabled=false;submit.textContent=label;}}};}
const options=(items,value,label)=>items.map(x=>`<option value="${x[value]}">${esc(x[label])}</option>`).join('');
function bindDependentFields(){const form=q('#academy-form');if(!form)return;const field=form.querySelector('[name="courseId"]');if(!field)return;const update=()=>{const cid=field.value,student=form.querySelector('[name="studentId"]'),lesson=form.querySelector('[name="lessonId"]');if(student)student.innerHTML=courseStudents(cid).map(s=>'<option value="'+esc(s.student_id)+'">'+esc(s.student_name)+'</option>').join('');if(lesson)lesson.innerHTML='<option value="">Sem aula específica</option>'+lessons(cid).map(l=>'<option value="'+esc(l.id)+'">'+esc(l.title)+'</option>').join('');};field.addEventListener('change',update);update();}
function courseSelect(selected=courseId){return `<label>Turma<select name="courseId" required>${data.courses.map(c=>`<option value="${c.id}" ${c.id===selected?'selected':''}>${esc(c.title)}</option>`).join('')}</select></label>`}
function studentSelect(cid=courseId,selected=''){return `<label>Aluno<select name="studentId" required>${courseStudents(cid).map(s=>`<option value="${s.student_id}" ${s.student_id===selected?'selected':''}>${esc(s.student_name)}</option>`).join('')}</select></label>`}

function openEnrollment(cid=courseId) {
  const classroom=data.courses.find(item=>item.id===cid&&item.status==='active');
  if(!classroom){toast('A turma não está ativa.','error');return}
  const students=(data.users||[]).filter(item=>item.role==='student'&&Number(item.active)!==0&&!courseStudents(cid).some(entry=>entry.student_id===item.id));
  if(!students.length){openStudentCreate([cid]);return}
  openForm('Incluir aluno', `${UI.searchField({label:'Buscar aluno',placeholder:'Nome ou e-mail',labelVisible:true,attrs:{id:'class-enrollment-search'}})}<label>Aluno<select name="studentId" required>${options(students,'id','name')}</select></label>
    <div class="academy-task-actions"><button class="edi-btn primary">Matricular nesta turma</button><button class="edi-btn" type="button" data-action="new-student" data-course="${esc(cid)}">Cadastrar aluno</button></div>`,
    f=>{
      const id=f.get('studentId');
      const activeClasses=new Set(data.courses.filter(item=>item.status==='active').map(item=>item.id));
      const enrolled=data.enrollments.filter(item=>item.student_id===id&&item.status==='active'&&activeClasses.has(item.course_id)).map(item=>item.course_id);
      return api('enrollment-manage',{method:'POST',body:JSON.stringify({studentId:id,courseIds:[...enrolled,cid]})});
    });
  const search=q('#class-enrollment-search'),select=q('#academy-form [name="studentId"]');
  UI.bindSearch(search,query=>{const term=UI.normalizeSearch(query);const matches=students.filter(item=>UI.normalizeSearch(item.name+' '+item.email).includes(term));
    select.innerHTML=matches.length?options(matches,'id','name'):'<option value="">Nenhum aluno encontrado</option>';
  });
}
function openLesson(cid=courseId){const local=new Date(Date.now()+86400000).toISOString().slice(0,16);openForm('Planejar uma aula extra',courseSelect(cid)+`<label>Título<input name="title" required placeholder="Revisão · Conversação"></label><label>Resumo<textarea name="summary"></textarea></label><div class="academy-form-grid"><label>Data e hora<input name="scheduledAt" type="datetime-local" value="${local}" required></label><label>Duração<input name="durationMinutes" type="number" value="75" min="15" max="240"></label></div><button class="academy-primary edi-btn primary">Adicionar ao calendário</button>`,f=>api('lessons',{method:'POST',body:JSON.stringify(Object.fromEntries(f))}))}
function openMaterial(cid=courseId){const classroom=data.courses.find(c=>c.id===cid),selectedTemplate=(view==='library'&&libraryCourse)||classroom?.course_template_id||data.courseTemplates?.[0]?.id,templates=data.courseTemplates||[];openForm('Adicionar à biblioteca',`<label>Curso<select name="courseTemplateId">${templates.map(t=>`<option value="${t.id}" ${t.id===selectedTemplate?'selected':''}>${esc(t.title)}</option>`).join('')}</select></label><label>Aula do curso<select name="lessonTemplateId"></select></label><div class="academy-form-grid"><label>Formato<select name="kind"><option value="pdf">PDF</option><option value="video">Vídeo</option><option value="link">Link</option></select></label><label>Título<input name="title" required></label></div><label>Descrição<textarea name="description"></textarea></label><label>Arquivo PDF ou vídeo<input name="file" type="file" accept="application/pdf,video/*"></label><label>Ou link HTTPS<input name="externalUrl" type="url" placeholder="https://youtube.com/..."></label><button class="academy-primary edi-btn primary">Publicar para o curso</button>`,f=>api('template-materials',{method:'POST',body:f}));const courseField=q('#academy-form [name="courseTemplateId"]'),lessonField=q('#academy-form [name="lessonTemplateId"]'),sync=()=>{lessonField.innerHTML='<option value="">Material geral do curso</option>'+data.lessonTemplates.filter(l=>l.course_template_id===courseField.value).map(l=>`<option value="${l.id}">${String(l.sequence).padStart(2,'0')} · ${esc(l.title)}</option>`).join('')};courseField?.addEventListener('change',sync);sync()}
function openGrade(studentId=''){const c=course(courseId);if(!c){toast('Nenhuma turma disponível.','error');return;}openForm('Lançar nota',courseSelect(c.id)+studentSelect(c.id,studentId)+UI.fields([{name:'category',label:'Critério',type:'select',value:'oral',options:Object.entries(categories()).map(([value,label])=>({value,label}))},{name:'title',label:'Avaliação',placeholder:'Teste oral 2',required:true},{name:'score',label:'Nota',type:'number',min:0,max:10,step:.1,required:true}])+UI.field({name:'note',label:'Comentário',type:'textarea'})+UI.button({labelHtml:'Salvar no Report Card',variant:'primary',attrs:{type:'submit'}}),f=>{const payload=Object.fromEntries(f),setting=(data.gradeSettings||[]).find(x=>x.category===payload.category);payload.maxScore=setting?.max_score||10;payload.weight=setting?.weight||1;return api('grades',{method:'POST',body:JSON.stringify(payload)})});}
function openEvaluation(){const c=course(courseId);if(!c){toast('Nenhuma turma disponível.','error');return;}const criteria={fluency:'Fluência',pronunciation:'Pronúncia',vocabulary:'Vocabulário',grammar:'Gramática',participation:'Participação',homework:'Homework'};openForm('Publicar Evaluation',courseSelect(c.id)+studentSelect(c.id)+UI.field({name:'period',label:'Período',required:true,value:new Date().toLocaleDateString('pt-BR',{month:'long',year:'numeric'})})+UI.fields(Object.entries(criteria).map(([name,label])=>({name,label,type:'number',value:8,min:0,max:10,step:.1,required:true})))+UI.field({name:'comment',label:'Feedback do professor',type:'textarea',required:true})+UI.button({labelHtml:'Publicar Evaluation',variant:'primary',attrs:{type:'submit'}}),f=>api('evaluations',{method:'POST',body:JSON.stringify(Object.fromEntries(f))}));}
function openAssignment(){openForm('Criar dever de casa',courseSelect()+`<label>Aula<select name="lessonId"><option value="">Sem aula específica</option>${data.lessons.filter(l=>l.course_id===courseId).map(l=>`<option value="${l.id}">${esc(l.title)}</option>`).join('')}</select></label><label>Título<input name="title" required></label><label>Instruções<textarea name="instructions" required></textarea></label><div class="academy-form-grid"><label>Prazo<input name="dueAt" type="datetime-local" required></label><label>Valor máximo<input name="maxScore" type="number" min="1" max="100" value="10"></label></div><button class="academy-primary edi-btn primary">Publicar para a turma</button>`,f=>api('assignments',{method:'POST',body:JSON.stringify(Object.fromEntries(f))}))}
document.addEventListener('click',event=>{
  const button=event.target.closest('[data-action]'),action=button?.dataset.action;
  if(!['select-attendance-lesson','open-student','attendance-all','mark-attendance','save-attendance'].includes(action))return;
  event.preventDefault();
  event.stopImmediatePropagation();
  if(action==='select-attendance-lesson'){renderAttendanceRows(button.dataset.lesson);return;}
  if(action==='open-student'){studentId=button.dataset.student;navigateStaff('student-profile');return;}
  if(view!=='attendance'||button.disabled||!selectedAttendanceLesson())return;
  if(action==='save-attendance'){void saveAttendance();return;}
  if(action==='attendance-all'){
    for(const student of courseStudents(courseId))markAttendance(student.student_id,'present');
  }else markAttendance(button.dataset.student,button.dataset.status);
  paintAttendanceFeedback();
},true);
document.addEventListener('click',async e=>{const b=e.target.closest('[data-action]');if(!b){if(!e.target.closest('.edi-account-anchor'))closeAccountMenu();return;}const action=b.dataset.action;e.preventDefault();try{if(action==='retry-student-record')return await mountStudentRecord();if(action==='retry-workspace')return boot();if(action==='account-menu'){toggleAccountMenu(b);return}if(action==='profile'||action==='settings'){navigateStaff(action);return}if(action==='menu'){const open=app.classList.toggle('sidebar-open');q('.edi-mobile-menu')?.setAttribute('aria-expanded',String(open));return}if(action==='edit-sidebar-order'||action==='finish-sidebar-order'){editingSidebar=action==='edit-sidebar-order'&&!editingSidebar;if(q('#academy-registration')||q('#planning-form'))renderShell();else render(true);if(editingSidebar&&window.matchMedia?.('(max-width:760px)').matches)app.classList.add('sidebar-open');return}if(action==='collapse-sidebar'){const collapsed=!app.classList.contains('sidebar-collapsed');if(writePreference('myid-staff-collapsed',collapsed)){closeAccountMenu();renderShell()};return}if(action==='theme'){setTheme(document.documentElement.dataset.theme==='dark'?'light':'dark');return}if(action==='close-dialog'){dialog.close();return}if(action==='logout'){if(!allowRegistrationExit()||!allowPlanningExit())return;closeAccountMenu();try{await api('auth',{method:'DELETE'})}finally{sessionStorage.removeItem('myid-login-mode');UI.clearNotifications();location.replace('/')}return}if(action==='go-view'){navigateStaff(b.dataset.id);return}if(action==='new-task')return openTask();if(action==='cancel-staff-task'){if(!confirm('Cancelar esta pendência?'))return;await api('staff-task-cancel',{method:'POST',body:JSON.stringify({id:b.dataset.id})});await load(true);toast('Pendência cancelada.');return;}if(action==='grade-settings')return openGradeSettings();if(action==='report-period'){reportPeriod=Number(b.dataset.period);render(true);return}if(action==='report-student'){reportStudentIndex=Number(b.dataset.index);render(true);return}if(action==='report-prev'){reportStudentIndex=Math.max(0,reportStudentIndex-1);render(true);return}if(action==='report-next'||action==='publish-class')return await saveReportAction(b,action==='publish-class');if(action==='evaluation-student'){evaluationStudentIndex=Number(b.dataset.index);render(true);return}if(action==='evaluation-prev'){evaluationStudentIndex=Math.max(0,evaluationStudentIndex-1);render(true);return}if(action==='evaluation-next'){return await saveEvaluationAction(b)}if(action==='new-plan-group')return addPlanGroup();if(action==='delete-plan-group')return removePlanGroup(b.dataset.group);if(action==='toggle-calendar-edit'){calendarEditing=calendarEditing===b.dataset.scope?'':b.dataset.scope;planPick=null;calendarDrag=null;if(view==='planning-edit')updatePlanningPreview();else render(true);return}if(action==='plan-tab'){switchPlanTab(b.dataset.tab);return}if(action==='save-plan'){return savePlanning(b.closest('form'))}if(action==='add-planning-day'){const form=b.closest('form'),date=planField(form,'holidayDate').value,model=readPlanning(form);if(!date||date<model.start||date>model.end)return toast('Escolha uma data do período.','error');planField(form,'excludedDates').value=[...new Set([...model.excluded,date])].sort().join('\n');planField(form,'holidayDate').value='';prunePlanMoves(form);updatePlanningPreview();return}if(action==='load-holidays'){const form=q('#planning-form'),model=readPlanning(form),start=Number(model.start.slice(0,4)),end=Number(model.end.slice(0,4));if(!start||!end||end<start||end-start>2)return toast('Confira o período do semestre.','error');const holidays=[];const year=Number(planField(form,'holidayYear').value);if(!Number.isInteger(year)||year<start||year>end)return toast('Escolha um ano dentro do período.','error');b.disabled=true;try{const response=await fetch('https://brasilapi.com.br/api/feriados/v1/'+year,{signal:AbortSignal.timeout(6000)});if(!response.ok)throw new Error();const records=await response.json();holidays.push(...records.map(item=>item.date).filter(day=>/^\d{4}-\d{2}-\d{2}$/.test(day)));if(!holidays.length)throw new Error()}catch{holidays.push(...brazilHolidays(year));toast('BrasilAPI indisponível. Foram usadas as datas do calendário local.')}finally{b.disabled=false}planField(form,'excludedDates').value=[...new Set([...readPlanning(form).excluded,...holidays.filter(day=>day>=model.start&&day<=model.end)])].sort().join('\n');prunePlanMoves(form);updatePlanningPreview(form);return}if(action==='plan-date'){editPlanDate(b);return}if(action==='print-plan'||action==='image-plan'){exportPlanning(b.dataset.group,action==='print-plan');return}if(action==='open-calendar-lesson'){if(calendarEditing==='class:'+courseId&&data.lessons.find(item=>item.id===b.dataset.lesson)?.status==='scheduled')return moveLesson(b.dataset.lesson);navigateStaff('lesson',false,{turma:courseId,aula:b.dataset.lesson});return}if(action==='view-template'){courseTemplateId=b.dataset.id;navigateStaff('course-template');return}if(action==='edit-template')return editCourseTemplate(b.dataset.id);if(action==='new-template-material')return openTemplateMaterial(b.dataset.id);if(action==='open-course'){navigateStaff('course',false,{record:b.dataset.id});return}if(action==='new-course')return openNewCourse(b.dataset.plan||'');if(action==='edit-class-settings'&&data.user.role==='admin')return editClassSettings(b.dataset.course);if(action==='new-enrollment')return openEnrollment(b.dataset.course);if(action==='archive-template')return await archiveTemplate(b.dataset.id);if(action==='archive-class')return await archiveClass(b.dataset.course);if(action==='standardize-class')return standardizeClass(b.dataset.course);if(action==='cancel-lesson'){if(!confirm('Excluir esta aula do calendário? A pendência de chamada será removida.'))return;await api('lesson-cancel',{method:'POST',body:JSON.stringify({lessonId:b.dataset.lesson})});navigateStaff('course',false,{record:courseId});await load(true);toast('Aula removida do calendário.');return}if(action==='move-lesson')return moveLesson(b.dataset.lesson);if(action==='new-lesson')return openLesson(b.dataset.course);if(action==='new-material')return openMaterial(b.dataset.course);if(action==='new-grade')return openGrade(b.dataset.student);if(action==='new-evaluation')return openEvaluation();if(action==='new-assignment')return openAssignment();if(action==='delete-material'){if(confirm('Remover este material da biblioteca?')){await api('materials/'+b.dataset.id,{method:'DELETE'});await load();toast('Material removido.')}return}if(action==='submit-assignment'){await api('submissions',{method:'POST',body:JSON.stringify({assignmentId:b.dataset.id})});await load();view='assignments';toast('Atividade marcada como entregue.')}}catch(err){toast(err.message,'error')}});
document.addEventListener('keydown',event=>{if(event.key==='Escape')closeAccountMenu()});
document.addEventListener('click',event=>{const link=event.target.closest('#academy-nav [data-view]');if(!link)return;event.preventDefault();event.stopPropagation();navigateStaff(link.dataset.view)},true);
window.addEventListener('beforeunload',event=>{if(!attendanceDirty&&!hasRegistrationDraft()&&!hasPlanningDraft())return;event.preventDefault();event.returnValue='';});


window.MyIDAcademy={guardRegistrationHash,open(next='overview',record=''){const selection={...routeSelection(),record};if(data){if(view!==next||record||Object.keys(routeSelection()).length)navigateStaff(next,true,selection)}else{view=next;workspaceTarget=next==='course'&&record?{...selection,turma:record}:selection;if(next==='course-template')courseTemplateId=record;if(['student-profile','enrollment-student','student-record'].includes(next))studentId=record;if(['teacher-profile','teacher-record'].includes(next))teacherRecord=record;if(next==='planning-edit')planningId=record}}};
function showLoadError(error){
  login.hidden=true;app.hidden=false;
  const action=error.status===401?'<a href="/#/entrar" class="edi-btn primary">Entrar novamente</a>':'<button class="edi-btn primary" data-action="retry-workspace">Tentar novamente</button>';
  screen.innerHTML='<div class="academy-error"><h2>Não foi possível abrir seu painel</h2><p>'+esc(error.message)+'</p>'+action+'</div>';
}
async function boot(){
  try{
    const role=window.__MYID_STAFF_BOOT__?.role||(await api('auth')).user?.role;
    if(role==='student'){sessionStorage.setItem('myid-login-mode','student');location.replace('/#/my-id');return}
    if(!['teacher','admin'].includes(role)){location.replace('/#/entrar');return}
    login.hidden=true;app.hidden=false;
    await load();
  }catch(error){
    showLoadError(error);
  }
}
boot();
})();
