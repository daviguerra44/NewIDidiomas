(() => {
 'use strict';
 const get = selector => document.querySelector(selector);
 const roles = ['student', 'teacher', 'admin'];
 const authRoute = '/api/myid/academy/auth';
 let busy = false;
 let opening = false;

 function message(text, error = false) {
   const status = get('#myid-entry-status');
   status.dataset.tone = error ? 'error' : 'neutral';
   status.textContent = text;
   status.setAttribute('role', error ? 'alert' : 'status');
 }

 function enter(user) {
   sessionStorage.setItem('myid-login-mode', user.role);
   window.MyIDUI?.clearNotifications();
   // Replace the current page so the dashboard reads the new authenticated session.
   location.replace('/#/my-id');
   location.reload();
 }

 async function open(force = false) {
   if (busy || opening) return;
   const dialog = get('#login-dialog');
   if (!dialog || dialog.hasAttribute('open')) return;
   opening = true;
   try {
     if (!force) {
       const response = await fetch(authRoute, { credentials: 'same-origin' });
       if (response.ok) {
         const {user} = await response.json();
         if (roles.includes(user?.role)) {
           sessionStorage.setItem('myid-login-mode', user.role);
           location.hash = '#/my-id';
           return;
         }
       }
     }
     message('');
   } catch {
     message('Não foi possível consultar sua sessão. Confira se o MyID está aberto em uma aba própria.', true);
   } finally {
     opening = false;
   }
   dialog.showModal();
 }

 function init() {
   const dialog = get('#login-dialog');
   const form = get('#myid-entry-form');
   if (!dialog || !form) return;
   const password = get('#myid-entry-password');
   const toggle = get('#myid-password-toggle');
   const submit = get('#myid-entry-submit');
   const resetPassword = () => {
     password.value = '';
     password.type = 'password';
     toggle.textContent = 'Mostrar';
     toggle.setAttribute('aria-label', 'Mostrar senha');
     toggle.setAttribute('aria-pressed', 'false');
   };

   form.onsubmit = async event => {
     event.preventDefault();
     if (busy) return;
     const username = get('#myid-entry-username').value.trim();
     if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(username) || !password.value) {
       message('Informe seu e-mail e sua senha.', true);
       return;
     }
     busy = true;
     submit.disabled = true;
     submit.textContent = 'Entrando…';
     message('');
     try {
       const options = {
         method: 'POST',
         credentials: 'same-origin',
         headers: { 'Content-Type': 'application/json' },
         body: JSON.stringify({ username, password: password.value }),
       };
       let response = await fetch(authRoute, options);
       if (response.status === 503 && response.headers?.get('Retry-After') === '0') {
         // The local Worker proxy explicitly requests a retry after reloading.
         response = await fetch(authRoute, options);
       }
       const data = await response.json().catch(() => null);
       if (!data) throw new Error('A API do MyID respondeu sem dados (HTTP '+response.status+'). Abra o site em uma aba própria.');
       if (!response.ok) throw new Error(data.error || 'Não foi possível entrar no MyID.');
       if (!roles.includes(data.user?.role)) throw new Error('O servidor não confirmou a sessão do MyID.');
       enter(data.user);
     } catch (error) {
       message(error.message, true);
     } finally {
       busy = false;
       resetPassword();
       submit.disabled = false;
       submit.textContent = 'Entrar';
     }
   };

   toggle.onclick = () => {
     const show = password.type === 'password';
     password.type = show ? 'text' : 'password';
     toggle.textContent = show ? 'Ocultar' : 'Mostrar';
     toggle.setAttribute('aria-label', show ? 'Ocultar senha' : 'Mostrar senha');
     toggle.setAttribute('aria-pressed', String(show));
   };
   get('#myid-forgot').onclick = () => {
     resetPassword();
     message('Para recuperar o acesso, solicite uma nova senha à administração do ID.');
   };
   dialog.addEventListener('close', resetPassword);
   if (location.hash === '#/entrar') void open(true);
 }

 window.MyIDLogin = { open, refresh: open };
 if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
 else init();
})();
