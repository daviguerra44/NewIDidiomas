import {emptyMyIDState} from './myid-empty';
import {AcademyUser,loadAcademyData,academyBindings} from './academy';
import {readStudentPreferences} from './academic/student-preferences';
export async function academyStudentState(user:AcademyUser){
 const d=await loadAcademyData(user) as unknown as {user:{avatar_url?:string};
  courses:{id:string;code:string;title:string;language:string;level:string;teacher_id:string;teacher_name:string;status:string;weekdays:string;start_time:string;start_date:string;end_date:string|null;description:string;color:string}[]; grades:{course_id:string;weight:number;score:number;max_score:number;report_card_id:string;title:string;note:string}[];
  enrollments:{course_id:string;id:string}[]; evaluations:{course_id:string;period:string;fluency:string;pronunciation:string;vocabulary:string;grammar:string;participation:string;homework:string;comment:string}[];
  materials:{id:string;course_id:string;lesson_id:string|null;title:string;kind:string;description:string}[]; lessons:{id:string;course_id:string;title:string;summary:string;scheduled_at:string;sequence:number;status:string}[];
  attendance:{id:string;lesson_id:string;status:string;note:string}[]; assignments:{id:string}[];
  submissions:{assignment_id:string}[]; reportCards:{course_id:string;period:number;id:string;comment:string}[];
 }; const state=emptyMyIDState();
 const schoolDate=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'});
 const date=(v:unknown)=>schoolDate.format(new Date(String(v)));
 state.profile={name:user.name,email:user.email,phone:'',avatar:(d.user as {avatar_url?:string}).avatar_url||'',fields:[{label:'Perfil',value:'Aluno ID Idiomas'}]};
 state.academy=true;state.connection={status:'connected',source:'academy'};
 state.teachers=d.courses.map((c)=>({id:c.teacher_id,name:c.teacher_name}));
 state.courses=d.courses.map((c)=>{
  const gs=d.grades.filter((g)=>g.course_id===c.id);const weight=gs.reduce((s,g)=>s+g.weight,0);const avg=weight?gs.reduce((s,g)=>s+g.score/g.max_score*10*g.weight,0)/weight:null;
  const reportCards=[1,2].map(period=>{
   const card=d.reportCards.find((item)=>item.course_id===c.id&&item.period===period) as {id:string;comment:string}|undefined;
   const scores=card?gs.filter(g=>g.report_card_id===card.id):[];
   const weights=scores.reduce((sum,g)=>sum+g.weight,0);
   return {number:period,available:!!card,scores:scores.map(g=>({label:g.title,value:g.score/g.max_score*10})),officialGrade:weights?scores.reduce((sum,g)=>sum+g.score/g.max_score*10*g.weight,0)/weights:null,comment:card?.comment||''};
  });
  return {reportCards,id:c.id,title:c.title,language:c.language,level:c.level,teacherId:c.teacher_id,status:c.status==='archived'?'Encerrada':'Ativa',archived:c.status==='archived',enrollment:(d.enrollments.find((e)=>e.course_id===c.id))?.id||c.code,days:JSON.parse(c.weekdays),time:c.start_time,schedule:JSON.parse(c.weekdays).map((x:number)=>['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'][x]).join(' e ')+' · '+c.start_time,startDate:c.start_date,endDate:c.end_date,description:c.description,color:c.color,source:'myid',officialGrade:avg,scores:gs.map(g=>({label:g.title,value:g.score/g.max_score*10})),comment:gs.map(g=>g.note).filter(Boolean).join('\n'),documents:{evaluation:{blocks:d.evaluations.filter((e)=>e.course_id===c.id).flatMap((e)=>[{type:'heading',text:/^\d{4}-\d{2}$/.test(e.period)?new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(e.period+'-01T12:00:00Z')):e.period},{type:'paragraph',text:`Fluência: ${e.fluency} · Pronúncia: ${e.pronunciation} · Vocabulário: ${e.vocabulary} · Gramática: ${e.grammar} · Participação: ${e.participation} · Homework: ${e.homework}`},{type:'paragraph',text:e.comment}]),materialIds:[]}}};
 });
 state.materials=d.materials.map((m)=>({id:m.id,courseId:m.course_id,lessonId:m.lesson_id,title:m.title,type:m.kind,url:'/api/academy/file/'+m.id,category:'lesson',section:'Material da turma',description:m.description}));
 state.lessons=d.lessons.map((l)=>({id:l.id,courseId:l.course_id,title:l.title,description:l.summary,date:date(l.scheduled_at),scheduledAt:l.scheduled_at,sequence:l.sequence,archived:l.status==='cancelled',materialIds:d.materials.filter((m)=>m.lesson_id===l.id).map((m)=>m.id)}));
 const scheduledLessons = new Map((d.lessons as {id:string;course_id:string;scheduled_at:string;status:string}[])
   .filter(lesson=>lesson.status!=='cancelled').map(lesson=>[lesson.id,lesson]));
 state.attendance=d.attendance.flatMap((mark)=>{
   const lesson=scheduledLessons.get(mark.lesson_id);
   return lesson?[{id:mark.id,lessonId:lesson.id,courseId:lesson.course_id,date:date(lesson.scheduled_at),status:mark.status,note:mark.note,source:'teacher'}]:[];
 });
 state.assignments=d.assignments.map((a)=>({...a,submission:d.submissions.find((s)=>s.assignment_id===a.id)}));
 state.settings.defaultCourse=state.courses[0]?.id||'';
 const {preferences,revision}=await readStudentPreferences(academyBindings().db,user.id);
 state.favorites=preferences.favorites??state.favorites;
 state.completed=preferences.completed??state.completed;
 state.notebooks=preferences.notebooks??state.notebooks;
 state.tasks=preferences.tasks??state.tasks;
 state.settings={...state.settings,...preferences.settings};
 return {state,revision,canAdmin:false,canConnect:false,readOnly:false,connected:true};
}
