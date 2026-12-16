import {change,numbers,rename,type Book,type Edit} from './gestion-model';
import {procesar,type Planilla} from './planilla';

const sum=(row:string[],from:number,end:number)=>row.slice(from,end).reduce((a,x)=>a+(Number(x)||0),0);
const place=['PRIMERO','SEGUNDO','TERCERO','CUARTO','QUINTO','SEXTO','SÉPTIMO','OCTAVO'];
function table(teams:string[],games:string[][]){
  const totals=teams.map(team=>({team,pj:0,w:0,pts:0,pf:0,pa:0}));
  for(const r of games){
    const a=totals.find(t=>t.team===r[2]), b=totals.find(t=>t.team===r[4]);
    if(!a||!b||(!r[10]&&!r[11]&&!(+r[7]||+r[8])))continue;
    const absent=r[11],wo=!!absent&&!/^RET/i.test(r[10]||'');
    for (const [t,own,other] of [[a,7,8],[b,8,7]] as const){
      const win=absent?absent!==t.team:+r[own]>+r[other];
      t.pj++;t.w+=Number(win); t.pts+=win?2:absent?0:1;
      t.pf+=wo?(win?20:0):(+r[own]||0);
      t.pa+=wo?(win?0:20):(+r[other]||0);
    }
  }
  return totals;
}
type Total=ReturnType<typeof table>[number];
const diff=(a:Total)=>a.pf-a.pa;
const display=(a:Total)=>[a.team,a.pj,a.w,a.pj-a.w,a.pf,a.pa,diff(a)].map(String);

export function positions(book:Book){
  const fixtures=book.FIXTURE.slice(1), teams=book.EQUIPOS.slice(1).map(r=>r[1]).filter(Boolean);
  const all=table(teams,fixtures).sort((a,b)=>b.pts-a.pts);
  const tie:string[][]=[];
  const ordered:Total[]=[];
  for(const points of new Set(all.map(t=>t.pts))){
    const group=all.filter(t=>t.pts===points);
    if(group.length<2){ordered.push(...group);continue;}
    const head=table(group.map(t=>t.team),fixtures);
    const index=(a:Total)=>head.find(t=>t.team===a.team)!;
    group.sort((a,b)=>index(b).w-index(a).w||diff(index(b))-diff(index(a))||
      index(b).pf-index(a).pf||diff(b)-diff(a)||b.pf-a.pf||a.team.localeCompare(b.team,'es'));
    ordered.push(...group);
    if(tie.length)tie.push([]);
    tie.push(book.EquiposEmpatados[0]||['EQUIPOS','PJ','PG','PP','PUNTOS ANOTADOS','PUNTOS RECIBIDOS','DIFERENCIA','ORDEN DESEMPATE']);
    group.forEach((t,i)=>tie.push([...display(index(t)),(i+1)+'°'+(i===0?' (Mejor)':'')]));
    tie.push([new Set(head.map(t=>t.w)).size===head.length?'Criterio FIBA aplicado: PG directo entre los empatados':'Criterio FIBA aplicado: victorias, diferencia y anotaciones entre empatados. Luego diferencia y anotaciones generales.'],
      ['Equipos empatados en '+points+' puntos de clasificación']);
  }
  book.EquiposEmpatados=tie.length?tie:[book.EquiposEmpatados[0]];
  const rows=book.TablaPosiciones;
  for(let i=1;i<rows.length;i++)if(rows[i][0])rows[i].splice(0,9,...Array(9).fill(''));
  ordered.forEach((t,i)=>{
    const r=rows[i+1]??=[];
    r.splice(0,9,...display(t),String(t.pts),place[i]||String(i+1));
  });
}

export function stats(book:Book){
  const totals=new Map<string,string[]>();
  const attendance=new Map<string,number>();
  const stats=book.EstadisticasJugadores;
  for(let i=0;i<stats.length;i++){
    const r=stats[i];
    if(!r[0] && r[34]!==undefined && !r[11]) {
      r[34]=String(stats.slice(Math.max(0,i-12),i).reduce((n,r)=>n+(+r[34]||0),0));continue;
    }
    if(!r[0]||r[0]==='Jugador'||r[0].startsWith('Equipo:'))continue;
    for(const c of [11,22,33])r[c]=String(sum(r,c-10,c));
    r[34]=String(+r[11]+ +r[22]+ +r[33]);
    totals.set(r[0],[r[11],r[22],r[33],r[34]]);
  }
  let count=0;
  for(const r of book.AsistenciasJugadores){
    if(r[0]==='Jugador'){count=sum(r,1,11);continue;}
    if(!r[0]||r[0].startsWith('Equipo:'))continue;
    const attended=sum(r,1,11);
    r[11]=String(attended);r[12]=String(count);r[13]=attended+'/'+count;
    r[14]=(count?Math.round(100*attended/count):0)+'%';
    attendance.set(r[0],attended);
  }
  const pts=book.PuntosJugadores;
  for(const r of pts){
    const record=totals.get(r[0]);
    if(record)r.splice(1,4,...record);
    if(/^Jugador con más Puntos/.test(r[0])){
      const j=Number(r[0].match(/\d/)?.[0]||4)-1;
      const top=[...totals].sort((a,b)=>+b[1][j]- +a[1][j])[0];
      if(top){r[1]=top[0];r[4]=top[1][j];}
    }
  }
  const list=[...totals].map(([n,v])=>({n,points:+v[3],games:attendance.get(n)||0}))
    .filter(t=>t.points>0).sort((a,b)=>b.points-a.points);
  for(let i=2;i<Math.max(pts.length,list.length+2);i++){
    const r=pts[i]??=[], item=list[i-2];
    if(!item){if(r[7])r.splice(7,4);continue;}
    while(r.length<7)r.push('');
    r.splice(7,4,item.n,String(item.points),String(item.games),item.games?(item.points/item.games).toFixed(1).replace('.',','):'0');
  }
}

