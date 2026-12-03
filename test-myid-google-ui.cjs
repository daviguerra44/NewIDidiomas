const fs=require('fs'),vm=require('vm'),assert=require('assert/strict'),{parseHTML}=require('linkedom');
const {document}=parseHTML('<html><body><section id="edi-google-account"></section><button id="myid-google-login" hidden></button><p id="myid-google-feedback"></p></body></html>');
let configured=false,linked=false,requests=[],assigned=[];
const window={confirm:()=>true},location={search:'',assign:url=>assigned.push(url)},ctx={window,document,location,URL,URLSearchParams,console,fetch:async(url,options={})=>{assert.equal(url,'/api/myid/google');const action=options.body?JSON.parse(options.body).action:null;requests.push(action);if(action==='unlink'){linked=false;return {ok:true,json:async()=>({linked:false})}}return {ok:true,json:async()=>action?{url:'https://accounts.google.com/o/oauth2/v2/auth?fixture=1'}:{configured,linked,email:linked?'student@example.test':undefined}}}};
const source=fs.readFileSync('public/myid-google.js','utf8');const tick=()=>new Promise(r=>setImmediate(r));
(async()=>{
 vm.runInNewContext(source,ctx);await tick();await window.MyIDGoogle.profile();assert(document.querySelector('#edi-google-action').disabled);assert(document.querySelector('#myid-google-login').hidden);assert(document.querySelector('#edi-google-account').textContent.includes('Aguardando ativação'));
 configured=true;vm.runInNewContext(source,ctx);await tick();await window.MyIDGoogle.profile();assert(!document.querySelector('#myid-google-login').hidden);assert(!document.querySelector('#edi-google-action').disabled);await document.querySelector('#edi-google-action').onclick();assert(requests.includes('link'));assert(assigned.at(-1).startsWith('https://accounts.google.com/'));
 await document.querySelector('#myid-google-login').onclick();assert(requests.includes('login'));
 linked=true;await window.MyIDGoogle.profile();assert(document.querySelector('#edi-google-account').textContent.includes('student@example.test'));await document.querySelector('#edi-google-action').onclick();assert(requests.includes('unlink'));assert(!document.querySelector('#edi-google-account').textContent.includes('student@example.test'));
 location.search='?google_error=GOOGLE_MYID_RECONNECT';vm.runInNewContext(source,ctx);await tick();assert(document.querySelector('#myid-google-feedback').textContent.includes('Reconecte o MyID'));
 console.log('Google UI passed: truthful inactive state, profile linking/unlinking, optional quick-login button and original MyID reconnection feedback. Requests intercepted.');
})().catch(e=>{console.error(e);process.exitCode=1});
