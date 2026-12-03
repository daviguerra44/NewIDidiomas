import {getMyIDAccess,newMyIDSession,expiredMyIDCookie,revokeMyIDSession,limitPublicAuth} from '../../../myid-browser-session';
import { LegacyError,boundedBody } from '../../../legacy/protocol';
import { connectionStatus,status,connect,start,step,disconnect,inspectConnection,inspectAcademic } from '../../../legacy/sync';
export const dynamic='force-dynamic';
const json=(value:unknown,code=200)=>Response.json(value,{status:code,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
export async function GET(request?:Request){
  const access=await getMyIDAccess();
  if(!access){if(request&&Array.from(new URL(request.url).searchParams).length)return json({error:'Entre no MyID para acessar sua conta.'},401);return json({...connectionStatus(),connected:false});}
  try{
    if(request){const query=new URL(request.url).searchParams;if(query.has('inspect'))return json(await inspectAcademic(access.ownerId,query.get('inspect')||'',query.get('enrollment')||undefined,query.get('lesson')||undefined));}
    if(request&&new URL(request.url).searchParams.get('probe')==='1')return json(await inspectConnection());
    return json(await status(access.ownerId));
  }catch(error){return failure(error);}
}
export async function POST(request:Request){
  if(request.headers.get('origin')!==new URL(request.url).origin)return json({error:'Origem inválida.'},403);
  if(!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'Formato inválido.'},415);
  try{
    const access=await getMyIDAccess();
    const text=new TextDecoder().decode(await boundedBody(new Response(request.body),16000));
    const payload=JSON.parse(text);if(!payload||typeof payload!=='object'||Array.isArray(payload))return json({error:'Dados inválidos.'},400);
    if(payload.action==='connect'){
      if(typeof payload.username!=='string'||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.username.trim())||payload.username.length>200||typeof payload.password!=='string'||!payload.password||payload.password.length>1000)return json({error:'Informe seu e-mail e senha.'},400);
      await limitPublicAuth(request,'login',payload.username);
      const session=await newMyIDSession();
      const result=await connect(session.ownerId,payload.username.trim(),payload.password);
      if(access)await revokeMyIDSession(access.ownerId);
      const response=json(result);response.headers.set('Set-Cookie',session.cookie);return response;
    }
    if(!access)return json({error:'Entre com seu e-mail e senha do MyID.',code:'MYID_LOGIN_REQUIRED'},401);
    if(payload.action==='start')return json(await start(access.ownerId));
    if(payload.action==='ensure')return json(await start(access.ownerId,true));
    if(payload.action==='step')return json(await step(access.ownerId));
    if(payload.action==='disconnect'){const response=json(await disconnect(access.ownerId));response.headers.set('Set-Cookie',expiredMyIDCookie());return response;}
    return json({error:'Ação inválida.'},400);
  }catch(error){return failure(error);}
}
function failure(error:unknown){
  if(error instanceof LegacyError)return json({error:error.message,code:error.code},error.status);
  if(error instanceof SyntaxError)return json({error:'Dados inválidos.'},400);
  return json({error:'A integração encontrou um erro. Seus dados existentes foram preservados.',code:'INTEGRATION_ERROR'},500);
}
