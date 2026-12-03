import { env } from 'cloudflare:workers';
import {AcademyError} from './errors';
export {AcademyError} from './errors';
import {classDefaults,evaluationCriteria,gradeCategories} from './policy';
import type {AcademicRole} from './policy';
import {unitPlan} from './curriculum';
import {lessonEndsAtSql} from './schedule';

export type AcademyRole = AcademicRole;
export const ENGLISH_LEVELS = ['Preteens 1','Preteens 2','Teens 1','Teens 2','Elementary 1','Elementary 2','Pre-Intermediate 1','Pre-Intermediate 2','Intermediate 1','Intermediate 2','Advanced 1','Advanced 2'];
export const COURSE_TEMPLATE_IDS = ENGLISH_LEVELS.map(level => level.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
export type AcademyUser = { id: string; email: string; name: string; role: AcademyRole; exp?: number };

const COOKIE = 'id-academy-session';
const DAY = 86_400;
const SESSION_TTL = { admin: DAY, teacher: 7 * DAY, student: 7 * DAY };
const sessionRoles = {a:'admin',t:'teacher',s:'student'} as const;
const encoder = new TextEncoder();

export const DEMO_ACCOUNTS = {
  admin: { id: 'demo-admin', email: 'admin@ididiomas.demo', name: 'Administração ID', role: 'admin' as const },
  teacher: { id: 'demo-teacher', email: 'professor@ididiomas.demo', name: 'Professora Teste', role: 'teacher' as const },
  student: { id: 'demo-student', email: 'aluno@ididiomas.demo', name: 'Aluno Teste', role: 'student' as const },
};

function demoAdminEmail() {
  const value = env.ACADEMY_ADMIN_EMAIL?.trim().toLowerCase();
  return value || DEMO_ACCOUNTS.admin.email;
}

export function academyBindings() {
  if (!env.DB) throw new AcademyError('Banco acadêmico indisponível.', 503);
  return { db: env.DB, bucket: env.BUCKET };
}


export const academyJson = (data: unknown, status = 200, headers: HeadersInit = {}) => Response.json(data, {
  status,
  headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', ...headers },
});

export function assertAcademyOrigin(request: Request) {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) throw new AcademyError('Origem inválida.', 403);
}

function secret() {
  const value = env.ACADEMY_SESSION_KEY || env.MYID_SESSION_KEY;
  if (!value || value.length < 24) throw new AcademyError('Configure ACADEMY_SESSION_KEY para ativar os logins locais.', 503);
  return value;
}

function bytesToBase64(bytes: Uint8Array) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}


async function hmac(value: string) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return bytesToBase64(new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(value))));
}

async function safeEqual(a: string, b: string) {
  const [left, right] = await Promise.all([crypto.subtle.digest('SHA-256', encoder.encode(a)), crypto.subtle.digest('SHA-256', encoder.encode(b))]);
  const x = new Uint8Array(left), y = new Uint8Array(right);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}

export async function archiveChallenge(user:AcademyUser,courseId:string) {
  const words=['BOSQUE','VALE','PONTE','SOL','ROCHA','CEDRO','FAROL','NUVEM'];
  const word=words[crypto.getRandomValues(new Uint8Array(1))[0]%words.length];
  const expires=Date.now()+5*60_000;
  return {word,expires,signature:await hmac(`archive|${user.id}|${courseId}|${word}|${expires}`)};
}
export async function verifyArchiveChallenge(user:AcademyUser,courseId:string,word:string,expires:number,signature:string) {
  return Number.isSafeInteger(expires)&&expires>Date.now()&&expires<=Date.now()+5*60_000
    && Boolean(signature)&&await safeEqual(signature,await hmac(`archive|${user.id}|${courseId}|${word}|${expires}`));
}
async function issueSession(user: AcademyUser, secure: boolean) {
  const ttl = SESSION_TTL[user.role];
  const token = user.role[0]+'.'+bytesToBase64(crypto.getRandomValues(new Uint8Array(32)));
  const now = Math.floor(Date.now() / 1000);
  const { db } = academyBindings();
  await db.batch([
    db.prepare('DELETE FROM academy_sessions WHERE expires_at<=?').bind(now),
    db.prepare('INSERT INTO academy_sessions(token_hash,user_id,expires_at) VALUES(?,?,?)').bind(await hmac(token),user.id,now+ttl),
  ]);
  const cookie = COOKIE+'='+token+'; Path=/; HttpOnly'+(secure?'; Secure':'')+'; SameSite=Lax; Max-Age='+ttl;
  return academyJson({user:{id:user.id,email:user.email,name:user.name,role:user.role}},200,{'Set-Cookie':cookie});
}

export async function limitAcademyAuth(kind: 'login'|'profile', identity: string, request?: Request) {
  const { db } = academyBindings(), now = Date.now(), window = Math.floor(now / 900000), expiry = (window+1)*900000;
  const ip = request?.headers.get('cf-connecting-ip') || 'local';
  const limits = ip==='local' ? [[identity, 10] as const] : [['identity:'+identity, 10] as const, ['ip:'+ip, 40] as const];
  const writes = await Promise.all(limits.map(async ([key,max]) => db.prepare(
    'INSERT INTO academy_auth_limits(bucket,attempts,expires_at) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1 WHERE attempts<? RETURNING attempts'
  ).bind(await hmac('academy-auth:'+kind+':'+window+':'+key),expiry,max)));
  const [, ...counts] = await db.batch<{ attempts: number }>([db.prepare('DELETE FROM academy_auth_limits WHERE expires_at<=?').bind(now),...writes]);
  if(counts.some(result=>!result.meta.changes))throw new AcademyError('Muitas tentativas. Aguarde alguns minutos.',429);
}

function cookieValue(request: Request) {
  const cookies = request.headers.get('cookie') || '';
  for (const part of cookies.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === COOKIE) {
      try { return decodeURIComponent(rest.join('=')); }
      catch { return ''; }
    }
  }
  return '';
}

export async function currentAcademyUser(request: Request) {
  const token = cookieValue(request);
  if(!/^[ats]\.[A-Za-z0-9_-]{43}$/.test(token))return null;
  const {db}=academyBindings();
  return await db.prepare('SELECT u.id,u.email,u.name,u.role,s.expires_at exp FROM academy_sessions s JOIN academy_users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND u.active=1 AND u.role=?')
    .bind(await hmac(token),Math.floor(Date.now()/1000),sessionRoles[token[0] as keyof typeof sessionRoles]).first<AcademyUser>() || null;
}


