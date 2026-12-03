import {limitPublicAuth} from '../../../myid-browser-session';
import {recoverPassword} from '../../../legacy/sync';
import {LegacyError,boundedBody} from '../../../legacy/protocol';
export const dynamic='force-dynamic';
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin)return json({error:'Origem inválida.'},403);
 try{const raw=new TextDecoder().decode(await boundedBody(new Response(request.body),5000));const body=JSON.parse(raw);if(typeof body?.username!=='string'||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.username.trim())||body.username.length>200)return json({error:'Informe um e-mail válido.'},400);await limitPublicAuth(request,'recovery',body.username);return json(await recoverPassword(body.username.trim()));}
 catch(error){return error instanceof LegacyError?json({error:error.message,code:error.code},error.status):json({error:'Não foi possível solicitar a recuperação de senha.'},500);}
}
