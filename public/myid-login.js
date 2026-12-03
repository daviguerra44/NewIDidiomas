(()=>{'use strict';
let busy=false,generation=0;
let loginMode=globalThis.sessionStorage?.getItem('myid-login-mode')||'official';
try{if(!globalThis.sessionStorage?.getItem('myid-login-mode'))loginMode=localStorage.getItem('myid-preferred-access')==='local'?'local':'official';}catch{}
const unavailableOriginal='A entrada com a conta do MyID original está indisponível. Sua senha não foi enviada.';
const get=s=>document.querySelector(s);
async function readReply(response){
 let data;
 try{data=await response.json();}catch{}
 if(data&&typeof data==='object'&&!Array.isArray(data))return data;
 const status=response.status;
 if(response.redirected||status===401||status===403){
  throw new Error('O servidor de acesso devolveu uma resposta inesperada (HTTP '+status+'). Abra novamente o endereço do MyID.');
 }
 throw new Error('A API do MyID não retornou uma resposta válida (HTTP '+status+'). Verifique se o servidor continua aberto e tente novamente.');
}
async function request(action,values={}){
 for(let attempt=0;;attempt++){
  const response=await fetch('/api/myid/connection',{credentials:'same-origin',...(action?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...values})}:{})});
  const data=await readReply(response);if(response.ok)return data;
  if(data.code==='SYNC_BUSY'&&attempt<8){await new Promise(resolve=>setTimeout(resolve,700+attempt*150));continue;}
  const error=new Error(data.error||'Não foi possível entrar. Tente novamente.');error.code=data.code;throw error;
 }
}
function message(text,error=false){const node=get('#myid-entry-status');node.dataset.tone=error?'error':'neutral';node.textContent=text;node.setAttribute('role',error?'alert':'status');}
function clearPassword(){const input=get('#myid-entry-password');input.value='';input.type='password';get('#myid-password-toggle').textContent='Mostrar';get('#myid-password-toggle').setAttribute('aria-pressed','false');}
function loginView(){get('#myid-entry-form').hidden=false;get('#myid-recovery-form').hidden=true;get('#myid-entry-heading').textContent='Entre no MyID';message('');}
function enter(changed=false){const dialog=get('#login-dialog');if(dialog.hasAttribute('open'))dialog.close();window.MyID?.invalidate();if(changed)window.MyIDAuto?.accountChanged();else window.MyIDAuto?.start();location.hash='#/my-id';}
async function open(force=false){
 if(busy)return;const ticket=++generation;clearPassword();loginView();
 if(loginMode!=='official'){
  try{const r=await fetch('/api/myid/academy/auth',{credentials:'same-origin'}),s=await r.json();if(s.user&&!force){loginMode=s.user.role;globalThis.sessionStorage?.setItem('myid-login-mode',loginMode);location.assign('/#/my-id');return}}catch{}
  if(!get('#login-dialog').hasAttribute('open'))get('#login-dialog').showModal();return;
 }
 try{const status=await request();if(ticket!==generation)return;if(status.connected&&!force){enter();return;}if(!status.configured)message(unavailableOriginal,true);}
 catch(error){if(ticket!==generation)return;message(error.message,true);}
 if(!get('#login-dialog').hasAttribute('open'))get('#login-dialog').showModal();
}
function init(){
 const dialog=get('#login-dialog'),form=get('#myid-entry-form');if(!dialog||!form)return;
 const selector=document.createElement('select');selector.id='myid-access-mode';selector.setAttribute('aria-label','Tipo de acesso');selector.innerHTML='<option value="official">Minha conta MyID original</option><option value="local">Minha conta MyID novo</option>';selector.querySelector('[value="'+(loginMode==='official'?'official':'local')+'"]').setAttribute('selected','');form.prepend(selector);
 selector.style.cssText='width:100%;padding:14px;border:1px solid #c39aad;border-radius:12px;background:var(--edi-bg,#fff8fb);color:var(--edi-ink,#351725);font:inherit;margin-bottom:10px';
 selector.onchange=()=>{loginMode=selector.value;globalThis.sessionStorage?.setItem('myid-login-mode',loginMode);try{localStorage.setItem('myid-preferred-access',loginMode);}catch{}clearPassword();message('');get('#myid-forgot').hidden=loginMode!=='official';};
 form.onsubmit=async event=>{event.preventDefault();if(busy)return;const username=get('#myid-entry-username').value.trim(),password=get('#myid-entry-password').value;if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(username)||!password){message('Informe seu e-mail e sua senha.',true);return;}
  const ticket=generation,button=get('#myid-entry-submit');busy=true;button.disabled=true;button.textContent='Entrando…';message('');
  try{if(loginMode!=='official'){const r=await fetch('/api/myid/academy/auth',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,password})}),data=await readReply(r);if(!r.ok)throw new Error(data.error||'Não foi possível entrar.');if(!['admin','teacher','student'].includes(data.user?.role))throw new Error('O servidor não confirmou a sessão do MyID.');loginMode=data.user.role;globalThis.sessionStorage?.setItem('myid-login-mode',loginMode);location.assign('/#/my-id');location.reload();return;}const status=await request();if(!status.configured)throw new Error(unavailableOriginal);await request('connect',{username,password});if(ticket===generation&&dialog.hasAttribute('open'))enter(true);}
  catch(error){if(ticket===generation)message(error.message,true);}
  finally{busy=false;clearPassword();button.disabled=false;button.textContent='Entrar';}
 };
 get('#myid-password-toggle').onclick=()=>{const input=get('#myid-entry-password'),show=input.type==='password';input.type=show?'text':'password';get('#myid-password-toggle').textContent=show?'Ocultar':'Mostrar';get('#myid-password-toggle').setAttribute('aria-pressed',String(show));};
 get('#myid-forgot').onclick=()=>{clearPassword();get('#myid-entry-form').hidden=true;get('#myid-recovery-form').hidden=false;get('#myid-entry-heading').textContent='Recuperar senha';get('#myid-recovery-username').value=get('#myid-entry-username').value;message('');};
 get('#myid-back-login').onclick=loginView;
 get('#myid-recovery-form').onsubmit=async event=>{event.preventDefault();if(busy)return;const username=get('#myid-recovery-username').value.trim();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(username)){message('Informe um e-mail válido.',true);return;}const button=event.target.querySelector('[type="submit"]');busy=true;button.disabled=true;message('Enviando…');
  try{const r=await fetch('/api/myid/recovery',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({username})}),data=await readReply(r);if(!r.ok){const error=new Error(data.error||'Não foi possível enviar.');error.code=data.code;throw error;}message(data.message);}
  catch(error){message(error.message,true);}finally{busy=false;button.disabled=false;}
 };
 dialog.addEventListener('close',()=>{generation++;clearPassword();});if(location.hash==='#/entrar')void open();
}
window.MyIDLogin={open,refresh:open};if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
