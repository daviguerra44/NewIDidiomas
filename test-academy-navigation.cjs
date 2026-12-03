const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),{parseHTML}=require('linkedom');
async function run(role){
 const {document,window}=parseHTML(fs.readFileSync('site/academy.html','utf8'));
 const course={id:'c1',title:'Advanced 2',description:'Conversação',level:'Advanced',language:'Inglês',teacher_name:'Nina',weekdays:'[2,4]',start_time:'15:20',room:'ID',code:'ADV2'};
 const data={user:{id:role==='teacher'?'t1':'s1',name:'Teste ID',role},courses:[course],enrollments:[{course_id:'c1',student_id:'s1',student_name:'Teste ID',student_email:'aluno@example.test',status:'active'}],lessons:[{id:'l1',course_id:'c1',scheduled_at:new Date(Date.now()+86400000).toISOString(),title:'Aula 1',duration_minutes:60,sequence:1}],grades:[{course_id:'c1',student_id:'s1',score:8,max_score:10,weight:1,category:'oral',title:'Oral'}],materials:[],assignments:[],submissions:[],attendance:[],evaluations:[]};
 const context=vm.createContext({document,window,location:{replace(){},reload(){}},localStorage:{getItem(){return 'light'},setItem(){}},fetch:async path=>({ok:true,json:async()=>path.endsWith('/auth')?{user:data.user}:data}),console,setTimeout,clearTimeout,FormData,Date,Map,Set,URL,URLSearchParams});window.scrollTo=()=>{};
 vm.runInContext(fs.readFileSync('public/myid-ui.js','utf8'),context);vm.runInContext(fs.readFileSync('public/academy.js','utf8'),context);await new Promise(r=>setTimeout(r,10));
 assert(document.querySelector('#academy-login').hidden);assert(!document.querySelector('#academy-app').hidden);
 assert(document.querySelector('#academy-app').classList.contains('edi-app'));
 assert(document.querySelector('.edi-sidebar .edi-nav'));
 assert(document.querySelector('.edi-main .edi-topbar'));
 assert.equal(document.querySelector('.edi-logo strong').textContent,'MyID');
 if(role==='teacher'){assert(!document.querySelector('[data-view="users"]'));assert(!document.querySelector('[data-view="programs"]'));assert(!document.querySelector('[data-action="new-course"]'));}
 for(const item of [...document.querySelectorAll('#academy-nav [data-view]')]){const id=item.dataset.view;document.querySelector(`[data-view="${id}"]`).dispatchEvent(new window.Event('click',{bubbles:true,cancelable:true}));assert(document.querySelector('#academy-view').textContent.trim().length>20,`${role}: ${id}`);assert(document.querySelector('#academy-view .edi-heading'),`${role}: shared heading ${id}`);}
 console.log(`${role}: all navigation pages render successfully`);
}
(async()=>{await run('teacher');await run('admin')})().catch(e=>{console.error(e);process.exitCode=1});