export async function requireAcademyUser(request: Request, role?: AcademyRole) {
  const user = await currentAcademyUser(request);
  if (!user) throw new AcademyError('Entre na área acadêmica.', 401);
  if (role && user.role !== role) throw new AcademyError('Seu perfil não possui acesso a esta ação.', 403);
  return user;
}

export async function academyLogin(email: string, password: string, secure = true, request?: Request) {
  const key = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(key)) return academyJson({error:'Informe um e-mail válido.'},400);
  await limitAcademyAuth('login',key,request);
  const account: {id:string;email:string;name:string;role:AcademyRole}|undefined = Object.values(DEMO_ACCOUNTS).find(item => (item.role === 'admin' ? demoAdminEmail() : item.email) === key);
  if(!account){
    const {db}=academyBindings();const row=await db.prepare('SELECT id,email,name,role,password_hash FROM academy_users WHERE email=? AND active=1').bind(key).first<{id:string;email:string;name:string;role:AcademyRole;password_hash:string}>();
    if(!row||!row.password_hash||!await verifyPassword(password,row.password_hash))throw new AcademyError('Usuário ou senha incorretos.',401);
    return issueSession(row,secure);
  }
  const expected = account.role === 'admin' ? env.ACADEMY_ADMIN_PASSWORD : account.role === 'teacher' ? env.ACADEMY_TEACHER_PASSWORD : env.ACADEMY_STUDENT_PASSWORD;
  if (!expected) throw new AcademyError('Configure as credenciais do ambiente acadêmico.', 503);
  if (!await safeEqual(password, expected)) throw new AcademyError('Usuário ou senha incorretos.', 401);
  if (account.role === 'admin') {
    const {db} = academyBindings();
    const existing = await db.prepare('SELECT id FROM academy_users WHERE email=? AND id<>?').bind(key,account.id).first();
    if (existing) throw new AcademyError('O e-mail de teste já pertence a outra conta.',409);
  }
  await ensureDemoWorkspace();
  if (account.role === 'admin') {
    const {db} = academyBindings();
    await db.prepare('UPDATE academy_users SET email=? WHERE id=? AND email<>?').bind(key,account.id,key).run();
  }
  const user: AcademyUser = { id: account.id, email: key, name: account.name, role: account.role };
  return issueSession(user,secure);
}

export async function academyLogout(request: Request) {
  const token=cookieValue(request);
  if(/^[ats]\.[A-Za-z0-9_-]{43}$/.test(token))await academyBindings().db.prepare('DELETE FROM academy_sessions WHERE token_hash=?').bind(await hmac(token)).run();
  return academyJson({ ok: true }, 200, { 'Set-Cookie': COOKIE+'=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0' });
}

export async function hashPassword(password:string,salt=crypto.randomUUID()){
 const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:encoder.encode(salt),iterations:100000,hash:'SHA-256'},key,256);
 return salt+':'+bytesToBase64(new Uint8Array(bits));
}
export async function verifyPassword(password:string,stored:string){const salt=stored.split(':')[0];return safeEqual(await hashPassword(password,salt),stored);}

function future(dayOffset: number, hour = 15, minute = 20) {
  const date = new Date(Date.now() + dayOffset * 86_400_000);
  date.setUTCHours(hour + 3, minute, 0, 0);
  return date.toISOString();
}

const dayLabels = ['D','S','T','Q','Q','S','S'];
export function scheduleCode(weekdays:number[]) {
  const ordered=[...new Set(weekdays)].sort((a,b)=>a-b);
  if(ordered.length===2&&ordered[0]===1&&ordered[1]===3)return 'S/Q';
  if(ordered.length===2&&ordered[0]===2&&ordered[1]===4)return 'T/Q';
  return ordered.map(day=>dayLabels[day]||'?').join('/');
}
export function classTitle(level:string,weekdays:number[],startTime:string){return `${level} · ${scheduleCode(weekdays)} ${startTime}`;}
export function classCode(level:string,weekdays:number[],startTime:string,startDate:string){
  const levelCode=level.toUpperCase().replace('PRE-INTERMEDIATE','PREINT').replace(/[^A-Z0-9]/g,'');
  return `${levelCode}-${scheduleCode(weekdays).replace('/','')}-${startTime.replace(':','')}-${startDate.slice(0,4)}`;
}
export function lessonDates(startDate:string,weekdays:number[],startTime:string,count:number,excludedDates:string[]=[],endDate='',moves:Record<string,string>={}){
  const [year,month,day]=startDate.split('-').map(Number),[hour,minute]=startTime.split(':').map(Number);
  const date=new Date(Date.UTC(year,month-1,day,12)),last=endDate?new Date(endDate+'T23:59:59Z'):null,wanted=new Set(weekdays),excluded=new Set(excludedDates),dates:string[]=[];
  for(let guard=0;dates.length<count&&guard<550;guard++,date.setUTCDate(date.getUTCDate()+1)){if(last&&date>last)break;const iso=date.toISOString().slice(0,10);if(wanted.has(date.getUTCDay())&&!excluded.has(iso))dates.push(new Date((moves[iso]||iso)+'T'+String(hour).padStart(2,'0')+':'+String(minute).padStart(2,'0')+':00-03:00').toISOString())}
  return dates;
}
export function termCalendarMoves(raw:string|undefined,weekdays:number[]): Record<string,string> {
  const code=[...new Set(weekdays)].sort((a,b)=>a-b).join('-');
  try{const moves=JSON.parse(raw||'{}');return moves[code]||({'1-3':'S/Q','2-4':'T/Q'}[code as '1-3'|'2-4']?moves[scheduleCode(weekdays)]:null)||{}}catch{return {}}
}
async function runBatches(db:D1Database,statements:D1PreparedStatement[],size=70){for(let i=0;i<statements.length;i+=size)await db.batch(statements.slice(i,i+size));}

export async function scheduledLessonWrites(db:D1Database,input:{courseId:string;courseTemplateId:string;startDate:string;weekdays:number[];startTime:string;createdAt:string;excludedDates?:string[];endDate?:string;moves?:Record<string,string>}){
  const templates=await db.prepare('SELECT id,sequence,title,summary FROM academy_lesson_templates WHERE course_template_id=? ORDER BY sequence').bind(input.courseTemplateId).all<{id:string;sequence:number;title:string;summary:string}>();
  const dates=lessonDates(input.startDate,input.weekdays,input.startTime,templates.results.length,input.excludedDates,input.endDate,input.moves);
  if(dates.length<templates.results.length)throw new AcademyError('O período letivo não comporta os 35 encontros nos dias selecionados.');
  return templates.results.map((lesson,index)=>db.prepare('INSERT INTO academy_lessons(id,course_id,lesson_template_id,title,summary,scheduled_at,duration_minutes,sequence,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)').bind(crypto.randomUUID(),input.courseId,lesson.id,lesson.title,lesson.summary,dates[index],classDefaults.durationMinutes,lesson.sequence,'scheduled',input.createdAt));
}

