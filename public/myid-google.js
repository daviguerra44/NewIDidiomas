(()=>{'use strict';
const q=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function request(action){const response=await fetch('/api/myid/google',{credentials:'same-origin',...(action?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action})}:{})});const data=await response.json();if(!response.ok)throw new Error(data.error||'Não foi possível conectar com o Google.');return data;}
async function begin(action,button,status){button.disabled=true;if(status)status.textContent='Abrindo o Google…';try{const data=await request(action),url=new URL(data.url);if(url.origin!=='https://accounts.google.com')throw Error('Destino de autenticação inválido.');location.assign(url.href);}catch(error){if(status)status.textContent=error.message;button.disabled=false;}}
async function profile(){
 const root=q('#edi-google-account');if(!root)return;root.setAttribute('aria-busy','true');
 try{const data=await request();if(!root.isConnected)return;
 root.innerHTML=`<div class="edi-google-profile-head"><div><span class="edi-google-eyebrow">LOGIN RÁPIDO</span><h2 id="edi-google-heading">Sua conta Google</h2></div><span class="edi-google-pending">${data.linked?'Vinculada':data.configured?'Não vinculada':'Aguardando ativação'}</span></div><p>Vincule sua conta Google para entrar mais rápido neste MyID.</p><div class="edi-google-connect"><div class="edi-google-symbol" aria-hidden="true">G</div><div><strong>${data.linked?esc(data.email):'Entrar com Google'}</strong><span>${data.linked?'Conectada ao seu perfil MyID':'Vincule depois de entrar na sua conta MyID'}</span></div><button class="edi-btn" type="button" id="edi-google-action" ${!data.configured&&!data.linked?'disabled':''}>${data.linked?'Desvincular':'Vincular com Google'}</button></div><p class="edi-google-setup-note" id="edi-google-feedback" role="status">${data.configured?'Se a sessão do portal original expirar, poderá ser necessário reconectar o MyID.':'O login com Google ainda precisa ser ativado pelo ID Idiomas.'}</p>`;
 root.querySelector('#edi-google-action').onclick=async()=>{const button=root.querySelector('#edi-google-action'),status=root.querySelector('#edi-google-feedback');if(!data.linked){await begin('link',button,status);return;}if(!window.confirm('Desvincular esta conta Google do seu MyID?'))return;button.disabled=true;try{await request('unlink');if(window.MyID?.clear){window.MyID.clear();await window.MyID.render('perfil');}else await profile();}catch(error){status.textContent=error.message;button.disabled=false;}};
 }catch(error){if(root.isConnected)root.innerHTML='<h2>Login com Google</h2><p role="alert">'+esc(error.message)+'</p>';}
 finally{root.setAttribute('aria-busy','false');}
}
async function init(){
 const button=q('#myid-google-login'),feedback=q('#myid-google-feedback');if(!button)return;
 const codes={GOOGLE_NOT_LINKED:'Entre no MyID e vincule sua conta Google em Meu perfil.',GOOGLE_MYID_RECONNECT:'Sua conta Google foi reconhecida. Reconecte o MyID com o usuário e a senha do portal original.',GOOGLE_CANCELLED:'Conexão com Google cancelada.',GOOGLE_ALREADY_LINKED:'Esta conta Google já está vinculada a outro perfil MyID.',MYID_ACCOUNT_CHANGED:'Sua conta MyID mudou durante a vinculação. Tente novamente.',GOOGLE_STATE:'A conexão com Google expirou. Tente novamente.'};
 const code=new URLSearchParams(location.search).get('google_error');if(code&&feedback)feedback.textContent=codes[code]||'Não foi possível concluir a conexão com Google. Tente novamente.';
 try{const data=await request();button.hidden=!data.configured;button.onclick=()=>begin('login',button,feedback);}catch{}
}
window.MyIDGoogle={profile};if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else void init();
})();
