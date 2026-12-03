import {
  AcademyError, academyBindings, academyJson, academyLogin, academyLogout, assertAcademyOrigin,
  assertTeacherCourse, canAccessMaterial, currentAcademyUser, loadAcademyData, requireAcademyUser, hashPassword,
  verifyPassword, limitAcademyAuth,
  classTitle, classCode, saveTemplateMaterial, scheduledLessonWrites, attendanceTaskStatement, syncTemplateMaterialsToCourse, rescheduleCoursesForTerm, ensureAttendanceTasks, lessonDates, termCalendarMoves, termForCourse, evaluationWindowSelect, evaluationMonths, evaluationPeriodAliases, evaluationDueAt, archiveChallenge, verifyArchiveChallenge,
} from '../../../../academy/index';
import {academyStudentState} from '../../../../academy/student';
import {canPerform,evaluationCriteria,gradeCategories,classDefaults} from '../../../../academy/policy';
import {idOk,clean,number,body,localDateTime} from '../../../../academy/validation';
import {enrollByEmail,requireEnrollment,requireLesson,publishHomework,gradeHomework,submitHomework} from '../../../../academy/services';
import {unitPlan} from '../../../../academy/curriculum';
import {saveStudentPreferences} from '../../../../academy/student-preferences';
import {personRecord, recordTable} from '../../../../academy/person-record';
import {recordAttendance} from '../../../../academy/attendance';
import {deleteCourseMaterial,materialForm,materialResponse,materialSource} from '../../../../academy/materials';
import {publishClassReportCards} from '../../../../academy/report-cards';