export async function createScheduledLessons(db:D1Database,input:Parameters<typeof scheduledLessonWrites>[1]){
  await runBatches(db,await scheduledLessonWrites(db,input));
}

type CalendarTerm = {id:string;start_date:string;end_date:string;excluded_dates:string;calendar_moves:string;calendar_groups:string|null};
export async function termForCourse(db:D1Database,templateId:string,startDate:string,planningId:string|null=null) {
  return db.prepare(`SELECT t.id,t.start_date,t.end_date,t.excluded_dates,t.calendar_moves,t.calendar_groups FROM academy_terms t
    WHERE t.active=1 AND ? BETWEEN t.start_date AND t.end_date AND (? IS NULL OR t.id=?)
      AND (t.course_template_ids IS NULL OR EXISTS(SELECT 1 FROM json_each(t.course_template_ids) WHERE value=?))
    ORDER BY (t.course_template_ids IS NOT NULL) DESC,t.updated_at DESC LIMIT 1`).bind(startDate,planningId,planningId,templateId).first<CalendarTerm>();
}

export async function rescheduleCoursesForTerm(db:D1Database,input:{startDate:string;endDate:string;excludedDates:string[];updatedAt:string;calendarMoves?:string;termWrites?:D1PreparedStatement[];courseTemplateIds?:string[]|null;previousPeriod?:{start:string;end:string};planningId?:string;onlyCourseId?:string;requestedStart?:string;requestedWeekdays?:number[];requestedTime?:string;classWrites?:D1PreparedStatement[]}){
  type Lesson = {id:string;course_id:string;status:string;scheduled_at:string;calendar_override:number;recorded:number};
  const [courses,lessons]=await Promise.all([
    db.prepare("SELECT id,weekdays,start_time,start_date,course_template_id,planning_id FROM academy_courses WHERE status='active'").all<{id:string;weekdays:string;start_time:string;start_date:string;course_template_id:string|null;planning_id:string|null}>(),
    db.prepare("SELECT l.id,l.course_id,l.status,l.scheduled_at,l.calendar_override,EXISTS(SELECT 1 FROM academy_attendance a WHERE a.lesson_id=l.id) recorded FROM academy_lessons l JOIN academy_courses c ON c.id=l.course_id WHERE c.status='active' ORDER BY l.course_id,l.sequence").all<Lesson>(),
  ]);
  const byCourse=new Map<string,Lesson[]>();
  for(const lesson of lessons.results){
    const group=byCourse.get(lesson.course_id)||[];
    group.push(lesson);
    byCourse.set(lesson.course_id,group);
  }
  const classUpdates:{id:string;startDate:string;endDate:string}[]=[];
  const lessonUpdates:{id:string;stamp:string}[]=[];
  const schoolDay=(date:string)=>new Date(Date.parse(date)-3*3600_000).toISOString().slice(0,10);
  let skippedCourses=0;
  for(const classroom of courses.results){
    if(input.onlyCourseId&&classroom.id!==input.onlyCourseId)continue;
    if(!input.onlyCourseId&&classroom.planning_id&&classroom.planning_id!==input.planningId)continue;
    const scoped=Array.isArray(input.courseTemplateIds);
    if(scoped&&!input.courseTemplateIds!.includes(classroom.course_template_id||''))continue;
    const date=classroom.start_date;
    const inPeriod=date>=input.startDate&&date<=input.endDate;
    const prior=input.previousPeriod;
    if(!input.onlyCourseId&&scoped&&!inPeriod&&classroom.planning_id!==input.planningId&&!(prior&&date>=prior.start&&date<=prior.end))continue;
    const classStart=input.requestedStart||(scoped&&inPeriod?date:input.startDate);
    let weekdays:number[]=[];
    try{const days=JSON.parse(classroom.weekdays);if(Array.isArray(days))weekdays=days}catch{}
    if(input.requestedWeekdays)weekdays=input.requestedWeekdays;
    const group=byCourse.get(classroom.id)||[];
    if(!weekdays.length||!group.length){skippedCourses++;continue}
    const fixed=(lesson:Lesson)=>lesson.status!=='scheduled'||Boolean(lesson.calendar_override)||Boolean(lesson.recorded)||Date.parse(lesson.scheduled_at)<Date.parse(input.updatedAt);
    const dates=lessonDates(classStart,weekdays,input.requestedTime||classroom.start_time,input.onlyCourseId?group.length*2:group.length,input.excludedDates,input.endDate,termCalendarMoves(input.calendarMoves,weekdays));
    let finalDates:string[];
    if(input.onlyCourseId){
      const preserved=new Set(group.filter(lesson=>fixed(lesson)&&lesson.status!=='cancelled').map(lesson=>schoolDay(lesson.scheduled_at)));
      const available=[...new Map(dates.filter(stamp=>!preserved.has(schoolDay(stamp))&&Date.parse(stamp)>=Date.parse(input.updatedAt)).map(stamp=>[schoolDay(stamp),stamp])).values()].sort();
      if(available.length<group.filter(lesson=>!fixed(lesson)).length){skippedCourses++;continue}
      finalDates=group.map(lesson=>fixed(lesson)?lesson.scheduled_at:available.shift()!);
    }else{
      if(dates.length<group.length){skippedCourses++;continue}
      finalDates=group.map((lesson,index)=>fixed(lesson)?lesson.scheduled_at:dates[index]);
    }
    const occupied=finalDates.filter((_,index)=>group[index].status!=='cancelled');
    if(new Set(occupied.map(schoolDay)).size!==occupied.length){skippedCourses++;continue}
    for(const [index,lesson] of group.entries())if(!fixed(lesson)&&lesson.scheduled_at!==finalDates[index])lessonUpdates.push({id:lesson.id,stamp:finalDates[index]});
    classUpdates.push({id:classroom.id,startDate:classStart,endDate:schoolDay([...finalDates].sort().at(-1)!)});
  }
  if(input.onlyCourseId&&!classUpdates.length)throw new AcademyError('O período não comporta as aulas restantes sem conflito. Escolha outra data ou planejamento.',409);
  const changes=[...(input.termWrites||[]),...(input.classWrites||[])];
  if(lessonUpdates.length)changes.push(db.prepare(`WITH changes AS (SELECT json_extract(value,'$.id') id,json_extract(value,'$.stamp') stamp FROM json_each(?))
    UPDATE academy_lessons SET scheduled_at=(SELECT stamp FROM changes WHERE changes.id=academy_lessons.id)
    WHERE id IN (SELECT id FROM changes)`).bind(JSON.stringify(lessonUpdates)));
  if(classUpdates.length)changes.push(db.prepare(`WITH changes AS (SELECT json_extract(value,'$.id') id,json_extract(value,'$.endDate') end_date,json_extract(value,'$.startDate') start_date FROM json_each(?))
    UPDATE academy_courses SET (start_date,end_date)=(SELECT start_date,end_date FROM changes WHERE changes.id=academy_courses.id),planning_id=COALESCE(?,planning_id),updated_at=?
    WHERE id IN (SELECT id FROM changes)`).bind(JSON.stringify(classUpdates),input.planningId||null,input.updatedAt));
  changes.push(attendanceTaskStatement(db,input.updatedAt,input.onlyCourseId));
  await db.batch(changes);
  return {updatedCourses:classUpdates.length,skippedCourses,lessonUpdates};
}

