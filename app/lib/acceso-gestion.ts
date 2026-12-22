import type {NextRequest} from 'next/server';
import {access,validSession} from './admin-auth';
import {sport} from './torneo-db';
export const cookie='gestion_'+sport;
export async function authorized(req:NextRequest){
  const token=req.cookies.get(cookie)?.value;
  if(!token)return false;
  const account=await access().catch(()=>null);
  return !!account&&validSession(account,'gestion',token);
}
export function sameOrigin(req:NextRequest){
  const origin=req.headers.get('origin');
  if(!origin || req.headers.get('x-gestion')!=='1') return false;
  const secure=req.nextUrl.protocol==='https:' || req.headers.get('x-forwarded-proto')==='https';
  return origin===(secure?'https://':'http://')+req.headers.get('host');
}
