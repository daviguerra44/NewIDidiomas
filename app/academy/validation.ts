import {AcademyError} from './errors';
export const idOk=(value:unknown):value is string=>typeof value==='string'&&/^[\w-]{1,120}$/.test(value);
export const clean=(value:unknown,max=300)=>typeof value==='string'?value.trim().slice(0,max):'';
export function number(value:unknown,min=0,max=100){
 if(typeof value!=='number'&&(typeof value!=='string'||!value.trim()))throw new AcademyError('Preencha o valor numérico.');
 const parsed=Number(value);if(!Number.isFinite(parsed)||parsed<min||parsed>max)throw new AcademyError('Valor numérico inválido.');
 return Math.round(parsed*100)/100;
}
export async function body(request:Request){
 const raw=await request.text();if(raw.length>1_000_000)throw new AcademyError('Dados acima do limite.',413);
 try{const parsed=JSON.parse(raw||'{}');if(!parsed||Array.isArray(parsed)||typeof parsed!=='object')throw Error();return parsed as Record<string,unknown>;}catch{throw new AcademyError('Dados inválidos.');}
}
export function localDateTime(value:unknown){
 const text=clean(value,50);if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)?$/.test(text))throw new AcademyError('Informe uma data e horário válidos.');
 const normalized=/(?:Z|[+-]\d\d:\d\d)$/.test(text)?text:text+'-03:00';const date=new Date(normalized);
 if(!Number.isFinite(date.getTime()))throw new AcademyError('Data inválida.');return date.toISOString();
}
