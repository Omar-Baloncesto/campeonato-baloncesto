import {connected,rpc} from '../../lib/torneo-db';
export const dynamic='force-dynamic';
export async function GET(){
  if(!connected)return Response.json({});
  try{return Response.json(await rpc('estado',{}),{headers:{'Cache-Control':'no-store'}});}
  catch{return Response.json({},{status:503});}
}
