const test = require('node:test');
const assert = require('node:assert/strict');
const { requestForMyID } = require('../../worker/request.ts');

const preview = 'https://sample-8787.app.github.dev';
const forwardedOrigin = 'https://localhost:8787';
const localAuth = 'http://localhost:8787/api/myid/academy/auth';

function loginRequest(site, origin=forwardedOrigin, protocol='https') {
  return new Request(localAuth, {
    method: 'POST',
    headers: { Origin: origin, 'Sec-Fetch-Site': site, 'X-Forwarded-Proto': protocol },
    body: '{}',
  });
}

test('preserva o HTTPS do navegador quando o túnel reescreve Origin para localhost', async () => {
  const request = requestForMyID(loginRequest('same-origin'), undefined, preview);
  assert.equal(new URL(request.url).origin, forwardedOrigin);
  assert.equal(request.headers.get('origin'), forwardedOrigin);
  assert.equal(request.method, 'POST');
  assert.equal(await request.text(), '{}');
});

test('mantém a rejeição quando o navegador ou o túnel não confirma a origem', () => {
  for (const request of [
    loginRequest('cross-site'),
    loginRequest('same-site'),
    loginRequest('same-origin', 'https://localhost:9999'),
    loginRequest('same-origin', forwardedOrigin, 'http'),
    loginRequest('same-origin', 'https://unrelated.example.test'),
  ]) {
    assert.equal(requestForMyID(request, undefined, preview), request);
  }
  const request = loginRequest('same-origin');
  assert.equal(requestForMyID(request), request);
});
