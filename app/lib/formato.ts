import type {Book} from './gestion-model';
import {type Setup,type Result,type Match,unique,validate,integer,slot,roundRobin,validateResult,dateText,blanks,manual} from './competencia';
import {positions,stats} from './recalcular';
import {partidoActual} from './planilla';

const six=[[[0,5],[1,4],[2,3]],[[1,3],[0,4],[2,5]],[[4,2],[5,3],[0,1]],[[3,0],[1,2],[4,5]],[[3,4],[0,2],[5,1]]];
const head=['EQUIPOS','1','2','3','4','TA','TOTAL'];
const emptySheet=()=>Array.from({length:68},()=>blanks(36));
const stages=(b:Book)=>/PLAY/i.test(b.TablaPosiciones[0][11])?['Play-in','Semifinal','Final']:['Semifinal','Final'];
export function start(b:Book,s:Setup,id:string){
  validate(s);
  const n=s.teams.length;
  integer(n,4,6,'La cantidad de equipos');integer(s.legs,1,2,'El número de vueltas');
  const rounds=n===6?structuredClone(six):roundRobin(n);
  if(s.legs===2)rounds.push(...rounds.map(day=>day.map(([a,c])=>[c,a])));
  const names=s.teams.map(x=>x.name.trim());
  unique([...names,'EQUIPOS']);
  b.__torneo=[[id,s.title.trim(),'Equipos',s.start]];
  b.EQUIPOS=[b.EQUIPOS[0]];b.JUGADORES=[b.JUGADORES[0]];
  b.FIXTURE=[b.FIXTURE[0]];b.PLANILLA=emptySheet();
  b.ListaEquipos=[['LISTA DE EQUIPOS'],...names.map((name,i)=>[String(i+1),name]),[],[...blanks(5),'PARTIDOS RONDA 1']];
  const headers=b.EstadisticasJugadores.slice(2,4);
  const columns=b.PuntosJugadores[1].slice(1,11);
  b.EstadisticasJugadores=[];b.AsistenciasJugadores=[];b.PuntosJugadores=[];
  const dates=blanks(10);rounds.forEach((_,i)=>dates[i]=slot(s,i,0)[0]);
  s.teams.forEach((e,i)=>{
    const key=String(i+1),title='Equipo: '+names[i];
    if(!/^#[a-f0-9]{6}$/i.test(e.color))throw Error('Elige el color de '+names[i]+'.');
    b.EQUIPOS.push([key,names[i],e.city,e.color,'TRUE',e.color]);
    const players=e.players.split(/\r?\n/).filter(x=>x.trim()).map(x=>{
      const parts=/^#?(\d{1,2})[.\s-]+(.+)$/.exec(x.trim());
      if(!parts)throw Error(names[i]+' · Escribe un dorsal y un nombre por línea, por ejemplo 7 Ana Pérez.');
      return [parts[1],parts[2].trim()];
    });
    if(players.length>12||new Set(players.map(p=>p[0])).size!==players.length)throw Error(names[i]+' admite hasta 12 jugadores con dorsales diferentes.');
    b.EstadisticasJugadores.push([],[title],...structuredClone(headers));
    b.AsistenciasJugadores.push([],[title],['',...dates,'Asistencia','Fechas','Asistencia'],['Jugador',...blanks(12),'Fracción','%']);
    b.PuntosJugadores.push([],[title,...columns]);
    for(let j=0;j<12;j++){
      const p=players[j];
      if(p)b.JUGADORES.push([String(b.JUGADORES.length),p[1],key,p[0],'','TRUE']);
      b.EstadisticasJugadores.push(p?[p[1],...blanks(34)]:[]);
      b.AsistenciasJugadores.push(p?[p[1],...blanks(14)]:[]);
      b.PuntosJugadores.push(p?[p[1],'0','0','0','0']:[]);
    }
    b.EstadisticasJugadores.push([...blanks(34),'0']);
    b.AsistenciasJugadores.push([],[]);
  });
  unique([...names,...b.JUGADORES.slice(1).map(r=>r[1])]);
  for(const suffix of ['de 1','de 2','de 3','Totales'])b.PuntosJugadores.push(['Jugador con más Puntos '+suffix]);
  rounds.forEach((games,i)=>{
    b.ListaEquipos.push([...blanks(5),dates[i]],[...blanks(5),...head]);
    games.forEach(([a,c],j)=>{
      b.FIXTURE.push(['P-'+b.FIXTURE.length,String(i+1),names[a],'vs',names[c],...slot(s,i,j),...blanks(5)]);
      for(const idx of [a,c])b.ListaEquipos.push([...blanks(5),names[idx],...blanks(6)]);
      b.ListaEquipos.push([]);
    });
  });
  const h=b.TablaPosiciones[0].slice(0,9);
  b.TablaPosiciones=[];
  (n===6?['PARTIDOS PLAY-IN','PARTIDOS SEMI FINAL','PARTIDO DE LA FINAL']:['PARTIDOS SEMI FINAL','PARTIDO DE LA FINAL']).forEach((title,i)=>{
    const rows=Array.from({length:9},()=>blanks(19));
    rows[0][11]=title;rows[1][11]=slot(s,rounds.length+i,0)[0];
    rows[2].splice(11,7,...head);
    for(const p of [3,6])rows[p][18]=slot(s,rounds.length+i,p===3?0:1)[1];
    b.TablaPosiciones.push(...rows);
  });
  b.TablaPosiciones[0].splice(0,9,...h);
  stats(b);positions(b);sync(b);
}
const winner=(t:string[][],i:number)=>+t[i][17]>+t[i+1][17]?t[i][11]:+t[i][17]<+t[i+1][17]?t[i+1][11]:'';
export function sync(b:Book,stage=''){
  const t=b.TablaPosiciones,play=stages(b).length===3;
  const ready=b.FIXTURE.slice(1).every(r=>r[11]||+r[7]||+r[8]);
  const seed=(i:number)=>ready?t[i][0]:'';
  function assign(i:number,a:string,c:string){
    if((t[i][11]!==a||t[i+1][11]!==c)&&(+t[i][17]||+t[i+1][17]))throw Error('El cambio altera un partido ya jugado. Primero anula el resultado de la fase posterior.');
    t[i][11]=a;t[i+1][11]=c;
  }
  if(manual(b)&&!['Play-in','Semifinal'].includes(stage))return;
  if(!manual(b)){
    assign(3,seed(play?3:1),seed(play?6:4));
    assign(6,seed(play?4:2),seed(play?5:3));
  }
  if(play&&(!manual(b)||stage==='Play-in')){
    assign(12,manual(b)?t[12][11]:seed(2),winner(t,3));assign(15,manual(b)?t[15][11]:seed(1),winner(t,6));
  }
  const k=play?12:3;
  assign(k+9,winner(t,k),winner(t,k+3));
}
const records=(b:Book)=>b.ListaEquipos.filter(r=>r[5]&&b.EQUIPOS.slice(1).some(t=>t[1]===r[5]));
function parts(r:string[]|undefined,offset:number){return blanks(5).map((_,i)=>r?.[offset+i]||'');}
export function matches(b:Book):Match[]{
  const list=records(b),out:Match[]=[];
  b.FIXTURE.forEach((r,index)=>{
    if(!index||!r[2]||!r[4])return;
    const done=!!(+r[7]||+r[8]||r[11]);
    out.push({stage:'Liga',index,key:r[0],label:'Jornada '+r[1]+' · '+r[0],home:r[2],away:r[4],date:r[5],time:r[6],done,
      scores:[r[7],r[8]],absent:r[11]?(/^RET/i.test(r[10])?'R':'')+(r[2]===r[11]?'A':'B'):'',
      points:[0,1].map(i=>done?parts(list[2*(index-1)+i],6):blanks(5))});
  });
  const t=b.TablaPosiciones;
  stages(b).forEach((stage,j)=>{
    for(const pos of stage==='Final'?[3]:[3,6]){
      const index=9*j+pos,a=t[index],c=t[index+1];
      if(!a||!c)continue;
      out.push({stage,index,label:stage+(stage==='Final'?'':pos===3?' · 1':' · 2'),home:a[11],away:c[11],blocked:!a[11]||!c[11],
        scores:[a[17],c[17]],done:!!(+a[17]||+c[17]),date:t[9*j+1][11],time:a[18]||'',points:[parts(a,12),parts(c,12)]});
    }
  });
  return out;
}
function erase(b:Book,m:string[]){
  const j=+m[1];
  b.__torneo=b.__torneo.filter((r,i)=>!i||r[0]!==m[0]);
  if(partidoActual(b)===m)b.PLANILLA=emptySheet();
  for(const name of [m[2],m[4]]){
    const a=b.AsistenciasJugadores.findIndex(r=>r[0]==='Equipo: '+name);
    const k=b.EstadisticasJugadores.findIndex(r=>r[0]==='Equipo: '+name);
    if(a<0||k<0)throw Error('Revisa la nómina de '+name+'.');
    b.AsistenciasJugadores[a+2][j]='';
    for(let i=3;i<15;i++){
      const row=b.EstadisticasJugadores[k+i],att=b.AsistenciasJugadores[a+i];
      if(row?.[0])for(const c of [0,11,22])row[j+c]='';
      if(att?.[0])att[j]='';
    }
  }
  stats(b);
}
export function result(b:Book,x:Result){
  validateResult(x,5);
  const m=matches(b).find(v=>v.stage===x.stage&&v.index===x.index);
  if(!m)throw Error('No se encontró el partido.');
  const league=x.stage==='Liga',absence=x.clear?'':x.absent;
  if(absence&&(!league||!['A','B','RA','RB'].includes(absence)))throw Error('Ausencia no válida.');
  const wo=absence.length===1;
  const p=x.clear?[blanks(5),blanks(5)]:wo?['A','B'].map(v=>[absence===v?'0':'20',...blanks(4)]):x.points;
  const played=p.flat().some(Boolean)||!!absence;
  const totals=p.map(r=>played?String(r.reduce((sum,v)=>sum+Number(v),0)):'');
  if(!x.clear&&m.done&&!played)throw Error('Usa Anular marcador para retirar un resultado.');
  if(played&&m.blocked)throw Error('Faltan equipos por clasificar.');
  if(played&&!absence&&(totals[0]===totals[1]||p.some(r=>!r.some(Boolean))))throw Error('Completa los dos marcadores y el desempate.');
  const date=dateText(x.date);
  if(league){
    const r=b.FIXTURE[x.index],list=records(b);
    const changed=totals.some((v,i)=>Number(v)!==Number(m.scores[i]))||absence!==m.absent||p.some((row,i)=>row.some((v,j)=>+v!==+m.points[i][j]));
    const hasDetail=b.__torneo?.slice(1).some(v=>v[0]===r[0])||b.AsistenciasJugadores.some((v,j,rows)=>v[0]==='Jugador'&&[m.home,m.away].some(n=>rows[j-2]?.[0]==='Equipo: '+n)&&+v[+r[1]]);
    if(x.clear)erase(b,r);
    else if(changed&&hasDetail)throw Error('Hay datos individuales. Corrige con Planilla o anula primero el partido para retirar esas estadísticas.');
    if(!date)throw Error('Indica la fecha del partido.');
    if(partidoActual(b)===r){b.PLANILLA[2][12]=date;b.PLANILLA[2][18]=x.time;}
    if(!changed&&!x.clear&&m.done){
      r[5]=date;r[6]=x.time;
      for(const name of [m.home,m.away]){
        const k=b.AsistenciasJugadores.findIndex(v=>v[0]==='Equipo: '+name);
        if(k>=0)b.AsistenciasJugadores[k+1][+r[1]]=date;
      }
      if(b.FIXTURE.findIndex(v=>v[1]===r[1])===x.index)b.ListaEquipos[b.ListaEquipos.indexOf(list[(x.index-1)*2])-2][5]=date;
      return;
    }
    r.splice(5,7,date,x.time,...totals,played?String(+totals[0]- +totals[1]):'',absence?wo?'W.O.':'RETIRO':'',absence?absence.endsWith('A')?m.home:m.away:'');
    for(const side of [0,1]){
      const line=list[2*(x.index-1)+side];
      if(line?.[5]!==r[2+side*2])throw Error('Revisa el orden de los equipos.');
      line.splice(6,6,...p[side],totals[side]);
      const a=b.AsistenciasJugadores.findIndex(v=>v[0]==='Equipo: '+line[5]);
      if(a>=0)b.AsistenciasJugadores[a+1][+r[1]]=date;
    }
    const first=b.FIXTURE.findIndex(v=>v[1]===r[1]);
    if(first===x.index)b.ListaEquipos[b.ListaEquipos.indexOf(list[(first-1)*2])-2][5]=date;
    positions(b);
  }else{
    const t=b.TablaPosiciones;
    t[9*Math.floor(x.index/9)+1][11]=date;t[x.index][18]=x.time;
    for(const i of [0,1])t[x.index+i].splice(12,6,...p[i],totals[i]);
  }
  sync(b,x.stage);
}
export function champion(b:Book){return winner(b.TablaPosiciones,stages(b).length===3?21:12);}
export function addPlayers(b:Book,id:string,lines:string){
  const team=b.EQUIPOS.slice(1).find(r=>r[0]===id&&r[1]);
  if(!team||!lines?.trim())throw Error('Elige un equipo e indica el dorsal y nombre de cada jugador.');
  const title='Equipo: '+team[1],rows=b.JUGADORES.slice(1).filter(r=>r[2]===id&&r[1]);
  const incoming=lines.split(/\r?\n/).filter(v=>v.trim()).map(line=>{
    const parts=/^#?(\d{1,2})[.\s-]+(.+)$/.exec(line.trim());
    if(!parts)throw Error('Escribe un dorsal y nombre por línea.');
    return [parts[1],parts[2].trim()];
  });
  unique([...b.EQUIPOS,...b.JUGADORES].slice(1).filter(r=>r[1]).map(r=>r[1]).concat(incoming.map(p=>p[1])));
  const numbers=[...rows.map(r=>r[3]),...incoming.map(p=>p[0])];
  if(numbers.length>12||new Set(numbers).size!==numbers.length)throw Error('Usa dorsales distintos y un máximo de 12 jugadores por equipo.');
  for(const [number,name] of incoming){
    for(const [table,offset] of [[b.EstadisticasJugadores,3],[b.AsistenciasJugadores,3],[b.PuntosJugadores,1]] as const){
      const start=table.findIndex(r=>r[0]===title);
      const line=table.slice(start+offset,start+offset+12).find(r=>!r[0]);
      if(start<0||!line)throw Error('Revisa los espacios del equipo en estadísticas y asistencias.');
      line[0]=name;
    }
    b.JUGADORES.push([String(Math.max(0,...b.JUGADORES.map(r=>Number(r[0])||0))+1),name,id,number,'','TRUE']);
  }
  stats(b);
}
export function podium(b:Book){return b.TablaPosiciones.slice(1,7).filter(r=>r[0]).map(r=>[r[0],r[7]+' pts · '+r[1]+' PJ']);}
