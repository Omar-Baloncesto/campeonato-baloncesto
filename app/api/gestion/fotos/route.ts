import {NextRequest,NextResponse} from 'next/server';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {authorized,sameOrigin} from '../../../lib/acceso-gestion';
import {db} from '../../../lib/gestor-pg';

const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const json=(data:object,status=200)=>NextResponse.json(data,{headers,status});
const denied=()=>json({error:'Inicia sesión como administrador para ver o subir fotos.'},401);
const maxBytes=3500000;
const valid=(id:string)=>/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id);
function edition(req:NextRequest){
  const key=req.nextUrl.searchParams.get('torneo');
  return key&&key!=='vacio'&&key.length<=90?key:null;
}

export async function PUT(req:NextRequest){
  if(!sameOrigin(req)||!await authorized(req))return denied();
  const key=edition(req);
  if(!key)return json({error:'Selecciona el torneo actual.'},400);
  if(req.headers.get('content-type')!=='image/jpeg'||Number(req.headers.get('content-length'))>maxBytes)
    return json({error:'La foto debe ser un JPG de hasta 3,5 MB.'},413);
  const bytes=Buffer.from(await req.arrayBuffer());
  const invalid=()=>json({error:'No se pudo abrir la foto. Elige otra imagen.'},422);
  if(bytes.length<200||bytes.length>maxBytes||bytes[0]!==255||bytes[1]!==216)return invalid();
  const meta=await sharp(bytes,{limitInputPixels:12000000}).metadata().catch(()=>null);
  if(!meta||meta.format!=='jpeg'||Math.max(meta.width,meta.height)<750)return invalid();
  const hash=createHash('sha256').update(bytes).digest('hex');
  try{
    const added=await db().query(
      'insert into campeonato.fotos_planilla (edicion,huella,foto) values ($1,$2,$3) on conflict (edicion,huella) do nothing returning id,fecha',
      [key,hash,bytes]);
    if(added.rows[0])return json({...added.rows[0],ready:false,duplicate:false},201);
    const old=await db().query('select id,fecha,lectura is not null as ready from campeonato.fotos_planilla where edicion=$1 and huella=$2',[key,hash]);
    if(old.rows[0])return json({...old.rows[0],duplicate:true});
    return json({error:'Actualiza el campeonato antes de reintentar.'},409);
  }catch(e){
    if(e instanceof Error&&'code' in e&&e.code==='42501')return json({error:'Comprueba que el campeonato siga activo y vuelve a entrar.'},409);
    return json({error:'No se confirmó la carga. Pulsa Reintentar.'},503);
  }
}

export async function GET(req:NextRequest){
  if(!await authorized(req))return denied();
  const key=edition(req),params=req.nextUrl.searchParams,id=params.get('id');
  if(!key||id!==null&&!valid(id))return json({error:'Foto o campeonato inválido.'},400);
  try{
    if(!id){
      const list=await db().query('select id,fecha,lectura is not null as ready from campeonato.fotos_planilla where edicion=$1 order by fecha desc',[key]);
      return json({items:list.rows});
    }
    const reading=params.get('lectura')==='1';
    const result=await db().query(reading?
      'select lectura from campeonato.fotos_planilla where edicion=$1 and id=$2':
      'select foto from campeonato.fotos_planilla where edicion=$1 and id=$2',[key,id]);
    const row=result.rows[0];
    if(!row)return json({error:'La foto ya no está disponible.'},404);
    if(reading)return json({lectura:row.lectura});
    return new Response(new Uint8Array(row.foto),{headers:{...headers,'Content-Type':'image/jpeg','Cross-Origin-Resource-Policy':'same-origin'}});
  }catch{return json({error:'No se pudieron consultar las fotos. Vuelve a intentarlo.'},503);}
}

export async function DELETE(req:NextRequest){
  if(!sameOrigin(req)||!await authorized(req))return denied();
  const key=edition(req),id=req.nextUrl.searchParams.get('id');
  if(!key||!id||!valid(id))return json({error:'Selecciona una foto.'},400);
  try{
    await db().query('delete from campeonato.fotos_planilla where edicion=$1 and id=$2',[key,id]);
    return json({ok:true});
  }catch{return json({error:'No se pudo eliminar la foto.'},503);}
}
