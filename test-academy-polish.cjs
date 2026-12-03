const fs=require('fs');
const assert=require('assert');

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
assert(integrated.includes("fetch('/api/academy/auth'")&&integrated.includes("resolveAcademicSession"),'every MyID refresh must restore the academic session');

console.log('Academic polish checks passed: shared palette, calendars, explicit attendance save, sequential Evaluation, linked students and resilient routing.');
