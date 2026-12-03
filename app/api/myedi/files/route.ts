import {getMyIDAccess} from '../../../myid-browser-session';
export const dynamic='force-dynamic';
export async function POST(){
 if(!await getMyIDAccess())return Response.json({error:'Entre na sua conta.'},{status:401});
 return Response.json({error:'Os materiais oficiais são importados da sua própria conta MyID.'},{status:403});
}
