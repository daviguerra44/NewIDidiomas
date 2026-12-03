import {finishGoogle,clearGoogleState} from '../../../../google-login';
import {LegacyError} from '../../../../legacy/protocol';
export const dynamic='force-dynamic';
export async function GET(request:Request){
 try{
  const result=await finishGoogle(request),response=new Response(null,{status:303,headers:{Location:result.path,'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
  response.headers.append('Set-Cookie',clearGoogleState());if(result.cookie)response.headers.append('Set-Cookie',result.cookie);return response;
 }catch(error){
  const code=error instanceof LegacyError?error.code:'GOOGLE_UNAVAILABLE';
  return new Response(null,{status:303,headers:{Location:'/?google_error='+encodeURIComponent(code)+'#/entrar','Set-Cookie':clearGoogleState(),'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
 }
}
