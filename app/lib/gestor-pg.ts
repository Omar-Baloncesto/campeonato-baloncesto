import 'server-only';
import {Pool} from 'pg';
import {connection} from 'next/server';

// Certificado público de Supabase Root 2021 para verificar el pooler.
const ca=`-----BEGIN CERTIFICATE-----
MIIDxDCCAqygAwIBAgIUbLxMod62P2ktCiAkxnKJwtE9VPYwDQYJKoZIhvcNAQEL
BQAwazELMAkGA1UEBhMCVVMxEDAOBgNVBAgMB0RlbHdhcmUxEzARBgNVBAcMCk5l
dyBDYXN0bGUxFTATBgNVBAoMDFN1cGFiYXNlIEluYzEeMBwGA1UEAwwVU3VwYWJh
c2UgUm9vdCAyMDIxIENBMB4XDTIxMDQyODEwNTY1M1oXDTMxMDQyNjEwNTY1M1ow
azELMAkGA1UEBhMCVVMxEDAOBgNVBAgMB0RlbHdhcmUxEzARBgNVBAcMCk5ldyBD
YXN0bGUxFTATBgNVBAoMDFN1cGFiYXNlIEluYzEeMBwGA1UEAwwVU3VwYWJhc2Ug
Um9vdCAyMDIxIENBMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAqQXW
QyHOB+qR2GJobCq/CBmQ40G0oDmCC3mzVnn8sv4XNeWtE5XcEL0uVih7Jo4Dkx1Q
DmGHBH1zDfgs2qXiLb6xpw/CKQPypZW1JssOTMIfQppNQ87K75Ya0p25Y3ePS2t2
GtvHxNjUV6kjOZjEn2yWEcBdpOVCUYBVFBNMB4YBHkNRDa/+S4uywAoaTWnCJLUi
cvTlHmMw6xSQQn1UfRQHk50DMCEJ7Cy1RxrZJrkXXRP3LqQL2ijJ6F4yMfh+Gyb4
O4XajoVj/+R4GwywKYrrS8PrSNtwxr5StlQO8zIQUSMiq26wM8mgELFlS/32Uclt
NaQ1xBRizkzpZct9DwIDAQABo2AwXjALBgNVHQ8EBAMCAQYwHQYDVR0OBBYEFKjX
uXY32CztkhImng4yJNUtaUYsMB8GA1UdIwQYMBaAFKjXuXY32CztkhImng4yJNUt
aUYsMA8GA1UdEwEB/wQFMAMBAf8wDQYJKoZIhvcNAQELBQADggEBAB8spzNn+4VU
tVxbdMaX+39Z50sc7uATmus16jmmHjhIHz+l/9GlJ5KqAMOx26mPZgfzG7oneL2b
VW+WgYUkTT3XEPFWnTp2RJwQao8/tYPXWEJDc0WVQHrpmnWOFKU/d3MqBgBm5y+6
jB81TU/RG2rVerPDWP+1MMcNNy0491CTL5XQZ7JfDJJ9CCmXSdtTl4uUQnSuv/Qx
Cea13BX2ZgJc7Au30vihLhub52De4P/4gonKsNHYdbWjg7OWKwNv/zitGDVDB9Y2
CMTyZKG3XEu5Ghl1LEnI3QmEKsqaCLv12BnVjbkSeZsMnevJPs1Ye6TjjJwdik5P
o/bKiIz+Fq8=
-----END CERTIFICATE-----`;
let pool:Pool|undefined;
export function db(){
  if(pool)return pool;
  const url=new URL(process.env.TORNEO_SUPABASE_URL||'');
  const ref=/^([a-z]{20})\.supabase\.co$/.exec(url.hostname)?.[1];
  const host=process.env.TORNEO_POOLER_HOST;
  if(!ref||!host||!/^aws-\d+-[a-z0-9-]+\.pooler\.supabase\.com$/.test(host)||!process.env.TORNEO_DB_PASSWORD){
    throw Error('Revisa la conexión a Supabase.');
  }
  pool=new Pool({host,port:6543,user:'gestor_torneo.'+ref,password:process.env.TORNEO_DB_PASSWORD,
    database:'postgres',max:4,idleTimeoutMillis:10000,connectionTimeoutMillis:10000,
    query_timeout:15000,ssl:{ca,rejectUnauthorized:true}});
  pool.on('error',()=>console.error('Se perdió una conexión a la base del campeonato.'));
  return pool;
}

export async function queryTorneo<T>(name:string,args:Record<string,unknown>):Promise<T>{
  await connection();
  const queries:Record<string,[string,unknown[]]>={
    leer:['select public.torneo_leer($1,$2) as valor',[args.deporte,args.seccion]],
    archivo:[`with actual as (select datos#>>'{0,0}' as id,datos#>>'{0,1}' as titulo, datos#>>'{0,2}' as modalidad,version from campeonato.secciones where nombre='__torneo'),
  lista as (select id,titulo,modalidad,version as revision,false as papelera,true as activo,null::timestamptz as fecha from actual where id<>'vacio'
    union all select libro#>>'{__torneo,0,0}',titulo,modalidad,revision,papelera,false,fecha from campeonato.ediciones
      where libro#>>'{__torneo,0,0}'<>(select id from actual) and ($1::boolean or not papelera))
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'title',titulo,'mode',modalidad,'revision',revision,'trash',papelera,'active',activo,'date',fecha)
    order by activo desc,fecha desc,id),'[]'::jsonb) as valor from lista`,[args.admin===true]],
    hoja:[`with actual as (select datos#>>'{0,0}' as id from campeonato.secciones where nombre='__torneo')
      select case when $1::text is null or id=$1 then
        (select jsonb_object_agg(nombre,datos) from campeonato.secciones where nombre<>'Visitas' and id<>'vacio')
      else (select libro from campeonato.ediciones where libro#>>'{__torneo,0,0}'=$1 and not papelera) end as valor from actual`,[args.id]],
    consulta:[`with actual as (select datos#>>'{0,0}' as id from campeonato.secciones where nombre='__torneo')
  select (case when $1::text is null or $1=id then
     (select datos from campeonato.secciones where nombre=$2::text and id<>'vacio')
    else (select libro->$2::text from campeonato.ediciones where libro#>>'{__torneo,0,0}'=$1 and not papelera)
  end) as valor from actual`,[args.id,args.name]],
    cambiar:['select campeonato.gestionar_edicion($1,$2,$3,$4) as valor',[args.action,args.id,args.revision,args.versiones]],
    estado:["select jsonb_build_object('title',datos#>>'{0,1}','mode',datos#>>'{0,2}','revision',(select sum(version) from campeonato.secciones)) valor from campeonato.secciones where nombre='__torneo'",[]],
    guardar:['select public.torneo_guardar($1,$2,$3) as valor',[args.deporte,args.cambios,args.versiones]],
    visita:['select public.torneo_visita($1,$2,$3) as valor',[args.dia,args.navegador,args.procedencia]],
    conteo:['select public.torneo_conteo() as valor',[]]
  };
  if(!Object.hasOwn(queries,name))throw Error('Consulta desconocida.');
  const [sql,values]=queries[name];
  try{
    const result=await db().query(sql,values);
    return result.rows[0].valor as T;
  }catch(e){
    if(e instanceof Error && 'code' in e && e.code==='40001')throw Error('version_conflict');
    throw Error('No se pudo consultar Supabase.');
  }
}
