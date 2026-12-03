const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { parseHTML } = require('linkedom');
const { document, Event } = parseHTML(fs.readFileSync('site/index.html', 'utf8'));
const dialog = document.querySelector('#login-dialog');
dialog.showModal = () => dialog.setAttribute('open', '');
dialog.close = () => {
  dialog.removeAttribute('open');
  dialog.dispatchEvent(new Event('close'));
};
const session = new Map();
const posts = [];
const paths = [];
const navigation = [];
const location = { hash: '', replace: path => navigation.push(path), reload: () => navigation.push('reload') };
let user = null;
let reply;
let restarted = false;
const context = {
  document, window: {}, location, Headers,
  sessionStorage: { setItem: (key, value) => session.set(key, value) },
  fetch: async (url, options = {}) => {
    paths.push(url);
    if (options.method !== 'POST') return { ok: true, json: async () => ({ user }) };
    posts.push(JSON.parse(options.body));
    if (restarted) { restarted = false; return { status: 503, headers: new Headers({'Retry-After':'0'}) }; }
    return reply;
  },
};
vm.runInNewContext(fs.readFileSync('public/myid-login.js', 'utf8'), context);

(async () => {
  const { MyIDLogin } = context.window;
  const form = document.querySelector('#myid-entry-form');
  const username = document.querySelector('#myid-entry-username');
  const password = document.querySelector('#myid-entry-password');
  const feedback = document.querySelector('#myid-entry-status');
  const submit = () => form.onsubmit({ preventDefault() {} });

  await MyIDLogin.open();
  assert(dialog.hasAttribute('open'));
  assert.equal(form.querySelector('select'), null);
  assert.equal(document.querySelector('#myid-recovery-form'), null);
  assert.equal(username.type, 'email');

  username.value = 'apelido';
  password.value = 'fixture';
  await submit();
  assert.equal(posts.length, 0);

  username.value = 'teste@example.test';
  reply = { ok: false, status: 403, json: async () => ({ error: 'Origem inválida.' }) };
  await submit();
  assert.equal(password.value, '');
  assert.equal(feedback.textContent, 'Origem inválida.');

  password.value = 'fixture';
  reply = { ok: false, status: 502, json: async () => { throw new SyntaxError('Unexpected end'); } };
  await submit();
  assert.match(feedback.textContent, /HTTP 502/);
  assert(!document.querySelector('#myid-entry-submit').disabled);

  document.querySelector('#myid-forgot').onclick();
  assert.match(feedback.textContent, /administração do ID/);
  password.value = 'fixture';
  reply = { ok: true, json: async () => ({ user: { role: 'admin' } }) };
  restarted = true;
  const beforeRestart = posts.length;
  await submit();
  assert.equal(posts.length, beforeRestart + 2);
  assert.deepEqual(navigation, ['/#/my-id', 'reload']);
  assert.equal(session.get('myid-login-mode'), 'admin');

  dialog.close();
  user = { role: 'teacher' };
  await MyIDLogin.open();
  assert(!dialog.hasAttribute('open'));
  assert.equal(location.hash, '#/my-id');
  assert.equal(session.get('myid-login-mode'), 'teacher');
  assert(paths.every(path => path === '/api/myid/academy/auth'));
})().catch(error => { console.error(error); process.exitCode = 1; });
