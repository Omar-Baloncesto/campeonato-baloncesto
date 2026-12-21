import {NextRequest,NextResponse} from 'next/server';
import {revalidatePath} from 'next/cache';
import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import {connected,readState,sport,commit,rpc,type Book} from '../../lib/torneo-db';
import {randomUUID} from 'node:crypto';
import {start,matches,result,sync,addPlayers,playoffSheet} from '../../lib/formato';
import {apply,positions} from '../../lib/recalcular';

const cookie='gestion_'+sport;
const password=process.env.TORNEO_ADMIN_PASSWORD;
const duration=60*60*6;
const json=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
const fail=(message:string,status=400)=>json({error:message},status);
function sign(text:string){
  return createHmac('sha256',password||'').update(sport+'|'+text).digest('hex');
}
function safe(a:string,b:string){
  const x=Buffer.from(a),y=Buffer.from(b);
  return x.length===y.length&&timingSafeEqual(x,y);
}
function authorized(req:NextRequest){
  const [expiry,nonce,sig]=req.cookies.get(cookie)?.value.split('.')||[];
  return !!password&&password.length>=16&&Number(expiry)>Date.now()&&!!sig&&safe(sign(expiry+'.'+nonce),sig);
}
function sameOrigin(req:NextRequest){
  const origin=req.headers.get('origin');
  if(!origin || req.headers.get('x-gestion')!=='1') return false;
  const secure=req.nextUrl.protocol==='https:' || req.headers.get('x-forwarded-proto')==='https';
  return origin===(secure?'https://':'http://')+req.headers.get('host');
}
const denied=()=>fail('Inicia sesión para administrar el campeonato.',401);
export async function POST(req:NextRequest){
  if(!sameOrigin(req))return denied();
  if(!connected || !password || password.length<16)return fail('La administración aún no está configurada.',503);
  const data=await req.json().catch(()=>null);
  if(typeof data?.password!=='string'||!safe(sign('pass|'+password),sign('pass|'+data.password)))return fail('Clave incorrecta.',401);
  const payload=(Date.now()+duration*1000)+'.'+randomBytes(16).toString('hex');
  const res=json({ok:true});
  res.cookies.set(cookie,payload+'.'+sign(payload),{secure:req.nextUrl.protocol==='https:'||req.headers.get('x-forwarded-proto')==='https',
    httpOnly:true,sameSite:'strict',maxAge:duration,path:'/api/gestion'});
  return res;
}
export async function DELETE(req:NextRequest){
  if(!sameOrigin(req))return denied();
  const res=json({ok:true});res.cookies.set(cookie,'',{path:'/api/gestion',maxAge:0});return res;
}
export async function GET(req:NextRequest){
  if(!authorized(req))return denied();
  try{const [state,archives]=await Promise.all([readState(),rpc('archivo',{})]);return json({...state,archives});}
  catch{return fail('No se pudo consultar el proyecto. Vuelve a intentarlo.',503);}
}
export async function PATCH(req:NextRequest){
  if(!authorized(req)||!sameOrigin(req))return denied();
  const input=await req.json().catch(()=>null);
  if(!input?.edit||!input.versions)return fail('No se recibió la edición.');
  try{
    const state=await readState();
    if(state.sections.some(s=>s.version!==input.versions[s.name]))throw Error('version_conflict');
    const book=Object.fromEntries(state.sections.map(s=>[s.name,structuredClone(s.rows)]));
    const {section,index,row}=input.edit;
    const prev=book[section]?.[index];
    if (Array.isArray(row) && Array.isArray(prev)) {
      while(row.length>prev.length && row.at(-1)==='') row.pop();
      if(JSON.stringify(row)===JSON.stringify(prev))return json({ok:true,affected:[]});
    }
    try{
      const action=input.edit.action;
      if(action==='new')start(book,input.edit.setup,randomUUID());
      else if(action==='draw'){
        if(!book.TablaPosiciones.some(r=>r[8]==='SORTEO PENDIENTE'))throw Error('No hay sorteos pendientes.');
        positions(book,true);sync(book);
      }else if(action==='restore'){
        const copy=await rpc<Book>('recuperar',{id:input.edit.id});
        if(!copy?.__torneo?.[0])throw Error('No se encontró el campeonato.');
        for(const key of Object.keys(book))if(key!=='Visitas'&&copy[key])book[key]=copy[key];
        book.__torneo[0][0]=copy.__torneo[0][0].startsWith('original')?'original-'+randomUUID():randomUUID();
      }else if(action==='score')result(book,input.edit.result);
      else if(action==='roster')addPlayers(book,input.edit.team,input.edit.players);
      else if(input.edit.planilla?.partido?.startsWith('KO-'))playoffSheet(book,input.edit.planilla);
      else apply(book,input.edit);
      if(!action||action==='score')sync(book);
    }catch(e){
      return fail(e instanceof Error && e.constructor===Error?e.message:'Revisa los campos del registro.');
    }
    // Las filas incompletas deben conservar columnas vacías, nunca nulos.
    for (const rows of Object.values(book))for(const row of rows){
      for(let i=0;i<row.length;i++)row[i]??='';
    }
    const affected=state.sections.filter(s=>JSON.stringify(book[s.name])!==JSON.stringify(s.rows)).map(s=>s.name);
    if(input.preview)return json({affected,matches:matches(book)});
    await commit(state,book);
    revalidatePath('/','layout');
    return json({ok:true,affected});
  }catch(e){
    if(e instanceof Error && e.message==='version_conflict')return fail('Otra persona modificó el torneo. Actualiza antes de volver a guardar.',409);
    return fail('No se confirmó el cambio. Actualiza antes de reintentarlo.',503);
  }
}
