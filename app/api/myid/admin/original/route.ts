import {requireMyIDAdmin} from '../../../../myid-admin';
import {LegacyError} from '../../../../legacy/protocol';
export const dynamic='force-dynamic';
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store'}});
export async function GET(){
 try{
  const {account,db}=await requireMyIDAdmin();
  const row=await db.prepare('SELECT document,updated_at FROM myedi_state WHERE owner_id=?').bind(account.accountKey).first<{document:string;updated_at:string}>();
  if(!row)return json({error:'A conta original ainda está sendo carregada.'},409);
  const state=JSON.parse(row.document) as import('../../../../myid-empty').MyIDState,documentIds=new Set<string>();
  for(const course of state.courses||[])for(const document of Object.values(course.documents||{}))for(const id of document.materialIds||[])documentIds.add(id);
  const materials=(state.materials||[]).filter(m=>m.type==='pdf'&&m.category!=='document'&&m.category!=='community'&&!documentIds.has(m.id));
  const normalize=<T extends {archived?:boolean}>(rows:T[])=>rows.map(row=>({...row,archived:!!row.archived}));
  return json({catalog:{teachers:normalize(state.teachers||[]),courses:normalize(state.courses||[]),lessons:normalize(state.lessons||[]),materials:normalize(materials)},readOnly:true,source:'myid-original',updatedAt:row.updated_at,writeStatus:'unverified'});
 }catch(error){return error instanceof LegacyError?json({error:error.message,code:error.code},error.status):json({error:'Não foi possível consultar os registros do MyID original.'},500);}
}
export async function PUT(){try{await requireMyIDAdmin();return json({error:'As rotas administrativas de edição do MyID original ainda não foram verificadas para esta conta.',code:'ORIGINAL_WRITE_UNVERIFIED'},409);}catch(error){return error instanceof LegacyError?json({error:error.message},error.status):json({error:'Não foi possível validar o acesso.'},500);}}