export function attendanceTaskStatement(db:D1Database,createdAt:string,courseId?:string){
  return db.prepare("INSERT INTO academy_staff_tasks(id,teacher_id,course_id,kind,title,due_at,status,created_by,created_at) SELECT 'attendance-'||l.id,c.teacher_id,c.id,'attendance','Registrar presença · '||l.title,l.scheduled_at,'pending',c.teacher_id,? FROM academy_lessons l JOIN academy_courses c ON c.id=l.course_id WHERE c.status='active' AND l.status='scheduled' AND (? IS NULL OR c.id=?) ON CONFLICT(id) DO UPDATE SET teacher_id=excluded.teacher_id,title=excluded.title,due_at=excluded.due_at WHERE academy_staff_tasks.status='pending' AND (academy_staff_tasks.due_at<>excluded.due_at OR academy_staff_tasks.teacher_id<>excluded.teacher_id OR academy_staff_tasks.title<>excluded.title)").bind(createdAt,courseId||null,courseId||null);
}
export async function ensureAttendanceTasks(db:D1Database,createdAt:string){
  await db.batch([
    attendanceTaskStatement(db,createdAt),
    db.prepare(`UPDATE academy_staff_tasks SET teacher_id=(SELECT teacher_id FROM academy_courses WHERE id=academy_staff_tasks.course_id)
      WHERE status='pending' AND EXISTS(SELECT 1 FROM academy_courses c WHERE c.id=academy_staff_tasks.course_id AND c.status='active' AND c.teacher_id<>academy_staff_tasks.teacher_id)`)
  ]);
}

export async function saveTemplateMaterial(db:D1Database,input:{
  id:string; courseTemplateId:string; lessonTemplateId:string|null; title:string; description:string; kind:string;
  objectKey:string|null; externalUrl:string|null; mimeType:string|null; sizeBytes:number; createdBy:string; createdAt:string;
}){
  const {id,courseTemplateId,lessonTemplateId,title,description,kind,objectKey,externalUrl,mimeType,sizeBytes,createdBy,createdAt}=input;
  const [inserted]=await db.batch([
    db.prepare('INSERT INTO academy_template_materials(id,course_template_id,lesson_template_id,title,description,kind,object_key,external_url,mime_type,size_bytes,created_by,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING')
      .bind(id,courseTemplateId,lessonTemplateId,title,description,kind,objectKey,externalUrl,mimeType,sizeBytes,createdBy,createdAt),
    db.prepare(`INSERT OR IGNORE INTO academy_materials(id,course_id,lesson_id,title,description,kind,object_key,external_url,mime_type,size_bytes,created_by,created_at)
      SELECT 'inherited-'||c.id||'-'||m.id,c.id,
        (SELECT id FROM academy_lessons WHERE course_id=c.id AND lesson_template_id=m.lesson_template_id LIMIT 1),
        m.title,m.description,m.kind,m.object_key,m.external_url,m.mime_type,m.size_bytes,m.created_by,m.created_at
      FROM academy_template_materials m JOIN academy_courses c ON c.course_template_id=m.course_template_id WHERE m.id=?`).bind(id)
  ]);
  return inserted.meta.changes>0;
}

export async function syncTemplateMaterialsToCourse(db:D1Database,input:{courseId:string;courseTemplateId:string;createdBy:string;createdAt:string}){
  const materials=await db.prepare('SELECT * FROM academy_template_materials WHERE course_template_id=? ORDER BY created_at').bind(input.courseTemplateId).all<Record<string,unknown>>();
  const lessons=await db.prepare('SELECT id,lesson_template_id FROM academy_lessons WHERE course_id=?').bind(input.courseId).all<{id:string;lesson_template_id:string|null}>();
  const lessonMap=new Map(lessons.results.map(lesson=>[lesson.lesson_template_id,lesson.id]));
  const statements=materials.results.map(material=>db.prepare('INSERT OR IGNORE INTO academy_materials(id,course_id,lesson_id,title,description,kind,object_key,external_url,mime_type,size_bytes,created_by,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').bind(`inherited-${input.courseId}-${material.id}`,input.courseId,material.lesson_template_id?lessonMap.get(String(material.lesson_template_id))||null:null,material.title,material.description,material.kind,material.object_key,material.external_url,material.mime_type,material.size_bytes,input.createdBy,input.createdAt));
  await runBatches(db,statements);
}

