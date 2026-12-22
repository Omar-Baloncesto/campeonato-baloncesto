import 'server-only';
import {db} from './gestor-pg';
import {exportActa} from './acta-google';

export async function archiveIndex(){
  if(!process.env.TORNEO_DB_PASSWORD)return [];
  const list=await db().query(`select id::text, titulo, partido, creado, datos#>>'{2,12}' as fecha,
    datos#>>'{0,3}' as local,datos#>>'{0,24}' as visitante,datos#>>'{62,28}' as a,datos#>>'{62,33}' as b,
    archivado is not null as listo from campeonato.actas_pdf order by creado desc,id desc`);
  return list.rows;
}
export async function getPdf(id:string){
  if(!/^\d{1,18}$/.test(id)||!process.env.TORNEO_DB_PASSWORD)return;
  const {rows:[row]}=await db().query('select partido,pdf from campeonato.actas_pdf where id=$1 and archivado is not null',[id]);
  if(!row?.pdf)return;
  return new Response(new Uint8Array(row.pdf),{headers:{
    'Content-Type':'application/pdf','Cache-Control':'private, no-store',
    'Content-Disposition':'attachment; filename="Planilla-'+String(row.partido).replace(/[^a-zA-Z0-9-]/g,'')+'-'+id+'.pdf"'}});
}
export async function archiveNext(){
  if(!process.env.TORNEO_DB_PASSWORD)return false;
  const client=await db().connect();
  try{
    await client.query('begin');
    // Bloquear la primera fila, sin saltarla. El archivo más antiguo se termina antes de abrir el siguiente.
    const {rows:[row]}=await client.query('select id,datos,original from campeonato.actas_pdf where pdf is null order by id limit 1 for update nowait');
    if(row){
      const pdf=await exportActa(row.datos,row.original);
      await client.query('update campeonato.actas_pdf set pdf=$1,archivado=now() where id=$2 and pdf is null',[pdf,row.id]);
    }
    await client.query('commit');
    return !!row;
  }catch(e){
    await client.query('rollback').catch(()=>{});
    throw e;
  }finally{client.release();}
}
