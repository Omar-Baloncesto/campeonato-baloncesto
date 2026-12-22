import 'server-only';
import {db,queryTorneo} from './gestor-pg';

export const sport = 'baloncesto';
export const connected = Boolean(process.env.TORNEO_SUPABASE_URL);
export type Section = {name:string; version:number; rows:string[][]};
export type Book = Record<string,string[][]>;
export type State = {sport:string; digest:string; sections:Section[]};

export async function rpc<T>(name:string, args:Record<string,unknown>):Promise<T> {
  if(process.env.TORNEO_DB_PASSWORD || process.env.TORNEO_POOLER_HOST) return queryTorneo<T>(name,args);
  const base = process.env.TORNEO_SUPABASE_URL;
  const key = process.env.TORNEO_SUPABASE_SECRET;
  if (!base || !key) throw Error('Falta la conexión a Supabase');
  const headers:Record<string,string> = {'Content-Type':'application/json', apikey:key};
  if(key.startsWith('eyJ')) headers.Authorization = 'Bearer '+key;
  const response = await fetch(base.replace(/\/$/,'')+'/rest/v1/rpc/torneo_'+name, {
    method:'POST', headers, body: JSON.stringify(args),cache:'no-store',signal:AbortSignal.timeout(12000)
  });
  if (!response.ok) {
    const detail = await response.json().catch(()=>null);
    if(detail?.code === '40001') throw Error('version_conflict');
    throw Error('Supabase no respondió correctamente ('+response.status+')');
  }
  const text = await response.text();
  return JSON.parse(text || 'null') as T;
}

export async function readState(seccion:string|null=null):Promise<State> {
  const data=await rpc<State>('leer',{deporte:sport,seccion});
  if (data?.sport !== sport || !Array.isArray(data.sections)) throw Error('Proyecto de campeonato incorrecto o vacío');
  return data;
}

export async function rowsFor(name:string, range?:string,id:string|null=null):Promise<string[][]|null> {
  const rows=process.env.TORNEO_DB_PASSWORD?await rpc<string[][]|null>('consulta',{id,name}):
    id?null:(await readState(name)).sections[0].rows;
  if(!rows)return null;
  if(!range) return rows;
  const m=/^([A-Z]+)(\d+)?(?::([A-Z]+)(\d+)?)?$/.exec(range.toUpperCase());
  if(!m) throw Error('Rango no admitido');
  const col=(v:string)=>Array.from(v).reduce((n,c)=>n*26+c.charCodeAt(0)-64,0);
  const start=Number(m[2]||1)-1, end=m[3]?Number(m[4]||rows.length):start+1;
  return rows.slice(start,end).map(r=>r.slice(col(m[1])-1,col(m[3]||m[1])));
}

export async function commit(before:State, next:Book,acta?:string[][]) {
  const cambios:Book={};
  const versiones:Record<string,number>={};
  for (const s of before.sections) {
    versiones[s.name]=s.version;
    if (JSON.stringify(s.rows)!==JSON.stringify(next[s.name])) cambios[s.name]=next[s.name];
  }
  if(acta&&process.env.TORNEO_DB_PASSWORD){
    // Una sola transacción para el resultado y la copia que se exportará, incluso si Google está caído.
    const [edicion,titulo]=next.__torneo[0];
    try{
      await db().query('with guardado as materialized (select public.torneo_guardar($1,$2,$3) as revision) insert into campeonato.actas_pdf(edicion,titulo,partido,datos) select $4,$5,$6,$7::jsonb from guardado',
        [sport,cambios,versiones,edicion,titulo,acta[3][4],JSON.stringify(acta)]);
      return 1;
    }catch(e){
      if(e instanceof Error&&'code' in e&&e.code==='40001')throw Error('version_conflict');
      throw Error('No se pudo guardar la planilla.');
    }
  }
  return rpc<number>('guardar',{deporte:sport,cambios,versiones});
}
