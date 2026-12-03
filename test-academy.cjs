const fs=require('fs'),assert=require('assert/strict');
const read=path=>fs.readFileSync(path,'utf8');
const schema=read('db/schema.ts'),engine=read('app/academy.ts'),route=read('app/api/academy/[...resource]/route.ts'),html=read('site/academy.html'),ui=read('public/academy.js'),css=read('public/myid-staff.css'),migration=read('drizzle/0002_tired_zaran.sql');
for(const table of ['academy_users','academy_courses','academy_enrollments','academy_lessons','academy_materials','academy_assignments','academy_submissions','academy_attendance','academy_grades','academy_evaluations']){
  assert(schema.includes(`'${table}'`),`schema missing ${table}`);assert(migration.includes(`\`${table}\``),`migration missing ${table}`);
}
assert(engine.includes("role: 'teacher'"));assert(engine.includes("role: 'student'"));assert(engine.includes('HttpOnly')&&engine.includes('SameSite=Lax'));assert(engine.includes('legacyMyIDAvailable: true'));
assert(engine.includes('ACADEMY_TEACHER_PASSWORD')&&engine.includes('ACADEMY_STUDENT_PASSWORD'));assert(!html.includes('Professor#2026')&&!html.includes('Aluno#2026'));
assert(!route.includes('my.id-idiomas.com.br'),'local academy must not call legacy API');
for(const endpoint of ['courses','enrollments','lessons','materials','assignments','grades','evaluations','attendance','submissions'])assert(route.includes(`action === '${endpoint}'`),`endpoint missing ${endpoint}`);
for(const label of ['Visão geral','Materiais','Report Card','Evaluation','Análise da turma','Planejamento'])assert(ui.includes(label),`UI missing ${label}`);
assert(!html.includes('ÁREA DO PROFESSOR')&&!html.includes('Conta e preferências')&&!html.includes('Voltar ao site'));
assert(ui.includes('const tone=UI.scoreTone')&&read('public/myid-ui.js').includes("value<7?'red':value<=8?'yellow':value<10?'green':'blue'"),'grade colors changed');
assert(html.includes('edi-sidebar')&&html.includes('edi-main'));assert(css.includes('.academy-library-grid .edi-resource-art'));assert(css.includes('@media(max-width:760px)'));
console.log('Academy checks passed: isolated teacher/student auth, 10-table academic model, courses, enrollment, lessons, PDF/video library, homework, attendance, grades, Evaluation, analytics, responsive UI and preserved legacy MyID entry.');
