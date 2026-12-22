import { NextResponse } from 'next/server';
import {issue,visitLogin,visitsAccess} from '../../../lib/admin-auth';

export const dynamic = 'force-dynamic';

export async function POST(request:Request){
  const body=await request.json().catch(()=>null);
  if(typeof body?.password!=='string')return NextResponse.json({success:false,error:'bad_request'},{status:400});
  try{
    const account=await visitsAccess();
    if(!account)return NextResponse.json({success:false,error:'admin_password_not_configured'},{status:503});
    if(!await visitLogin(account,body.password))
      return NextResponse.json({success:false,error:'invalid_password'},{status:401});
    return NextResponse.json({success:true,token:issue(account,'visitas')},{headers:{'Cache-Control':'private, no-store'}});
  }catch{
    return NextResponse.json({success:false,error:'server_error'},{status:503});
  }
}
