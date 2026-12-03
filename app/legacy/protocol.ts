import { parseHTML } from 'linkedom';

export class LegacyError extends Error {
  constructor(public code: string, message: string, public status = 502) { super(message); }
}
// Published by the institution's own homepage (Divi et_link_options_data).
export const LOGIN_ENTRY_PATH='/login/auth';
export type Enrollment = { id: string; registration: string; title: string; level: string; teacher: string; status: string; language?:string;schedule?:{raw:string;time:string;daysCode?:string};links: Record<string, string> };
export type Lesson = { id: string; title: string; unit: string; sequence: number; lessonNumber?:number;sourceLabel?:string;sourceUnit?:string;path: string };
export type Report = { number: number; available: boolean; scores: { label: string; value: number }[]; officialGrade: number | null; comment: string; printPath?: string };
export const clean = (s: string | null | undefined) => (s || '').replace(/\s+/g, ' ').trim();
const fold = (s: string) => clean(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/:$/, '');
const doc = (html: string) => parseHTML(html).document;
const selectors = '[class~="card"], [class~="card-panel"], [class~="panel"], article, tr';

export function safePath(raw: string, origin: string): string | null {
  try {
    const url = new URL(raw, origin);
    // Absolute legacy links become scoped paths; transport policy is server-only.
    const canonical=new URL(origin);
    if(url.host===canonical.host&&['http:','https:'].includes(url.protocol)&&!url.username&&!url.password){url.protocol=canonical.protocol;}
    if (url.origin !== origin || url.username || url.password || /%2f|%5c|%2e|\\/i.test(url.pathname)) return null;
    const p = url.pathname;
    const allowed = /^(?:\/perfil(?:\/(?:home|(?:show|edit)\/[a-f\d]+|curso\/\d+|aula\/\d+|reportCardMatricula\/\d+|evaluationMatricula\/\d+))?\/?|\/reportCard\/print\/\d+|\/matricula\/(?:boletoPrint|contratoPrint|revisarContrato)\/\d+|\/storage\/uploads\/Anexo\/[\w-]+\/[^/]+)$/i.test(p);
    const attachment=/^\/storage\/uploads\/.+\/[^/]+$/i.test(p)||/\.pdf$/i.test(p);
    if (!allowed&&!attachment) return null;
    const keys = [...url.searchParams.keys()];
    if (p.includes('/aula/')) {
      if (keys.some(k => k !== 'aula') || !/^[a-f\d-]{8,100}$/i.test(url.searchParams.get('aula') || '') || url.searchParams.getAll('aula').length !== 1) return null;
    } else if (p.startsWith('/reportCard/print/')) {
      if (keys.some(k => k !== 'u') || url.searchParams.getAll('u').length>1 || (url.searchParams.has('u') && (!url.searchParams.get('u') || url.searchParams.get('u')!.length>100 || /[\r\n]/.test(url.searchParams.get('u')!)))) return null;
    } else if(attachment){if(url.search.length>2000||keys.length>16)return null;}
    else if (keys.length) return null;
    return p + url.search;
  } catch { return null; }
}

function localLinks(root: Pick<ParentNode,'querySelectorAll'>, origin: string) {
  return Array.from(root.querySelectorAll('a[href]')).map(a => ({ path: safePath(a.getAttribute('href')!, origin), title: clean(a.textContent), node: a })).filter(x => x.path) as { path: string; title: string; node: Element }[];
}
export function isLogin(html: string) { return !!doc(html).querySelector('form[action*="login/authenticate"], input[type="password"]'); }

