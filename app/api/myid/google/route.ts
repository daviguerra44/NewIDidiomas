import {googleStatus,beginGoogle,unlinkGoogle} from '../../../google-login';
import {limitPublicAuth} from '../../../myid-browser-session';
import {LegacyError,boundedBody} from '../../../legacy/protocol';
export const dynamic='force-dynamic';
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store'}});
function failure(error:unknown){return error instanceof LegacyError?json({error:error.message,code:error.code},error.status):json({error:'Não foi possível conectar com o Google.'},500);}
export async function GET(){try{return json(await googleStatus());}catch(error){return failure(error);}}
export async function POST(request:Request){
 if(request.headers.get('origin')!==new URL(request.url).origin)return json({error:'Origem inválida.'},403);
 if(!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'Formato inválido.'},415);
 try{
  const body=JSON.parse(new TextDecoder().decode(await boundedBody(new Response(request.body),1000)));
  if(body.action==='unlink')return json(await unlinkGoogle());
  if(!['login','link'].includes(body.action))return json({error:'Ação inválida.'},400);
  await limitPublicAuth(request,'login','google|'+(request.headers.get('cf-connecting-ip')||'unknown'));
  const result=await beginGoogle(request,body.action),response=json({url:result.url});response.headers.set('Set-Cookie',result.cookie);return response;
 }catch(error){return failure(error);}
}
