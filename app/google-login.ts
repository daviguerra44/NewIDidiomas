import {env} from 'cloudflare:workers';
import {headers} from 'next/headers';
import {getMyIDAccess,newMyIDSession,revokeMyIDSession} from './myid-browser-session';
import {accountContext,resumeGoogleSession} from './legacy/sync';
import {seal,unseal} from './legacy/vault';
import {boundedBody,LegacyError} from './legacy/protocol';

const STATE_COOKIE='__Host-myid_google_state';
const encode=(b:Uint8Array)=>btoa(String.fromCharCode(...b)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const decode=(s:string)=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
const random=()=>encode(crypto.getRandomValues(new Uint8Array(32)));
const digest=async(s:string)=>encode(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))));
export function googleConfigured(){
 try{const url=new URL(env.GOOGLE_REDIRECT_URI||'');return !!env.GOOGLE_CLIENT_ID?.endsWith('.apps.googleusercontent.com')&&!!env.GOOGLE_CLIENT_SECRET&&url.protocol==='https:'&&!url.username&&!url.password&&!url.search&&!url.hash&&url.pathname==='/api/myid/google/callback';}catch{return false;}
}
function configured(request:Request){
 if(!googleConfigured())throw new LegacyError('GOOGLE_SETUP_REQUIRED','O login com Google ainda aguarda ativação pelo ID Idiomas.',503);
 if(new URL(request.url).origin!==new URL(env.GOOGLE_REDIRECT_URI!).origin)throw new LegacyError('GOOGLE_ORIGIN','Endereço de retorno do Google incompatível.',400);
 if(!env.DB||!env.MYID_SESSION_KEY)throw new LegacyError('STORAGE_UNAVAILABLE','A vinculação está temporariamente indisponível.',503);
}
async function schema(){
 if(!env.DB)throw new LegacyError('STORAGE_UNAVAILABLE','A vinculação está temporariamente indisponível.',503);
 await env.DB.prepare('CREATE TABLE IF NOT EXISTS myid_google_links (account_key TEXT PRIMARY KEY, google_sub TEXT NOT NULL UNIQUE, email TEXT NOT NULL, source_owner TEXT NOT NULL)').run();
 await env.DB.prepare('CREATE TABLE IF NOT EXISTS myid_google_oauth (state_hash TEXT PRIMARY KEY, sealed TEXT NOT NULL, expires_at INTEGER NOT NULL)').run();
}
export async function googleStatus(){
 const configured=googleConfigured(),access=await getMyIDAccess(),account=access?await accountContext(access.ownerId):null;
 if(!account)return {configured,linked:false};
 await schema();const link=await env.DB!.prepare('SELECT email FROM myid_google_links WHERE account_key=?').bind(account.accountKey).first<{email:string}>();
 return {configured,linked:!!link,email:link?.email};
}
type Flow={purpose:'link'|'login';verifier:string;nonce:string;owner?:string;account?:string};
export async function beginGoogle(request:Request,purpose:'link'|'login'){
 configured(request);await schema();
 const flow:Flow={purpose,verifier:random(),nonce:random()};
 if(purpose==='link'){
  const access=await getMyIDAccess(),account=access?await accountContext(access.ownerId):null;
  if(!access||!account)throw new LegacyError('MYID_LOGIN_REQUIRED','Entre no MyID antes de vincular sua conta Google.',401);
  flow.owner=access.ownerId;flow.account=account.accountKey;
 }
 const state=random(),hash=await digest(state);
 await env.DB!.prepare('DELETE FROM myid_google_oauth WHERE expires_at<?').bind(Date.now()).run();
 await env.DB!.prepare('INSERT INTO myid_google_oauth(state_hash,sealed,expires_at) VALUES(?,?,?)').bind(hash,await seal(flow,env.MYID_SESSION_KEY!,hash),Date.now()+600000).run();
 const url=new URL('https://accounts.google.com/o/oauth2/v2/auth');
 for(const [k,v] of Object.entries({client_id:env.GOOGLE_CLIENT_ID!,redirect_uri:env.GOOGLE_REDIRECT_URI!,response_type:'code',scope:'openid email',state,nonce:flow.nonce,code_challenge:await digest(flow.verifier),code_challenge_method:'S256',prompt:'select_account'}))url.searchParams.set(k,v);
 return {url:url.toString(),cookie:STATE_COOKIE+'='+state+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=600'};
}
async function fetchJSON(url:string,init?:RequestInit){
 const response=await fetch(url,{...init,redirect:'error',signal:AbortSignal.timeout(15000)});
 const bytes=await boundedBody(response,1024*1024);
 if(!response.ok)throw new LegacyError('GOOGLE_REJECTED','O Google não confirmou a solicitação. Tente novamente.',400);
 try{return JSON.parse(new TextDecoder().decode(bytes));}catch{throw new LegacyError('GOOGLE_RESPONSE','Resposta inválida do Google.',502);}
}
export async function verifyGoogleIdentity(token:string,nonce:string){
 if(typeof token!=='string'||token.length>16000)throw new LegacyError('GOOGLE_TOKEN','Identificação do Google inválida.',401);
 const pieces=token.split('.');if(pieces.length!==3)throw new LegacyError('GOOGLE_TOKEN','Identificação do Google inválida.',401);
 let head,claims;try{head=JSON.parse(new TextDecoder().decode(decode(pieces[0])));claims=JSON.parse(new TextDecoder().decode(decode(pieces[1])));}catch{throw new LegacyError('GOOGLE_TOKEN','Identificação do Google inválida.',401);}
 const now=Math.floor(Date.now()/1000);
 if(head.alg!=='RS256'||typeof head.kid!=='string'||!['https://accounts.google.com','accounts.google.com'].includes(claims.iss)||claims.aud!==env.GOOGLE_CLIENT_ID||claims.azp&&claims.azp!==env.GOOGLE_CLIENT_ID||!Number.isFinite(claims.exp)||claims.exp<=now||!Number.isFinite(claims.iat)||claims.iat>now+60||claims.nonce!==nonce||typeof claims.sub!=='string'||!claims.sub||claims.sub.length>255||claims.email_verified!==true||typeof claims.email!=='string'||claims.email.length>320)throw new LegacyError('GOOGLE_TOKEN','Não foi possível validar a identidade Google.',401);
 const jwks=await fetchJSON('https://www.googleapis.com/oauth2/v3/certs'),jwk=jwks.keys?.find((k:JsonWebKey&{kid?:string})=>k.kid===head.kid&&k.kty==='RSA'&&(!k.alg||k.alg==='RS256'));
 if(!jwk)throw new LegacyError('GOOGLE_TOKEN','A chave de assinatura do Google não foi encontrada.',401);
 const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
 if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(pieces[2]),new TextEncoder().encode(pieces[0]+'.'+pieces[1])))throw new LegacyError('GOOGLE_TOKEN','Assinatura do Google inválida.',401);
 return {subject:claims.sub as string,email:claims.email as string};
}
export const clearGoogleState=()=>STATE_COOKIE+'=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0';
export async function finishGoogle(request:Request){
 configured(request);await schema();const url=new URL(request.url),state=url.searchParams.get('state')||'';
 const cookies=((await headers()).get('cookie')||'').split(';').map(c=>c.trim()).filter(c=>c.startsWith(STATE_COOKIE+'='));
 if(!/^[\w-]{43}$/.test(state)||cookies.length!==1||cookies[0].slice(STATE_COOKIE.length+1)!==state)throw new LegacyError('GOOGLE_STATE','A solicitação Google expirou ou não pertence a este navegador.',400);
 const hash=await digest(state),row=await env.DB!.prepare('DELETE FROM myid_google_oauth WHERE state_hash=? RETURNING sealed,expires_at').bind(hash).first<{sealed:string;expires_at:number}>();
 if(!row||row.expires_at<=Date.now())throw new LegacyError('GOOGLE_STATE','A solicitação Google expirou. Tente novamente.',400);
 const flow=await unseal<Flow>(row.sealed,env.MYID_SESSION_KEY!,hash);
 if(url.searchParams.has('error'))throw new LegacyError('GOOGLE_CANCELLED','Vinculação cancelada no Google.',400);
 const code=url.searchParams.get('code');if(!code||code.length>4000)throw new LegacyError('GOOGLE_CODE','Código de autorização ausente.',400);
 const tokens=await fetchJSON('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({code,client_id:env.GOOGLE_CLIENT_ID!,client_secret:env.GOOGLE_CLIENT_SECRET!,redirect_uri:env.GOOGLE_REDIRECT_URI!,grant_type:'authorization_code',code_verifier:flow.verifier})});
 const identity=await verifyGoogleIdentity(tokens.id_token,flow.nonce);
 if(flow.purpose==='link'){
  const access=await getMyIDAccess(),account=access?await accountContext(access.ownerId):null;
  if(!account||access?.ownerId!==flow.owner||account.accountKey!==flow.account)throw new LegacyError('MYID_ACCOUNT_CHANGED','A conta MyID mudou durante a vinculação. Tente novamente.',401);
  const existing=await env.DB!.prepare('SELECT account_key FROM myid_google_links WHERE google_sub=?').bind(identity.subject).first<{account_key:string}>();
  if(existing&&existing.account_key!==account.accountKey)throw new LegacyError('GOOGLE_ALREADY_LINKED','Esta conta Google já está vinculada a outro MyID.',409);
  await env.DB!.prepare('INSERT INTO myid_google_links(account_key,google_sub,email,source_owner) VALUES(?,?,?,?) ON CONFLICT(account_key) DO UPDATE SET google_sub=excluded.google_sub,email=excluded.email,source_owner=excluded.source_owner').bind(account.accountKey,identity.subject,identity.email,access!.ownerId).run();
  return {path:'/?google=linked#/my-id/perfil'};
 }
 const link=await env.DB!.prepare('SELECT account_key,source_owner FROM myid_google_links WHERE google_sub=?').bind(identity.subject).first<{account_key:string;source_owner:string}>();
 if(!link)throw new LegacyError('GOOGLE_NOT_LINKED','Entre com seu usuário MyID e vincule esta conta Google em Meu perfil.',401);
 const session=await newMyIDSession();await resumeGoogleSession(link.source_owner,session.ownerId,link.account_key,identity.subject);
 await env.DB!.prepare('UPDATE myid_google_links SET source_owner=? WHERE account_key=? AND google_sub=?').bind(session.ownerId,link.account_key,identity.subject).run();
 const previous=await getMyIDAccess();if(previous)await revokeMyIDSession(previous.ownerId);
 return {path:'/#/my-id',cookie:session.cookie};
}
export async function unlinkGoogle(){
 const access=await getMyIDAccess(),account=access?await accountContext(access.ownerId):null;
 if(!account)throw new LegacyError('MYID_LOGIN_REQUIRED','Entre na sua conta MyID.',401);
 await schema();await env.DB!.prepare('DELETE FROM myid_google_links WHERE account_key=?').bind(account.accountKey).run();
 return {linked:false};
}