export function apply(book:Book,edit:Edit & {planilla?:Planilla}){
  if(edit.planilla){
    procesar(book,edit.planilla);stats(book);positions(book);return;
  }
  const {section:s,index:i}=edit;
  const before=change(book,edit),r=book[s][i];
  if((s==='EQUIPOS'||s==='JUGADORES')&&i>0) {
    if(before[1]&&!r[1])throw Error('Para conservar el historial, cambia Activo a FALSE.');
    if(r[1]&&before[1]!==r[1]&&book[s].some((v,j)=>j!==i&&v[1]===r[1]))throw Error('El nombre ya está en uso.');
    rename(book,before[1],r[1]);
  }
  if(s==='ListaEquipos'&&i>0&&r[5]&&book.EQUIPOS.some(t=>t[1]===r[5])){
    numbers(r,[6,7,8,9,10]);r[11]=String(sum(r,6,11));
    const scores=book.ListaEquipos.filter(row=>row[5]&&book.EQUIPOS.slice(1).some(t=>t[1]===row[5]));
    const n=scores.indexOf(r),match=book.FIXTURE[Math.floor(n/2)+1];
    if(!match||match[n%2?4:2]!==r[5]) throw Error('El orden de los equipos no coincide con el partido.');
    match[n%2?8:7]=r[11];match[9]=String((+match[7]||0)-(+match[8]||0));positions(book);
  }
  if(s==='FIXTURE'&&i>0){
    if(before[0]&&(!r.length||r[0]!==before[0]||r[2]!==before[2]||r[4]!==before[4]||r[1]!==before[1])&&(before[7]||before[8]))throw Error('Conserva el partido ya jugado. Corrige el marcador o la planilla.');
    if(r.length){
      numbers(r,[1,7,8]);
      if(!r[0]||!r[2]||!r[4]||r[2]===r[4])throw Error('Indica el partido y dos equipos diferentes.');
      if(![r[2],r[4]].every(team=>book.EQUIPOS.slice(1).some(t=>t[1]===team)))throw Error('Ambos equipos deben estar registrados.');
      if(!+r[1]||+r[1]>10)throw Error('Indica una jornada de 1 a 10.');
      if(before[5]!==r[5]&&r[5]){
        const [d,m,y]=r[5].split('/').map(Number);
        const date=new Date(Date.UTC(y,m-1,d));
        if(date.getUTCFullYear()!==y||date.getUTCMonth()!==m-1||date.getUTCDate()!==d)throw Error('Indica una fecha válida en formato día/mes/año.');
        if((i-1)%3===0&&book.ListaEquipos[9+11*((i-1)/3)])book.ListaEquipos[9+11*((i-1)/3)][5]=String(d).padStart(2,'0')+'/'+String(m).padStart(2,'0')+'/'+y;
      }
      if(book.FIXTURE.some((t,j)=>j!==i&&r[0]===t[0]))throw Error('El ID de partido ya existe.');
      if((r[10]||r[11])&&![r[2],r[4]].includes(r[11]))throw Error('Selecciona el equipo ausente.');
      if(!r[11]&&((!!r[7]!==!!r[8])||(+r[7]>0&&+r[7]===+r[8])))throw Error('Comprueba los dos marcadores. Un partido terminado no puede quedar empatado.');
      r[9]=String((+r[7]||0)-(+r[8]||0));
    }
    positions(book);
  }
  if(s==='TablaPosiciones'&&r[11]&&book.EQUIPOS.slice(1).some(t=>t[1]===r[11])){
    numbers(r,[12,13,14,15,16]);r[17]=String(sum(r,12,17));
  }
  if(s==='EstadisticasJugadores'||s==='AsistenciasJugadores'){
    if(r[0]&&!r[0].startsWith('Equipo:')&&r[0]!=='Jugador') {
      if(s==='AsistenciasJugadores'&&r.slice(1,11).some(v=>v&&!['0','1'].includes(v)))throw Error('Usa 1 para asistencia y 0 para ausencia.');
      numbers(r,s==='AsistenciasJugadores'?[1,2,3,4,5,6,7,8,9,10]:Array.from({length:33},(_,j)=>j+1));
    }
    stats(book);
  }
  if(s==='PLANILLA'&&i>=55&&i<60)for(const c of [28,33]){
    book.PLANILLA[62][c]=String(book.PLANILLA.slice(55,60).reduce((n,row)=>n+sum(row,c,c+2),0));
  }
}
