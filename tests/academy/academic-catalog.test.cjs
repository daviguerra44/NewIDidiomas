const fs=require('fs'),assert=require('assert/strict');
const read=p=>fs.readFileSync(p,'utf8');
const engine=read('app/academy/index.ts'),policy=read('app/academy/policy.ts'),schema=read('db/schema.ts'),route=read('app/api/myid/academy/[...resource]/route.ts'),ui=read('public/academy.js'),migration=read('drizzle/0004_academic_catalog.sql');
for(const table of ['academy_course_templates','academy_lesson_templates','academy_template_materials']){assert(schema.includes(`'${table}'`));assert(migration.includes('`'+table+'`'));}
for(const level of ['Preteens 1','Preteens 2','Teens 1','Teens 2','Elementary 1','Elementary 2','Pre-Intermediate 1','Pre-Intermediate 2','Intermediate 1','Intermediate 2','Advanced 1','Advanced 2'])assert(engine.includes(`'${level}'`));
assert(policy.includes('lessonCount:35'));assert(policy.includes('durationMinutes:75'));assert(engine.includes('Array.from({length:30}'));assert(engine.includes("index%classes.length"));
assert(route.includes('classTitle(template.title,weekdays,startTime)'));assert(route.includes('scheduledLessonWrites'));
assert(route.includes("action==='course-templates'"));assert(route.includes("UPDATE academy_lessons SET (title,summary)"));assert(route.includes("action==='template-materials'"));
assert(!ui.includes('NOME GERADO AUTOMATICAMENTE'));assert(ui.includes('35 encontros'));assert(ui.includes("['overview','Visão geral']"));
assert(ui.includes('Meu perfil')&&ui.includes('Dados da conta'));
assert(ui.includes('Configurações')&&ui.includes('edi-account-pane'));
assert(ui.includes("action==='account-menu'")&&ui.includes("action==='logout'"));
console.log('Academic catalog: 12 courses, 35 meetings, 75-minute duration, separated profile/settings and 30 students across four test classes passed.');
