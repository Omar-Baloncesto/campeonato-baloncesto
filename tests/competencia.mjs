// Ejecutar con node --test tests/competencia.mjs
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const require=createRequire(import.meta.url);
require.extensions['.ts']=(mod,path)=>mod._compile(ts.transpileModule(readFileSync(path,'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
}).outputText,path);
const {start,matches,result,sync,podium,champion}=require('../app/lib/formato.ts');
const {toISO,normalizeRows}=require('../app/lib/competencia.ts');
const {sections}=require('../app/lib/gestion-model.ts');
const ball=true;
for(const mode of ['Equipos'])for(const n of [4,5,6]){
  test(mode+' · '+n+' inscripciones',()=>{
    const b=Object.fromEntries(Object.keys(sections).map(k=>[k,Array.from({length:4},()=>[])]));
    const setup={mode,title:'Copa',start:'2027-01-01',time:'16:30',duration:75,days:7,limit:30,seconds:40,legs:2,size:4,
      teams:Array.from({length:n},(_,i)=>({name:'Equipo '+i,partner:mode==='Parejas'?'Otro '+i:'',goal:20,city:'',category:'Primera',players:'7 Nombre '+i,color:'#222222'}))};
    assert.throws(()=>start(structuredClone(b),{...setup,teams:[setup.teams[0],...setup.teams]},'test'));
    start(b,setup,'test');
    normalizeRows(b);
    function score(m,a='12',c='6',clear=false){
      result(b,{stage:m.stage,index:m.index,date:toISO(m.date),time:m.time,points:ball?[[a,'2','3','2',''],[c,'2','3','2','']]:[[a,'3'],[c,'3']],absent:'',clear});
      normalizeRows(b);sync(b);
    }
    const first=matches(b)[0];
    score(first);score(first,'3','7');assert.ok(matches(b)[0].done);
    score(first,'','',true);assert.ok(!matches(b)[0].done);
    for(let i=0;i<matches(b).length;i++){
      const next=matches(b).find(v=>!v.done&&!v.blocked);
      assert.ok(next);score(next);
    }
    assert.ok(matches(b).every(v=>v.done));assert.ok(champion(b));assert.equal(podium(b).length,n);
    const final=matches(b).at(-1),old=champion(b);
    score(final,'2','7');assert.notEqual(champion(b),old);
    assert.throws(()=>score(matches(b).at(-2),'1','6',true));
    start(b,setup,'again');assert.ok(!champion(b));
  });
}
