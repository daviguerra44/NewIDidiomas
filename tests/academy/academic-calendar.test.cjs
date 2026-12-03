const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const { DatabaseSync } = require('node:sqlite');

const sql = new DatabaseSync(':memory:');
for (const file of fs.readdirSync('drizzle').filter(file => file.endsWith('.sql')).sort()) {
  sql.exec(fs.readFileSync('drizzle/'+file, 'utf8'));
}
const db = {
  prepare(query) {
    const bind = (...args) => {
      const statement = sql.prepare(query);
      return {
        read: /^\s*SELECT\b/i.test(query),
        run() { const result = statement.run(...args); return { meta: { changes: result.changes } }; },
        first() { return statement.get(...args); },
        all() { return { results: statement.all(...args) }; }
      };
    };
    return { ...bind(), bind };
  },
  batch(statements) {
    sql.exec('BEGIN');
    try { const results=statements.map(statement => statement.read?statement.all():statement.run()); sql.exec('COMMIT'); return results; }
    catch (error) { sql.exec('ROLLBACK'); throw error; }
  }
};
function load(path, imports = {}, globals = {}) {
  const exports = {};
  const original = fs.readFileSync(path, 'utf8');
  const checked = path.endsWith('route.ts') ? original.replaceAll('return result(error)', 'if(!(error instanceof AcademyError)) throw error; return result(error)') : original;
  const source = ts.transpileModule(checked, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText;
  vm.runInNewContext(source, { exports, require: key => imports[key] || {}, TextEncoder, TextDecoder, File, Request, Response, Headers, URL, crypto, Date, btoa, atob, ...globals });
  return exports;
}
const errors = load('app/academy/errors.ts');
const policy = load('app/academy/policy.ts');
const validation = load('app/academy/validation.ts', { './errors': errors });
const schedule = load('app/academy/schedule.ts', { './policy': policy });
const attendance = load('app/academy/attendance.ts', { './errors': errors, './validation': validation, './schedule': schedule });
const materials = load('app/academy/materials.ts', { './errors': errors, './validation': validation });
const reportCards = load('app/academy/report-cards.ts', { './errors': errors, './schedule': schedule });
const services = load('app/academy/services.ts', { './errors': errors });
const curriculum=load('app/academy/curriculum.ts');
const academy = load('app/academy/index.ts', { 'cloudflare:workers': { env: { DB: db, ACADEMY_SESSION_KEY:'key-for-local-regression-only' } }, './curriculum':curriculum, './errors': errors, './policy': policy, './schedule': schedule });
const personRecords = load('app/academy/person-record.ts', { './index': academy, './validation': validation });
let postRole='admin', postUserId='owner';
let routeNow;
class RouteDate extends Date {
  static now() { return routeNow ?? Date.now(); }
  constructor(...args) { super(...(args.length ? args : [RouteDate.now()])); }
}
const materialObjects=new Map();
const deletedObjects=[];
const materialBucket={
  put:async (key,bytes)=>materialObjects.set(key,bytes),
  get:async (key,options)=>{const bytes=materialObjects.get(key),range=options?.range;return bytes?{body:new Response(range?bytes.slice(range.offset,range.offset+range.length):bytes).body}:null;},
  delete:async key=>{deletedObjects.push(key);materialObjects.delete(key);}
};
const { GET, POST, DELETE } = load('app/api/myid/academy/[...resource]/route.ts', {
  '../../../../academy/person-record': personRecords,
  '../../../../academy/index': { ...academy, requireAcademyUser: () => ({ id: postUserId, role: postRole }), academyBindings:()=>({db,bucket:materialBucket}) },
  '../../../../academy/policy': policy,
  '../../../../academy/curriculum':curriculum,
  '../../../../academy/validation': validation,
  '../../../../academy/services': services,
  '../../../../academy/attendance': attendance,
  '../../../../academy/materials': materials,
  '../../../../academy/report-cards': reportCards,
}, {Date: RouteDate});
const post = (action, body) => POST(new Request('https://example.test/api/myid/academy/'+action, {
  method: 'POST', body: JSON.stringify(body)
}), { params: Promise.resolve({ resource: [action] }) });

(async () => {
  sql.exec(`
    INSERT INTO academy_courses(id,code,title,level,teacher_id,start_date,start_time,weekdays,created_at,updated_at)
      VALUES('adv','ADV','Advanced 2','Advanced 2','teacher','2027-02-01','20:30','[1,3]','now','now');
    INSERT INTO academy_lessons(id,course_id,title,scheduled_at,sequence,created_at)
      VALUES('l1','adv','Aula 1','2027-02-01T23:30:00.000Z',1,'now'),
            ('l2','adv','Aula 2','2027-02-03T23:30:00.000Z',2,'now');
    INSERT INTO academy_enrollments(id,course_id,student_id,joined_at)
      VALUES('e1','adv','s1','now'),('e2','adv','s2','now');
  `);
  await academy.ensureAttendanceTasks(db, '2027-01-01');
  const criteria=Object.fromEntries(['oral','written','communication','homework','attendance','daily'].map(category=>[category,8]));
  const report=(studentId,period,scores,comment='')=>post('report-cards',{courseId:'adv',studentId,period,scores,comment});
  const publish=period=>post('report-card-publish-class',{courseId:'adv',period});
  assert.equal((await (await report('s1',1,{oral:7})).json()).status,'draft');
  assert.equal((await report('s1',1,{oral:11})).status,400);
  assert.equal((await publish(1)).status,409);
  assert.equal((await (await report('s1',1,criteria,'Primeira etapa')).json()).status,'ready');
  assert.equal((await (await report('s2',1,criteria,'Primeira etapa')).json()).status,'ready');
  assert.equal((await publish(1)).status,200);
  assert.equal((await report('s1',1,criteria,'Alteração após envio')).status,409);
  assert.equal((await (await report('s1',2,criteria,'Segunda etapa')).json()).status,'draft');
  assert.equal((await (await report('s1',2,{...criteria,star_event:10},'Segunda etapa')).json()).status,'ready');
  assert.equal(sql.prepare("SELECT count(*) total FROM academy_report_cards WHERE course_id='adv' AND student_id='s1'").get().total,2);
  const saturday={id:'saturday',name:'Sábados',startDate:'2027-01-01',endDate:'2027-12-31',calendarGroups:[{title:'Sábado',days:[6]}],calendarMoves:{6:{'2027-01-02':'2027-01-03'}},courseTemplateIds:[]};
  assert.equal((await post('terms',saturday)).status,200);
  const weekend=sql.prepare('SELECT calendar_moves,calendar_groups FROM academy_terms WHERE id=?').get('saturday');
  assert.deepEqual(JSON.parse(weekend.calendar_groups),saturday.calendarGroups);
  assert.equal(academy.termCalendarMoves(weekend.calendar_moves,[6])['2027-01-02'],'2027-01-03');
  assert.equal((await post('terms',{...saturday,calendarGroups:[]})).status,200);
  assert.deepEqual(JSON.parse(sql.prepare('SELECT calendar_moves FROM academy_terms WHERE id=?').get('saturday').calendar_moves),{});
  const planning = { id:'term', name:'Semestre', startDate:'2027-02-01', endDate:'2027-06-30',
    excludedDates:['2027-02-02'], calendarMoves:{ 'S/Q':{'2027-02-01':'2027-02-05'} } };
  assert.equal((await post('terms', planning)).status, 200);
  const start = sql.prepare('SELECT scheduled_at FROM academy_lessons WHERE id=?');
  assert.equal(start.get('l1').scheduled_at,'2027-02-05T23:30:00.000Z');
  assert.equal((await post('lesson-calendar',{lessonId:'l2',date:'2027-02-06'})).status, 200);
  assert.equal((await post('terms',{...planning,calendarMoves:{}})).status, 200);
  assert.equal(start.get('l2').scheduled_at,'2027-02-06T23:30:00.000Z');
  assert.equal(sql.prepare("SELECT due_at FROM academy_staff_tasks WHERE id='attendance-l2'").get().due_at, '2027-02-06T23:30:00.000Z');
  const attendance = studentId => post('attendance-batch',{lessonId:'l2',entries:[{studentId,status:'present'}]});
  routeNow=Date.parse('2027-02-07T00:29:59.999Z');
  assert.equal((await post('attendance',{lessonId:'l2',studentId:'s1',status:'present'})).status,201);
  assert.equal((await (await attendance('s1')).json()).taskCompleted,false);
  assert.equal(sql.prepare("SELECT status FROM academy_staff_tasks WHERE id='attendance-l2'").get().status,'pending');
  assert.equal((await post('attendance-batch',{lessonId:'l2',entries:[{studentId:'s1',status:'absent'},{studentId:'s3',status:'present'}]})).status,403);
  assert.equal(sql.prepare("SELECT status FROM academy_attendance WHERE lesson_id='l2' AND student_id='s1'").get().status,'present');
  postRole='teacher';
  assert.equal((await attendance('s2')).status,404);
  postUserId='teacher';
  assert.equal((await (await attendance('s2')).json()).taskCompleted,true);
  assert.equal(sql.prepare("SELECT status FROM academy_staff_tasks WHERE id='attendance-l2'").get().status,'completed');
  assert.equal((await post('attendance-bulk',{lessonId:'l1',status:'present'})).status,201);
  postUserId='owner';
  postRole='admin';
  routeNow=undefined;

  const homework=await post('assignments',{courseId:'adv',lessonId:'l1',title:'Atividade',dueAt:'2027-02-11T19:00:00Z'});
  assert.equal(homework.status,201);
  const {id:assignmentId}=await homework.json();
  postUserId='s1';
  postRole='student';
  assert.equal((await post('submissions',{assignmentId})).status,200);
  sql.prepare("UPDATE academy_enrollments SET status='paused' WHERE id='e1'").run();
  assert.equal((await post('submissions',{assignmentId})).status,404);
  postUserId='teacher';
  postRole='teacher';
  assert.equal((await post('homework-grades',{assignmentId,studentId:'s1',score:9})).status,404);
  sql.prepare("UPDATE academy_enrollments SET status='active' WHERE id='e1'").run();
  assert.equal((await post('homework-grades',{assignmentId,studentId:'s1',score:9})).status,200);
  assert.equal(sql.prepare('SELECT score FROM academy_grades WHERE id=?').get('hw-'+assignmentId+'-s1').score,9);
  postUserId='s1';
  postRole='student';
  assert.equal((await post('submissions',{assignmentId})).status,409);
  assert.equal(sql.prepare("SELECT status FROM academy_submissions WHERE assignment_id=? AND student_id='s1'").get(assignmentId).status,'graded');
  postUserId='owner';
  postRole='admin';
  const enrollmentPayload={courseId:'adv',email:'legacy-enrollment@example.test',name:'Matrícula de teste'};
  assert.equal((await post('enrollments',enrollmentPayload)).status,201);
  assert.equal((await post('enrollments',enrollmentPayload)).status,409);
  const enrolled=sql.prepare('SELECT id FROM academy_users WHERE email=?').get(enrollmentPayload.email);
  assert.equal(sql.prepare('SELECT count(*) total FROM academy_submissions WHERE assignment_id=? AND student_id=?').get(assignmentId,enrolled.id).total,1);
  assert.equal((await post('lesson-calendar',{lessonId:'l2',date:'2027-02-08'})).status,409);
  assert.equal((await post('task-complete',{id:'attendance-l1'})).status,403);
  const created = await post('programs',{title:'English for Travel',language:'Inglês'});
  assert.equal(created.status,201);
  const {id:courseTemplateId}=await created.json();
  const items=sql.prepare('SELECT id,title,summary,kind FROM academy_lesson_templates WHERE course_template_id=? ORDER BY sequence').all(courseTemplateId);
  assert.equal(items.length,35);
  assert.equal((await post('programs',{title:'English for Travel',language:'Inglês'})).status,409);
  assert.equal((await post('course-templates',{courseTemplateId,description:'Curso de teste',lessons:items.map((item,index)=>({...item,title:'Encontro '+(index+1)}))})).status,200);
  assert.equal(sql.prepare('SELECT title FROM academy_lesson_templates WHERE id=?').get(items[34].id).title,'Encontro 35');
  sql.prepare('UPDATE academy_courses SET course_template_id=? WHERE id=?').run(courseTemplateId,'adv');
  sql.prepare('UPDATE academy_lessons SET lesson_template_id=? WHERE id=?').run(items[0].id,'l1');
  const material=new FormData();
  for(const [key,value] of Object.entries({courseTemplateId,title:'Roteiro da aula',lessonTemplateId:items[0].id,kind:'link',externalUrl:'https://example.test/resource'}))material.set(key,value);
  const uploaded=await POST(new Request('https://example.test/api/myid/academy/template-materials',{method:'POST',body:material}),{params:Promise.resolve({resource:['template-materials']})});
  assert.equal(uploaded.status,201);
  assert.equal(sql.prepare('SELECT lesson_id FROM academy_materials WHERE course_id=? AND title=?').get('adv','Roteiro da aula').lesson_id,'l1');
  const pdfForm=new FormData();
  pdfForm.set('courseTemplateId',courseTemplateId);
  pdfForm.set('title','Material compartilhado');
  pdfForm.set('file',new File(['%PDF-fixture'],'material.pdf',{type:'text/plain'}));
  const uploadedPdf=await POST(new Request('https://example.test/api/myid/academy/template-materials',{method:'POST',body:pdfForm}),{params:Promise.resolve({resource:['template-materials']})});
  assert.equal(uploadedPdf.status,201);
  const {id:templatePdfId}=await uploadedPdf.json();
  const inheritedPdfId='inherited-adv-'+templatePdfId;
  const api=(handler,method,resource,headers)=>handler(new Request('https://example.test/api/myid/academy/'+resource.join('/'),{method,headers}),{params:Promise.resolve({resource})});
  const inheritedPdf=await api(GET,'GET',['file',inheritedPdfId]);
  assert.equal(inheritedPdf.status,200);
  assert.equal(inheritedPdf.headers.get('content-type'),'application/pdf');
  assert.equal(await inheritedPdf.text(),'%PDF-fixture');
  const range=await api(GET,'GET',['file',inheritedPdfId],{Range:'bytes=0-4'});
  assert.equal(range.status,206);
  assert.equal(range.headers.get('Content-Range'),'bytes 0-4/12');
  assert.equal(await range.text(),'%PDF-');
  assert.equal((await api(DELETE,'DELETE',['materials',inheritedPdfId])).status,200);
  assert.deepEqual(deletedObjects,[]);
  assert.equal((await api(GET,'GET',['file',inheritedPdfId])).status,404);
  assert.equal(await (await api(GET,'GET',['template-file',templatePdfId])).text(),'%PDF-fixture');
  sql.prepare(`INSERT INTO academy_materials(id,course_id,title,kind,external_url,created_by,created_at)
    VALUES('demo-fixture-material','adv','Demo','pdf','/materials/ebook-1.pdf','owner','now')`).run();
  const staticMaterial=await api(GET,'GET',['file','demo-fixture-material']);
  assert.equal(staticMaterial.status,302);
  assert.equal(staticMaterial.headers.get('location'),'https://example.test/materials/ebook-1.pdf');
  assert.match(staticMaterial.headers.get('cache-control'),/no-store/);
  await academy.ensureCourseCatalog(db,'2027-01-01');
  const unitRows=sql.prepare('SELECT title,kind FROM academy_lesson_templates WHERE course_template_id=? ORDER BY sequence');
  const one=unitRows.all('preteens-1'),two=unitRows.all('advanced-2');
  assert.equal(one.length,35);assert.equal(two.length,35);
  assert.equal(one[0].title,'Unit 1 Preview');
  assert.equal(two[0].title,'Unit 6 Preview');
  assert.deepEqual(one.slice(18,20).map(row=>row.kind),['oral_exam','written_exam']);
  assert.deepEqual(two.slice(-3).map(row=>row.title),['Star Event','Oral Test','Written Test']);
  assert.equal(two[31].title,'Unit 10 Review');
  sql.exec("INSERT INTO academy_users(id,email,name,role,created_at) VALUES('teacher','teacher@id.test','Teacher','teacher','now')");
  const task=await post('staff-tasks',{courseIds:['adv'],teacherId:'unused-admin',kinds:['report_card'],dueAt:'2027-06-29T18:00'});
  assert.equal(task.status,201);
  assert.equal(sql.prepare("SELECT teacher_id FROM academy_staff_tasks WHERE course_id='adv' AND kind='report_card'").get().teacher_id,'teacher');
  const normalized=await post('class-standardize',{courseId:'adv',courseTemplateId:'advanced-2',startDate:'2027-02-01',weekdays:[1,3],startTime:'20:30'});
  assert.equal(normalized.status,200);
  assert.equal(sql.prepare("SELECT count(*) n FROM academy_lessons WHERE course_id='adv'").get().n,35);
  assert.equal(start.get('l2').scheduled_at,'2027-02-06T23:30:00.000Z');
  const next=sql.prepare("SELECT id FROM academy_lessons WHERE course_id='adv' AND sequence=3").get().id;
  assert.equal((await post('lesson-cancel',{lessonId:next})).status,200);
  assert.equal(sql.prepare('SELECT id FROM academy_staff_tasks WHERE id=?').get('attendance-'+next),undefined);
  const adminData=await academy.loadAcademyData({id:'owner',role:'admin',name:'Admin',email:'admin@example.test'});
  const overviewData=await academy.loadAcademyData({id:'owner',role:'admin',name:'Admin',email:'admin@example.test'},true);
  assert(adminData.lessonTemplates.length>0);
  assert.equal(overviewData.lessonTemplates.length,0);
  assert.deepEqual(overviewData.courses,adminData.courses);
  assert(JSON.stringify(overviewData).length<JSON.stringify(adminData).length);
  assert(adminData.courses.some(item=>item.id==='adv'));
  assert.equal(adminData.lessons.find(lesson=>lesson.id==='l2').attendance_opens_at,'2027-02-07T00:30:00.000Z');
  assert.equal(adminData.tasks.find(task=>task.kind==='report_card').teacher_name,'Teacher');

  const curriculumCourse='report-gate';
  sql.exec(`
    INSERT INTO academy_courses(id,code,title,level,teacher_id,start_date,start_time,weekdays,created_at,updated_at,course_template_id)
      VALUES('report-gate','REPORT-GATE','Turma do Report Card','Advanced 1','teacher','2025-01-01','20:30','[1,3]','now','now','advanced-1');
    INSERT INTO academy_enrollments(id,course_id,student_id,joined_at) VALUES('report-gate-e','report-gate','s1','now');
  `);
  const curricularReport=(period,scores)=>post('report-cards',{courseId:curriculumCourse,studentId:'s1',period,scores,comment:'Report Card pronto'});
  const curricularPublish=period=>post('report-card-publish-class',{courseId:curriculumCourse,period});
  const expectReportConflict=async (period,message)=>{
    const response=await curricularPublish(period);
    assert.equal(response.status,409);
    assert.match((await response.json()).error,message);
    assert.equal(sql.prepare('SELECT status FROM academy_report_cards WHERE course_id=? AND period=?').get(curriculumCourse,period).status,'ready');
  };
  assert.equal((await curricularReport(1,criteria)).status,200);
  assert.equal((await curricularReport(2,{...criteria,star_event:10})).status,200);
  assert.equal((await post('staff-tasks',{courseIds:[curriculumCourse],kinds:['report_card'],dueAt:'2025-02-03T20:30'})).status,201);
  await expectReportConflict(1,/provas oral e escrita/);
  const examTemplate=sql.prepare("SELECT id FROM academy_lesson_templates WHERE course_template_id='advanced-1' AND sequence=?");
  const exam=sql.prepare(`INSERT INTO academy_lessons(id,course_id,lesson_template_id,title,scheduled_at,sequence,duration_minutes,status,created_at)
    VALUES(?,?,?,?,?,?,75,?,'now')`);
  exam.run('report-oral',curriculumCourse,examTemplate.get(19).id,'Prova oral','2025-02-01T23:30:00.000Z',19,'scheduled');
  sql.prepare('UPDATE academy_courses SET course_template_id=NULL WHERE id=?').run(curriculumCourse);
  await expectReportConflict(1,/provas oral e escrita/);
  sql.prepare("UPDATE academy_courses SET course_template_id='advanced-1' WHERE id=?").run(curriculumCourse);
  exam.run('report-written',curriculumCourse,examTemplate.get(20).id,'Prova escrita','2025-02-03T20:30:00',20,'cancelled');
  await expectReportConflict(1,/provas oral e escrita/);
  sql.prepare("UPDATE academy_lessons SET status='scheduled' WHERE id='report-written'").run();
  routeNow=Date.parse('2025-02-04T00:44:59.999Z');
  await expectReportConflict(1,/após a sequência/);
  assert.equal(sql.prepare("SELECT status FROM academy_staff_tasks WHERE course_id=? AND kind='report_card'").get(curriculumCourse).status,'pending');
  routeNow=Date.parse('2025-02-04T00:45:00.000Z');
  assert.deepEqual(await (await curricularPublish(1)).json(),{ok:true,count:1,taskCompleted:true});
  await expectReportConflict(2,/provas oral e escrita/);
  routeNow=undefined;
  const challenge=await (await post('course-archive-challenge',{courseId:'adv'})).json();
  assert.equal((await post('course-archive',{courseId:'adv',...challenge,word:'ERRADO'})).status,409);
  assert.equal((await post('course-archive',{courseId:'adv',...challenge})).status,200);
  assert.equal(sql.prepare("SELECT status FROM academy_courses WHERE id='adv'").get().status,'archived');
  assert.equal(sql.prepare("SELECT count(*) n FROM academy_staff_tasks WHERE course_id='adv' AND status='pending'").get().n,0);
  assert.equal(sql.prepare("SELECT count(*) n FROM academy_attendance WHERE lesson_id='l2'").get().n,2);
  const addClass=sql.prepare("INSERT INTO academy_courses(id,code,title,level,teacher_id,start_date,start_time,weekdays,created_at,updated_at,course_template_id) VALUES(?,?,?,?,'teacher','2028-02-07','10:00','[1,3]','now','now',?)");
  addClass.run('scope-a','SCOPEA','Turma A','Advanced 1','advanced-1');
  addClass.run('scope-b','SCOPEB','Turma B','Preteens 2','preteens-2');
  sql.exec(`INSERT INTO academy_lessons(id,course_id,title,scheduled_at,sequence,created_at)
    VALUES('scope-l1','scope-a','Aula 1','2028-02-07T13:00:00.000Z',1,'now'),
          ('scope-l2','scope-b','Aula 1','2028-02-07T13:00:00.000Z',1,'now')`);
  const scoped={name:'Primeiro semestre Advanced',startDate:'2028-02-07',endDate:'2028-07-31',excludedDates:['2028-02-07'],courseTemplateIds:['advanced-1']};
  const scopeResponse=await post('terms',scoped);
  assert.equal(scopeResponse.status,200);
  const scopedTerm=await scopeResponse.json();
  assert.equal(scopedTerm.updatedCourses,1);
  assert.equal(start.get('scope-l1').scheduled_at,'2028-02-09T13:00:00.000Z');
  assert.equal(start.get('scope-l2').scheduled_at,'2028-02-07T13:00:00.000Z');
  assert.equal((await post('terms',{...scoped,name:'Conflito'})).status,409);
  const other=await post('terms',{...scoped,name:'Primeiro semestre Preteens',courseTemplateIds:['preteens-2'],excludedDates:[]});
  assert.equal(other.status,200);
  assert.equal((await academy.termForCourse(db,'advanced-1','2028-02-07')).id,scopedTerm.id);
  const draftClass={courseTemplateId:'advanced-1',teacherId:'teacher',planningId:scopedTerm.id,startDate:'2028-02-07',startTime:'11:00',calendarGroup:'1-3'};
  assert.equal((await post('courses',{...draftClass,calendarGroup:'0'})).status,409);
  const newClass=await post('courses',draftClass);
  assert.equal(newClass.status,201);
  const createdClass=await newClass.json();
  assert.equal((await (await post('courses',draftClass)).json()).id,createdClass.id);
  assert.equal((await post('courses',{...draftClass,startDate:'2028-02-08'})).status,201);
  assert.equal(sql.prepare('SELECT count(*) total FROM academy_lessons WHERE course_id=?').get(createdClass.id).total,35);
  assert.equal(sql.prepare('SELECT scheduled_at FROM academy_lessons WHERE course_id=? AND sequence=1').get(createdClass.id).scheduled_at,'2028-02-09T14:00:00.000Z');
  const storedPlanning=sql.prepare('SELECT planning_id FROM academy_courses WHERE id=?');
  assert.equal(storedPlanning.get(createdClass.id).planning_id,scopedTerm.id);
  const lessonsOfClass=sql.prepare('SELECT id,scheduled_at FROM academy_lessons WHERE course_id=? AND sequence=?');
  const before=lessonsOfClass.get(createdClass.id,1);
  sql.prepare("INSERT INTO academy_attendance(id,lesson_id,student_id,status,marked_by,marked_at) VALUES('protect-course-plan',?,'sample','present','teacher','now')").run(before.id);
  const replacement=await post('terms',{...scoped,name:'Segundo semestre Advanced',startDate:'2028-08-07',endDate:'2028-12-31',excludedDates:['2028-08-07']});
  assert.equal(replacement.status,200);
  const secondTerm=await replacement.json();
  const switched=await post('class-planning',{courseId:createdClass.id,planningId:secondTerm.id,startDate:'2028-08-07'});
  assert.equal(switched.status,200);
  assert.equal(storedPlanning.get(createdClass.id).planning_id,secondTerm.id);
  assert.equal(lessonsOfClass.get(createdClass.id,1).scheduled_at,before.scheduled_at);
  const nextLesson=lessonsOfClass.get(createdClass.id,2);
  assert.equal(nextLesson.scheduled_at,'2028-08-09T14:00:00.000Z');
  assert.equal(sql.prepare('SELECT due_at FROM academy_staff_tasks WHERE id=?').get('attendance-'+nextLesson.id).due_at,nextLesson.scheduled_at);
  assert.equal((await post('terms',{...scoped,id:scopedTerm.id,excludedDates:[]})).status,200);
  assert.equal(storedPlanning.get(createdClass.id).planning_id,secondTerm.id);
  assert.equal(lessonsOfClass.get(createdClass.id,2).scheduled_at,nextLesson.scheduled_at);
  const editedCalendar=await post('class-settings',{courseId:createdClass.id,teacherId:'teacher',planningId:secondTerm.id,startDate:'2028-08-07',calendarGroup:'2-4'});
  assert.equal(editedCalendar.status,200);
  assert.equal(sql.prepare('SELECT weekdays FROM academy_courses WHERE id=?').get(createdClass.id).weekdays,'[2,4]');
  assert.equal(lessonsOfClass.get(createdClass.id,1).scheduled_at,before.scheduled_at);
  assert.equal(lessonsOfClass.get(createdClass.id,2).scheduled_at,'2028-08-08T14:00:00.000Z');
  const insertStudent=sql.prepare("INSERT INTO academy_users(id,email,name,role,created_at) VALUES(?,?,?,'student','now')");
  insertStudent.run('record-student','student@example.test','Aluno de teste');
  insertStudent.run('other-student','other@example.test','Outro aluno');
  let role=null;
  const securedRecords=load('app/academy/person-record.ts',{
    './index':{...academy,requireAcademyUser:(_request,required)=>{
      if(!role)throw new errors.AcademyError('Entre na área acadêmica.',401);
      if(role!==required)throw new errors.AcademyError('Sem acesso a esta ação.',403);
      return {id:'admin-fixture',role};
    }},'./validation':validation
  });
  const record=load('app/api/myid/academy/student-record/[studentId]/route.ts',{'../../../../../academy/person-record':securedRecords});
  const recordRequest=(method,id='record-student',data)=>record[method](new Request('https://example.test/api/myid/academy/student-record/'+id,{
    method,...(data?{body:JSON.stringify(data)}:{})
  }),{params:Promise.resolve({studentId:id})});
  assert.equal((await recordRequest('GET')).status,401);
  for(const restricted of ['student','teacher']){
    role=restricted;
    assert.equal((await recordRequest('GET')).status,403);
    assert.equal((await recordRequest('PUT','record-student',{revision:0,phone:'123'})).status,403);
  }
  role='admin';
  const emptyRecord=await recordRequest('GET');
  assert.match(emptyRecord.headers.get('cache-control'),/no-store/);
  assert.equal((await emptyRecord.json()).revision,0);
  assert.equal((await recordRequest('GET','teacher')).status,404);
  assert.equal((await recordRequest('PUT','record-student',{revision:0,cpf:'bad'})).status,400);
  assert.equal((await recordRequest('PUT','record-student',{revision:0,cpf:'12345678901'})).status,400);
  assert.equal((await recordRequest('PUT','record-student',{revision:0,cpf:'11111111111'})).status,400);
  assert.equal((await recordRequest('PUT','record-student',{revision:0,postalCode:'12345-678',rg:'TEST-RG-PRIVADO',cpf:'12345678909',fatherName:'Responsável de teste',admin:1})).status,200);
  assert.equal((await recordRequest('PUT','record-student',{revision:0})).status,409);
  const savedRecord=await (await recordRequest('GET')).json();
  assert.equal(savedRecord.student.name,'Aluno de teste');
  assert.equal(savedRecord.details.fatherName,'Responsável de teste');
  assert.equal(savedRecord.details.rg,'TEST-RG-PRIVADO');
  assert(!('admin' in savedRecord.details));
  assert.equal((await (await recordRequest('GET','other-student')).json()).details.rg,'');
  assert(!JSON.stringify(await academy.loadAcademyData({id:'owner',role:'admin',name:'Admin',email:'admin@example.test'})).includes('TEST-RG-PRIVADO'));
  const objects=new Map();
  let photoOwner=null;
  const avatar=load('app/api/myid/academy/avatar/route.ts',{
    '../../../../academy/index':{...academy,requireAcademyUser:()=>{
      if(!photoOwner)throw new errors.AcademyError('Entre na área acadêmica.',401);
      return {id:photoOwner,role:'student'};
    },academyBindings:()=>({db,bucket:{
      put:async (key,bytes,metadata)=>objects.set(key,{body:bytes,httpMetadata:metadata.httpMetadata}),
      get:async key=>objects.get(key)
    }})}
  });
  const photoRequest=(method,file)=>{
    const form=new FormData();if(file)form.set('avatar',file);
    return avatar[method](new Request('https://example.test/api/myid/academy/avatar',{method,...(method==='POST'?{body:form}:{})}));
  };
  assert.equal((await photoRequest('GET')).status,401);
  photoOwner='record-student';
  const rejected=await photoRequest('POST',new File(['not an image'],'photo.png',{type:'image/png'}));
  assert.equal(rejected.status,400);
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR8sAAAAASUVORK5CYII=','base64');
  const photoUpload=await photoRequest('POST',new File([png],'photo.png',{type:'image/png'}));
  assert.equal(photoUpload.status,200);
  assert.match((await photoUpload.json()).avatar,/^\/api\/myid\/academy\/avatar\?v=/);
  const ownerPhoto=await photoRequest('GET');
  assert.equal(ownerPhoto.headers.get('Content-Type'),'image/png');
  assert.deepEqual(Buffer.from(await ownerPhoto.arrayBuffer()),png);
  photoOwner='other-student';
  assert.equal((await photoRequest('GET')).status,404);
  const monthTeacher={id:'teacher',role:'teacher',name:'Teacher',email:'teacher@id.test'};
  sql.prepare("INSERT INTO academy_terms(id,name,start_date,end_date,active,created_at,updated_at) VALUES('monthly','Semestre mensal','2001-01-01','2001-02-28',1,'now','now')").run();
  sql.prepare("INSERT INTO academy_courses(id,code,title,level,teacher_id,start_date,start_time,weekdays,planning_id,created_at,updated_at) VALUES('monthly-class','MONTH','Turma mensal','Advanced 1','teacher','2001-01-04','15:20','[1,3]','monthly','now','now')").run();
  for(const id of ['record-student','other-student'])sql.prepare("INSERT INTO academy_enrollments(id,course_id,student_id,joined_at) VALUES(?,'monthly-class',?,'2001-01-04')").run('monthly-'+id,id);
  const monthState=async()=>academy.loadAcademyData(monthTeacher);
  let state=await monthState();
  assert.deepEqual([...state.evaluationMonths['monthly-class']],['2001-01','2001-02']);
  const evaluation=(studentId,period)=>post('evaluations',{courseId:'monthly-class',studentId,period,...Object.fromEntries(policy.evaluationCriteria.map(key=>[key,8])),comment:'Feedback'});
  const monthlyTasks=state=>state.tasks.filter(item=>item.kind==='evaluation'&&item.course_id==='monthly-class');
  assert.deepEqual([...monthlyTasks(state).map(item=>item.status)],['pending','pending']);
  assert.equal((await evaluation('record-student','2001-03')).status,400);
  assert.equal((await (await evaluation('record-student','2001-01')).json()).taskCompleted,false);
  assert.equal((await (await evaluation('other-student','2001-01')).json()).taskCompleted,true);
  assert.equal((await evaluation('record-student','2001-01')).status,409);
  const historical=sql.prepare("UPDATE academy_evaluations SET period='Janeiro de 2001' WHERE student_id='record-student' AND period='2001-01'");
  historical.run();
  assert.equal((await evaluation('record-student','2001-01')).status,409);
  assert((await monthState()).evaluations.some(item=>item.student_id==='record-student'&&item.period==='2001-01'));
  assert.equal((await (await evaluation('record-student','2001-02')).json()).taskCompleted,false);
  state=await monthState();
  assert.deepEqual([...monthlyTasks(state).map(item=>item.status)],['completed','pending']);
  assert.equal(sql.prepare("SELECT count(*) total FROM academy_evaluations WHERE student_id='record-student' AND course_id='monthly-class'").get().total,2);
  assert.equal(academy.evaluationDueAt('2027-12'),'2028-01-01T03:00:00.000Z');
  sql.prepare("UPDATE academy_terms SET end_date='2099-12-31', start_date='2099-11-01' WHERE id='monthly'").run();
  sql.prepare("UPDATE academy_courses SET start_date='2099-11-01' WHERE id='monthly-class'").run();
  assert.equal(monthlyTasks(await monthState()).length,0);

  const createPerson=(role,email,record,courseIds=[])=>post('users',{name:'Cadastro de teste',email,password:'senha-exclusiva-teste',role,courseIds,record});
  assert.equal((await createPerson('student','erro-cadastro@example.test',{cpf:'inválido'},['monthly-class'])).status,400);
  assert.equal(sql.prepare("SELECT id FROM academy_users WHERE email=?").get('erro-cadastro@example.test'),undefined);
  const studentResponse=await createPerson('student','novo-aluno@example.test',{postalCode:'40100-100',motherName:'Mãe teste'},['monthly-class']);
  assert.equal(studentResponse.status,201);
  const {id:newStudent}=await studentResponse.json();
  assert(sql.prepare('SELECT id FROM academy_enrollments WHERE student_id=? AND course_id=?').get(newStudent,'monthly-class'));
  assert.equal((await (await recordRequest('GET',newStudent)).json()).details.motherName,'Mãe teste');

  const teacherResponse=await createPerson('teacher','novo-professor@example.test',{cpf:'12345678909',fatherPhone:'telefone-privado-teste'});
  assert.equal(teacherResponse.status,201);
  const {id:newTeacher}=await teacherResponse.json();
  assert.equal((await academy.academyLogin('professor','senha-exclusiva-teste')).status,400);
  const login=await academy.academyLogin('novo-professor@example.test','senha-exclusiva-teste');
  assert.equal(login.status,200);
  const cookie=login.headers.get('set-cookie').split(';')[0];
  const authRequest=cookie=>new Request('https://example.test/api/myid/academy/auth',{headers:{Cookie:cookie}});
  sql.prepare('UPDATE academy_users SET name=? WHERE id=?').run('Professor atualizado',newTeacher);
  assert.equal((await academy.currentAcademyUser(authRequest(cookie))).name,'Professor atualizado');
  assert.equal(await academy.currentAcademyUser(authRequest('id-academy-session=%')),null);
  const teacherRecord=load('app/api/myid/academy/teacher-record/[teacherId]/route.ts',{'../../../../../academy/person-record':securedRecords});
  const teacherRequest=id=>teacherRecord.GET(new Request('https://example.test/api/myid/academy/teacher-record/'+id),{params:Promise.resolve({teacherId:id})});
  role='teacher';assert.equal((await teacherRequest(newTeacher)).status,403);
  role='admin';assert.equal((await teacherRequest(newStudent)).status,404);
  const privateTeacher=await teacherRequest(newTeacher);
  assert.match(privateTeacher.headers.get('cache-control'),/no-store/);
  assert.equal((await privateTeacher.json()).details.fatherPhone,'telefone-privado-teste');
  const summary=await academy.loadAcademyData({id:'owner',role:'admin',name:'Admin',email:'admin@example.test'});
  assert(!JSON.stringify(summary).includes('telefone-privado-teste'));
  const scheduled={courseIds:['monthly-class'],kinds:['report_card'],title:'Tarefa futura',releaseAt:'2099-12-10T18:00',dueAt:'2099-12-15T18:00'};
  assert.equal((await post('staff-tasks',{...scheduled,releaseAt:'2099-12-16T18:00'})).status,400);
  assert.equal((await post('staff-tasks',scheduled)).status,201);
  const later=await academy.loadAcademyData({id:'owner',role:'admin',name:'Admin',email:'admin@example.test'});
  const planned=later.tasks.find(task=>task.title===scheduled.title);
  assert.equal(planned.status,'scheduled');
  assert.equal(planned.release_at,'2099-12-10T21:00:00.000Z');
  postRole='teacher';postUserId=newTeacher;
  assert.equal((await post('staff-task-cancel',{id:planned.id})).status,403);
  const credentials={name:'Professor atualizado',email:'mudou@example.test'};
  assert.equal((await post('profile',credentials)).status,403);
  assert.equal((await post('profile',{...credentials,currentPassword:'senha-exclusiva-teste'})).status,200);
  assert.equal(await academy.currentAcademyUser(authRequest(cookie)),null);
  const replacementLogin=await academy.academyLogin(credentials.email,'senha-exclusiva-teste');
  assert.equal(replacementLogin.status,200);
  const newSession=authRequest(replacementLogin.headers.get('set-cookie').split(';')[0]);
  assert.match(replacementLogin.headers.get('set-cookie'),/HttpOnly; Secure; SameSite=Lax/);
  assert.equal((await academy.currentAcademyUser(newSession)).email,credentials.email);
  await academy.academyLogout(newSession);
  assert.equal(await academy.currentAcademyUser(newSession),null);
  for(let attempt=0;attempt<10;attempt++)await academy.limitAcademyAuth('login','isolated-rate-limit@example.test');
  await assert.rejects(academy.limitAcademyAuth('login','isolated-rate-limit@example.test'),error=>error.status===429);
  postRole='admin';postUserId='owner';
  assert.equal((await post('staff-task-cancel',{id:planned.id})).status,200);
  assert.equal(sql.prepare('SELECT status FROM academy_staff_tasks WHERE id=?').get(planned.id).status,'cancelled');
  assert.equal((await post('staff-tasks',{courseIds:['monthly-class'],kinds:['report_card'],dueAt:'2099-12-15T18:00'})).status,201);
  const assignment={courseId:'monthly-class',teacherId:newTeacher,meetingUrl:'https://meet.google.com/abc-defg-hij'};
  assert.equal((await post('class-settings',{...assignment,meetingUrl:'https://meet.google.com.example.test/abc-defg-hij'})).status,400);
  postRole='teacher';assert.equal((await post('class-settings',assignment)).status,403);
  postRole='admin';assert.equal((await post('class-settings',assignment)).status,200);
  sql.exec(`INSERT INTO academy_lessons(id,course_id,title,scheduled_at,sequence,status,created_at)
    VALUES('future-reschedule','monthly-class','Teste de horário','2099-12-01T18:20:00.000Z',1,'scheduled','now'),
          ('completed-reschedule','monthly-class','Histórico','2025-12-01T18:20:00.000Z',2,'completed','now')`);
  const futureBefore=sql.prepare("SELECT id,scheduled_at FROM academy_lessons WHERE course_id='monthly-class' AND status='scheduled' ORDER BY sequence LIMIT 1").get();
  assert.equal((await post('class-settings',{...assignment,startTime:'16:40'})).status,200);
  const futureAfter=sql.prepare('SELECT scheduled_at FROM academy_lessons WHERE id=?').get(futureBefore.id).scheduled_at;
  assert.equal(futureAfter.slice(0,10),futureBefore.scheduled_at.slice(0,10));
  assert.equal(futureAfter.slice(11,16),'19:40');
  assert.equal(sql.prepare("SELECT scheduled_at FROM academy_lessons WHERE id='completed-reschedule'").get().scheduled_at,'2025-12-01T18:20:00.000Z');
  const updatedClass=sql.prepare("SELECT teacher_id,meeting_url FROM academy_courses WHERE id='monthly-class'").get();
  assert.equal(updatedClass.teacher_id,newTeacher);
  assert.equal(updatedClass.meeting_url,assignment.meetingUrl);
  const taskOwners=sql.prepare("SELECT DISTINCT teacher_id FROM academy_staff_tasks WHERE course_id='monthly-class' AND status='pending'").all();
  assert(taskOwners.length>0&&taskOwners.every(task=>task.teacher_id===newTeacher));
  const assigned=await academy.loadAcademyData({id:newTeacher,role:'teacher',name:'Novo professor',email:'novo-professor@example.test'});
  assert(assigned.courses.some(classroom=>classroom.id==='monthly-class'));
  assert.deepEqual(Array.from(assigned.terms,term=>term.id),['monthly']);
  assert.equal(assigned.terms[0].name,'Semestre mensal');
  const departed=await academy.loadAcademyData({id:'teacher',role:'teacher',name:'Teacher',email:'teacher@id.test'});
  assert(!departed.courses.some(classroom=>classroom.id==='monthly-class'));
  const originalFile='12345678-abcd-abcd-abcd-1234567890ab', protectedFile='9'.repeat(8)+'-abcd-abcd-abcd-1234567890ab';
  const cachedPdf={id:'legacy-pdf-'+originalFile+'-original-lesson',courseId:'official',lessonId:'original-lesson',title:'Material da Aula',type:'pdf',source:'myid',category:'course',url:'/api/myedi/files/'+originalFile};
  const protectedDoc={...cachedPdf,id:'legacy-pdf-'+protectedFile+'-original-lesson',category:'document',url:'/api/myid/files/'+protectedFile};
  const pendingId='a'.repeat(8)+'-abcd-abcd-abcd-1234567890ab';
  const pendingPdf={...cachedPdf,id:'legacy-pdf-'+pendingId+'-original-lesson',url:'/api/myid/documents/'+pendingId};
  const originState={courses:[{id:'official',title:'Material Didático Advanced 1',source:'myid'}],
    lessons:[{id:'original-lesson',courseId:'official',title:'Unit 1 Preview Class',sequence:1,source:'myid'}],materials:[cachedPdf,protectedDoc,pendingPdf]};
  sql.prepare("INSERT INTO myedi_state(owner_id,document,updated_at) VALUES('official-owner',?,'now')").run(JSON.stringify(originState));
  const imports=new Map();let upstreamRequests=0,originalSession=false;
  const importRoute=load('app/api/myid/academy/legacy-materials/route.ts',{
    '../../../../academy/index':{...academy,requireAcademyUser:(_request,required)=>{
      if(role!==required)throw new errors.AcademyError('Acesso restrito.',403);
      return {id:'admin-fixture',role};
    },academyBindings:()=>({db,bucket:{
      head:async key=>imports.get(key)||null,
      get:async key=>key==='official-owner/'+originalFile?{body:new Response('%PDF-fixture').body}:null,
      put:async (key,bytes)=>{const value={size:(await new Response(bytes).arrayBuffer()).byteLength};imports.set(key,value);return value;}
    }})},
    '../../../../academy/validation':validation,
    '../../../../legacy/protocol':{LegacyError:class extends Error{constructor(code,message,status){super(message);this.code=code;this.status=status;}}},
    '../../../../legacy/sync':{accountContext:async()=>({accountKey:'official-owner'}),readResource:async (_owner,segments)=>{
      upstreamRequests++;assert.deepEqual([...segments],['documents',pendingId]);
      return new Response('%PDF-upstream',{headers:{'Content-Type':'application/pdf'}});
    }},
    '../../../../legacy/vault':{stableId:async key=>key},
    '../../../../myid-browser-session':{getMyIDAccess:async()=>originalSession?{ownerId:'session-fixture'}:null}
  });
  const importRequest=(method,id)=>importRoute[method](new Request('https://example.test/api/myid/academy/legacy-materials',{method,
    ...(method==='POST'?{headers:{Origin:'https://example.test'},body:JSON.stringify({id})}:{})}));
  assert.equal((await importRequest('GET')).status,401);
  originalSession=true;role='teacher';assert.equal((await importRequest('GET')).status,403);role='admin';
  const pdfCatalog=await (await importRequest('GET')).json();
  assert.equal(pdfCatalog.levels.length,8);
  assert.deepEqual(pdfCatalog.files.map(file=>[file.id,file.level,file.lessonTitle,file.imported]),[cachedPdf,pendingPdf].map(file=>[file.id,'Advanced 1','Unit 1 Preview',false]));
  assert.equal((await importRequest('POST',protectedDoc.id)).status,404);
  assert.equal((await importRequest('POST',cachedPdf.id)).status,201);
  assert.equal((await importRequest('POST',cachedPdf.id)).status,200);
  assert.equal(upstreamRequests,0);
  assert.equal((await importRequest('POST',pendingPdf.id)).status,201);
  assert.equal(upstreamRequests,1);
  const inherited=sql.prepare(`SELECT m.lesson_template_id,l.lesson_template_id attached FROM academy_template_materials m
    JOIN academy_materials f ON f.id LIKE 'inherited-%-'||m.id
    JOIN academy_lessons l ON l.id=f.lesson_id
    WHERE m.course_template_id='advanced-1' AND m.object_key LIKE 'academy/legacy-import/%'`).all();
  assert(inherited.length>0&&inherited.every(item=>item.lesson_template_id===item.attached));
  assert((await (await importRequest('GET')).json()).files.every(file=>file.imported));
  let addressCalls=0;
  const cepModule=load('app/api/myid/academy/cep/[postalCode]/route.ts',{
    '../../../../../academy/index':{...academy,requireAcademyUser:(_request,required)=>{
      if(!role)throw new errors.AcademyError('Entre na área acadêmica.',401);
      if(role!==required)throw new errors.AcademyError('Sem acesso a esta ação.',403);
      return {id:'admin-fixture',role};
    }}
  },{AbortSignal,fetch:async url=>{
    addressCalls++;
    if(url.endsWith('/99999999/json/'))return Response.json({erro:true});
    if(url.endsWith('/01002000/json/'))throw new Error('offline');
    assert.equal(url,'https://viacep.com.br/ws/01001000/json/');
    return Response.json({cep:'01001-000',logradouro:'Praça de teste',bairro:'Centro',localidade:'Cidade',uf:'SP',complemento:'Não preencher'});
  }});
  const resolveCep=postalCode=>cepModule.GET(new Request('https://example.test/api/myid/academy/cep/'+postalCode),{params:Promise.resolve({postalCode})});
  role='student';assert.equal((await resolveCep('01001000')).status,403);
  role='admin';assert.equal((await resolveCep('123')).status,400);assert.equal(addressCalls,0);
  assert.deepEqual(await (await resolveCep('01001000')).json(),{street:'Praça de teste',neighborhood:'Centro',city:'Cidade',state:'SP'});
  assert.equal((await resolveCep('99999999')).status,404);
  assert.equal((await resolveCep('01002000')).status,503);
  console.log('Academy: scoped planning, student record isolation, role checks and persistence verified.');
})().catch(error => { console.error(error); process.exitCode = 1; });