function authenticationForm(html: string, origin: string) {
  const root = doc(html), form = Array.from(root.querySelectorAll('form')).find(f => {
    try { const u = new URL(f.getAttribute('action') || '', origin); return ['http:','https:'].includes(u.protocol)&&u.host===new URL(origin).host&&!u.username&&!u.password&&u.pathname === '/login/authenticate'&&!u.search; } catch { return false; }
  });
  if (!form || (form.getAttribute('method') || 'get').toLowerCase() !== 'post' || !form.querySelector('input[name="username"]') || !form.querySelector('input[name="password"][type="password"]')) throw new LegacyError('LOGIN_FORMAT', 'O formulário de login mudou. Precisamos conferir o formato recebido.');
  const encoding=(form.getAttribute('enctype')||'application/x-www-form-urlencoded').toLowerCase();
  if(encoding!=='application/x-www-form-urlencoded')throw new LegacyError('LOGIN_ENCODING','O formato de envio do login mudou e precisa ser confirmado.');
  return form;
}
// Inspection metadata deliberately excludes all values, including hidden tokens.
export function inspectLoginForm(html:string,origin:string){
  const form=authenticationForm(html,origin),root=doc(html);
  return {action:'/login/authenticate',method:'POST',encoding:form.getAttribute('enctype')||'application/x-www-form-urlencoded',encodingExplicit:form.hasAttribute('enctype'),credentialFields:['username','password'],hiddenFieldNames:Array.from(form.querySelectorAll('input[type="hidden"][name]')).map(el=>el.getAttribute('name')!),checkboxNames:Array.from(form.querySelectorAll('input[type="checkbox"][name]')).map(el=>el.getAttribute('name')!),csrfMetadataNames:Array.from(root.querySelectorAll('meta[name]')).map(el=>el.getAttribute('name')!).filter(name=>/csrf/i.test(name))};
}
export function loginForm(html: string, origin: string) {
  const form=authenticationForm(html,origin);
  const body = new URLSearchParams();
  for (const input of form.querySelectorAll('input[type="hidden"][name]')) body.append(input.getAttribute('name')!, input.getAttribute('value') || '');
  return body;
}

