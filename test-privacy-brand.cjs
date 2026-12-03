const fs=require('fs'),assert=require('assert/strict');
const read=p=>fs.readFileSync(p,'utf8');
const html=read('site/index.html'),dark=read('public/dark.css'),app=read('public/integrated.js');
assert(html.includes('assets/logo-escuro.png'));
assert(html.includes('href="#/privacidade"'));
assert(dark.includes('html[data-theme=dark] .logo-light{display:none}'));
assert(dark.includes('html[data-theme=dark] .logo-dark{display:block}'));
assert(app.includes("base==='privacidade'||base==='cookies'"));
assert(app.includes('data-privacy-reset'));
assert(app.includes("localStorage.removeItem('myid-theme')"));
for(const tracker of ['googletagmanager.com','google-analytics.com','connect.facebook.net','static.hotjar.com','clarity.ms/tag']){
  assert(!html.includes(tracker),`Unexpected tracker in landing page: ${tracker}`);
}
console.log('Privacy inventory route, local preference reset and dark-mode brand swap passed.');