export async function ensureCourseCatalog(db:D1Database,now:string){
  const revision='unit-plan-v1';
  if(await db.prepare('SELECT id FROM academy_catalog_revisions WHERE id=?').bind(revision).first())return false;
  const courses=ENGLISH_LEVELS.map((title,index)=>({id:COURSE_TEMPLATE_IDS[index],title,sequence:index+1}));
  const stored=await db.prepare('SELECT id,title FROM academy_course_templates WHERE active=1').all<{id:string;title:string}>();
  const catalog=[...new Map([...courses,...stored.results].map(course=>[course.id,course])).values()];
  const lessons=catalog.flatMap(course=>(unitPlan(course.title)||[]).map(item=>({...item,course:course.id,id:`${course.id}-lesson-${item.sequence}`})));
  const courseJson=JSON.stringify(courses),lessonJson=JSON.stringify(lessons);
  const cte="WITH plan AS (SELECT json_extract(value,'$.id') id,json_extract(value,'$.course') course,json_extract(value,'$.title') title,json_extract(value,'$.kind') kind,json_extract(value,'$.sequence') sequence FROM json_each(?))";
  await db.batch([
    db.prepare(`INSERT OR IGNORE INTO academy_course_templates(id,title,language,sequence,description,lesson_count,active,updated_at)
      SELECT json_extract(value,'$.id'),json_extract(value,'$.title'),'Inglês',json_extract(value,'$.sequence'),'',35,1,? FROM json_each(?)`).bind(now,courseJson),
    db.prepare(cte+` INSERT OR IGNORE INTO academy_lesson_templates(id,course_template_id,sequence,title,kind,summary,updated_at)
      SELECT id,course,sequence,title,kind,'',? FROM plan WHERE NOT EXISTS(SELECT 1 FROM academy_lesson_templates t WHERE t.course_template_id=plan.course AND t.sequence=plan.sequence)
      AND NOT EXISTS(SELECT 1 FROM academy_catalog_revisions WHERE id=?)`).bind(lessonJson,now,revision),
    db.prepare(cte+` UPDATE academy_lesson_templates AS t SET (title,kind,updated_at)=(SELECT title,kind,? FROM plan WHERE plan.course=t.course_template_id AND plan.sequence=t.sequence)
      WHERE EXISTS(SELECT 1 FROM plan WHERE plan.course=t.course_template_id AND plan.sequence=t.sequence) AND NOT EXISTS(SELECT 1 FROM academy_catalog_revisions WHERE id=?)`).bind(lessonJson,now,revision),
    db.prepare(cte+` UPDATE academy_lessons AS l SET title=(SELECT plan.title FROM academy_lesson_templates t JOIN plan ON plan.course=t.course_template_id AND plan.sequence=t.sequence WHERE t.id=l.lesson_template_id)
      WHERE l.status='scheduled' AND EXISTS(SELECT 1 FROM academy_lesson_templates t JOIN plan ON plan.course=t.course_template_id AND plan.sequence=t.sequence WHERE t.id=l.lesson_template_id)
      AND NOT EXISTS(SELECT 1 FROM academy_attendance a WHERE a.lesson_id=l.id) AND NOT EXISTS(SELECT 1 FROM academy_catalog_revisions WHERE id=?)`).bind(lessonJson,revision),
    db.prepare('INSERT OR IGNORE INTO academy_catalog_revisions(id,applied_at) VALUES(?,?)').bind(revision,now),
  ]);
  return true;
}

