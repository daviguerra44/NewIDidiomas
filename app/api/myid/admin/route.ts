import {requireMyIDAdmin,adminSchema,validateCatalog} from '../../../myid-admin';
import {boundedBody,LegacyError} from '../../../legacy/protocol';
export const dynamic='force-dynamic';
const json=(v:unknown,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'private, no-store'}});
const failure=(e:unknown)=>e instanceof LegacyError?json({error:e.message,code:e.code},e.status):json({error:'Não foi possível salvar o catálogo.'},500);
export async function GET(){try{const {db}=await requireMyIDAdmin();await adminSchema();const row=await db.prepare('SELECT document,revision,updated_at FROM myid_admin_catalog WHERE id=?').bind('main').first<{document:string;revision:number;updated_at:string}>();return json({catalog:JSON.parse(row!.document),revision:row!.revision,updatedAt:row!.updated_at});}catch(e){return failure(e);}}
export async function PUT(request:Request){
 try{
  const {db}=await requireMyIDAdmin();if(request.headers.get('origin')!==new URL(request.url).origin)return json({error:'Origem inválida.'},403);
  const body=JSON.parse(new TextDecoder().decode(await boundedBody(new Response(request.body),2000000)));if(!Number.isInteger(body.revision))return json({error:'Revisão inválida.'},400);
  const catalog=validateCatalog(body.catalog);await adminSchema();
  const row=await db.prepare('SELECT document,revision FROM myid_admin_catalog WHERE id=?').bind('main').first<{document:string;revision:number}>();if(row!.revision!==body.revision)return json({error:'O catálogo mudou em outra aba. Recarregue antes de salvar.'},409);
  const known=new Set((JSON.parse(row!.document) as {materials:{url:string}[]}).materials.map(m=>m.url));
  for(const material of catalog.materials){if(known.has(material.url))continue;const fileId=material.url.split('/').at(-1);if(!await db.prepare('SELECT id FROM myid_admin_uploads WHERE id=?').bind(fileId).first())return json({error:'Um PDF não foi enviado à plataforma.'},400);}
  const updatedAt=new Date().toISOString(),result=await db.prepare('UPDATE myid_admin_catalog SET document=?,revision=revision+1,updated_at=? WHERE id=? AND revision=?').bind(JSON.stringify(catalog),updatedAt,'main',body.revision).run();if(!result.meta.changes)return json({error:'O catálogo mudou. Recarregue antes de salvar.'},409);
  return json({revision:body.revision+1,updatedAt});
 }catch(e){return e instanceof SyntaxError?json({error:'Dados inválidos.'},400):failure(e);}
}
