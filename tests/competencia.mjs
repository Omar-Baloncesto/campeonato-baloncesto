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
for(const mode of ['Equipos'])for(const n of [4,5,6,7,8,9,10]){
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
      if(b.TablaPosiciones.some(r=>r[8]==='SORTEO PENDIENTE')){require('../app/lib/recalcular.ts').positions(b,true);sync(b);}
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

const {positions,apply,stats}=require('../app/lib/recalcular.ts');
const {daysIn,parseRoster,attendanceDays}=require('../app/lib/competencia.ts');
const {leerPlanilla}=require('../app/lib/planilla.ts');
function league(n,legs=2){
  const b=Object.fromEntries(Object.keys(sections).map(k=>[k,Array.from({length:4},()=>[])]));
  start(b,{mode:'Equipos',title:'Liga',start:'2027-03-01',time:'08:30',duration:75,days:7,legs,
    teams:Array.from({length:n},(_,i)=>({name:'Club '+i,city:'',players:Array.from({length:12},(_,j)=>(j===1?'00':j)+' Atleta '+i+' '+j).join('\n'),color:'#112233'}))},'new');
  return b;
}
function play(b,index,absent='',a=10,c=9,clear=false){
  const m=matches(b)[index-1];
  result(b,{stage:'Liga',index,date:toISO(m.date),time:m.time,points:[[String(a),'0','0','0',''],[String(c),'0','0','0','']],absent,clear});
}
for(let n=4;n<=10;n++)for(const legs of [1,2])test('Liga '+n+' × '+legs+' · descansos, ida, vuelta, última fecha, acta y corrección',()=>{
  const b=league(n,legs),rows=b.FIXTURE.slice(1),days=legs*(n-1+n%2);
  assert.equal(rows.length,n*(n-1)*legs/2);
  assert.equal(daysIn(b.EstadisticasJugadores),days);
  assert.equal(attendanceDays(b.AsistenciasJugadores),days);
  assert.equal(b.JUGADORES.length,12*n+1);
  assert.equal(new Set(rows.map(r=>[r[2],r[4]].join('|'))).size,rows.length);
  assert.equal(new Set(rows.map(r=>[r[2],r[4]].sort().join('|'))).size,n*(n-1)/2);
  for(let j=1;j<=days;j++){
    const used=rows.filter(r=>+r[1]===j).flatMap(r=>[r[2],r[4]]);
    assert.equal(used.length,n-n%2);assert.equal(new Set(used).size,used.length);
  }
  const m=rows.at(-1),act={partido:m[0],lados:[3,2].map(v=>({jugadores:['0','00','2','3','4'],canastas:[{numero:'00',valor:v}],periodos:[String(v),'0','0','0','']}))};
  apply(b,{planilla:act});normalizeRows(b);const first=structuredClone(b);
  apply(b,{planilla:act});normalizeRows(b);assert.deepEqual(b,first);
  assert.deepEqual(leerPlanilla(b,m),act);
  const block=b.EstadisticasJugadores.findIndex(r=>r[0]==='Equipo: '+m[2]),player=b.EstadisticasJugadores[block+4];
  assert.equal(player[days+2*(days+1)],'3');
  assert.equal(player[3*(days+1)+1],'3');
  const attend=b.AsistenciasJugadores.find(r=>r[0]===player[0]);assert.equal(attend[days+4],'100%');
  assert.equal(b.PuntosJugadores[2][8],'3');
  play(b,rows.length,'',0,0,true);assert.equal(player[3*(days+1)+1],'0');assert.equal(attend[days],'');
});
test('Límites de inscripción y dorsales',()=>{
  for(const n of [3,11])assert.throws(()=>league(n));
  assert.throws(()=>parseRoster('01 A','X'));assert.throws(()=>parseRoster('2 A\n2 B','X'));
  assert.equal(parseRoster('00 A\n0 B\n99 C','X').length,3);
});
test('Art. 20 y D.3 · 20–0, segundo W.O. y recuperación',()=>{
  const b=league(6);const team=b.FIXTURE[1][2];
  play(b,1,'A');assert.deepEqual(b.FIXTURE[1].slice(7,9),['0','20']);
  const line=()=>b.TablaPosiciones.find(r=>r[0]===team);assert.equal(line()[7],'0');
  const idx=b.FIXTURE.findIndex((r,i)=>i>1&&(r[2]===team||r[4]===team));
  play(b,idx,b.FIXTURE[idx][2]===team?'A':'B');assert.equal(line()[8],'DESCALIFICADO');
  assert.ok(b.TablaPosiciones.slice(1,7).every(r=>r[1]==='0'));
  play(b,idx,'',0,0,true);assert.equal(line()[1],'1');
});
test('Art. 21 · inferioridad conserva ventaja o adjudica 2–0 y otorga 1 punto',()=>{
  const b=league(5);play(b,1,'RA');assert.deepEqual(b.FIXTURE[1].slice(7,9),['0','2']);
  assert.equal(b.TablaPosiciones.find(r=>r[0]===b.FIXTURE[1][2])[7],'1');
  play(b,1,'RB');assert.deepEqual(b.FIXTURE[1].slice(7,9),['10','9']);
});
test('D.1 · un empate absoluto bloquea cruces y conserva el sorteo',()=>{
  const b=league(4);for(let i=1;i<b.FIXTURE.length;i++)play(b,i);
  assert.ok(matches(b).find(m=>m.stage==='Semifinal').blocked);
  positions(b,true);sync(b);const order=podium(b);assert.ok(!matches(b).find(m=>m.stage==='Semifinal').blocked);
  positions(b);sync(b);assert.deepEqual(podium(b),order);
});
test('D.2.1 · ejemplo de cuatro clubes',()=>{
  const b=league(4,1);
  const scores=[[100,55],[90,85],[75,80],[100,95],[80,75],[60,55]];
  for(const [i,[a,c]] of [[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]].entries()){
    const r=b.FIXTURE[i+1];r[2]='Club '+a;r[4]='Club '+c;[r[7],r[8]]=scores[i].map(String);
  }
  positions(b);assert.deepEqual(podium(b).map(r=>r[0]),[0,1,2,3].map(i=>'Club '+i));
});
test('Art. 8 · prórroga solo después de empate',()=>{
 const b=league(4);assert.throws(()=>play(b,1,'',12,12));
 assert.throws(()=>result(b,{stage:'Liga',index:1,date:'2027-03-01',time:'12:00',points:[['1','0','0','0','3'],['2','0','0','0','1']],absent:''}),/prórroga/);
 stats(b);
});

test('Eliminatorias con acta independiente y corrección sin afectar liga',()=>{
  const {gameRows,openSheet,playoffSheet}=require('../app/lib/formato.ts');
  const b=league(4,1);
  for(let i=1;i<b.FIXTURE.length;i++)play(b,i,'',i+10,8);
  positions(b,true);sync(b);
  const game=gameRows(b).find(r=>r[0].startsWith('KO-'));assert.ok(game);
  const acta=openSheet(b,game),before=structuredClone(b.EstadisticasJugadores);
  acta.lados=[2,3].map(v=>({jugadores:['00','0','2','3','4'],canastas:[{numero:'0',valor:v}],periodos:['0','0','0',String(v),'']}));
  acta.acta={'2-25':'Oficial','15-15':'P','7-9':'X'};
  playoffSheet(b,acta);playoffSheet(b,acta);
  assert.deepEqual(openSheet(b,game),acta);
  assert.deepEqual(b.EstadisticasJugadores,before);
  assert.deepEqual(matches(b).find(x=>x.stage==='Semifinal').scores,['2','3']);
});

const {decodePhoto,identify,fromPhoto,comparePhoto}=require('../app/lib/foto.ts');
function sample(b){
  const m=b.FIXTURE[1];
  return decodePhoto({fecha:m[5],juego:'',lados:[m[2],m[4]].map((equipo,i)=>({equipo,enJuego:'00 0 2 3 4',total:i?'2':'5',
    parciales:i?['2','0','0','0','']:['2','3','0','0',''],progresivo:i?'2:0':'2:0 5:00',faltas:'00:P1,P2',colectivas:'1 2 3 4'}))});
}
test('Foto · identificación por fecha, juego sin número, marcas y protección contra duplicados',()=>{
  const b=league(4),f=sample(b);assert.equal(identify(b,f).id,'P-1');
  assert.equal(comparePhoto(b,f,structuredClone(f)),'');
  const planilla=fromPhoto(b,f,'P-1');apply(b,{planilla});
  assert.equal(b.PLANILLA[15][14],'X');assert.equal(b.PLANILLA[16][16],'P2');
  assert.equal(b.PLANILLA[14][21],'0');assert.equal(b.PLANILLA[17][21],'00');
  assert.throws(()=>fromPhoto(b,f,'P-1'));assert.deepEqual(fromPhoto(b,f,'P-1',false,true),planilla);
});
test('Foto · lectura incierta, dorsal distinto, asistencia, marca omitida y corte de cuarto',()=>{
  const b=league(5),f=sample(b),g=structuredClone(f);
  assert.ok(comparePhoto(b,f));g.lados[0].progresivo='2:0 5:2';assert.ok(comparePhoto(b,f,g));
  for(const change of [{enJuego:'0 2 3 4'},{progresivo:'5:00'},{parciales:['1','4','0','0','']},{total:'4'}]){
    const v=structuredClone(f);Object.assign(v.lados[0],change);assert.throws(()=>fromPhoto(b,v,'P-1'));
  }
  assert.equal(identify(b,{...f,fecha:'01/01/2000'}),undefined);
});
test('Foto · equipos en orden inverso y doble cero',()=>{
  const b=league(10),f=sample(b);f.lados.reverse();
  const acta=fromPhoto(b,f,identify(b,f).id,true);
  assert.deepEqual(acta.lados[0].canastas,[{numero:'0',valor:2},{numero:'00',valor:3}]);
});

const {publicSheet}=require('../app/lib/papel.ts');
const {leerDot}=require('../app/lib/lectura-dot.ts');
test('Dot · distinguir la ida de la vuelta y no duplicar un mismo resultado',()=>{
 const b=league(6),f=sample(b);
 const ida=b.FIXTURE[1],vuelta=b.FIXTURE.find(r=>r[2]===ida[4]&&r[4]===ida[2]);
 assert.notEqual(ida[5],vuelta[5]);
 const lectura=leerDot(JSON.stringify(f));
 assert.throws(()=>fromPhoto(b,lectura,vuelta[0],true),/coinciden/);
 apply(b,{planilla:fromPhoto(b,lectura,ida[0])});
 assert.throws(()=>fromPhoto(b,lectura,ida[0]),/resultado/);
 lectura.fecha=vuelta[5];assert.equal(identify(b,lectura).id,vuelta[0]);
 const p=fromPhoto(b,lectura,vuelta[0],true);
 apply(b,{planilla:p});const totals=structuredClone(b.PuntosJugadores);
 apply(b,{planilla:p});assert.deepEqual(b.PuntosJugadores,totals);
 assert.equal(b.__torneo.filter(r=>r[0]===vuelta[0]).length,1);
 assert.deepEqual(vuelta.slice(7,9),['2','5']);
 assert.equal(publicSheet(b,'').id,vuelta[0]);
 assert.equal(publicSheet(b,ida[0]).sheet.cells[6228],'5');
});
test('Dot · rechazar fecha ambigua y partido que no coincide con el papel',()=>{
 const b=league(4),f=sample(b);
 const other=b.FIXTURE.find(r=>r[2]===f.lados[1].equipo&&r[4]===f.lados[0].equipo);
 assert.throws(()=>fromPhoto(b,{...f,fecha:'31/02/2027'},'P-1'));
 assert.throws(()=>fromPhoto(b,{...f,juego:'99'},'P-1'));
 assert.throws(()=>fromPhoto(b,f,'P-1',true));
 other[5]=f.fecha;assert.throws(()=>fromPhoto(b,f,'P-1'),/mismo día/);
 assert.throws(()=>leerDot('texto incompleto'));
});
test('Planilla pública · solo datos deportivos, incluye las marcas de asistencia',()=>{
 const b=league(4),f=sample(b);
 f.mesa=['Copa','Sitio','Privado'];f.lados[0].tecnico='Privado';
 const p=fromPhoto(b,f,'P-1');p.acta['15-0']='Privado';apply(b,{planilla:p});
 const view=publicSheet(b,'P-1');
 assert.equal(JSON.stringify(view).includes('Privado'),false);
 assert.equal(view.sheet.cells[1514],'X');assert.equal(view.sheet.cells[1421],'0');
 assert.equal(view.sheet.cells[1721],'00');assert.equal(view.sheet.cells[6228],'5');
 assert.equal(view.sheet.cells[6233],'2');assert.equal(view.sheet.cells[6426],b.FIXTURE[1][2]);
});
test('Nómina · corregir un dorsal conserva canastas, asistencia e historial',()=>{
 const b=league(4),m=b.FIXTURE[1],f=sample(b);apply(b,{planilla:fromPhoto(b,f,'P-1')});
 const id=b.EQUIPOS.find(t=>t[1]===m[2])[0];
 const i=b.JUGADORES.findIndex(p=>p[2]===id&&p[3]==='00'),row=b.JUGADORES[i].slice();row[3]='88';
 const before=structuredClone(b.PuntosJugadores);
 apply(b,{section:'JUGADORES',index:i,row});
 assert.deepEqual(b.PuntosJugadores,before);
 assert.equal(leerPlanilla(b,m).lados[0].canastas[1].numero,'88');
 assert.equal(publicSheet(b,'P-1').sheet.cells[1721],'88');
 const repeated=[...row];repeated[3]='0';assert.throws(()=>apply(b,{section:'JUGADORES',index:i,row:repeated}));
});

test('Dot · la guía cabe debajo de la foto sin omitir datos ni mezclarla con la planilla',()=>{
  const {pedido}=require('../app/lib/lectura-dot.ts');
  const {wrapGuide}=require('../app/lib/foto-local.ts');
  for(const width of [90,120,145]){
    const lines=wrapGuide(pedido,width,s=>s.length);
    assert.ok(lines.every(s=>s.length<=width));
    assert.equal(lines.join('').replaceAll(' ',''),pedido.replace(/\s/g,''));
  }
  assert.match(pedido,/Recibir lectura de Dot/);
  assert.match(pedido,/Detente antes de publicar/);
});

test('Dot · preparar Compartir nunca envía, respeta equipos que solo aceptan archivos y permite guardar',()=>{
  const {shareOptions}=require('../app/lib/foto-local.ts');
  const file=new File(['ejemplo'],'Planilla.jpg',{type:'image/jpeg'});
  const share=()=>assert.fail('No compartir antes de confirmar');
  const both={files:[file],text:'guía'};
  assert.deepEqual(shareOptions({share,canShare:()=>true},file,'guía'),both);
  assert.deepEqual(shareOptions({share,canShare:d=>!d.text},file,'guía'),{files:[file]});
  assert.equal(shareOptions({share,canShare:d=>!!d.text},file,'guía'),null);
  assert.equal(shareOptions({share,canShare:()=>{throw Error();}},file,'guía'),null);
  assert.equal(shareOptions({},file,'guía'),null);
});

test('Un nuevo campeonato empieza desde cero sin modificar el libro de la edición anterior',()=>{
  const original=Object.fromEntries(Object.keys(sections).map(k=>[k,Array.from({length:4},()=>[])]));
  const base={mode:'Equipos',title:'Edición anterior',start:'2027-01-01',time:'16:30',duration:75,days:7,limit:30,seconds:40,legs:1,size:4,
    teams:Array.from({length:4},(_,i)=>({name:'Anterior '+i,partner:'',goal:20,city:'',category:'',players:'7 Jugador anterior '+i,color:'#222222'}))};
  start(original,base,'edicion-anterior');
  const first=matches(original)[0];
  result(original,{stage:first.stage,index:first.index,date:toISO(first.date),time:require('../app/lib/competencia.ts').time24(first.time),points:[['10','2','3','2',''],['6','2','3','2','']],absent:''});
  normalizeRows(original);sync(original);
  assert.ok(matches(original).some(m=>m.done));
  const before=structuredClone(original),draft=structuredClone(original);
  start(draft,{...base,title:'Edición nueva',teams:base.teams.map((team,i)=>({...team,name:'Nuevo '+i,players:''}))},'edicion-nueva');
  assert.deepEqual(original,before);
  assert.equal(draft.__torneo[0][0],'edicion-nueva');
  assert.ok(matches(draft).every(m=>!m.done));
  assert.equal(draft.JUGADORES.length,1);
  assert.ok(draft.PLANILLA.every(row=>row.every(value=>value==='')));
  assert.ok(!JSON.stringify(draft).includes('Jugador anterior'));
});
