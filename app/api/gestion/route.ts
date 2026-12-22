import {NextRequest,NextResponse} from 'next/server';
import {revalidatePath} from 'next/cache';
import {access,duration,invalidNewPassword,issue,rotate,validPassword,validSession} from '../../lib/admin-auth';
import {connected,readState,sport,commit,rpc} from '../../lib/torneo-db';
import {randomUUID} from 'node:crypto';
import {start,matches,result,sync,addPlayers,playoffSheet} from '../../lib/formato';
import {archiveIndex,archiveNext,getPdf} from '../../lib/archivo';
import {readImage} from './vision';
import {decodePhoto,fromPhoto,distinctGame,inverted,canScan} from '../../lib/foto';
import {partidoActual,leerPlanilla} from '../../lib/planilla';
import {apply,positions} from '../../lib/recalcular';

export const maxDuration=110;
const cookie='gestion_'+sport;
const json=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
const fail=(message:string,status=400)=>json({error:message},status);
async function authorized(req:NextRequest){
  const token=req.cookies.get(cookie)?.value;
  if(!token)return false;
  const account=await access().catch(()=>null);
  return !!account&&validSession(account,'gestion',token);
}
function sameOrigin(req:NextRequest){
  const origin=req.headers.get('origin');
  if(!origin || req.headers.get('x-gestion')!=='1') return false;
  const secure=req.nextUrl.protocol==='https:' || req.headers.get('x-forwarded-proto')==='https';
  return origin===(secure?'https://':'http://')+req.headers.get('host');
}
const denied=()=>fail('Inicia sesión para administrar el campeonato.',401);
// Leer la fotografía es una operación de solo lectura. La escritura usa PATCH y control de versiones.
export async function PUT(req:NextRequest){
  if(!sameOrigin(req)||!await authorized(req))return denied();
  if(req.headers.get('x-vision')!=='confirmado')return fail('Para no consumir créditos, importa la lectura de Dot.');
  const limit=3500000;
  if(req.headers.get('content-type')!=='image/jpeg'||Number(req.headers.get('content-length'))>limit)
    return fail('Usa una fotografía JPG de hasta 3,5 MB.',413);
  const bytes=Buffer.from(await req.arrayBuffer());
  if(bytes.length>limit||bytes.length<200||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255)return fail('La foto no es válida.');
  try{return json({readings:await readImage(bytes)});}
  catch(e){return fail(e instanceof Error?e.message:'No se pudo leer la imagen.',422);}
}
export async function POST(req:NextRequest){
  if(!sameOrigin(req))return denied();
  if(!connected)return fail('La administración aún no está configurada.',503);
  const data=await req.json().catch(()=>null);
  try{
    let account=await access();
    if(data?.action==='cambiarClave'){
      if(!validSession(account,'gestion',req.cookies.get(cookie)?.value))return denied();
      if(!await validPassword(account,data.actual))return fail('La clave actual es incorrecta.');
      const message=invalidNewPassword(data.actual,data.nueva,data.repetida);
      if(message)return fail(message);
      const updated=await rotate(account,data.nueva);
      if(!updated)return fail('La clave ya cambió en otra sesión. Vuelve a entrar.',409);
      account=updated;
    }else if(!await validPassword(account,data?.password))return fail('Clave incorrecta.',401);
    const res=json({ok:true});
    res.cookies.set(cookie,issue(account,'gestion'),{secure:req.nextUrl.protocol==='https:'||req.headers.get('x-forwarded-proto')==='https',
      httpOnly:true,sameSite:'strict',maxAge:duration,path:'/api/gestion'});
    return res;
  }catch{return fail('No se pudo verificar el acceso. Inténtalo de nuevo.',503);}
}
export async function DELETE(req:NextRequest){
  if(!sameOrigin(req))return denied();
  const res=json({ok:true});res.cookies.set(cookie,'',{path:'/api/gestion',maxAge:0});return res;
}
export async function GET(req:NextRequest){
  if(!await authorized(req))return denied();
  if(req.nextUrl.searchParams.get("sesion")==="1")return json({ok:true});
  try{
    const id=req.nextUrl.searchParams.get('pdf');
    if(id!==null)return await getPdf(id)??fail('PDF pendiente o no disponible.',404);
    const [state,archives,pdfs]=await Promise.all([readState(),rpc('archivo',{admin:true}),archiveIndex().catch(()=>null)]);
    return json({...state,archives,pdfs});
  }
  catch{return fail('No se pudo consultar el proyecto. Vuelve a intentarlo.',503);}
}
export async function PATCH(req:NextRequest){
  if(!sameOrigin(req)||!await authorized(req))return denied();
  const input=await req.json().catch(()=>null);
  if(input?.archivar===true){
    try{await archiveNext();return json({ok:true});}
    catch{return fail('El PDF sigue pendiente. Revisa el acceso a PLANILLA en Google y vuelve a intentar.',503);}
  }
  if(!input?.edit||!input.versions)return fail('No se recibió la edición.');
  try{
    const state=await readState();
    if(state.sections.some(s=>s.version!==input.versions[s.name]))throw Error('version_conflict');
    const book=Object.fromEntries(state.sections.map(s=>[s.name,structuredClone(s.rows)]));
    const {section,index,row,action,id,revision}=input.edit;
    if(['archive','trashPublished','restore','trash','undo'].includes(action)){
      if(input.preview||typeof id!=='string'||!id||id==='vacio'||!Number.isSafeInteger(revision))return fail('Selecciona un torneo guardado.');
      await rpc('cambiar',{action,id,revision,versiones:input.versions});
      revalidatePath('/','layout');
      return json({ok:true});
    }
    if(book.__torneo[0][0]==='vacio'&&action!=='new')return fail('Primero publica un campeonato.');
    const prev=book[section]?.[index];
    if (Array.isArray(row) && Array.isArray(prev)) {
      while(row.length>prev.length && row.at(-1)==='') row.pop();
      if(JSON.stringify(row)===JSON.stringify(prev))return json({ok:true,affected:[]});
    }
    try{
      if(section==='PLANILLA')throw Error('Abre Planilla para corregir el acta y recalcular sus estadísticas.');
      if(input.edit.foto){
        if(input.edit.edicion!==book.__torneo[0][0])throw Error('El campeonato cambió. Abre la planilla del torneo publicado.');
        const f=decodePhoto(input.edit.lectura),game=canScan(book,input.edit.partido);
        input.edit.planilla=fromPhoto(book,f,game.id,inverted(f,game.home));
      }
      if(input.edit.planilla){
        if(action||section)throw Error('Registra solo una planilla por vez.');
        const target=distinctGame(book,input.edit.planilla.partido);
        if(!input.edit.foto){
          if(input.edit.correccion===true){
            if(!target.done||target.absent)throw Error('Selecciona una planilla ya registrada para corregir.');
          }else canScan(book,target.id);
        }
        const current=partidoActual(book);
        if(current&&current[0]!==target.id&&(+current[7]||+current[8])&&!book.__torneo.slice(1).some(r=>r[0]===current[0]))
          book.__torneo.push([current[0],JSON.stringify(leerPlanilla(book,current))]);
      }
      if(action==='new')start(book,input.edit.setup,randomUUID());
      else if(action==='title'){
        const title=input.edit.title;
        if(typeof title!=='string'||!title.trim()||title.length>90)throw Error('Indica un nombre de hasta 90 caracteres.');
        book.__torneo[0][1]=title.trim();
      }else if(action==='draw'){
        if(!book.TablaPosiciones.some(r=>r[8]==='SORTEO PENDIENTE'))throw Error('No hay sorteos pendientes.');
        positions(book,true);sync(book);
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
    const acta=input.edit.planilla&&affected.length?book.PLANILLA:undefined;
    await commit(state,book,acta);
    if(acta)await archiveNext().catch(()=>false);
    revalidatePath('/','layout');
    return json({ok:true,affected});
  }catch(e){
    if(e instanceof Error && e.message==='version_conflict')return fail('Otra persona modificó el torneo. Actualiza antes de volver a guardar.',409);
    return fail('No se confirmó el cambio. Actualiza antes de reintentarlo.',503);
  }
}
