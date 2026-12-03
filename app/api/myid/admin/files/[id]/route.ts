import {requireMyIDAdmin,adminSchema} from '../../../../../myid-admin';
import {LegacyError} from '../../../../../legacy/protocol';
export const dynamic='force-dynamic';
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
 try{
  const {db,bucket}=await requireMyIDAdmin(),{id}=await params;if(!/^[-a-f\d]{36}$/i.test(id))return new Response('Arquivo inválido.',{status:400});await adminSchema();
  const row=await db.prepare('SELECT object_key,name FROM myid_admin_uploads WHERE id=?').bind(id).first<{object_key:string;name:string}>();if(!row)return new Response('Arquivo não encontrado.',{status:404});
  const file=await bucket.get(row.object_key);if(!file)return new Response('Arquivo não encontrado.',{status:404});
  const name=row.name.replace(/[\r\n"\\]/g,'_');return new Response(file.body,{headers:{'Content-Type':'application/pdf','Content-Disposition':`inline; filename="${name.replace(/[^\x20-\x7e]/g,'_')}"; filename*=UTF-8''${encodeURIComponent(name)}`,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
 }catch(e){return new Response(e instanceof LegacyError?e.message:'Não foi possível abrir o arquivo.',{status:e instanceof LegacyError?e.status:500,headers:{'Cache-Control':'private, no-store'}});}
}
