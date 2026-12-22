import 'server-only';
import {createHmac,randomBytes,scrypt,timingSafeEqual} from 'node:crypto';
import {db} from './gestor-pg';

export type Access={firma:string;resumen:string|null};
type Scope='gestion'|'visitas';
export const duration=6*60*60;

export async function access():Promise<Access>{
  const {rows}=await db().query('select firma,resumen from campeonato.acceso_admin where id=1');
  const row=rows[0] as Access|undefined;
  if(!row?.firma||!(row.resumen===null||/^s1:[a-f0-9]{32}:[a-f0-9]{128}$/.test(row.resumen)))
    throw Error('Acceso sin configurar.');
  return row;
}

function same(a:string,b:string){
  const x=Buffer.from(a),y=Buffer.from(b);
  return x.length===y.length&&timingSafeEqual(x,y);
}
function derive(password:string,salt:string){
  return new Promise<string>((resolve,reject)=>{
    scrypt(password,Buffer.from(salt,'hex'),64,{N:32768,r:8,p:3,maxmem:64*1024*1024},
      (error,result)=>error?reject(error):resolve(result.toString('hex')));
  });
}

export async function validPassword(account:Access,submitted:unknown){
  if(typeof submitted!=='string'||!submitted||submitted.length>512)return false;
  if(account.resumen===null){
    const initial=process.env.TORNEO_ADMIN_PASSWORD;
    return !!initial&&initial.length>=16&&same(submitted,initial);
  }
  const [,salt,expected]=account.resumen.split(':');
  return same(await derive(submitted,salt),expected);
}

export function invalidNewPassword(current:unknown,password:unknown,repeat:unknown){
  if(typeof password!=='string'||Array.from(password.trim()).length<16||password.length>128)
    return 'Usa entre 16 y 128 caracteres. Los espacios al principio y al final no cuentan para el mínimo.';
  if(password!==repeat)return 'Las claves nuevas no coinciden.';
  if(password===current)return 'Elige una clave diferente de la actual.';
  return '';
}

export async function rotate(account:Access,password:string):Promise<Access|null>{
  const salt=randomBytes(16).toString('hex');
  const resumen='s1:'+salt+':'+await derive(password,salt);
  // Si se cambió en otro dispositivo, esa operación tiene prioridad.
  const {rows}=await db().query(
    'update campeonato.acceso_admin set resumen=$1,firma=gen_random_uuid() where id=1 and firma=$2 returning firma,resumen',
    [resumen,account.firma]);
  return rows[0]??null;
}

function signature(account:Access,scope:Scope,payload:string){
  return createHmac('sha256',account.firma).update('baloncesto|'+scope+'|'+payload).digest('hex');
}
export function issue(account:Access,scope:Scope){
  const payload=(Date.now()+duration*1000)+'.'+randomBytes(16).toString('hex');
  return payload+'.'+signature(account,scope,payload);
}
export function validSession(account:Access,scope:Scope,token?:string){
  if(!token||!/^\d{13}\.[a-f0-9]{32}\.[a-f0-9]{64}$/.test(token))return false;
  const [expiry,nonce,sig]=token.split('.');
  return Number(expiry)>Date.now()&&same(signature(account,scope,expiry+'.'+nonce),sig);
}

// Compatibilidad con la versión de visitas que funciona solo con Sheets.
export async function visitsAccess(){
  if(process.env.TORNEO_SUPABASE_URL)return access();
  const key=process.env.ADMIN_PASSWORD;
  return key?{firma:key,resumen:null}:null;
}
export async function visitLogin(account:Access,submitted:unknown){
  if(process.env.TORNEO_SUPABASE_URL)return validPassword(account,submitted);
  return typeof submitted==='string'&&same(submitted,account.firma);
}
export async function verifyToken(token:string){
  if(!token)return false;
  const account=await visitsAccess().catch(()=>null);
  return !!account&&validSession(account,'visitas',token);
}
