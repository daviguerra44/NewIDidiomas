import { AcademyError, academyBindings, academyJson, assertAcademyOrigin, requireAcademyUser, saveTemplateMaterial } from '../../../../academy/index';
import { body } from '../../../../academy/validation';
import { LegacyError } from '../../../../legacy/protocol';
import { accountContext, readResource } from '../../../../legacy/sync';
import { stableId } from '../../../../legacy/vault';
import { getMyIDAccess } from '../../../../myid-browser-session';

export const dynamic = 'force-dynamic';

const levels = ['Elementary', 'Pre-Intermediate', 'Intermediate', 'Advanced'].flatMap(level => [level+' 1', level+' 2']);
const pdfPath = /^\/api\/(my(?:id|edi)\/files|myid\/documents)\/([\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12})$/i;
type OriginalState = {
  courses: {id:string; level:string; title:string; source:string; archived?:boolean}[];
  lessons: {id:string; courseId:string; title:string; unit?:string; sequence:number; source:string; archived?:boolean}[];
  materials: {id:string; courseId:string; lessonId:string; title:string; url:string; type:string; source:string; category:string; archived?:boolean}[];
};

function normalize(text:string){
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
}

function courseLevel(course:OriginalState['courses'][number]){
  for(const field of [course.level,course.title]){
    const match = /\b(pre\s*intermediate|elementary|intermediate|advanced)\s*([12])\b/.exec(normalize(field||''));
    if(match)return levels.find(level=>normalize(level).replace(/\s/g,'')===match[0].replace(/\s/g,''));
  }
}

function lessonKey(title:string,unit=''){
  const text=normalize(title).replace(/\bunidade\b/g,'unit').replace(/\b(preview|review) class\b/g,'$1').replace(/\bclass (preview|review)\b/g,'$1');
  const normalizedUnit=normalize(unit).replace(/\bunidade\b/g,'unit');
  return normalizedUnit&&!/\bunit \d+/.test(text)?normalizedUnit+' '+text:text;
}