function field(root: Element, label: string) {
  for(const row of root.querySelectorAll('.mdl-list__item')){
    if(fold(row.querySelector('.mdl-list__item-primary-content')?.textContent||'')===fold(label))return clean(row.querySelector('.mdl-list__item-secondary-action')?.textContent);
  }
  const match = Array.from(root.querySelectorAll('td,dt,label,span,div')).find(el => fold(el.textContent || '') === fold(label));
  return clean(match?.nextElementSibling?.textContent);
}
function containerFor(node: Element) {
  const mdl=node.closest('.mdl-card');if(mdl)return mdl;
  let current: Element | null = node.parentElement;
  while (current) {
    const registrations = clean(current.textContent).match(/\d{4}\.\d\.\d{4,}/g) || [];
    if (registrations.length === 1 && current.matches(selectors)) return current;
    current = current.parentElement;
  }
  return node.closest(selectors) || node.parentElement!;
}
// Both title nodes and list rows are confirmed in authenticated MDL responses.
function mdlTitle(root:Element){return clean(Array.from(root.children).find(el=>el.classList.contains('mdl-card__title')&&!el.classList.contains('caixa-texto'))?.querySelector('.mdl-card__title-text')?.textContent);}
export function parseSchedule(title:string){
 const match=title.match(/(?:([A-Za-zÀ-ÿ]{1,3}(?:\s*\/\s*[A-Za-zÀ-ÿ]{1,3})+)\s*)?\(((?:[01]?\d|2[0-3]):[0-5]\d)\)/);
 if(!match)return undefined;
 return {raw:match[0].trim(),time:match[2].padStart(5,'0'),...(match[1]?{daysCode:match[1].trim()}: {})};
}
export function parseProfile(html: string, origin: string) {
  if (isLogin(html)) throw new LegacyError('SESSION_EXPIRED', 'Sua sessão no MyID expirou. Conecte novamente.', 401);
  const root = doc(html), links = localLinks(root, origin), enrollments = new Map<string, Enrollment>();
  for (const link of links) {
    const match = link.path.match(/^\/(?:perfil\/(curso|reportCardMatricula|evaluationMatricula)|matricula\/(boletoPrint|contratoPrint|revisarContrato))\/(\d+)$/);
    if (!match) continue;
    const kind = match[1] || match[2], id = match[3], container = containerFor(link.node);
    const title=mdlTitle(container)||clean(container.querySelector('.card-title,h2,h3,h4')?.textContent);
    const item = enrollments.get(id) || { id, registration:field(container,'Matrícula')||clean(container.textContent).match(/\d{4}\.\d\.\d{4,}/)?.[0] || '', title, level: field(container, 'Nível'), teacher: field(container, 'Professor'), status: field(container, 'Situação da Matrícula'),language:clean(container.querySelector('.caixa-texto .mdl-card__title-text')?.textContent),schedule:parseSchedule(title),links: {} };
    item.links[kind] = link.path; enrollments.set(id, item);
  }
  if (!enrollments.size) throw new LegacyError('PROFILE_FORMAT', 'Não foi possível identificar as matrículas nessa resposta. Nenhum dado foi substituído.');
  const profilePath = links.find(l => /^\/perfil\/show\//.test(l.path))?.path;
  const heading = Array.from(root.querySelectorAll('h1,h2,h3,.profile-name')).map(h => clean(h.textContent)).find(t => t && !/^(?:ver perfil|perfil|inglês|espanhol|meu perfil)$/i.test(t));
  return { name: heading || '', profilePath, photoPath:parseProfilePhoto(html,origin),enrollments: [...enrollments.values()] };
}
export function parseProfilePhoto(html:string,origin:string){
 const root=doc(html),box=root.querySelector('.caixa-foto-perfil'),candidates:string[]=[];
 const cssURLs=(text:string)=>Array.from(text.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*?))\s*\)/gi),match=>match[1]??match[2]??match[3]);
 if(box){candidates.push(...Array.from(box.querySelectorAll('img[src]')).map(n=>n.getAttribute('src')||''));candidates.push(...cssURLs(box.getAttribute('style')||''));}
 for(const style of root.querySelectorAll('style'))for(const rule of (style.textContent||'').matchAll(/\.caixa-foto-perfil\s*\{([^}]+)\}/gi))candidates.push(...cssURLs(rule[1]));
 return candidates.map(raw=>safePath(raw,origin)).find(path=>path?.startsWith('/storage/uploads/'))||undefined;
}
export function profilePhotoForm(html:string,origin:string,profilePath:string){
 const root=doc(html),form=Array.from(root.querySelectorAll('form')).find(f=>{try{return new URL(f.getAttribute('action')||'',origin).pathname==='/perfil/update'&&new URL(f.getAttribute('action')||'',origin).origin===origin;}catch{return false;}});
 if(!form||form.getAttribute('method')?.toLowerCase()!=='post'||form.getAttribute('enctype')?.toLowerCase()!=='multipart/form-data'||!form.querySelector('input[type="file"][name="imagemUpload"]'))throw new LegacyError('PHOTO_FORM_CHANGED','O formulário original de foto mudou.',502);
 const fields=Array.from(form.querySelectorAll('input[type="hidden"][name]')).map(n=>({name:n.getAttribute('name')!,value:n.getAttribute('value')||''}));
 if(fields.find(f=>f.name==='id')?.value!==profilePath.split('/').at(-1))throw new LegacyError('PROFILE_FORBIDDEN','O formulário não pertence ao perfil conectado.',403);
 return fields;
}
export function hasPhotoForm(html:string){return !!doc(html).querySelector('input[type="file"][name="imagemUpload"]');}
export function recoveryForm(html:string,origin:string){
 const form=Array.from(doc(html).querySelectorAll('form')).find(f=>{try{const url=new URL(f.getAttribute('action')||'',origin);return url.origin===origin&&url.pathname==='/redefinirSenha/create';}catch{return false;}});
 if(!form||form.getAttribute('method')?.toLowerCase()!=='post'||!form.querySelector('input[name="username"]'))throw new LegacyError('RECOVERY_FORM_CHANGED','O formulário de recuperação mudou.',502);
 const fields=new URLSearchParams();for(const input of form.querySelectorAll('input[type="hidden"][name]'))fields.append(input.getAttribute('name')!,input.getAttribute('value')||'');return fields;
}
export function recoveryMessage(html:string){return clean(doc(html).querySelector('#alert')?.textContent).replace(/^[×\s]*Atenção:\s*/i,'');}

