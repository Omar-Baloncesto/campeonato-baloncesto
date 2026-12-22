// node --test tests/acceso.mjs · solo consultas simuladas, sin conexión a Supabase
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const require=createRequire(import.meta.url);
const {NextRequest}=require('next/server');
require.extensions['.ts']=(mod,path)=>mod._compile(ts.transpileModule(
  readFileSync(path,'utf8').replace("import 'server-only';",''),
  {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}
).outputText,path);

const initial=randomUUID(),next=randomUUID();
process.env.TORNEO_ADMIN_PASSWORD=initial;
process.env.TORNEO_SUPABASE_URL='https://db.invalid';
let row={firma:randomUUID(),resumen:null},offline=false;
const photos=new Map();
const db=()=>({query:async(sql,values)=>{
  if(sql.includes('campeonato.fotos_planilla')){
    const [edicion,key,foto]=values;
    if(edicion!=='copa')return {rows:[]};
    const found=Array.from(photos.values()).find(x=>x.huella===key);
    if(sql.startsWith('insert')){
      if(found)return {rows:[]};
      const id=randomUUID(),fecha=new Date();
      photos.set(id,{id,fecha,huella:key,foto});
      return {rows:[{id,fecha}]};
    }
    if(sql.startsWith('delete')){photos.delete(key);return {rows:[]};}
    if(sql.includes('huella='))return {rows:found?[{id:found.id,fecha:found.fecha,ready:false}]:[]};
    if(sql.startsWith('select foto '))return {rows:photos.has(key)?[photos.get(key)]:[]};
    return {rows:Array.from(photos.values(),({id,fecha})=>({id,fecha,ready:false}))};
  }
  if(offline)throw Error('Sin conexión');
  if(sql.startsWith('select firma,resumen'))return {rows:[{...row}]};
  assert.match(sql,/update campeonato\.acceso_admin .* where id=1 and firma=\$2/);
  if(values[1]!==row.firma)return {rows:[]};
  row={firma:randomUUID(),resumen:values[0]};
  return {rows:[{...row}]};
}});
const pg=require.resolve('../app/lib/gestor-pg.ts');
require.cache[pg]={id:pg,filename:pg,loaded:true,exports:{db}};
const api=require('../app/api/gestion/route.ts');
const panel=require('../app/api/admin/verify/route.ts');
const auth=require('../app/lib/admin-auth.ts');
const origin='https://torneo.invalid',host='torneo.invalid';
function request(body,cookie='',from=origin){
  return new NextRequest(origin+'/api/gestion?sesion=1',{
    method:body?'POST':'GET',body:JSON.stringify(body),
    headers:{cookie,origin:from,host,'x-gestion':'1','content-type':'application/json'}
  });
}
const cookieOf=res=>res.headers.get('set-cookie').split(';')[0];
const check=async cookie=>(await api.GET(request(undefined,cookie))).status;
const change={action:'cambiarClave',actual:initial,nueva:next,repetida:next};

test('Acceso · requiere sesión, origen, clave actual, longitud y confirmación',async()=>{
  const login=await api.POST(request({password:initial}));
  assert.equal(login.status,200);
  const cookie=cookieOf(login);
  assert.equal(await api.POST(request(change)).then(r=>r.status),401);
  assert.equal((await api.POST(request(change,cookie,'https://otro.invalid'))).status,401);
  for(const invalid of [{actual:randomUUID()},{nueva:'corta',repetida:'corta'},{repetida:initial},
    {nueva:initial,repetida:initial},{nueva:' '.repeat(16),repetida:' '.repeat(16)}]){
    assert.equal((await api.POST(request({...change,...invalid},cookie))).status,400);
  }
  assert.equal(row.resumen,null);
  assert.equal(await check(cookie),200);
});

test('Acceso · un solo cambio simultáneo, renovación local y cierre de otras sesiones en los dos paneles',async()=>{
  const old=cookieOf(await api.POST(request({password:initial})));
  const other=cookieOf(await api.POST(request({password:initial})));
  const visits=await (await panel.POST(request({password:initial}))).json();
  assert(await auth.verifyToken(visits.token));
  assert(!auth.validSession(row,'gestion',visits.token));
  const results=await Promise.all([old,other].map(c=>api.POST(request(change,c))));
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  const success=results.find(r=>r.ok);
  assert.deepEqual(await success.json(),{ok:true});
  assert.match(row.resumen,/^s1:[0-9a-f]{32}:[0-9a-f]{128}$/);
  assert.equal(await check(cookieOf(success)),200);
  assert.equal(await check(old),401);
  assert.equal(await check(other),401);
  assert(!await auth.verifyToken(visits.token));
  for(const handler of [api,panel]){
    assert.equal((await handler.POST(request({password:initial}))).status,401);
    assert.equal((await handler.POST(request({password:next}))).status,200);
  }
  offline=true;
  assert.equal((await api.POST(request({password:initial}))).status,503);
  assert.equal(await check(cookieOf(success)),401);
  offline=false;
  const renewed=cookieOf(await api.POST(request({password:next})));
  const newer=randomUUID();
  const final=await api.POST(request({...change,actual:next,nueva:newer,repetida:newer},renewed));
  assert.equal(final.status,200);
  assert.equal(await check(renewed),401);
  assert.equal((await api.POST(request({password:newer}))).status,200);
});

test('Fotos · carga directa privada, consulta desde otra sesión, repetición y eliminación',async()=>{
  const fotos=require('../app/api/gestion/fotos/route.ts');
  const sharp=require('sharp');
  const image=await sharp({create:{width:1000,height:1300,channels:3,background:'white'}}).jpeg().toBuffer();
  const token=()=> 'gestion_baloncesto='+auth.issue(row,'gestion');
  const first=token();
  const photo=(method,cookie=first,id='',body,from=origin,edition='copa')=>new NextRequest(
    origin+'/api/gestion/fotos?torneo='+edition+(id?'&id='+id:''),{
      method,body,headers:{host,origin:from,cookie,'x-gestion':'1','content-type':'image/jpeg'}
    });
  assert.equal((await fotos.PUT(photo('PUT','','',image))).status,401);
  assert.equal((await fotos.PUT(photo('PUT',first,'',image,'https://otro.invalid'))).status,401);
  assert.equal((await fotos.PUT(photo('PUT',first,'',Buffer.from('texto')))).status,422);
  const saved=await fotos.PUT(photo('PUT',first,'',image));
  assert.equal(saved.status,201);
  const {id}=await saved.json();
  const again=await (await fotos.PUT(photo('PUT',first,'',image))).json();
  assert.equal(again.id,id);
  assert.equal(again.duplicate,true);
  const second=token();
  const items=(await (await fotos.GET(photo('GET',second))).json()).items;
  assert.equal(items.length,1);
  assert.equal(items[0].id,id);
  assert(!('foto' in items[0]));
  assert.equal((await fotos.GET(photo('GET','',id))).status,401);
  assert.equal((await fotos.GET(photo('GET',second,id,undefined,origin,'otro'))).status,404);
  const preview=await fotos.GET(photo('GET',second,id));
  assert.equal(preview.headers.get('content-type'),'image/jpeg');
  assert.match(preview.headers.get('cache-control'),/no-store/);
  assert.deepEqual(Buffer.from(await preview.arrayBuffer()),image);
  assert.equal((await fotos.DELETE(photo('DELETE','',id))).status,401);
  assert.equal((await fotos.DELETE(photo('DELETE',second,id))).status,200);
  assert.equal((await fotos.GET(photo('GET',second,id))).status,404);
});
