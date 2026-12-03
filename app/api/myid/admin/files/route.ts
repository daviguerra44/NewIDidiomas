import {requireMyIDAdmin,adminSchema} from '../../../../myid-admin';
import {boundedBody,LegacyError} from '../../../../legacy/protocol';
export const dynamic='force-dynamic';
export async function POST(request:Request){
 const json=(v:unknown,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'private, no-store'}});
 try{
  const {db,bucket}=await requireMyIDAdmin();if(request.headers.get('origin')!==new URL(request.url).origin)return json({error:'Origem inválida.'},403);
  const bytes=await boundedBody(new Response(request.body,{headers:request.headers}),21*1024*1024),form=await new Response(bytes,{headers:request.headers}).formData(),file=form.get('file');
  if(!(file instanceof File)||!file.size||file.size>20*1024*1024)return json({error:'Envie um PDF de até 20 MB.'},400);
  const content=new Uint8Array(await file.arrayBuffer());if(new TextDecoder().decode(content.slice(0,5))!=='%PDF-')return json({error:'O arquivo não é um PDF válido.'},400);
  await adminSchema();const id=crypto.randomUUID(),key='admin-files/'+id,name=file.name.replace(/[\r\n"\\]/g,'_').slice(0,180);
  await bucket.put(key,content,{httpMetadata:{contentType:'application/pdf'},customMetadata:{name}});
  await db.prepare('INSERT INTO myid_admin_uploads(id,object_key,name,created_at) VALUES(?,?,?,?)').bind(id,key,name,new Date().toISOString()).run();return json({url:'/api/myid/admin/files/'+id});
 }catch(e){return e instanceof LegacyError?json({error:e.message},e.status):json({error:'Não foi possível enviar o PDF.'},500);}
}