async function catalog(selected?:string){
  const access=await getMyIDAccess();
  const account=access?await accountContext(access.ownerId):null;
  if(!access||!account)throw new LegacyError('MYID_LOGIN_REQUIRED','Entre no MyID original nesta mesma plataforma para acessar os PDFs.',401);
  const {db,bucket}=academyBindings();
  if(!bucket)throw new AcademyError('Armazenamento de arquivos indisponível.',503);
  const state=await db.prepare('SELECT document FROM myedi_state WHERE owner_id=?').bind(account.accountKey).first<{document:string}>();
  if(!state)throw new AcademyError('A biblioteca do MyID original ainda está carregando.',409);
  const {courses,lessons,materials}=JSON.parse(state.document) as OriginalState;
  const courseLevels=new Map(courses.filter(course=>course.source==='myid'&&!course.archived).map(course=>[course.id,courseLevel(course)]));
  const originalLessons=new Map(lessons.filter(lesson=>lesson.source==='myid'&&!lesson.archived).map(lesson=>[lesson.id,lesson]));
  const [templates,templateLessons]=await db.batch<{id:string;title:string;course_template_id:string;sequence:number}>([
    db.prepare("SELECT id,title FROM academy_course_templates WHERE active=1 AND language='Inglês'"),
    db.prepare('SELECT id,title,course_template_id,sequence FROM academy_lesson_templates')
  ]);
  const courseTemplates=new Map(templates.results.map(template=>[normalize(template.title),template]));
  const files=new Map<string,{id:string; sourceId:string; title:string; level:string; lessonTitle:string; templateId:string; lessonId:string|null; fileId:string; cached:boolean}>();
  const ordered=materials.filter(file=>!selected||file.id===selected).sort((a,b)=>Number(/^\/api\/my(?:id|edi)\/files\//.test(b.url??''))-Number(/^\/api\/my(?:id|edi)\/files\//.test(a.url??'')));
  for(const file of ordered){
    if(file.source!=='myid'||file.category!=='course'||file.type!=='pdf'||file.archived)continue;
    const level=courseLevels.get(file.courseId),lesson=originalLessons.get(file.lessonId),source=pdfPath.exec(file.url);
    if(!level||!lesson||lesson.courseId!==file.courseId||!source)continue;
    const template=courseTemplates.get(normalize(level));
    if(!template)continue;
    const key=lessonKey(lesson.title,lesson.unit);
    const syllabus=templateLessons.results.filter(item=>item.course_template_id===template.id);
    const candidates=syllabus.filter(item=>lessonKey(item.title)===key);
    const matched=candidates.length===1?candidates[0]:candidates.find(item=>item.sequence===lesson.sequence)
      ||(!/\bunit \d+/.test(key)?syllabus.find(item=>item.sequence===lesson.sequence&&lessonKey(item.title).replace(/^unit \d+ /,'')===key):undefined);
    const physicalId=/^legacy-pdf-([\da-f-]{36})-/i.exec(file.id)?.[1]||source[2];
    const id=await stableId('academy-legacy-pdf|'+template.id+'|'+(matched?.id||'')+'|'+physicalId);
    if(!files.has(id))files.set(id,{id,sourceId:file.id,title:file.title,level,lessonTitle:matched?.title||'',templateId:template.id,lessonId:matched?.id||null,fileId:source[2],cached:source[1]!=='myid/documents'});
  }
  return {db,bucket,access,account,files};
}

function failure(error:unknown){
  if(error instanceof AcademyError||error instanceof LegacyError)return academyJson({error:error.message,...(error instanceof LegacyError?{code:error.code}:{})},error.status);
  return academyJson({error:'Não foi possível importar os PDFs do MyID original.'},500);
}

export async function GET(request:Request){
  try{
    await requireAcademyUser(request,'admin');
    const {db,files}=await catalog();
    const previous=await db.prepare('SELECT id FROM academy_template_materials WHERE object_key LIKE ?').bind('academy/legacy-import/%').all<{id:string}>();
    const imported=new Set(previous.results.map(item=>item.id));
    return academyJson({levels,files:[...files.values()].map(({id,sourceId,title,level,lessonTitle})=>({id:sourceId,title,level,lessonTitle,imported:imported.has(id)}))});
  }catch(error){return failure(error);}
}

export async function POST(request:Request){
  try{
    assertAcademyOrigin(request);
    const user=await requireAcademyUser(request,'admin');
    const {id}=await body(request);
    if(typeof id!=='string'||!/^legacy-pdf-[\w-]{1,160}$/.test(id))throw new AcademyError('Selecione um PDF da sua biblioteca.');
    const {db,bucket,access,account,files}=await catalog(id);
    const file=files.values().next().value;
    if(!file)throw new AcademyError('PDF de aula não encontrado na sua biblioteca.',404);
    const objectKey='academy/legacy-import/'+file.id;
    const existing=await db.prepare('SELECT id FROM academy_template_materials WHERE id=?').bind(file.id).first();
    if(existing)return academyJson({imported:false});
    let stored=await bucket.head(objectKey);
    if(!stored){
      const options={httpMetadata:{contentType:'application/pdf'},customMetadata:{name:'material.pdf'}};
      if(file.cached){
        const cached=await bucket.get(account.accountKey+'/'+file.fileId);
        if(!cached)throw new AcademyError('O PDF saiu do cache. Reabra este material no MyID original.',404);
        stored=await bucket.put(objectKey,cached.body,options);
      }else{
        const pdf=await readResource(access.ownerId,['documents',file.fileId]);
        if(pdf.headers.get('content-type')!=='application/pdf')throw new AcademyError('A aula não retornou um PDF.',422);
        stored=await bucket.put(objectKey,await pdf.arrayBuffer(),options);
      }
    }
    if(!stored)throw new AcademyError('Não foi possível salvar o PDF.',503);
    const inserted=await saveTemplateMaterial(db,{id:file.id,courseTemplateId:file.templateId,lessonTemplateId:file.lessonId,title:file.title,
      description:'',kind:'pdf',objectKey,externalUrl:null,mimeType:'application/pdf',sizeBytes:stored.size,createdBy:user.id,createdAt:new Date().toISOString()});
    return academyJson({imported:inserted},inserted?201:200);
  }catch(error){return failure(error);}
}
