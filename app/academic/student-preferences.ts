import type { MyIDState } from '../myid-empty';
import {AcademyError} from './errors';
export async function readStudentPreferences(db:D1Database,userId:string){
 const row=await db.prepare('SELECT document,revision FROM myedi_state WHERE owner_id=?').bind('academy:'+userId).first<{document:string;revision:number}>();
 return {preferences:(row?JSON.parse(row.document):{}) as Partial<Pick<MyIDState,'completed'|'favorites'|'notebooks'|'tasks'|'settings'>>,revision:row?.revision||0};
}
export async function saveStudentPreferences(db:D1Database,userId:string,payload:Record<string,unknown>){
 const next=payload.state as MyIDState|undefined,revision=payload.revision;if(!next||!Number.isInteger(revision))throw new AcademyError('Preferências inválidas.');
 const [materials,courses]=await db.batch<{id:string}>([db.prepare("SELECT m.id FROM academy_materials m JOIN academy_enrollments e ON e.course_id=m.course_id WHERE e.student_id=? AND e.status='active'").bind(userId),db.prepare("SELECT course_id id FROM academy_enrollments WHERE student_id=? AND status='active'").bind(userId)]);
 const mids=new Set(materials.results.map(m=>m.id)),cids=new Set(courses.results.map(c=>c.id));
 for(const key of ['favorites','completed'] as const)if(!Array.isArray(next[key])||next[key].length>1000||next[key].some((id:unknown)=>typeof id!=='string'||!mids.has(id)))throw new AcademyError('Material fora da matrícula.');
 if(!next.notebooks||Array.isArray(next.notebooks)||Object.keys(next.notebooks).length>1000||Object.entries(next.notebooks).some(([id,v])=>!mids.has(id)||typeof v!=='string'||v.length>12000))throw new AcademyError('Anotações inválidas.');
 if(!Array.isArray(next.tasks)||next.tasks.length>1000||next.tasks.some(t=>typeof t.id!=='string'||typeof t.title!=='string'||t.title.length>200||t.courseId&&!cids.has(t.courseId)))throw new AcademyError('Plano de estudos inválido.');
 if(!next.settings||!['light','dark','system'].includes(next.settings.theme)||next.settings.defaultCourse&&!cids.has(next.settings.defaultCourse))throw new AcademyError('Configurações inválidas.');
 const preferences={favorites:next.favorites,completed:next.completed,notebooks:next.notebooks,tasks:next.tasks,settings:next.settings};
 const updatedAt=new Date().toISOString();const current=await readStudentPreferences(db,userId);if(current.revision!==revision)throw new AcademyError('As preferências mudaram em outra sessão. Recarregue.',409);
 if(revision===0){const saved=await db.prepare('INSERT OR IGNORE INTO myedi_state(owner_id,document,revision,updated_at) VALUES(?,?,1,?)').bind('academy:'+userId,JSON.stringify(preferences),updatedAt).run();if(!saved.meta.changes)throw new AcademyError('Recarregue as preferências.',409);}
 else {const saved=await db.prepare('UPDATE myedi_state SET document=?,revision=revision+1,updated_at=? WHERE owner_id=? AND revision=?').bind(JSON.stringify(preferences),updatedAt,'academy:'+userId,revision).run();if(!saved.meta.changes)throw new AcademyError('Recarregue as preferências.',409);}
 return {revision:Number(revision)+1,updatedAt};
}
