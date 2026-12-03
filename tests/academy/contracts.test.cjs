const test = require('node:test');
const fs = require('node:fs');
const assert = require('node:assert/strict');

test("Contratos do painel acadêmico", () => {
  const read=path=>fs.readFileSync(path,'utf8');
  const schema=read('db/schema.ts'),engine=read('app/academy/index.ts'),route=read('app/api/myid/academy/[...resource]/route.ts'),html=read('site/academy.html'),ui=read('public/academy.js'),css=read('public/myid-staff.css'),migration=read('drizzle/0002_tired_zaran.sql');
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
});

test("Planejamento e lançamentos", () => {
  const read=p=>fs.readFileSync(p,'utf8');
  const ui=read('public/academy.js'),html=read('site/academy.html'),route=read('app/api/myid/academy/[...resource]/route.ts'),policy=read('app/academy/policy.ts'),migration=read('drizzle/0005_academic_workflow.sql'),css=read('public/myid-staff.css');
  for(const table of ['academy_grade_settings','academy_report_cards','academy_staff_tasks','academy_terms'])assert(migration.includes(table));
  for(const action of ['report-cards','report-card-publish-class','staff-tasks','terms','grade-settings'])assert(route.includes(`action==='${action}'`));
  for(const criterion of ['oral','written','communication','homework','attendance','daily'])assert(policy.includes(criterion));
  assert(ui.includes("['planning','Planejamento']"));
  assert(ui.includes('reportStudentIndex')&&ui.includes('Salvar e próximo')&&ui.includes('Publicar turma'));
  assert(ui.includes('brazilHolidays')&&ui.includes('Gerar PDF')&&ui.includes('Baixar PNG'));
  assert(!html.includes('Voltar ao site')&&!html.includes('Conta e preferências')&&!html.includes('academy-side-label'));
  assert(ui.includes("location.replace('/')"));
  assert(css.includes('html[data-theme=dark] .myid-staff')&&css.includes('.report-workspace'));
  assert(!route.includes("action==='task-complete'"),'tasks must finish with their underlying action');
  assert(route.includes('taskCompleted'),'task saves must report whether work is finished');
});

test("Componentes e navegação", () => {
  const js=fs.readFileSync('public/academy.js','utf8');
  const css=fs.readFileSync('public/myid-staff.css','utf8');
  const integrated=fs.readFileSync('public/integrated.js','utf8');

  assert(js.includes("['next','Próxima aula']")&&js.includes('workspaceOverviewWidgets()'),'staff overview must share customizable widgets');
  assert(js.includes('UI.nextLessonCard(')&&css.includes('.edi-current-actions'),'staff next lesson must use the shared student card');
  assert(js.includes('function planCalendar(')&&js.includes('function monthGrid('),'planning must render calendar grids');
  assert(js.includes('select-attendance-lesson'),'attendance must be reachable from its calendar');
  assert(js.includes("navigateStaff('student-profile')")&&js.includes('function studentProfilePage('),'academic views must link to a student profile');
  assert(js.includes("api('attendance-batch'")&&js.includes('attendanceDirty=true')&&js.includes('beforeunload'), 'attendance must use an explicit batch save and warn about unsaved changes');
  assert(js.includes('function saveEvaluation(')&&js.includes('id="evaluation-form"'),'Evaluation must use a sequential per-student workspace');
  assert(css.includes('--staff-gradient:')&&css.includes('.academy-month-grid'),'staff design tokens and calendars must be styled');
  assert(css.includes('html[data-theme=dark] .myid-staff')&&!css.includes('.myid-staff span,html[data-theme=dark] .myid-staff time'),'dark mode must not erase semantic text colors');
  assert(integrated.includes("fetch('/api/myid/academy/auth'")&&integrated.includes("resolveAcademicSession"),'every MyID refresh must restore the academic session');
});