export function findProfilePath(html: string, origin: string) { return localLinks(doc(html), origin).find(l => /^\/perfil\/show\//.test(l.path))?.path; }
export function findProfileEditPath(html:string,origin:string,profilePath:string){return localLinks(doc(html),origin).find(l=>l.path===profilePath.replace('/show/','/edit/'))?.path;}
export function parseProfileFields(html:string){
 const root=doc(html);if(root.querySelector('form[action*="login/authenticate"]'))throw new LegacyError('SESSION_EXPIRED','Sua sessão no MyID expirou. Conecte novamente.',401);
 const fields=[];
 for(const node of root.querySelectorAll('input[name],textarea[name],select[name]')){
  const name=node.getAttribute('name')||'',type=(node.getAttribute('type')||'text').toLowerCase();
  if(['hidden','password','submit','button','file'].includes(type)||/password|senha|token|csrf|session|secret|api.?key/i.test(name))continue;
  const id=node.getAttribute('id');const label=id?Array.from(root.querySelectorAll('label[for]')).find(l=>l.getAttribute('for')===id):undefined;
  const value=node.tagName.toLowerCase()==='textarea'?clean(node.textContent):node.tagName.toLowerCase()==='select'?clean(node.querySelector('option[selected]')?.textContent):node.getAttribute('value')||'';
  fields.push({name,label:clean(label?.textContent)||name,value:value.slice(0,2000)});
 }
 if(!fields.length)throw new LegacyError('PROFILE_FIELDS_NOT_FOUND','Nenhum campo cadastral de leitura foi identificado.');
 return fields.slice(0,100);
}
export function parseLessons(html: string, origin: string, enrollmentId: string): Lesson[] {
  if (isLogin(html)) throw new LegacyError('SESSION_EXPIRED', 'Sua sessão no MyID expirou. Conecte novamente.', 401);
  const links = localLinks(doc(html), origin).filter(l => l.path.startsWith('/perfil/aula/' + enrollmentId + '?'));
  const seen = new Set<string>();
  return links.filter(l => { if (seen.has(l.path)) return false; seen.add(l.path); return true; }).map((l, i) => {
    const id = new URL(l.path, origin).searchParams.get('aula')!;
    const row = l.node.closest('.mdl-card,tr,article,.collection-item,.card,.panel');
    const title = row&&mdlTitle(row)|| (l.title && !/^(?:ver|visualizar|abrir|acessar)(?: aula)?$/i.test(l.title) ? l.title : clean(row?.textContent).replace(/\b(?:Visualizar|Abrir|Acessar)\b/gi, '').trim());
    if (!title) throw new LegacyError('LESSON_FORMAT', 'Uma aula foi encontrada sem título. Confira o formato da página antes de importar.');
    const sourceLabel=clean(row?.querySelector('.caixa-texto .mdl-card__title-text')?.textContent),sourceUnit=sourceLabel.match(/(?:unit|unidade)\s*[\dA-Z]+/i)?.[0]||'',lessonNumber=sourceLabel.match(/aula\s*(\d+)/i)?.[1];
    return { id, title: title.slice(0, 200), unit: title.match(/(?:unit|unidade)\s*[\dA-Z]+/i)?.[0] || sourceUnit, sequence: i + 1, ...(sourceLabel?{sourceLabel,sourceUnit}:{}),...(lessonNumber!==undefined?{lessonNumber:Number(lessonNumber)}:{}),path: l.path };
  });
}
export function parseFiles(html: string, origin: string) {
  if (isLogin(html)) throw new LegacyError('SESSION_EXPIRED', 'Sua sessão no MyID expirou. Conecte novamente.', 401);
  const root = doc(html), result = new Map<string, { path: string; name: string }>();
  for (const node of root.querySelectorAll('a[href],iframe[src],object[data],embed[src]')) {
    let raw=node.getAttribute('href')||node.getAttribute('src')||node.getAttribute('data')||'';
    // Confirmed in live lesson HTML: pdfFrame embeds Google Viewer with the
    // original authorized PDF in its `url` parameter. Never fetch the viewer.
    try{const viewer=new URL(raw,origin);if(viewer.protocol==='https:'&&viewer.hostname==='docs.google.com'&&viewer.pathname==='/viewer'&&viewer.searchParams.getAll('url').length===1)raw=viewer.searchParams.get('url')!;}catch{continue;}
    const path=safePath(raw,origin);
    if(!path)continue;
    const pathname=new URL(path,origin).pathname;if(!pathname.startsWith('/storage/uploads/')&&!/\.pdf$/i.test(pathname))continue;
    const name = clean(node.textContent) || decodeURIComponent(path.split('/').at(-1)!);
    result.set(path, { path, name: name.slice(0, 200) });
  }
  return [...result.values()];
}
export function lessonFileTitle(lesson:Lesson,file:{name:string}){
 const name=clean(file.name).replace(/\.pdf$/i,'');
 return !name||/^[a-f\d-]{20,}$/i.test(name)||fold(name)===fold(lesson.title)?lesson.title:lesson.title+' · '+name;
}

const labels = ['Avaliação Diária', 'Presença', 'Teste Oral', 'Teste Escrito', 'Habilidades de Comunicação', 'Dever de Casa'];
export function parseReports(html: string, origin?: string): Report[] {
  if (isLogin(html)) throw new LegacyError('SESSION_EXPIRED', 'Sua sessão no MyID expirou. Conecte novamente.', 401);
  const root = doc(html), headings = Array.from(root.querySelectorAll('h1,h2,h3,h4,h5,.card-title,.panel-heading')).filter(h => /report\s*card\s*\d/i.test(clean(h.textContent)));
  const result: Report[] = [];
  for (const heading of headings) {
    const number = Number(clean(heading.textContent).match(/report\s*card\s*(\d)/i)![1]);
    let block: Element | null = heading.closest(selectors) || heading.parentElement;
    while (block && !/Grade|Avaliação Diária|indisponível|não disponível|não foi|ainda não/i.test(clean(block.textContent))) block = block.parentElement;
    if (!block || Array.from(block.querySelectorAll('h1,h2,h3,h4,h5,.card-title')).filter(h => /report\s*card\s*\d/i.test(clean(h.textContent))).length > 1) throw new LegacyError('REPORT_FORMAT', 'O formato do boletim precisa de conferência. As notas anteriores foram mantidas.');
    const scores: Report['scores'] = []; let officialGrade: number | null = null;
    for (const label of [...labels, 'Grade']) {
      const value = field(block, label), n = /^\d+(?:[.,]\d+)?$/.test(value) ? Number(value.replace(',', '.')) : NaN;
      if (Number.isFinite(n) && n >= 0 && n <= 10) { if (label === 'Grade') officialGrade = n; else scores.push({ label, value: n }); }
    }
    const text = clean(block.textContent), comment = text.match(/Coment[áa]rios?\s*:\s*(.*?)(?:IMPRIMIR|$)/i)?.[1] || '';
    if (!scores.length && officialGrade === null && !/indisponível|não disponível|ainda não|não foi/i.test(text)) throw new LegacyError('REPORT_FORMAT', 'Não foi possível associar as notas aos critérios. As notas anteriores foram mantidas.');
    const printPath=origin?localLinks(block,origin).find(l=>/^\/reportCard\/print\/\d+/.test(l.path))?.path:undefined;
    result.push({ number, available: scores.length > 0 || officialGrade !== null, scores, officialGrade, comment: comment.trim(),...(printPath?{printPath}:{}) });
  }
  if (!result.length) throw new LegacyError('REPORT_FORMAT', 'Não foi possível identificar os blocos de Report Card. As notas anteriores foram mantidas.');
  return result;
}
export function parseReadOnlyDocument(html: string, origin: string) {
  if (isLogin(html)) throw new LegacyError('SESSION_EXPIRED', 'Sua sessão no MyID expirou. Conecte novamente.', 401);
  const root = doc(html);
  root.querySelectorAll('script,style,nav,header,footer,form,button,input,textarea,select').forEach(el => el.remove());
  const main = root.querySelector('main, .container, .content, body') || root;
  const blocks = Array.from(main.querySelectorAll('h1,h2,h3,h4,p,tr,li')).map(el => ({ type: /^h\d$/.test(el.tagName.toLowerCase()) ? 'heading' : 'text', text: clean(el.textContent) })).filter(b => b.text).slice(0, 300);
  const files=parseFiles(html,origin);
  if (!blocks.length&&!files.length) throw new LegacyError('DOCUMENT_FORMAT', 'Não foi possível interpretar esse documento.');
  return { blocks, files };
}

export type CookieJar = Record<string, string>;
export async function fixedMultipart(form:FormData){
  const response=new Response(form),contentType=response.headers.get('content-type');
  if(!contentType?.startsWith('multipart/form-data;'))throw new LegacyError('MULTIPART_FORMAT','Não foi possível preparar o envio da foto.');
  const bytes=await boundedBody(response,6*1024*1024);
  // Fixed-size bytes let Workers generate Content-Length instead of a chunked
  // request. Preserve the generated boundary and a browser-compatible CRLF.
  if(bytes.at(-2)===13&&bytes.at(-1)===10)return {body:new Uint8Array(bytes),contentType};
  const body=new Uint8Array(bytes.length+2);body.set(bytes);body.set([13,10],bytes.length);return {body,contentType};
}
export class LegacyClient {
  lastPath='';
  trace:{method:string;path:string;status:number;location?:string}[]=[];
  private endpoint:string;
  constructor(public origin: string, public jar: CookieJar = {}, private transport: typeof fetch = fetch,transportOrigin?:string,allowInsecureHttp=false) {
    const url = new URL(origin);
    if (!['http:','https:'].includes(url.protocol) || url.origin !== origin || url.username||url.password) throw new LegacyError('ORIGIN_CONFIGURATION', 'MYID_ORIGIN deve ser uma origem HTTP ou HTTPS sem credenciais, caminho ou parâmetros.', 503);
    if(url.protocol==='http:'&&!transportOrigin&&!allowInsecureHttp)throw new LegacyError('SECURE_ORIGIN_REQUIRED','Configure um transporte HTTPS protegido para acessar o MyID legado.',503);
    const endpoint=new URL(transportOrigin||origin);
    const permittedHttp=allowInsecureHttp&&endpoint.protocol==='http:'&&endpoint.origin===origin&&!transportOrigin;
    if((endpoint.protocol!=='https:'&&!permittedHttp)||endpoint.origin!==(transportOrigin||origin)||endpoint.username||endpoint.password)throw new LegacyError('TRANSPORT_CONFIGURATION','O transporte deve usar HTTPS ou o HTTP direto explicitamente autorizado no servidor.',503);
    this.endpoint=endpoint.origin;
  }
  private cookies(response: Response) {
    const headers = response.headers as Headers & { getSetCookie?: () => string[] };
    const values = headers.getSetCookie?.() || (headers.get('set-cookie') || '').split(/,(?=\s*[^;,=\s]+=)/);
    for (const value of values) {
      const match = value.match(/^\s*([!#$%&'*+.^_`|~\w-]+)=([^;\r\n]*)/); if (!match || match[2].length > 4096) continue;
      const domain=value.match(/;\s*domain=([^;]+)/i)?.[1]?.trim().replace(/^\./,'').toLowerCase();
      if(domain&&![new URL(this.origin).hostname,new URL(this.endpoint).hostname].includes(domain))continue;
      if (/max-age=0(?:;|$)/i.test(value)) delete this.jar[match[1]]; else this.jar[match[1]] = match[2];
    }
    if (Object.keys(this.jar).length > 20) throw new LegacyError('COOKIE_LIMIT', 'O portal retornou uma sessão incompatível.');
  }
  async request(path: string, options: { method?: 'GET' | 'POST'|'HEAD'|'OPTIONS'; body?: URLSearchParams|FormData; login?: boolean; logout?: boolean;photoUpdate?:boolean;observe?:boolean;recovery?:boolean;referer?:string;fresh?:boolean } = {}) {
    let target = path, method = options.method || 'GET', body = options.body;
    for (let i = 0; i < 5; i++) {
      const safe = safePath(target, this.origin), loginPath = options.login && /^(?:\/|\/login\/[\w-]+)$/.test(target);
      const recoveryPath=options.recovery&&/^\/(?:redefinirSenha(?:\/create)?|login\/auth)(?:\?[^#]*)?$/.test(target);
      if (!safe && !loginPath && !recoveryPath && !(options.photoUpdate&&target==='/perfil/update'&&['POST','HEAD','OPTIONS'].includes(method)) && !(options.logout&&target==='/logout/index'&&method==='GET')) throw new LegacyError('PATH_BLOCKED', 'O portal indicou um endereço fora do escopo da integração.');
      const headers: Record<string, string> = { Accept: 'text/html,application/pdf;q=0.9' };
      if(options.fresh){headers['Cache-Control']='no-cache';headers.Pragma='no-cache';}
      const cookie = Object.entries(this.jar).map(([k,v]) => k + '=' + v).join('; '); if (cookie) headers.Cookie = cookie;
      let outgoing:URLSearchParams|FormData|Uint8Array<ArrayBuffer>|undefined=body;
      if (body) { if(body instanceof URLSearchParams)headers['Content-Type'] = 'application/x-www-form-urlencoded'; headers.Origin = this.origin; headers.Referer = this.origin + (options.referer||LOGIN_ENTRY_PATH); }
      if(body&&!(body instanceof URLSearchParams)){const encoded=await fixedMultipart(body);outgoing=encoded.body;headers['Content-Type']=encoded.contentType;}
      const tracePath=(raw:string)=>new URL(raw,this.origin).pathname.replace(/;jsessionid=[^/;?]*/gi,';jsessionid=[redacted]');
      const hop:{method:string;path:string;status:number;location?:string}={method,path:tracePath(target),status:0};this.trace.push(hop);
      let response: Response;
      try { response = await this.transport(this.endpoint + target, { method, body: outgoing instanceof URLSearchParams?outgoing.toString():outgoing, headers, redirect: 'manual', ...(options.fresh?{cache:'no-store' as const}:{}), signal: AbortSignal.timeout(15000) }); }
      catch { throw new LegacyError('UPSTREAM_UNAVAILABLE', 'Não foi possível conectar ao MyID original. Tente novamente mais tarde.'); }
      this.cookies(response);
      hop.status=response.status;if(response.headers.get('location'))hop.location=tracePath(response.headers.get('location')!);
      if(options.observe&&options.photoUpdate&&['HEAD','OPTIONS'].includes(method))return response;
      if ([301,302,303,307,308].includes(response.status)) {
        await response.body?.cancel();
        if(options.photoUpdate&&method==='POST'&&[307,308].includes(response.status))throw new LegacyError('PHOTO_REDIRECT_UNCONFIRMED','O portal pediu um redirecionamento que repetiria o envio da foto.');
        const location = response.headers.get('location'); if (!location) throw new LegacyError('REDIRECT_INVALID', 'O portal retornou um redirecionamento inválido.');
        const next = new URL(location, this.origin + target);
        if(next.username||next.password)throw new LegacyError('REDIRECT_BLOCKED','O portal retornou um redirecionamento com credenciais embutidas.');
        if(next.origin===this.endpoint||next.host===new URL(this.origin).host&&['http:','https:'].includes(next.protocol)){const canonical=new URL(this.origin);next.protocol=canonical.protocol;next.host=canonical.host;}
        if (next.origin !== this.origin) throw new LegacyError('REDIRECT_BLOCKED', 'O portal redirecionou para um endereço fora da integração.');
        target = next.pathname + next.search;
        if(options.logout){if(next.pathname==='/'||next.pathname.startsWith('/login/'))return response;throw new LegacyError('LOGOUT_UNCONFIRMED','O portal não confirmou o encerramento da sessão.');}
        if(options.login&&method==='POST'&&next.pathname.startsWith('/login/')&&next.searchParams.get('login_error')==='1')throw new LegacyError('LOGIN_FAILED','Usuário ou senha não reconhecidos pelo MyID.',401);
        if (!options.login&&!options.recovery && /^\/login(?:\/|$)/.test(target)) throw new LegacyError('SESSION_EXPIRED', 'Sua sessão no MyID expirou. Conecte novamente.', 401);
        if (response.status === 303 || [301,302].includes(response.status) && method === 'POST') { method = 'GET'; body = undefined; }
        continue;
      }
      if (response.status === 401) throw new LegacyError('SESSION_EXPIRED', 'Sua sessão no MyID expirou. Conecte novamente.', 401);
      if (response.status === 429) throw new LegacyError('RATE_LIMIT', 'O MyID pediu uma pausa nas consultas. Tente novamente em alguns minutos.', 429);
      if (response.status >= 500) throw new LegacyError('UPSTREAM_UNAVAILABLE', 'O MyID está temporariamente indisponível. A importação pode ser retomada mais tarde.');
      if (!response.ok) throw new LegacyError('UPSTREAM_RESPONSE', 'O MyID não disponibilizou esse recurso (' + response.status + ').');
      this.lastPath=target;return response;
    }
    throw new LegacyError('REDIRECT_LIMIT', 'O portal não concluiu o redirecionamento.');
  }
  async html(path: string, options: Parameters<LegacyClient['request']>[1] = {}) {
    return decodeHtml(await this.request(path, options));
  }
  async login(username: string, password: string) {
    const form = loginForm(await this.html(LOGIN_ENTRY_PATH, { login: true }), this.origin);
    form.set('username', username); form.set('password', password);
    const landing = await this.html('/login/authenticate', { method: 'POST', body: form, login: true });
    if (isLogin(landing) || !this.jar.JSESSIONID) throw new LegacyError('LOGIN_FAILED', 'Usuário ou senha não reconhecidos pelo MyID.', 401);
    let page=landing,path=/^\/perfil\/show\/[a-f\d]+$/i.test(this.lastPath)?this.lastPath:findProfilePath(page,this.origin);
    if(path)page=await this.html(path);
    let profile;
    try{profile=parseProfile(page,this.origin);}catch(error){
      if(!(error instanceof LegacyError)||error.code!=='PROFILE_FORMAT')throw error;
      page=await this.html('/perfil/home');path=findProfilePath(page,this.origin);
      profile=parseProfile(path?await this.html(path):page,this.origin);
    }
    const profilePath=path||profile.profilePath;
    if(!profilePath)throw new LegacyError('PROFILE_LINK_REQUIRED','O portal não forneceu um identificador de perfil verificável. Nenhum perfil fixo será utilizado.');
    return { ...profile, profilePath };
  }
  async logout(){const response=await this.request('/logout/index',{logout:true});await response.body?.cancel();this.jar={};return {requested:true};}
}
export async function decodeHtml(response:Response){
  const type=response.headers.get('content-type')||'';
  if(!/^text\/html\b/i.test(type))throw new LegacyError('HTML_EXPECTED','O formato recebido não corresponde à página esperada.');
  const charset=type.match(/charset\s*=\s*["']?([^;\s"']+)/i)?.[1]||'utf-8';
  const bytes=await boundedBody(response,2*1024*1024);
  try{return new TextDecoder(charset).decode(bytes);}catch{throw new LegacyError('CHARSET_UNSUPPORTED','A codificação da página precisa ser verificada.');}
}
export async function boundedBody(response: Response, max: number) {
  if (Number(response.headers.get('content-length')) > max) throw new LegacyError('SIZE_LIMIT', 'O arquivo excede o limite permitido.');
  const reader = response.body?.getReader(); if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = []; let size = 0;
  try { while (true) { const {done,value} = await reader.read(); if (done) break; size += value.byteLength; if (size > max) { await reader.cancel(); throw new LegacyError('SIZE_LIMIT', 'O arquivo excede o limite permitido.'); } chunks.push(value); } } finally { reader.releaseLock(); }
  const result = new Uint8Array(size); let offset = 0; for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.length; } return result;
}