export async function ensureDemoWorkspace() {
  const { db } = academyBindings();
  const now = new Date().toISOString();
  await ensureCourseCatalog(db,now);
  const statements = [
    db.prepare('INSERT OR IGNORE INTO academy_users(id,email,name,role,active,created_at) VALUES(?,?,?,?,1,?)').bind(DEMO_ACCOUNTS.admin.id,demoAdminEmail(),DEMO_ACCOUNTS.admin.name,'admin',now),
    db.prepare('INSERT OR IGNORE INTO academy_programs(id,title,language,levels,created_at) VALUES(?,?,?,?,?)').bind('english','Inglês','Inglês',JSON.stringify(ENGLISH_LEVELS),now),
    db.prepare('INSERT OR IGNORE INTO academy_users(id,email,name,role,active,created_at) VALUES(?,?,?,?,1,?)').bind(DEMO_ACCOUNTS.teacher.id, DEMO_ACCOUNTS.teacher.email, DEMO_ACCOUNTS.teacher.name, 'teacher', now),
    db.prepare('INSERT OR IGNORE INTO academy_users(id,email,name,role,active,created_at) VALUES(?,?,?,?,1,?)').bind(DEMO_ACCOUNTS.student.id, DEMO_ACCOUNTS.student.email, DEMO_ACCOUNTS.student.name, 'student', now),
    db.prepare('INSERT OR IGNORE INTO academy_courses(id,code,title,language,level,description,teacher_id,start_date,end_date,weekdays,start_time,duration_minutes,room,color,status,created_at,updated_at,course_template_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind('demo-advanced-2','ADV2-TQ-1520-2026','Advanced 2 · T/Q 15:20','Inglês','Advanced 2','Fluência, personalidade e conversação para situações reais.',DEMO_ACCOUNTS.teacher.id,now.slice(0,10),null,'[2,4]','15:20',75,'Sala ID Vilas','crimson','active',now,now,'advanced-2'),
    db.prepare('INSERT OR IGNORE INTO academy_enrollments(id,course_id,student_id,status,joined_at) VALUES(?,?,?,?,?)').bind('demo-enrollment','demo-advanced-2',DEMO_ACCOUNTS.student.id,'active',now),
    db.prepare('INSERT OR IGNORE INTO academy_lessons(id,course_id,lesson_template_id,title,summary,scheduled_at,duration_minutes,sequence,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)').bind('demo-lesson-1','demo-advanced-2','advanced-2-lesson-1','Real conversations · Identity','Construção de repertório e confiança para falar sobre identidade.',future(-7),75,1,'completed',now),
    db.prepare('INSERT OR IGNORE INTO academy_lessons(id,course_id,lesson_template_id,title,summary,scheduled_at,duration_minutes,sequence,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)').bind('demo-lesson-2','demo-advanced-2','advanced-2-lesson-2','Job interviews · Your story','Entrevistas, experiências e respostas com personalidade.',future(2),75,2,'scheduled',now),
    db.prepare('INSERT OR IGNORE INTO academy_materials(id,course_id,lesson_id,title,description,kind,external_url,mime_type,size_bytes,created_by,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)').bind('demo-material','demo-advanced-2','demo-lesson-1','Conversation Builder · Unit 1','PDF demonstrativo vinculado à primeira aula.','pdf','/materials/ebook-1.pdf','application/pdf',0,DEMO_ACCOUNTS.teacher.id,now),
    db.prepare('INSERT OR IGNORE INTO academy_assignments(id,course_id,lesson_id,title,instructions,due_at,max_score,created_at) VALUES(?,?,?,?,?,?,?,?)').bind('demo-homework','demo-advanced-2','demo-lesson-2','Homework · My professional story','Prepare uma apresentação de dois minutos sobre sua trajetória.',future(5),10,now),
    db.prepare('INSERT OR IGNORE INTO academy_submissions(id,assignment_id,student_id,status,feedback) VALUES(?,?,?,?,?)').bind('demo-submission','demo-homework',DEMO_ACCOUNTS.student.id,'pending',''),
    db.prepare('INSERT OR IGNORE INTO academy_attendance(id,lesson_id,student_id,status,note,marked_by,marked_at) VALUES(?,?,?,?,?,?,?)').bind('demo-attendance','demo-lesson-1',DEMO_ACCOUNTS.student.id,'present','Participou ativamente.',DEMO_ACCOUNTS.teacher.id,now),
    db.prepare('INSERT OR IGNORE INTO academy_grades(id,course_id,student_id,category,title,score,max_score,weight,note,graded_at) VALUES(?,?,?,?,?,?,?,?,?,?)').bind('demo-grade-oral','demo-advanced-2',DEMO_ACCOUNTS.student.id,'oral','Teste oral',82,100,2,'Boa fluência; ampliar precisão.',now),
    db.prepare('INSERT OR IGNORE INTO academy_grades(id,course_id,student_id,category,title,score,max_score,weight,note,graded_at) VALUES(?,?,?,?,?,?,?,?,?,?)').bind('demo-grade-homework','demo-advanced-2',DEMO_ACCOUNTS.student.id,'homework','Dever de casa',90,100,1,'Entrega consistente.',now),
    db.prepare('INSERT OR IGNORE INTO academy_evaluations(id,course_id,student_id,period,fluency,pronunciation,vocabulary,grammar,participation,homework,comment,published_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').bind('demo-evaluation','demo-advanced-2',DEMO_ACCOUNTS.student.id,'2026-11',8,8,7,7,9,9,'Você está falando com mais segurança. O próximo passo é variar o vocabulário e sustentar respostas mais longas.',now),
  ];
  await db.batch(statements);
  await db.prepare('UPDATE academy_courses SET program_id=? WHERE id=? AND program_id IS NULL').bind('english','demo-advanced-2').run();
  await seedClassroomDemo(db,now);
}

async function seedClassroomDemo(db:D1Database,now:string){
  const classes=[
    {id:'test-preint-1',template:'pre-intermediate-1',level:'Pre-Intermediate 1',days:[1,3],time:'09:00',start:'2026-11-16'},
    {id:'test-intermediate-1',template:'intermediate-1',level:'Intermediate 1',days:[2,4],time:'15:20',start:'2026-11-17'},
    {id:'test-advanced-1',template:'advanced-1',level:'Advanced 1',days:[1,3],time:'18:30',start:'2026-11-16'},
    {id:'test-teens-2',template:'teens-2',level:'Teens 2',days:[2,4],time:'10:30',start:'2026-11-17'},
  ];
  const studentStatements=Array.from({length:30},(_,index)=>{const n=String(index+1).padStart(2,'0');return db.prepare("INSERT OR IGNORE INTO academy_users(id,email,name,role,active,created_at) VALUES(?,?,?,'student',1,?)").bind(`test-student-${n}`,`aluno${n}@teste.id`,`Aluno Teste ${n}`,now)});
  const classStatements=classes.map(item=>db.prepare('INSERT OR IGNORE INTO academy_courses(id,code,title,language,level,description,teacher_id,start_date,end_date,weekdays,start_time,duration_minutes,room,color,status,created_at,updated_at,course_template_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(item.id,classCode(item.level,item.days,item.time,item.start),classTitle(item.level,item.days,item.time),'Inglês',item.level,`Turma de teste · ${item.level}`,DEMO_ACCOUNTS.teacher.id,item.start,null,JSON.stringify(item.days),item.time,75,'ID Vilas','crimson','active',now,now,item.template));
  const enrollmentStatements=Array.from({length:30},(_,index)=>{const n=String(index+1).padStart(2,'0'),classroom=classes[index%classes.length];return db.prepare("INSERT OR IGNORE INTO academy_enrollments(id,course_id,student_id,status,joined_at) VALUES(?,?,?,'active',?)").bind(`test-enrollment-${n}`,classroom.id,`test-student-${n}`,now)});
  await runBatches(db,[...studentStatements,...classStatements,...enrollmentStatements]);
  for(const classroom of classes){const existing=await db.prepare('SELECT id FROM academy_lessons WHERE course_id=? LIMIT 1').bind(classroom.id).first();if(!existing)await createScheduledLessons(db,{courseId:classroom.id,courseTemplateId:classroom.template,startDate:classroom.start,weekdays:classroom.days,startTime:classroom.time,createdAt:now});}
  const first=await db.prepare('SELECT course_id,id FROM academy_lessons WHERE sequence=1 AND course_id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(classes.map(item=>item.id))).all<{course_id:string;id:string}>();
  const firstLessons=new Map(first.results.map(lesson=>[lesson.course_id,lesson]));
  const academicStatements:D1PreparedStatement[]=[];
  for(let index=0;index<30;index++){
    const n=String(index+1).padStart(2,'0'),classroom=classes[index%classes.length],lesson=firstLessons.get(classroom.id);
    if(!lesson)continue;
    const score=65+(index%7)*5,status=index%8===0?'absent':'present';
    academicStatements.push(db.prepare('INSERT OR IGNORE INTO academy_grades(id,course_id,student_id,category,title,score,max_score,weight,note,graded_at) VALUES(?,?,?,?,?,?,?,?,?,?)').bind(`test-grade-${n}`,classroom.id,`test-student-${n}`,'daily','Avaliação diagnóstica',score,100,1,'Registro de teste para validação do painel.',now));
    academicStatements.push(db.prepare('INSERT OR IGNORE INTO academy_attendance(id,lesson_id,student_id,status,note,marked_by,marked_at) VALUES(?,?,?,?,?,?,?)').bind(`test-attendance-${n}`,lesson.id,`test-student-${n}`,status,'Registro de teste.',DEMO_ACCOUNTS.teacher.id,now));
  }
  await runBatches(db,academicStatements);
}

export const evaluationWindowSelect=`SELECT c.id,c.status,c.title,c.teacher_id,
  MAX(c.start_date,COALESCE(t.start_date,c.start_date)) AS period_start,
  COALESCE(t.end_date,c.end_date,(SELECT substr(max(l.scheduled_at),1,10) FROM academy_lessons l WHERE l.course_id=c.id AND l.status<>'cancelled'),c.start_date) AS period_end
  FROM academy_courses c LEFT JOIN academy_terms t ON t.id=c.planning_id AND t.active=1`;
export type EvaluationWindow={id:string;status:string;title:string;teacher_id:string;period_start:string;period_end:string};
const monthNames=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
export function evaluationPeriodAliases(period:string){
  const [year,month]=period.split('-');
  const name=monthNames[Number(month)-1];
  return [period,`${name} ${year}`,`${name} de ${year}`];
}
function uniqueEvaluations(rows:Record<string,unknown>[]){
  const found=new Map<string,Record<string,unknown>>();
  for(const row of rows){
    if(typeof row.period!=='string')continue;
    const value=row.period.trim().toLowerCase(),old=/^([a-zç]+) (?:de )?(\d{4})$/.exec(value);
    const month=old?monthNames.indexOf(old[1])+1:0;
    const period=month?`${old![2]}-${String(month).padStart(2,'0')}`:row.period;
    const key=JSON.stringify([row.course_id,row.student_id,period]);
    if(!found.has(key))found.set(key,{...row,period});
  }
  return [...found.values()];
}
export function evaluationMonths(start:string,end:string){
  const months:string[]=[];
  if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||!/^\d{4}-\d{2}-\d{2}$/.test(end)||start>end)return months;
  const cursor=new Date(start.slice(0,7)+'-01T12:00:00Z');
  while(Number.isFinite(cursor.getTime())&&cursor.toISOString().slice(0,7)<=end.slice(0,7)&&months.length<36){
    months.push(cursor.toISOString().slice(0,7));cursor.setUTCMonth(cursor.getUTCMonth()+1);
  }
  return months;
}
export function evaluationDueAt(month:string){
  const date=new Date(month+'-01T03:00:00Z');date.setUTCMonth(date.getUTCMonth()+1);return date.toISOString();
}
function monthlyEvaluationTasks(windows:EvaluationWindow[],enrollments:Record<string,unknown>[],evaluations:Record<string,unknown>[],now:string,teacherNames:Map<unknown,unknown>,includeScheduled:boolean){
  const roster=new Map<unknown,Set<unknown>>(),published=new Map<string,Map<unknown,string>>();
  for(const enrollment of enrollments){
    if(enrollment.status!=='active')continue;
    if(!roster.has(enrollment.course_id))roster.set(enrollment.course_id,new Set());
    roster.get(enrollment.course_id)!.add(enrollment.student_id);
  }
  for(const row of evaluations){
    const key=row.course_id+':'+row.period;
    if(!published.has(key))published.set(key,new Map());
    published.get(key)!.set(row.student_id,String(row.published_at));
  }
  return windows.flatMap(window=>{
    const students=roster.get(window.id),months=evaluationMonths(window.period_start,window.period_end);
    if(window.status!=='active'||!students?.size)return [];
    return months.flatMap(month=>{
      const due=evaluationDueAt(month);if(due>now&&!includeScheduled)return [];
      const completed=published.get(window.id+':'+month);
      const dates=[...students].map(student=>completed?.get(student));
      const done=dates.every(Boolean);
      return [{id:'evaluation-month-'+window.id+'-'+month,kind:'evaluation',evaluation_month:month,
        title:'Evaluation · '+new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(month+'-01T12:00:00Z')),
        course_id:window.id,course_title:window.title,teacher_id:window.teacher_id,teacher_name:teacherNames.get(window.id),due_at:due,
        status:done?'completed':due>now?'scheduled':'pending',release_at:due,completed_at:done?dates.sort().at(-1):null}];
    });
  });
}

export async function loadAcademyData(user: AcademyUser, overviewOnly=false) {
  const { db } = academyBindings();
  const demoUser=Object.values(DEMO_ACCOUNTS).some(account=>account.id===user.id);
  const demoSeed=demoUser?await db.prepare('SELECT id FROM academy_users WHERE id=?').bind('test-student-30').first():null;
  const now=new Date().toISOString();
  let initialized=false;
  if(demoUser&&!demoSeed){await ensureDemoWorkspace();initialized=true}
  else if(user.role!=='student')initialized=await ensureCourseCatalog(db,now);
  if(initialized)await ensureAttendanceTasks(db,now);
  const teacher = user.role !== 'student';
  const admin = user.role === 'admin';
  const courseScope = admin ? "SELECT id FROM academy_courses WHERE status<>'archived' AND ? IS NOT NULL" : teacher ? "SELECT id FROM academy_courses WHERE status<>'archived' AND teacher_id=?" : `SELECT course_id FROM academy_enrollments WHERE student_id=? AND status='active'`;
  const coursesSql = teacher
    ? `SELECT c.*,u.name teacher_name,(SELECT count(*) FROM academy_enrollments e WHERE e.course_id=c.id AND e.status='active') student_count FROM academy_courses c JOIN academy_users u ON u.id=c.teacher_id WHERE c.status<>'archived' AND c.teacher_id=? ORDER BY c.created_at DESC`
    : `SELECT c.*,u.name teacher_name,e.status enrollment_status FROM academy_courses c JOIN academy_enrollments e ON e.course_id=c.id JOIN academy_users u ON u.id=c.teacher_id WHERE e.student_id=? AND e.status='active' ORDER BY c.created_at DESC`;
  const studentFilter = teacher ? '' : ' AND student_id=?';
  const queries = [
    db.prepare(admin?coursesSql.replace('c.teacher_id=?','? IS NOT NULL'):coursesSql).bind(user.id),
    db.prepare(`SELECT e.*,u.name student_name,u.email student_email FROM academy_enrollments e JOIN academy_users u ON u.id=e.student_id WHERE e.course_id IN (${courseScope})${teacher?'':' AND e.student_id=?'} ORDER BY u.name`).bind(...(teacher?[user.id]:[user.id,user.id])),
    db.prepare(`SELECT l.*, ${lessonEndsAtSql} attendance_opens_at FROM academy_lessons l WHERE l.course_id IN (${courseScope}) ORDER BY l.scheduled_at`).bind(user.id),
    db.prepare(`SELECT * FROM academy_materials WHERE course_id IN (${courseScope}) ORDER BY created_at DESC`).bind(user.id),
    db.prepare(`SELECT * FROM academy_assignments WHERE course_id IN (${courseScope}) ORDER BY due_at`).bind(user.id),
    db.prepare(`SELECT * FROM academy_submissions WHERE assignment_id IN (SELECT id FROM academy_assignments WHERE course_id IN (${courseScope}))${studentFilter}`).bind(...(teacher ? [user.id] : [user.id, user.id])),
    db.prepare(`SELECT * FROM academy_attendance WHERE lesson_id IN (SELECT id FROM academy_lessons WHERE course_id IN (${courseScope}))${studentFilter}`).bind(...(teacher ? [user.id] : [user.id, user.id])),
    db.prepare(`SELECT * FROM academy_grades WHERE course_id IN (${courseScope})${studentFilter}${teacher?'':" AND (report_card_id IS NULL OR report_card_id IN (SELECT id FROM academy_report_cards WHERE status='published'))"} ORDER BY graded_at DESC`).bind(...(teacher ? [user.id] : [user.id, user.id])),
    db.prepare(`SELECT * FROM academy_evaluations WHERE course_id IN (${courseScope})${studentFilter} ORDER BY published_at DESC`).bind(...(teacher ? [user.id] : [user.id, user.id])),
  ];
  // A single read batch keeps the workspace ready after one D1 round trip.
  const taskQuery=`SELECT t.*,u.name teacher_name,c.title course_title,CASE WHEN t.kind='evaluation' THEN strftime('%Y-%m',t.due_at,'-3 hours') END evaluation_month FROM academy_staff_tasks t
    JOIN academy_courses c ON c.id=t.course_id JOIN academy_users u ON u.id=c.teacher_id
    WHERE c.status='active' AND (t.kind<>'attendance' OR EXISTS(SELECT 1 FROM academy_lessons l WHERE t.id LIKE 'attendance-%' AND l.id=substr(t.id,12) AND l.course_id=c.id AND l.status<>'cancelled'))`;
  queries.push(db.prepare('SELECT id,email,name,role,avatar_url FROM academy_users WHERE id=?').bind(user.id));
  const extras:Record<string,D1PreparedStatement>={};
  if(teacher){
    if(!overviewOnly)extras.lessonTemplates=admin?db.prepare('SELECT * FROM academy_lesson_templates ORDER BY course_template_id,sequence'):
      db.prepare("SELECT * FROM academy_lesson_templates WHERE course_template_id IN (SELECT course_template_id FROM academy_courses WHERE teacher_id=? AND status<>'archived') ORDER BY course_template_id,sequence").bind(user.id);
    extras.evaluationWindows=db.prepare(evaluationWindowSelect+` WHERE c.id IN (${courseScope})`).bind(user.id);
    extras.gradeSettings=db.prepare('SELECT * FROM academy_grade_settings ORDER BY position');
    if(!admin)extras.terms=db.prepare("SELECT id,name,start_date,end_date,calendar_groups FROM academy_terms WHERE id IN (SELECT planning_id FROM academy_courses WHERE teacher_id=? AND status<>'archived')").bind(user.id);
    extras.tasks=admin?db.prepare(taskQuery+' ORDER BY t.status,t.due_at'):db.prepare(taskQuery+' AND c.teacher_id=? ORDER BY t.status,t.due_at').bind(user.id);
  }
  extras.reportCards=db.prepare(`SELECT * FROM academy_report_cards WHERE course_id IN (${courseScope})${teacher?'':" AND student_id=? AND status='published'"} ORDER BY updated_at DESC`).bind(...(teacher?[user.id]:[user.id,user.id]));
  if(admin){
    extras.programs=db.prepare('SELECT * FROM academy_programs ORDER BY created_at');
    extras.courseTemplates=db.prepare('SELECT * FROM academy_course_templates WHERE active=1 ORDER BY sequence');
    extras.templateMaterials=db.prepare('SELECT * FROM academy_template_materials ORDER BY created_at DESC');
    extras.users=db.prepare('SELECT id,email,name,role,active FROM academy_users ORDER BY name');
    extras.terms=db.prepare('SELECT * FROM academy_terms ORDER BY start_date DESC');
  }
  const [courses,enrollments,lessons,materials,assignments,submissions,attendance,grades,evaluations,profiles,...additional]=await db.batch([...queries,...Object.values(extras)]);
  const profile=profiles.results[0];
  const views=new Map(Object.keys(extras).map((key,index)=>[key,additional[index].results]));
  const optional=(key:string)=>views.get(key)||[];
  const evaluationWindows=optional('evaluationWindows') as EvaluationWindow[];
  const teacherNames=new Map((courses.results as Record<string,unknown>[]).map(row=>[row.id,row.teacher_name]));
  const monthlyEvaluations=uniqueEvaluations(evaluations.results as Record<string,unknown>[]);
  const evaluationTasks=monthlyEvaluationTasks(evaluationWindows,enrollments.results as Record<string,unknown>[],monthlyEvaluations,now,teacherNames,admin);
  const monthlyKeys=new Set(evaluationTasks.map(task=>task.course_id+':'+task.evaluation_month));
  const tasks=(optional('tasks') as Record<string,unknown>[])
    .filter(task=>task.status!=='cancelled'&&(admin||task.status==='completed'||!task.release_at||String(task.release_at)<=now)
      &&(task.kind!=='evaluation'||!monthlyKeys.has(task.course_id+':'+task.evaluation_month)))
    .map(task=>task.status==='pending'&&task.release_at&&String(task.release_at)>now?{...task,status:'scheduled'}:task);
  return { evaluationMonths:Object.fromEntries(evaluationWindows.map(window=>[window.id,evaluationMonths(window.period_start,window.period_end)])), user:profile||user, presets:{classDefaults,evaluationCriteria,gradeCategories,englishLevels:ENGLISH_LEVELS}, programs:optional('programs'), courseTemplates:optional('courseTemplates'), lessonTemplates:optional('lessonTemplates'), templateMaterials:optional('templateMaterials'), users:optional('users'), courses: courses.results, enrollments: enrollments.results, lessons: lessons.results, materials: materials.results, assignments: assignments.results, submissions: submissions.results, attendance: attendance.results, grades: grades.results, evaluations: monthlyEvaluations, gradeSettings:optional('gradeSettings'), reportCards:optional('reportCards'), tasks:[...tasks,...evaluationTasks], terms:optional('terms'), legacyMyIDAvailable: true };
}

export async function assertTeacherCourse(user: AcademyUser, courseId: string) {
  if (user.role === 'student') throw new AcademyError('Acesso negado.', 403);
  const { db } = academyBindings();
  const course = await db.prepare(user.role==='admin'?"SELECT id FROM academy_courses WHERE id=? AND status<>'archived' AND ? IS NOT NULL":"SELECT id FROM academy_courses WHERE id=? AND status<>'archived' AND teacher_id=?").bind(courseId, user.id).first();
  if (!course) throw new AcademyError('Turma não encontrada para este professor.', 404);
}

export async function canAccessMaterial(user: AcademyUser, materialId: string) {
  const { db } = academyBindings();
  const row = await db.prepare(`SELECT m.*, CASE ?
    WHEN 'admin' THEN 1
    WHEN 'teacher' THEN c.teacher_id=? AND c.status<>'archived'
    WHEN 'student' THEN EXISTS(SELECT 1 FROM academy_enrollments e WHERE e.course_id=m.course_id AND e.student_id=? AND e.status='active')
    ELSE 0 END has_access
    FROM academy_materials m JOIN academy_courses c ON c.id=m.course_id WHERE m.id=?`)
    .bind(user.role, user.id, user.id, materialId).first<Record<string, unknown>>();
  if (!row) throw new AcademyError('Material não encontrado.', 404);
  if (!row.has_access) throw new AcademyError('Acesso negado.', 403);
  return row;
}
