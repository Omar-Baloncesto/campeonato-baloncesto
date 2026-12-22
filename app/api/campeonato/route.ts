import {connected,rpc} from '../../lib/torneo-db';
export const dynamic='force-dynamic';
export async function GET(){
  if(!connected)return Response.json({});
  try{
    const [state,editions]=await Promise.all([rpc<{title:string;mode:string;revision:number}>('estado',{}),
      rpc<import('../../lib/competencia').Archive[]>('archivo',{})]);
    return Response.json({...state,editions:editions.filter(a=>!a.trash).map(({id,title,active,date,revision})=>({id,title,active,date,revision}))},
      {headers:{'Cache-Control':'no-store'}});
  }
  catch{return Response.json({},{status:503});}
}
