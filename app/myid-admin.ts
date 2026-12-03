import {env} from 'cloudflare:workers';
import {getMyIDAccess} from './myid-browser-session';
import {accountContext} from './legacy/sync';
import {profileAccountKey} from './legacy/vault';
import {LegacyError} from './legacy/protocol';

export async function isAdminAccount(accountKey:string){
 if(!env.MYID_ADMIN_PROFILE_IDS||!env.MYID_SESSION_KEY)return false;
 for(const id of env.MYID_ADMIN_PROFILE_IDS.split(',').map(s=>s.trim()).filter(s=>/^[\w-]{1,100}$/.test(s)))if(accountKey===await profileAccountKey('browser:admin-check','/perfil/show/'+id,env.MYID_SESSION_KEY))return true;
 return false;
}
export async function requireMyIDAdmin(){
 const access=await getMyIDAccess(),account=access?await accountContext(access.ownerId):null;
 if(!account)throw new LegacyError('MYID_LOGIN_REQUIRED','Entre na sua conta MyID.',401);
 if(!await isAdminAccount(account.accountKey))throw new LegacyError('ADMIN_FORBIDDEN','Sua conta não possui acesso à administração.',403);
 if(!env.DB||!env.BUCKET)throw new LegacyError('STORAGE_UNAVAILABLE','Armazenamento indisponível.',503);
 return {access:access!,account,db:env.DB,bucket:env.BUCKET};
}
export function emptyCatalog(){return {teachers:[],courses:[],lessons:[],materials:[]};}
export async function adminSchema(){
 await env.DB!.prepare('CREATE TABLE IF NOT EXISTS myid_admin_catalog (id TEXT PRIMARY KEY, document TEXT NOT NULL, revision INTEGER NOT NULL, updated_at TEXT NOT NULL)').run();
 await env.DB!.prepare('CREATE TABLE IF NOT EXISTS myid_admin_uploads (id TEXT PRIMARY KEY, object_key TEXT NOT NULL, name TEXT NOT NULL, created_at TEXT NOT NULL)').run();
 await env.DB!.prepare('INSERT OR IGNORE INTO myid_admin_catalog(id,document,revision,updated_at) VALUES(?,?,0,?)').bind('main',JSON.stringify(emptyCatalog()),new Date().toISOString()).run();
}
const bad=(text='Dados do catálogo inválidos.')=>new LegacyError('ADMIN_VALIDATION',text,400);
const text=(v:unknown,max:number,required=false)=>{if(typeof v!=='string'||v.length>max||required&&!v.trim())throw bad();return v.trim();};
const id=(v:unknown)=>{if(typeof v!=='string'||!/^[-a-f\d]{36}$/i.test(v))throw bad('Identificador inválido.');return v;};
function collection(input:unknown,name:string,max:number){const items=(input as Record<string,unknown>|null)?.[name];if(!Array.isArray(items)||items.length>max)throw bad();const seen=new Set<string>();return items.map((value:unknown)=>{if(!value||typeof value!=='object'||Array.isArray(value))throw bad();const row=value as Record<string,unknown>,key=id(row.id);if(seen.has(key)||typeof row.archived!=='boolean')throw bad();seen.add(key);return {...row,id:key,archived:row.archived} as Record<string,unknown>&{id:string;archived:boolean};});}
export function validateCatalog(input:unknown){
 const teachers=collection(input,'teachers',200).map((r)=>({id:r.id,name:text(r.name,100,true),email:text(r.email,150),specialty:text(r.specialty,100),archived:r.archived}));
 for(const t of teachers)if(t.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t.email))throw bad('E-mail do professor inválido.');
 const courses=collection(input,'courses',300).map((r)=>({id:r.id,title:text(r.title,150,true),language:text(r.language,60,true),level:text(r.level,100,true),teacherId:r.teacherId?id(r.teacherId):'',description:text(r.description,2000),archived:r.archived}));
 const lessons=collection(input,'lessons',2000).map((r)=>({id:r.id,title:text(r.title,180,true),courseId:id(r.courseId),sequence:typeof r.sequence==='number'?r.sequence:NaN,date:text(r.date,10),description:text(r.description,4000),archived:r.archived}));
 for(const l of lessons)if(!Number.isInteger(l.sequence)||l.sequence<1||l.sequence>9999||l.date&&!/^\d{4}-\d\d-\d\d$/.test(l.date))throw bad('Ordem ou data da aula inválida.');
 const materials=collection(input,'materials',5000).map((r)=>({id:r.id,title:text(r.title,180,true),courseId:id(r.courseId),lessonId:id(r.lessonId),url:text(r.url,180,true),archived:r.archived}));
 const teacherMap=new Map(teachers.map((t)=>[t.id,t])),courseMap=new Map(courses.map((c)=>[c.id,c])),lessonMap=new Map(lessons.map((l)=>[l.id,l]));
 for(const c of courses)if(c.teacherId&&(!teacherMap.has(c.teacherId)||!c.archived&&teacherMap.get(c.teacherId)?.archived))throw bad('O professor vinculado ao curso está indisponível.');
 for(const l of lessons)if(!courseMap.has(l.courseId))throw bad('A aula precisa de um curso válido.');
 for(const m of materials)if(!courseMap.has(m.courseId)||lessonMap.get(m.lessonId)?.courseId!==m.courseId||!/^\/api\/myid\/admin\/files\/[-a-f\d]{36}$/i.test(m.url))throw bad('O PDF deve pertencer a uma aula do curso selecionado.');
 return {teachers,courses,lessons,materials};
}
