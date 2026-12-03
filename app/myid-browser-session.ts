import {headers} from 'next/headers';
import {env} from 'cloudflare:workers';
import {LegacyError} from './legacy/protocol';

const COOKIE='__Host-myid_session';
const hex=(bytes:Uint8Array)=>Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
async function owner(token:string){return 'browser:'+hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))));}
export async function getMyIDAccess(){
 const cookie=(await headers()).get('cookie')||'';
 const values=cookie.split(';').map(c=>c.trim()).filter(c=>c.startsWith(COOKIE+'=')).map(c=>c.slice(COOKIE.length+1));
 if(values.length!==1||!/^[a-f0-9]{64}$/.test(values[0]))return null;
 return {ownerId:await owner(values[0]),canAdmin:false,canConnect:true};
}
export async function newMyIDSession(){
 const token=hex(crypto.getRandomValues(new Uint8Array(32)));
 return {ownerId:await owner(token),cookie:COOKIE+'='+token+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=7200'};
}
export const expiredMyIDCookie=()=>COOKIE+'=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0';
export async function revokeMyIDSession(ownerId:string){
 await env.DB?.prepare("UPDATE myid_legacy_session SET sealed='',expires_at=0,locked_until=0,updated_at=? WHERE owner_id=?").bind(new Date().toISOString(),ownerId).run();
}
// Limits apply before upstream authentication, including clients without cookies.
// Persist only HMAC buckets, never plaintext usernames or addresses.
export async function limitPublicAuth(request:Request,kind:'login'|'recovery',username:string){
 if(!env.DB||!env.MYID_SESSION_KEY)throw new LegacyError('STORAGE_UNAVAILABLE','O login está temporariamente indisponível.',503);
 const key=await crypto.subtle.importKey('raw',Uint8Array.from(atob(env.MYID_SESSION_KEY),c=>c.charCodeAt(0)),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const span=kind==='login'?600000:3600000,window=Math.floor(Date.now()/span),expiry=(window+1)*span;
 const ip=request.headers.get('cf-connecting-ip')||'unknown';
 const buckets:[string,number][]=[[kind+'|ip|'+ip,kind==='login'?20:5],[kind+'|user|'+username.trim().toLowerCase(),kind==='login'?10:3]];
 await env.DB.prepare('CREATE TABLE IF NOT EXISTS myid_auth_limits (bucket TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires_at INTEGER NOT NULL)').run();
 await env.DB.prepare('DELETE FROM myid_auth_limits WHERE expires_at<?').bind(Date.now()).run();
 for(const [value,max] of buckets){
  const bucket=hex(new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(window+'|'+value))));
  const row=await env.DB.prepare('INSERT INTO myid_auth_limits(bucket,attempts,expires_at) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1 WHERE attempts<? RETURNING attempts').bind(bucket,expiry,max).first<{attempts:number}>();
  if(!row)throw new LegacyError('LOGIN_WAIT','Muitas tentativas. Aguarde alguns minutos antes de tentar novamente.',429);
 }
}