async function activeClassIds(db: D1Database, value: unknown) {
  if (!Array.isArray(value) || value.some(id => typeof id !== 'string' || !idOk(id))) {
    throw new AcademyError('Seleção de turmas inválida.');
  }
  const ids = [...new Set<string>(value)];
  if (ids.length > 20) throw new AcademyError('Selecione no máximo 20 turmas.');
  if (ids.length) {
    const classes = await db.prepare(`SELECT id FROM academy_courses WHERE status='active' AND id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all();
    if (classes.results.length !== ids.length) throw new AcademyError('Uma das turmas selecionadas não está disponível.', 409);
  }
  return ids;
}

function newEnrollment(db: D1Database, studentId: string, courseId: string, now: string) {
  return [
    db.prepare("INSERT INTO academy_enrollments(id,course_id,student_id,status,joined_at) SELECT ?,?,?,'active',? WHERE NOT EXISTS (SELECT 1 FROM academy_enrollments WHERE course_id=? AND student_id=?)").bind(crypto.randomUUID(), courseId, studentId, now, courseId, studentId),
    db.prepare("INSERT INTO academy_submissions(id,assignment_id,student_id,status,feedback) SELECT lower(hex(randomblob(16))),a.id,?,'pending','' FROM academy_assignments a WHERE a.course_id=? AND NOT EXISTS (SELECT 1 FROM academy_submissions s WHERE s.assignment_id=a.id AND s.student_id=?)").bind(studentId, courseId, studentId),
  ];
}

function validCalendarDay(day:string) {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return false;
  const date=new Date(day+'T12:00:00Z');
  return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===day;
}
const legacyGroups=[{title:'Segunda e quarta',days:[1,3]},{title:'Terça e quinta',days:[2,4]}];
function calendarGroups(raw:unknown){
  if(!Array.isArray(raw)||raw.length>12)throw new AcademyError('Revise as grades de dias do planejamento.');
  const result:Record<string,{title:string;days:number[]}>={};
  for(const item of raw){
    if(!Array.isArray(item?.days)||item.days.some((day:unknown)=>!Number.isInteger(day)||Number(day)<0||Number(day)>6))throw new AcademyError('Selecione dias da semana válidos.');
    const days=[...new Set<number>(item.days)].sort((a,b)=>a-b),title=clean(item.title,60),key=days.join('-');
    if(!key||!title||result[key])throw new AcademyError('Preencha o nome e use uma combinação de dias diferente.');
    result[key]={title,days};
  }
  return result;
}
function calendarMoves(raw:unknown,start:string,end:string,excluded:string[],groups:ReturnType<typeof calendarGroups>){
  const aliases:Record<string,string>={'1-3':'S/Q','2-4':'T/Q'};
  const input=raw&&typeof raw==='object'?raw as Record<string,unknown>:{};
  const result:Record<string,Record<string,string>>={};
  for(const [key,{days:weekdays}] of Object.entries(groups)){
    const value=input[key]??input[aliases[key]];
    const base=lessonDates(start,weekdays,'12:00',35,excluded,end).map(date=>date.slice(0,10));
    const moves:Record<string,string>={};
    if(value&&typeof value==='object'){
      for(const [origin,destination] of Object.entries(value)){
        if(!base.includes(origin)||typeof destination!=='string'||!validCalendarDay(destination)||destination<start||destination>end||excluded.includes(destination))
          throw new AcademyError('Revise as aulas remarcadas: as datas precisam estar dentro do semestre e fora dos feriados.');
        if(origin!==destination)moves[origin]=destination;
      }
    }
    if(new Set(base.map(day=>moves[day]||day)).size!==base.length)throw new AcademyError('Duas aulas ficaram no mesmo dia. Revise as remarcações.');
    result[key]=moves;
  }
  return JSON.stringify(result);
}

export const dynamic = 'force-dynamic';

function selectedCalendar(term:{calendar_groups:string|null},key:string){
  const groups=calendarGroups(JSON.parse(term.calendar_groups||'null')??legacyGroups);
  const group=groups[key];
  if(!group)throw new AcademyError('Escolha um calendário cadastrado no planejamento.',409);
  return group.days;
}
const result = (error: unknown) => error instanceof AcademyError ? academyJson({ error: error.message }, error.status) : academyJson({ error: 'Não foi possível concluir a operação.' }, 500);

export async function GET(request: Request, { params }: { params: Promise<{ resource: string[] }> }) {
  try {
    const { resource } = await params;
    if (!Array.isArray(resource) || !resource.length || resource.length > 2) throw new AcademyError('Consulta inválida.');
    if (resource[0] === 'auth') {
      const user = await currentAcademyUser(request);
      return academyJson({ user });
    }
    const user = await requireAcademyUser(request);
    if(resource[0]==='student-state'){
      if(user.role!=='student')throw new AcademyError('Área exclusiva do aluno.',403);
      return academyJson(await academyStudentState(user));
    }
    if (resource[0] === 'data') {
      const overview=new URL(request.url).searchParams.get('scope')==='overview'&&user.role!=='student';
      const data=await loadAcademyData(user,overview);
      return academyJson(overview?{...data,scope:'overview'}:data);
    }
    if (['file','template-file'].includes(resource[0]) && idOk(resource[1])) {
      if(resource[0]==='template-file'&&user.role!=='admin')throw new AcademyError('Acesso restrito à administração.',403);
      const row=resource[0]==='file'?await canAccessMaterial(user,resource[1]):await academyBindings().db.prepare('SELECT title,kind,external_url,object_key,mime_type,size_bytes FROM academy_template_materials WHERE id=?').bind(resource[1]).first<Record<string,unknown>>();
      if(!row)throw new AcademyError('Material não encontrado.',404);
      return await materialResponse(row, academyBindings().bucket, request);
    }
    throw new AcademyError('Consulta não encontrada.', 404);
  } catch (error) { return result(error); }
}

export async function POST(request: Request, { params }: { params: Promise<{ resource: string[] }> }) {
  try {
    assertAcademyOrigin(request);
    const { resource } = await params;
    const action = resource?.[0];
    if (action === 'auth') {
      const payload = await body(request);
      return await academyLogin(clean(payload.username, 200), clean(payload.password, 500), new URL(request.url).protocol === 'https:',request);
    }
    const user = await requireAcademyUser(request);
    if(!canPerform(user.role,action))throw new AcademyError('Seu perfil não tem permissão para esta ação.',403);
    const { db, bucket } = academyBindings();
    const now = new Date().toISOString();

    if(action==='profile'){
      const p=await body(request),name=clean(p.name,160),email=clean(p.email,200).toLowerCase(),avatarUrl=clean(p.avatarUrl,1000),password=clean(p.password,200);
      if(!name||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new AcademyError('Informe nome e e-mail válidos.');
      if(avatarUrl&&!/^https:\/\//i.test(avatarUrl))throw new AcademyError('A imagem do perfil deve usar um endereço HTTPS.');
      if(password&&password.length<10)throw new AcademyError('A nova senha deve ter pelo menos 10 caracteres.');
      const account=await db.prepare('SELECT email,password_hash FROM academy_users WHERE id=? AND active=1').bind(user.id).first<{email:string;password_hash:string|null}>();
      if(!account)throw new AcademyError('Conta não encontrada.',404);
      const changingCredentials=Boolean(password||email!==account.email);
      if(changingCredentials){
        await limitAcademyAuth('profile',user.id,request);
        const current=typeof p.currentPassword==='string'?p.currentPassword:'';
        if(!current||current.length>500||!account.password_hash||!await verifyPassword(current,account.password_hash))throw new AcademyError('Confirme sua senha atual para alterar o e-mail ou a senha.',403);
        if(email!==account.email&&await db.prepare('SELECT id FROM academy_users WHERE email=? AND id<>?').bind(email,user.id).first())throw new AcademyError('Este e-mail já está em uso.',409);
        const [saved]=await db.batch([
          db.prepare('UPDATE academy_users SET name=?,email=?,avatar_url=CASE WHEN ? THEN avatar_url ELSE ? END,password_hash=? WHERE id=? AND active=1 AND email=? AND password_hash=?').bind(name,email,p.avatarUrl===undefined?1:0,avatarUrl||null,password?await hashPassword(password):account.password_hash,user.id,account.email,account.password_hash),
          db.prepare("INSERT INTO academy_audit(id,actor_id,action,occurred_at) SELECT ?,?,'profile.credentials_changed',? WHERE changes()>0").bind(crypto.randomUUID(),user.id,now),
          db.prepare('DELETE FROM academy_sessions WHERE user_id=? AND changes()>0').bind(user.id),
        ]);
        if(!saved.meta.changes)throw new AcademyError('Os dados da conta mudaram. Atualize a página e tente novamente.',409);
        return academyJson({ok:true,reauthenticate:true});
      }else await db.prepare('UPDATE academy_users SET name=?,avatar_url=CASE WHEN ? THEN avatar_url ELSE ? END WHERE id=? AND active=1').bind(name,p.avatarUrl===undefined?1:0,avatarUrl||null,user.id).run();
      return academyJson({ok:true});
    }

    if(action==='users'){
      const p=await body(request),email=clean(p.email,200).toLowerCase(),name=clean(p.name,160),role=clean(p.role,20),password=clean(p.password,200);
      if(!/^\S+@\S+\.\S+$/.test(email)||!name||!['teacher','student'].includes(role)||password.length<10)throw new AcademyError('Informe nome, e-mail, perfil e senha de pelo menos 10 caracteres.');
      const courseIds = role === 'student' && p.courseIds !== undefined ? await activeClassIds(db, p.courseIds) : [];
      const details=p.record===undefined?null:personRecord(p.record);
      const id = crypto.randomUUID();
      const passwordHash = await hashPassword(password);
      const account = db.prepare('INSERT INTO academy_users(id,email,name,role,password_hash,active,created_at) VALUES(?,?,?,?,?,1,?)').bind(id,email,name,role,passwordHash,now);
      const {table,key}=recordTable(role==='student'?'student':'teacher');
      const record=details?db.prepare(`INSERT INTO ${table}(${key},details,revision,updated_at) VALUES(?,?,1,?)`).bind(id,JSON.stringify(details),now):null;
      await db.batch([account,...(record?[record]:[]),...courseIds.flatMap(courseId => newEnrollment(db, id, courseId, now))]);
      return academyJson({ id }, 201);
    }
    if(action==='programs'){
      const p=await body(request),title=clean(p.title,100),language=clean(p.language,40),description=clean(p.description,2000);
      if(!title||!language)throw new AcademyError('Informe o nome e o idioma do curso.');
      const duplicate=await db.prepare('SELECT id FROM academy_course_templates WHERE lower(title)=lower(?)').bind(title).first();
      if(duplicate)throw new AcademyError('Já existe um curso com este nome.',409);
      const id=crypto.randomUUID();
      const plan=unitPlan(title)||Array.from({length:classDefaults.lessonCount},(_,index)=>({sequence:index+1,title:'Aula '+(index+1),kind:'class'}));
      await db.batch([
        db.prepare('INSERT INTO academy_course_templates(id,title,language,description,sequence,lesson_count,active,updated_at) SELECT ?,?,?,?,COALESCE(max(sequence),0)+1,?,1,? FROM academy_course_templates').bind(id,title,language,description,classDefaults.lessonCount,now),
        db.prepare(`INSERT INTO academy_lesson_templates(id,course_template_id,sequence,title,summary,kind,updated_at)
          SELECT ?||'-'||json_extract(value,'$.sequence'),?,json_extract(value,'$.sequence'),json_extract(value,'$.title'),'',json_extract(value,'$.kind'),? FROM json_each(?)`).bind(id,id,now,JSON.stringify(plan))
      ]);
      return academyJson({id},201);
    }

    if(action==='template-archive-challenge'||action==='template-archive'){
      const p=await body(request),id=clean(p.courseTemplateId,120);
      const template=await db.prepare('SELECT id FROM academy_course_templates WHERE id=? AND active=1').bind(id).first();
      if(!template)throw new AcademyError('Curso não encontrado.',404);
      const activeClass=await db.prepare("SELECT id FROM academy_courses WHERE course_template_id=? AND status='active' LIMIT 1").bind(id).first();
      if(activeClass)throw new AcademyError('Encerre ou exclua as turmas ativas deste curso antes de excluí-lo.',409);
      if(action==='template-archive-challenge')return academyJson(await archiveChallenge(user,'template:'+id));
      if(p.acknowledged!==true||!await verifyArchiveChallenge(user,'template:'+id,clean(p.word,20),Number(p.expires),clean(p.signature,100)))throw new AcademyError('Confira a confirmação e a palavra exibida.',409);
      const result=await db.prepare("UPDATE academy_course_templates SET active=0,updated_at=? WHERE id=? AND active=1 AND NOT EXISTS(SELECT 1 FROM academy_courses WHERE course_template_id=? AND status='active')").bind(now,id,id).run();
      if(!result.meta.changes)throw new AcademyError('O curso mudou. Atualize a página e tente novamente.',409);
      await db.prepare("UPDATE academy_terms SET course_template_ids=(SELECT json_group_array(value) FROM json_each(course_template_ids) WHERE value<>?) WHERE ? IN (SELECT value FROM json_each(course_template_ids))").bind(id,id).run();
      return academyJson({ok:true});
    }

    if(action==='course-templates'){
      const p=await body(request),courseTemplateId=clean(p.courseTemplateId,120),description=clean(p.description,2000),lessons=Array.isArray(p.lessons)?p.lessons:[];
      const template=await db.prepare('SELECT id FROM academy_course_templates WHERE id=?').bind(courseTemplateId).first();
      if(!template||lessons.length>40)throw new AcademyError('Curso ou plano de aulas inválido.');
      const items=lessons.map(item=>({id:clean(item?.id,120),title:clean(item?.title,200),summary:clean(item?.summary,1000),kind:clean(item?.kind,30)}));
      if(items.some(item=>!item.id||!item.title||!['class','oral_exam','written_exam','star_event'].includes(item.kind)))throw new AcademyError('Revise os títulos e tipos das aulas.');
      const owned=await db.prepare('SELECT id FROM academy_lesson_templates WHERE course_template_id=?').bind(courseTemplateId).all<{id:string}>();
      const ids=new Set(owned.results.map(item=>item.id));
      if(items.some(item=>!ids.has(item.id))||new Set(items.map(item=>item.id)).size!==items.length)throw new AcademyError('Há aulas inválidas neste plano.');
      const payload=JSON.stringify(items);
      const cte="WITH edits AS (SELECT json_extract(value,'$.id') id,json_extract(value,'$.title') title,json_extract(value,'$.summary') summary,json_extract(value,'$.kind') kind FROM json_each(?))";
      await db.batch([
        db.prepare('UPDATE academy_course_templates SET description=?,updated_at=? WHERE id=?').bind(description,now,courseTemplateId),
        db.prepare(cte+" UPDATE academy_lesson_templates SET (title,summary,kind,updated_at)=(SELECT title,summary,kind,? FROM edits WHERE edits.id=academy_lesson_templates.id) WHERE id IN (SELECT id FROM edits)").bind(payload,now),
        db.prepare(cte+" UPDATE academy_lessons SET (title,summary)=(SELECT title,summary FROM edits WHERE edits.id=academy_lessons.lesson_template_id) WHERE status='scheduled' AND lesson_template_id IN (SELECT id FROM edits)").bind(payload)
      ]);
      return academyJson({ok:true});
    }

    if (action === 'courses') {
      const p = await body(request), startDate = clean(p.startDate, 10), startTime = clean(p.startTime, 5),courseTemplateId=clean(p.courseTemplateId,120);
      if (!courseTemplateId || !validCalendarDay(startDate) || !/^\d{2}:\d{2}$/.test(startTime)) throw new AcademyError('Selecione o curso, a data e o horário.');
      const id = crypto.randomUUID();
      let weekdays = Array.isArray(p.weekdays) ? p.weekdays.map(Number).filter(v => Number.isInteger(v) && v >= 0 && v <= 6) : [];
      const teacherId=clean(p.teacherId,120);
      const professor=await db.prepare("SELECT id FROM academy_users WHERE id=? AND role='teacher' AND active=1").bind(teacherId).first();
      const template=await db.prepare('SELECT id,title,language,description FROM academy_course_templates WHERE id=? AND active=1').bind(courseTemplateId).first<{id:string;title:string;language:string;description:string}>();
      if(!professor||!template)throw new AcademyError('Selecione um curso e um professor válidos.');
      if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(startTime))throw new AcademyError('Horário inválido.');
      const requestedPlanning=clean(p.planningId,120);
      const calendarGroup=clean(p.calendarGroup,20),term=await termForCourse(db,courseTemplateId,startDate,requestedPlanning||null);
      if(requestedPlanning&&!term)throw new AcademyError('O planejamento precisa incluir o curso e a data de início da turma.',409);
      if(calendarGroup){if(!term||!requestedPlanning)throw new AcademyError('Selecione o planejamento da turma.');weekdays=selectedCalendar(term,calendarGroup);}
      if(!weekdays.length)throw new AcademyError('Escolha o calendário da turma.');
      let excludedDates:string[]=[];try{excludedDates=term?.excluded_dates?JSON.parse(term.excluded_dates):[]}catch{}
      const endDate=term?.end_date||clean(p.endDate,10),moves=termCalendarMoves(term?.calendar_moves,weekdays);
      const scheduled=lessonDates(startDate,weekdays,startTime,classDefaults.lessonCount,excludedDates,endDate,moves);
      if(scheduled.length<classDefaults.lessonCount)throw new AcademyError('O período não comporta os 35 encontros. Ajuste a data inicial ou os dias da turma.',409);
      const lastDate=new Date(Date.parse([...scheduled].sort().at(-1)!)-3*3600_000).toISOString().slice(0,10);
      const title=classTitle(template.title,weekdays,startTime),code=classCode(template.title,weekdays,startTime,startDate)+'-'+id;
      const duplicate=await db.prepare("SELECT id FROM academy_courses WHERE course_template_id=? AND teacher_id=? AND planning_id IS ? AND start_date=? AND start_time=? AND weekdays=? AND status='active'")
        .bind(courseTemplateId,teacherId,term?.id||null,startDate,startTime,JSON.stringify(weekdays)).first<{id:string}>();
      if(duplicate)return academyJson({id:duplicate.id,reused:true});
      const writeClass=db.prepare('INSERT INTO academy_courses(id,code,title,language,level,description,teacher_id,start_date,end_date,weekdays,start_time,duration_minutes,room,color,status,created_at,updated_at,course_template_id,planning_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .bind(id, code, title, template.language, template.title, clean(p.description, 2000)||template.description, teacherId, startDate, lastDate, JSON.stringify(weekdays), startTime, classDefaults.durationMinutes, clean(p.room, 100) || classDefaults.room, clean(p.color, 30) || 'crimson', 'active', now, now,courseTemplateId,term?.id||null);
      const writes=await scheduledLessonWrites(db,{courseId:id,courseTemplateId,startDate,weekdays,startTime,createdAt:now,excludedDates,endDate,moves});
      const materials=db.prepare(`INSERT INTO academy_materials(id,course_id,lesson_id,title,description,kind,object_key,external_url,mime_type,size_bytes,created_by,created_at)
        SELECT 'inherited-'||?||'-'||m.id,?,l.id,m.title,m.description,m.kind,m.object_key,m.external_url,m.mime_type,m.size_bytes,m.created_by,?
        FROM academy_template_materials m LEFT JOIN academy_lessons l ON l.course_id=? AND l.lesson_template_id=m.lesson_template_id
        WHERE m.course_template_id=?`).bind(id,id,now,id,courseTemplateId);
      await db.batch([writeClass,...writes,materials,attendanceTaskStatement(db,now,id)]);
      return academyJson({ id }, 201);
    }

    if(action==='course-archive-challenge'||action==='course-archive'){
      const p=await body(request),courseId=clean(p.courseId,120);
      await assertTeacherCourse(user,courseId);
      if(action==='course-archive-challenge')return academyJson(await archiveChallenge(user,courseId));
      if(!await verifyArchiveChallenge(user,courseId,clean(p.word,20),Number(p.expires),clean(p.signature,100)))throw new AcademyError('Palavra incorreta ou confirmação expirada.',409);
      await db.batch([
        db.prepare("UPDATE academy_courses SET status='archived',updated_at=? WHERE id=?").bind(now,courseId),
        db.prepare("DELETE FROM academy_staff_tasks WHERE course_id=? AND status='pending'").bind(courseId)
      ]);
      return academyJson({ok:true});
    }

    if(action==='lesson-cancel'){
      const p=await body(request),lessonId=clean(p.lessonId,120);
      const lesson=await db.prepare('SELECT course_id,status FROM academy_lessons WHERE id=?').bind(lessonId).first<{course_id:string;status:string}>();
      if(!lesson)throw new AcademyError('Aula não encontrada.',404);
      await assertTeacherCourse(user,lesson.course_id);
      if(lesson.status!=='scheduled')throw new AcademyError('Somente aulas agendadas podem ser removidas.',409);
      const attended=await db.prepare('SELECT id FROM academy_attendance WHERE lesson_id=? LIMIT 1').bind(lessonId).first();
      if(attended)throw new AcademyError('Esta aula já tem chamada registrada.',409);
      await db.batch([
        db.prepare("UPDATE academy_lessons SET status='cancelled' WHERE id=?").bind(lessonId),
        db.prepare("DELETE FROM academy_staff_tasks WHERE id=? AND status='pending'").bind('attendance-'+lessonId)
      ]);
      return academyJson({ok:true});
    }

    if(action==='class-settings'){
      const p=await body(request),courseId=clean(p.courseId,120),teacherId=clean(p.teacherId,120);
      if(!idOk(courseId)||!idOk(teacherId))throw new AcademyError('Selecione a turma e o professor.');
      const raw=typeof p.meetingUrl==='string'?p.meetingUrl.trim():'';
      let meetingUrl:string|null=null;
      if(raw){
        const url=URL.canParse(raw)?new URL(raw):null;
        if(raw.length>500||!url||url.protocol!=='https:'||url.hostname!=='meet.google.com'||url.port||url.username||url.password||url.pathname==='/'){
          throw new AcademyError('Use um link válido do Google Meet.');
        }
        meetingUrl=url.href;
      }
      const classroom=await db.prepare("SELECT title,level,weekdays,planning_id,start_time,start_date,course_template_id FROM academy_courses WHERE id=? AND status='active'").bind(courseId)
        .first<{title:string;level:string;weekdays:string;planning_id:string|null;start_time:string;start_date:string;course_template_id:string|null}>();
      const professor=await db.prepare("SELECT id FROM academy_users WHERE id=? AND role='teacher' AND active=1").bind(teacherId).first();
      if(!classroom||!professor)throw new AcademyError('A turma ou o professor selecionado não está ativo.',409);
      const planningId=clean(p.planningId,120),calendarGroup=clean(p.calendarGroup,20);
      const startDate=clean(p.startDate,10)||classroom.start_date;
      if(p.startTime!==undefined&&(typeof p.startTime!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(p.startTime)))throw new AcademyError('Informe um horário válido.');
      const startTime=typeof p.startTime==='string'?p.startTime:classroom.start_time;
      const timeChanged=startTime!==classroom.start_time;
      const changing=Boolean(planningId&&(planningId!==classroom.planning_id||calendarGroup!==JSON.parse(classroom.weekdays).sort((a:number,b:number)=>a-b).join('-')||startDate!==classroom.start_date));
      if(changing&&!validCalendarDay(startDate))throw new AcademyError('Escolha uma data de início válida.');
      const term=changing?await termForCourse(db,classroom.course_template_id||'',startDate,planningId):null;
      if(changing&&!term)throw new AcademyError('O planejamento precisa incluir o curso e a data escolhida.',409);
      const weekdays=term?selectedCalendar(term,calendarGroup):null;
      const classWrites=[
        db.prepare(`UPDATE academy_courses SET teacher_id=?,meeting_url=?,updated_at=?,start_time=?,weekdays=COALESCE(?,weekdays),title=COALESCE(?,title) WHERE id=? AND status='active'
          AND EXISTS(SELECT 1 FROM academy_users WHERE id=? AND role='teacher' AND active=1)`).bind(teacherId,meetingUrl,now,startTime,weekdays?JSON.stringify(weekdays):null,weekdays||timeChanged?classTitle(classroom.level,weekdays||JSON.parse(classroom.weekdays),startTime):null,courseId,teacherId),
        db.prepare(`UPDATE academy_staff_tasks SET teacher_id=? WHERE course_id=? AND status='pending'
          AND EXISTS(SELECT 1 FROM academy_courses WHERE id=? AND updated_at=? AND teacher_id=? AND status='active')`).bind(teacherId,courseId,courseId,now,teacherId)
      ];
      if(term&&weekdays){
        await rescheduleCoursesForTerm(db,{startDate:term.start_date,endDate:term.end_date,excludedDates:JSON.parse(term.excluded_dates||'[]'),
          calendarMoves:term.calendar_moves,updatedAt:now,planningId:term.id,onlyCourseId:courseId,requestedStart:startDate,requestedWeekdays:weekdays,requestedTime:startTime,classWrites});
      }else{
        if(timeChanged){
          const stamp="strftime('%Y-%m-%dT%H:%M:%fZ',date(scheduled_at,'-3 hours')||'T'||?||':00-03:00')";
          classWrites.push(db.prepare(`UPDATE academy_lessons SET scheduled_at=${stamp}
            WHERE course_id=? AND status='scheduled' AND calendar_override=0 AND scheduled_at>? AND ${stamp}>?
              AND NOT EXISTS(SELECT 1 FROM academy_attendance WHERE lesson_id=academy_lessons.id)
              AND EXISTS(SELECT 1 FROM academy_courses WHERE id=? AND updated_at=? AND start_time=?)`)
            .bind(startTime,courseId,now,startTime,now,courseId,now,startTime));
          classWrites.push(attendanceTaskStatement(db,now,courseId));
        }
        const [updated]=await db.batch(classWrites);
        if(!updated.meta.changes)throw new AcademyError('A turma ou o professor selecionado não está ativo.',409);
      }
      return academyJson({ok:true});
    }
    if(action==='class-planning'){
      const p=await body(request),courseId=clean(p.courseId,120),planningId=clean(p.planningId,120),startDate=clean(p.startDate,10);
      if(!idOk(planningId)||!validCalendarDay(startDate))throw new AcademyError('Escolha um planejamento e uma data de início.');
      const classroom=await db.prepare("SELECT course_template_id FROM academy_courses WHERE id=? AND status='active'").bind(courseId).first<{course_template_id:string|null}>();
      if(!classroom)throw new AcademyError('Turma ativa não encontrada.',404);
      const term=await termForCourse(db,classroom.course_template_id||'',startDate,planningId);
      if(!term)throw new AcademyError('O planejamento precisa incluir o curso e a data escolhida.',409);
      const result=await rescheduleCoursesForTerm(db,{startDate:term.start_date,endDate:term.end_date,excludedDates:JSON.parse(term.excluded_dates||'[]'),calendarMoves:term.calendar_moves,updatedAt:now,planningId,onlyCourseId:courseId,requestedStart:startDate});
      return academyJson({ok:true,planningId,...result});
    }

    if(action==='class-standardize'){
      const p=await body(request),courseId=clean(p.courseId,120),templateId=clean(p.courseTemplateId,120),start=clean(p.startDate,10);
      await assertTeacherCourse(user,courseId);
      if(!validCalendarDay(start))throw new AcademyError('Escolha a data de início da turma.');
      const classroom=await db.prepare('SELECT weekdays,start_time FROM academy_courses WHERE id=?').bind(courseId).first<{weekdays:string;start_time:string}>();
      const template=await db.prepare('SELECT title,language FROM academy_course_templates WHERE id=? AND active=1').bind(templateId).first<{title:string;language:string}>();
      if(!classroom||!template)throw new AcademyError('Selecione um curso válido.');
      const weekdays=Array.isArray(p.weekdays)?[...new Set(p.weekdays.map(Number))].filter(day=>Number.isInteger(day)&&day>=0&&day<=6):JSON.parse(classroom.weekdays) as number[];
      const startTime=clean(p.startTime,5)||classroom.start_time;
      if(!Array.isArray(weekdays)||!weekdays.length||!(/^(?:[01]\d|2[0-3]):[0-5]\d$/).test(startTime))throw new AcademyError('Selecione os dias e um horário válido.');
      const [plan,existing,term]=await Promise.all([
        db.prepare('SELECT id,sequence,title,summary FROM academy_lesson_templates WHERE course_template_id=? ORDER BY sequence').bind(templateId).all<{id:string;sequence:number;title:string;summary:string}>(),
        db.prepare('SELECT l.*,EXISTS(SELECT 1 FROM academy_attendance a WHERE a.lesson_id=l.id) recorded FROM academy_lessons l WHERE l.course_id=? ORDER BY sequence').bind(courseId).all<{id:string;sequence:number;status:string;scheduled_at:string;calendar_override:number;recorded:number}>(),
        termForCourse(db,templateId,start),
      ]);
      if(plan.results.length!==classDefaults.lessonCount)throw new AcademyError('O plano do curso precisa ter 35 encontros.',409);
      const applies=term&&start>=term.start_date&&start<=term.end_date;
      const dates=lessonDates(start,weekdays,startTime,plan.results.length,applies?JSON.parse(term.excluded_dates):[],applies?term.end_date:'',termCalendarMoves(applies?term.calendar_moves:undefined,weekdays));
      if(dates.length!==plan.results.length)throw new AcademyError('O período não comporta 35 encontros. Revise a data inicial ou o semestre.',409);
      const slots=new Map(existing.results.map(item=>[item.sequence,item]));
      if(slots.size!==existing.results.length)throw new AcademyError('Já existem aulas com o mesmo número. Revise o calendário desta turma.',409);
      const fixedIds=new Set(existing.results.filter(item=>item.status!=='scheduled'||item.calendar_override||item.recorded||item.sequence>35).map(item=>item.id));
      const final=plan.results.map((item,index)=>{const lesson=slots.get(item.sequence);return {...item,stamp:lesson&&fixedIds.has(lesson.id)?lesson.scheduled_at:dates[index],previous:lesson?.id}});
      const day=(stamp:string)=>new Date(Date.parse(stamp)-3*3600_000).toISOString().slice(0,10);
      const live=[...final.filter(item=>slots.get(item.sequence)?.status!=='cancelled').map(item=>item.stamp),...existing.results.filter(item=>item.sequence>35&&item.status!=='cancelled').map(item=>item.scheduled_at)];
      if(new Set(live.map(day)).size!==live.length)throw new AcademyError('Há conflito com uma aula protegida. Selecione outra data de início.',409);
      const editable=final.filter(item=>item.previous&&!fixedIds.has(item.previous)),missing=final.filter(item=>!item.previous);
      const editCte="WITH changes AS (SELECT json_extract(value,'$.previous') id,json_extract(value,'$.id') template,json_extract(value,'$.title') title,json_extract(value,'$.summary') summary,json_extract(value,'$.stamp') stamp FROM json_each(?))";
      await db.batch([
        db.prepare('UPDATE academy_courses SET course_template_id=?,level=?,language=?,title=?,weekdays=?,start_time=?,start_date=?,end_date=?,planning_id=?,updated_at=? WHERE id=?').bind(templateId,template.title,template.language,classTitle(template.title,weekdays,startTime),JSON.stringify(weekdays),startTime,start,day([...live,...dates].sort().at(-1)!),applies?term.id:null,now,courseId),
        db.prepare(editCte+" UPDATE academy_lessons SET (lesson_template_id,title,summary,scheduled_at)=(SELECT template,title,summary,stamp FROM changes WHERE changes.id=academy_lessons.id) WHERE id IN (SELECT id FROM changes)").bind(JSON.stringify(editable)),
        db.prepare(`INSERT INTO academy_lessons(id,course_id,lesson_template_id,title,summary,scheduled_at,duration_minutes,sequence,status,created_at)
          SELECT lower(hex(randomblob(16))),?,json_extract(value,'$.id'),json_extract(value,'$.title'),json_extract(value,'$.summary'),json_extract(value,'$.stamp'),?,json_extract(value,'$.sequence'),'scheduled',? FROM json_each(?)`).bind(courseId,classDefaults.durationMinutes,now,JSON.stringify(missing))
      ]);
      await syncTemplateMaterialsToCourse(db,{courseId,courseTemplateId:templateId,createdBy:user.id,createdAt:now});
      await ensureAttendanceTasks(db,now);
      return academyJson({ok:true,added:missing.length,preserved:fixedIds.size});
    }

    if(action==='template-materials'){
      const form=await materialForm(request),courseTemplateId=clean(form.get('courseTemplateId'),120),lessonTemplateId=clean(form.get('lessonTemplateId'),120),title=clean(form.get('title'));
      if(!courseTemplateId||!title)throw new AcademyError('Informe curso e título do material.');
      const template=await db.prepare('SELECT id FROM academy_course_templates WHERE id=?').bind(courseTemplateId).first();if(!template)throw new AcademyError('Curso não encontrado.',404);
      if(lessonTemplateId){const lesson=await db.prepare('SELECT id FROM academy_lesson_templates WHERE id=? AND course_template_id=?').bind(lessonTemplateId,courseTemplateId).first();if(!lesson)throw new AcademyError('A aula não pertence a este curso.');}
      const source=await materialSource(form,bucket,`academy/templates/${courseTemplateId}`);
      const id=crypto.randomUUID();
      await saveTemplateMaterial(db,{id,courseTemplateId,lessonTemplateId:lessonTemplateId||null,title,description:clean(form.get('description'),2000),
        ...source,createdBy:user.id,createdAt:now});
      return academyJson({id},201);
    }

    if (action === 'enrollments') {
      const p = await body(request), courseId = clean(p.courseId, 120), email = clean(p.email, 200).toLowerCase(), name = clean(p.name, 160);
      if (!idOk(courseId) || !/^\S+@\S+\.\S+$/.test(email) || !name) throw new AcademyError('Informe nome e e-mail do aluno.');
      await assertTeacherCourse(user, courseId);
      await enrollByEmail(db,{courseId,email,name,now});
      return academyJson({ ok: true }, 201);
    }

    if (action === 'enrollment-manage') {
      const p = await body(request), studentId = clean(p.studentId, 120);
      const student = await db.prepare("SELECT id FROM academy_users WHERE id=? AND role='student' AND active=1").bind(studentId).first();
      if (!student) throw new AcademyError('Aluno ativo não encontrado.', 404);
      const courseIds = await activeClassIds(db, p.courseIds);
      const exclusions = courseIds.length ? ` AND course_id NOT IN (${courseIds.map(() => '?').join(',')})` : '';
      const pause = db.prepare(`UPDATE academy_enrollments SET status='paused' WHERE student_id=? AND status='active'
        AND course_id IN (SELECT id FROM academy_courses WHERE status='active')${exclusions}`).bind(studentId, ...courseIds);
      const updates = courseIds.flatMap(courseId => [
        ...newEnrollment(db, studentId, courseId, now),
        db.prepare("UPDATE academy_enrollments SET status='active' WHERE student_id=? AND course_id=? AND status<>'active'").bind(studentId, courseId),
      ]);
      await db.batch([pause, ...updates]);
      return academyJson({ ok: true, activeCourses: courseIds.length });
    }

    if (action === 'lesson-calendar') {
      const p = await body(request), lessonId = clean(p.lessonId,120), day = clean(p.date,10);
      if (!validCalendarDay(day)) throw new AcademyError('Selecione uma data válida.');
      const lesson=await db.prepare("SELECT l.*,c.start_time FROM academy_lessons l JOIN academy_courses c ON c.id=l.course_id WHERE l.id=?").bind(lessonId)
        .first<{course_id:string;status:string;start_time:string}>();
      if(!lesson)throw new AcademyError('Aula não encontrada.',404);
      await assertTeacherCourse(user,lesson.course_id);
      if(lesson.status!=='scheduled')throw new AcademyError('Somente aulas agendadas podem ser remarcadas.',409);
      const marked=await db.prepare('SELECT id FROM academy_attendance WHERE lesson_id=? LIMIT 1').bind(lessonId).first();
      if(marked)throw new AcademyError('A aula já tem chamada registrada.',409);
      const stamp=localDateTime(day+'T'+lesson.start_time);
      const conflict=await db.prepare("SELECT id FROM academy_lessons WHERE course_id=? AND id<>? AND status<>'cancelled' AND date(scheduled_at,'-3 hours')=?").bind(lesson.course_id,lessonId,day).first();
      if(conflict)throw new AcademyError('Já há uma aula desta turma no dia escolhido.',409);
      await db.batch([
        db.prepare("UPDATE academy_lessons SET scheduled_at=?, calendar_override=1 WHERE id=?").bind(stamp,lessonId),
        db.prepare("UPDATE academy_staff_tasks SET due_at=? WHERE id=? AND status='pending'").bind(stamp,'attendance-'+lessonId),
        db.prepare("UPDATE academy_courses SET end_date=(SELECT max(date(scheduled_at,'-3 hours')) FROM academy_lessons WHERE course_id=? AND status<>'cancelled'),updated_at=? WHERE id=?").bind(lesson.course_id,now,lesson.course_id)
      ]);
      return academyJson({ok:true,scheduledAt:stamp});
    }

    if (action === 'lessons') {
      const p = await body(request), courseId = clean(p.courseId, 120), title = clean(p.title), scheduledAt = clean(p.scheduledAt, 40);
      if (!idOk(courseId) || !title || !scheduledAt || Number.isNaN(Date.parse(scheduledAt))) throw new AcademyError('Informe turma, título e data da aula.');
      await assertTeacherCourse(user, courseId);
      const count = await db.prepare('SELECT count(*) total FROM academy_lessons WHERE course_id=?').bind(courseId).first<{ total: number }>();
      const id = crypto.randomUUID();
      await db.prepare('INSERT INTO academy_lessons(id,course_id,title,summary,scheduled_at,duration_minutes,sequence,status,created_at) VALUES(?,?,?,?,?,?,?,?,?)').bind(id, courseId, title, clean(p.summary, 2000), localDateTime(scheduledAt), number(p.durationMinutes ?? classDefaults.durationMinutes, 15, 240), (count?.total || 0) + 1, 'scheduled', now).run();
      await ensureAttendanceTasks(db,now);
      return academyJson({ id }, 201);
    }

    if (action === 'materials') {
      const form = await materialForm(request), courseId = clean(form.get('courseId'), 120), lessonId = clean(form.get('lessonId'), 120), title = clean(form.get('title'));
      if (!idOk(courseId) || !title) throw new AcademyError('Informe turma e título do material.');
      await assertTeacherCourse(user, courseId);
      if (lessonId) {
        await requireLesson(db,courseId,lessonId);
      }
      const {kind,objectKey,externalUrl,mimeType,sizeBytes}=await materialSource(form,bucket,`academy/${courseId}`);
      const id = crypto.randomUUID();
      await db.prepare('INSERT INTO academy_materials(id,course_id,lesson_id,title,description,kind,object_key,external_url,mime_type,size_bytes,created_by,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
        .bind(id, courseId, lessonId || null, title, clean(form.get('description'), 2000), kind, objectKey, externalUrl || null, mimeType, sizeBytes, user.id, now).run();
      return academyJson({ id }, 201);
    }

    if (action === 'assignments') {
      const p = await body(request), courseId = clean(p.courseId, 120), title = clean(p.title), dueAt = clean(p.dueAt, 40);
      if (!idOk(courseId) || !title || Number.isNaN(Date.parse(dueAt))) throw new AcademyError('Informe turma, atividade e prazo.');
      await assertTeacherCourse(user, courseId);
      const id = crypto.randomUUID();
      if(p.lessonId)await requireLesson(db,courseId,clean(p.lessonId,120));
      await publishHomework(db,{id,courseId,lessonId:clean(p.lessonId,120)||null,title,instructions:clean(p.instructions,3000),dueAt:localDateTime(dueAt),maxScore:number(p.maxScore??10,1,100),createdAt:now});
      return academyJson({ id }, 201);
    }

    if (action === 'grades') {
      const p = await body(request), courseId = clean(p.courseId, 120), studentId = clean(p.studentId, 120), title = clean(p.title), category = clean(p.category, 40);
      if (!idOk(courseId) || !idOk(studentId) || !title || !(gradeCategories as readonly string[]).includes(category)) throw new AcademyError('Dados da nota inválidos.');
      await assertTeacherCourse(user, courseId);
      await requireEnrollment(db,courseId,studentId);
      const setting=await db.prepare('SELECT max_score,weight,label FROM academy_grade_settings WHERE category=?').bind(category).first<{max_score:number;weight:number;label:string}>();
      if(!setting)throw new AcademyError('Critério de nota não configurado.',409);
      const score = number(p.score, 0, setting.max_score), maxScore = setting.max_score;
      if(score>maxScore)throw new AcademyError('A nota não pode superar o valor máximo.');
      await db.prepare('INSERT INTO academy_grades(id,course_id,student_id,category,title,score,max_score,weight,note,graded_at) VALUES(?,?,?,?,?,?,?,?,?,?)').bind(crypto.randomUUID(), courseId, studentId, category, title||setting.label, score, maxScore, setting.weight, clean(p.note, 1000), now).run();
      return academyJson({ ok: true }, 201);
    }

    if(action==='report-cards'||action==='report-card-publish-class'){
      const p=await body(request),courseId=clean(p.courseId,120),period=p.period===undefined?1:Number(p.period);
      if(period!==1&&period!==2)throw new AcademyError('Selecione o Report Card 1 ou 2.');
      await assertTeacherCourse(user,courseId);
      const criteria=await db.prepare("SELECT category,label,max_score,weight FROM academy_grade_settings WHERE category<>'star_event' OR ?=2 ORDER BY position")
        .bind(period).all<{category:string;label:string;max_score:number;weight:number}>();
      if(action==='report-cards'){
        const studentId=clean(p.studentId,120),comment=clean(p.comment,3000);
        await requireEnrollment(db,courseId,studentId);
        const existing=await db.prepare('SELECT id,status FROM academy_report_cards WHERE course_id=? AND student_id=? AND period=?')
          .bind(courseId,studentId,period).first<{id:string;status:string}>();
        if(existing?.status==='published')throw new AcademyError('Este Report Card já foi enviado.',409);
        const cardId=existing?.id||'rc-'+crypto.randomUUID(),scores=p.scores&&typeof p.scores==='object'?p.scores as Record<string,unknown>:{};
        const values=criteria.results.flatMap(setting=>{
          const raw=scores[setting.category];
          if(raw===undefined||raw===null||raw==='')return [];
          return [{...setting,score:number(raw,0,setting.max_score)}];
        });
        const status=comment&&criteria.results.length&&values.length===criteria.results.length?'ready':'draft';
        const result=await db.batch([
          db.prepare(`INSERT INTO academy_report_cards(id,course_id,student_id,period,comment,status,updated_at) VALUES(?,?,?,?,?,?,?)
            ON CONFLICT(course_id,student_id,period) DO UPDATE SET comment=excluded.comment,status=excluded.status,updated_at=excluded.updated_at
            WHERE academy_report_cards.status<>'published'`).bind(cardId,courseId,studentId,period,comment,status,now),
          db.prepare("DELETE FROM academy_grades WHERE report_card_id=(SELECT id FROM academy_report_cards WHERE course_id=? AND student_id=? AND period=? AND status<>'published')").bind(courseId,studentId,period),
          db.prepare(`INSERT INTO academy_grades(id,course_id,student_id,category,title,score,max_score,weight,note,graded_at,report_card_id)
            SELECT r.id||'-'||json_extract(j.value,'$.category'),r.course_id,r.student_id,json_extract(j.value,'$.category'),json_extract(j.value,'$.label'),
              json_extract(j.value,'$.score'),json_extract(j.value,'$.max_score'),json_extract(j.value,'$.weight'),r.comment,?,r.id
            FROM academy_report_cards r,json_each(?) j WHERE r.course_id=? AND r.student_id=? AND r.period=? AND r.status<>'published'`).bind(now,JSON.stringify(values),courseId,studentId,period),
          db.prepare('SELECT * FROM academy_report_cards WHERE course_id=? AND student_id=? AND period=?').bind(courseId,studentId,period),
          db.prepare('SELECT g.* FROM academy_grades g JOIN academy_report_cards r ON r.id=g.report_card_id WHERE r.course_id=? AND r.student_id=? AND r.period=?').bind(courseId,studentId,period),
        ]);
        if(!result[0].meta.changes)throw new AcademyError('Este Report Card já foi enviado.',409);
        return academyJson({ok:true,status,card:result[3].results[0],grades:result[4].results});
      }
      return academyJson(await publishClassReportCards(db,courseId,period,user.role==='admin'?null:user.id,now,user.id));
    }

    if(action==='staff-tasks'){
      const p=await body(request),courseIds=await activeClassIds(db,Array.isArray(p.courseIds)?p.courseIds:[p.courseId]);
      const kinds=[...new Set((Array.isArray(p.kinds)?p.kinds:[p.kind]).map((value:unknown)=>clean(value,30)).filter(Boolean))] as string[];
      const dueAt=clean(p.dueAt,40),title=clean(p.title,200),period=Number(p.reportPeriod??1);
      if(period!==1&&period!==2)throw new AcademyError('Selecione o Report Card 1 ou 2.');
      if(!courseIds.length||!kinds.length||kinds.some(kind=>!['report_card','evaluation'].includes(kind))||Number.isNaN(Date.parse(dueAt)))throw new AcademyError('Selecione as turmas, o tipo de tarefa e um prazo válido.');
      const deadline=localDateTime(dueAt),release=clean(p.releaseAt,40);
      if(release&&(Number.isNaN(Date.parse(release))||localDateTime(release)>deadline))throw new AcademyError('A data de liberação precisa ser válida e anterior ou igual ao prazo.');
      const releaseAt=release?localDateTime(release):null;
      const classes=await db.prepare(`SELECT c.id,c.teacher_id FROM academy_courses c JOIN academy_users u ON u.id=c.teacher_id
        WHERE u.role='teacher' AND u.active=1 AND c.id IN (${courseIds.map(()=>'?').join(',')})`).bind(...courseIds).all<{id:string;teacher_id:string}>();
      if(classes.results.length!==courseIds.length)throw new AcademyError('Uma das turmas não tem professor ativo.',409);
      const labels:Record<string,string>={report_card:'Preencher Report Card',evaluation:'Publicar Evaluation'};
      const statements=classes.results.flatMap(classroom=>kinds.map(kind=>db.prepare("INSERT INTO academy_staff_tasks(id,teacher_id,course_id,kind,title,due_at,status,created_by,created_at,report_period,release_at) VALUES(?,?,?,?,?,?,'pending',?,?,?,?)").bind(crypto.randomUUID(),classroom.teacher_id,classroom.id,kind,title||(kind==='report_card'?labels[kind]+' '+period:labels[kind]),deadline,user.id,now,kind==='report_card'?period:1,releaseAt)));
      for(let i=0;i<statements.length;i+=70)await db.batch(statements.slice(i,i+70));
      return academyJson({ok:true,count:statements.length},201);
    }

    if(action==='staff-task-cancel'){
      const p=await body(request),id=clean(p.id,120);
      if(!idOk(id))throw new AcademyError('Tarefa inválida.');
      const changed=await db.prepare("UPDATE academy_staff_tasks SET status='cancelled' WHERE id=? AND status='pending' AND kind IN ('report_card','evaluation')").bind(id).run();
      if(!changed.meta.changes)throw new AcademyError('Tarefa pendente não encontrada.',404);
      return academyJson({ok:true});
    }

    if(action==='terms'){
      const p=await body(request),name=clean(p.name,120),startDate=clean(p.startDate,10),endDate=clean(p.endDate,10),excluded=Array.isArray(p.excludedDates)?p.excludedDates.filter((x:unknown)=>/^\d{4}-\d{2}-\d{2}$/.test(String(x))).map(String):[];
      if(!name||!validCalendarDay(startDate)||!validCalendarDay(endDate)||startDate>endDate)throw new AcademyError('Revise o nome e as datas do semestre.');
      const existing=await db.prepare('SELECT calendar_moves,calendar_groups,course_template_ids,start_date,end_date FROM academy_terms WHERE id=?').bind(clean(p.id,120)).first<{calendar_moves:string;calendar_groups:string|null;course_template_ids:string|null;start_date:string;end_date:string}>();
      const groups=calendarGroups(p.calendarGroups??JSON.parse(existing?.calendar_groups||'null')??legacyGroups);
      if(existing){
        const priorGroups=calendarGroups(JSON.parse(existing.calendar_groups||'null')??legacyGroups);
        const linked=await db.prepare("SELECT weekdays FROM academy_courses WHERE planning_id=? AND status='active'").bind(clean(p.id,120)).all<{weekdays:string}>();
        for(const classroom of linked.results){
          const key=JSON.parse(classroom.weekdays).sort((a:number,b:number)=>a-b).join('-');
          if(priorGroups[key]&&!groups[key])throw new AcademyError('O calendário '+priorGroups[key].title+' está em uso. Altere o calendário das turmas antes de removê-lo.',409);
        }
      }
      const moves=calendarMoves(p.calendarMoves??JSON.parse(existing?.calendar_moves||'{}'),startDate,endDate,excluded,groups);
      const id=clean(p.id,120)||crypto.randomUUID();
      const rawCourses=p.courseTemplateIds===undefined?(existing?.course_template_ids?JSON.parse(existing.course_template_ids):null):p.courseTemplateIds;
      if(rawCourses!==null&&(!Array.isArray(rawCourses)||rawCourses.some(id=>!idOk(id))||rawCourses.length>100))throw new AcademyError('Selecione cursos válidos.');
      const courseTemplateIds=rawCourses===null?null:[...new Set<string>(rawCourses)];
      const links=courseTemplateIds===null?null:JSON.stringify(courseTemplateIds);
      if(courseTemplateIds?.length){
        const valid=await db.prepare("SELECT id FROM academy_course_templates WHERE active=1 AND id IN (SELECT value FROM json_each(?))").bind(links).all();
        if(valid.results.length!==courseTemplateIds.length)throw new AcademyError('Um dos cursos selecionados não está disponível.',409);
        const conflict=await db.prepare(`SELECT t.name FROM academy_terms t JOIN json_each(t.course_template_ids) own
          WHERE t.id<>? AND t.active=1 AND t.start_date<=? AND t.end_date>=?
          AND own.value IN (SELECT value FROM json_each(?)) LIMIT 1`).bind(id,endDate,startDate,links).first<{name:string}>();
        if(conflict)throw new AcademyError('Um dos cursos já tem planejamento nesse período: '+conflict.name+'.',409);
      }
      const termWrites:D1PreparedStatement[]=[];
      if(links===null)termWrites.push(db.prepare('UPDATE academy_terms SET active=0 WHERE active=1 AND course_template_ids IS NULL AND id<>?').bind(id));
      termWrites.push(db.prepare(`INSERT INTO academy_terms(id,name,start_date,end_date,excluded_dates,calendar_moves,calendar_groups,course_template_ids,active,created_at,updated_at)
        VALUES(?,?,?,?,?,?,?,?,1,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,start_date=excluded.start_date,end_date=excluded.end_date,excluded_dates=excluded.excluded_dates,calendar_moves=excluded.calendar_moves,calendar_groups=excluded.calendar_groups,course_template_ids=excluded.course_template_ids,active=1,updated_at=excluded.updated_at`).bind(id,name,startDate,endDate,JSON.stringify(excluded),moves,JSON.stringify(Object.values(groups)),links,now,now));
      if(links!==null)termWrites.push(db.prepare('UPDATE academy_courses SET planning_id=NULL WHERE planning_id=? AND (course_template_id IS NULL OR course_template_id NOT IN (SELECT value FROM json_each(?)))').bind(id,links));
      const previousPeriod=existing?{start:existing.start_date,end:existing.end_date}:undefined;
      const result=await rescheduleCoursesForTerm(db,{startDate,endDate,excludedDates:excluded,updatedAt:now,calendarMoves:moves,termWrites,courseTemplateIds,previousPeriod,planningId:id});
      return academyJson({id,...result});
    }

    if(action==='grade-settings'){
      const p=await body(request),items=Array.isArray(p.items)?p.items:[];if(![6,7].includes(items.length)||new Set(items.map(item=>item.category)).size!==items.length)throw new AcademyError('Revise os critérios do Report Card.');const statements=items.map((item,index)=>{const category=clean(item.category,40);if(!(gradeCategories as readonly string[]).includes(category))throw new AcademyError('Critério inválido.');return db.prepare('UPDATE academy_grade_settings SET max_score=?,weight=?,position=?,updated_at=? WHERE category=?').bind(number(item.maxScore,1,100),number(item.weight,1,10),index+1,now,category)});await db.batch(statements);return academyJson({ok:true});
    }

    if (action === 'evaluations') {
      const p=await body(request),courseId=clean(p.courseId,120),studentId=clean(p.studentId,120),period=clean(p.period,7);
      if(!idOk(courseId)||!idOk(studentId)||typeof p.period!=='string'||period!==p.period)throw new AcademyError('Selecione um mês válido.');
      await assertTeacherCourse(user,courseId);
      await requireEnrollment(db,courseId,studentId);
      const window=await db.prepare(evaluationWindowSelect+' WHERE c.id=?').bind(courseId).first<{period_start:string;period_end:string}>();
      if(!window||!evaluationMonths(window.period_start,window.period_end).includes(period))throw new AcademyError('Selecione um mês do planejamento da turma.');
      const scores=evaluationCriteria.map(key=>number(p[key],0,10)),id=`evaluation-${courseId}-${studentId}-${period}`;
      const aliases=evaluationPeriodAliases(period);
      const pendingQuery="SELECT count(*) total FROM academy_enrollments e WHERE e.course_id=? AND e.status='active' AND NOT EXISTS(SELECT 1 FROM academy_evaluations v WHERE v.course_id=e.course_id AND v.student_id=e.student_id AND lower(trim(v.period)) IN (?,?,?))";
      const before=await db.prepare(pendingQuery).bind(courseId,...aliases).first<{total:number}>();
      const saved=await db.prepare(`INSERT INTO academy_evaluations(id,course_id,student_id,period,fluency,pronunciation,vocabulary,grammar,participation,homework,comment,published_at)
        SELECT ?,?,?,?,?,?,?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM academy_evaluations WHERE course_id=? AND student_id=? AND lower(trim(period)) IN (?,?,?)) ON CONFLICT(id) DO NOTHING`)
        .bind(id,courseId,studentId,period,...scores,clean(p.comment,3000),now,courseId,studentId,...aliases).run();
      if(!saved.meta.changes)throw new AcademyError('Este aluno já tem um Evaluation enviado neste mês.',409);
      const after=await db.prepare(pendingQuery).bind(courseId,...aliases).first<{total:number}>();
      if(after?.total===0)await db.prepare("UPDATE academy_staff_tasks SET status='completed',completed_at=? WHERE course_id=? AND kind='evaluation' AND status='pending' AND strftime('%Y-%m',due_at,'-3 hours')=?").bind(now,courseId,period).run();
      return academyJson({ok:true,taskCompleted:Boolean(before?.total)&&after?.total===0&&evaluationDueAt(period)<=now,
        evaluation:{id,course_id:courseId,student_id:studentId,period,comment:clean(p.comment,3000),published_at:now,
          ...Object.fromEntries(evaluationCriteria.map((key,index)=>[key,scores[index]]))}},201);
    }

    if (action === 'attendance' || action === 'attendance-bulk' || action === 'attendance-batch') {
      return academyJson(await recordAttendance(db,user,action,await body(request),now),201);
    }

    if(action==='homework-grades'){
      const p=await body(request),assignmentId=clean(p.assignmentId,120),studentId=clean(p.studentId,120);
      const a=await db.prepare('SELECT * FROM academy_assignments WHERE id=?').bind(assignmentId).first<{course_id:string;max_score:number;title:string}>();
      if(!a)throw new AcademyError('Dever não encontrado.',404);await assertTeacherCourse(user,a.course_id);
      const score=number(p.score,0,a.max_score),feedback=clean(p.feedback,2000);
      await gradeHomework(db,{assignmentId,studentId,courseId:a.course_id,title:a.title,teacherId:user.role==='admin'?null:user.id,maxScore:a.max_score,score,feedback,now});
      return academyJson({ok:true});
    }
    if (action === 'submissions') {
      const p = await body(request), assignmentId = clean(p.assignmentId, 120);
      await submitHomework(db,assignmentId,user.id,now);
      return academyJson({ ok: true });
    }

    throw new AcademyError('Ação não encontrada.', 404);
  } catch (error) { return result(error); }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ resource: string[] }> }) {
  try {
    assertAcademyOrigin(request);
    const { resource } = await params;
    if (resource?.[0] === 'auth') return await academyLogout(request);
    const user = await requireAcademyUser(request, 'admin');
    if (resource?.[0] === 'materials' && idOk(resource[1])) {
      const row = await canAccessMaterial(user, resource[1]);
      const { db, bucket } = academyBindings();
      await deleteCourseMaterial(db,bucket,resource[1],row);
      return academyJson({ ok: true });
    }
    throw new AcademyError('Ação não encontrada.', 404);
  } catch (error) { return result(error); }
}

export async function PUT(request:Request,{params}:{params:Promise<{resource:string[]}>}){
 try{assertAcademyOrigin(request);const user=await requireAcademyUser(request,'student');const {resource}=await params;if(resource[0]!=='preferences')throw new AcademyError('Ação inválida.',404);return academyJson(await saveStudentPreferences(academyBindings().db,user.id,await body(request)));}catch(error){return result(error);}
}
