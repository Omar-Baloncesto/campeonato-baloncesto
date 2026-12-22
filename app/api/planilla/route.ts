import {rpc,type Book} from '../../lib/torneo-db';
import {publicSheet} from '../../lib/papel';
export const dynamic='force-dynamic';
export async function GET(request:Request){
  const params=new URL(request.url).searchParams;
  const id=params.get('torneo'),game=params.get('partido')||'';
  if((id&&id.length>90)||game.length>30)return Response.json({error:'Selección inválida.'},{status:400});
  try{
    const book=await rpc<Book|null>('hoja',{id});
    if(!book||!book.__torneo)return Response.json({error:'Campeonato no disponible.'},{status:404});
    return Response.json(publicSheet(book,game),{headers:{'Cache-Control':'no-store'}});
  }catch{return Response.json({error:'No se puede consultar la planilla. Inténtalo de nuevo.'},{status:503});}
}
