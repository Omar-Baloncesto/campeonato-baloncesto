import {change,numbers,rename,type Book,type Edit} from './gestion-model';
import {procesar,type Planilla} from './planilla';

import {daysIn,disqualified} from './competencia';
const sum=(row:string[],from:number,end:number)=>row.slice(from,end).reduce((a,x)=>a+(Number(x)||0),0);
const place=['PRIMERO','SEGUNDO','TERCERO','CUARTO','QUINTO','SEXTO','SÉPTIMO','OCTAVO','NOVENO','DÉCIMO'];
function table(teams:string[],games:string[][]){
  const totals=teams.map(team=>({team,pj:0,w:0,pts:0,pf:0,pa:0}));
  for(const r of games){
    const a=totals.find(t=>t.team===r[2]), b=totals.find(t=>t.team===r[4]);
    if(!a||!b||(!r[10]&&!r[11]&&!(+r[7]||+r[8])))continue;
    const absent=r[11],wo=!!absent&&!/^RET/i.test(r[10]||'');
    for (const [t,own,other] of [[a,7,8],[b,8,7]] as const){
      const win=absent?absent!==t.team:+r[own]>+r[other];
      t.pj++;t.w+=Number(win); t.pts+=win?2:wo?0:1;
      t.pf+=wo?(win?20:0):(+r[own]||0);
      t.pa+=wo?(win?0:20):(+r[other]||0);
    }
  }
  return totals;
}
type Total=ReturnType<typeof table>[number];
const diff=(a:Total)=>a.pf-a.pa;
const display=(a:Total)=>[a.team,a.pj,a.w,a.pj-a.w,a.pf,a.pa,diff(a)].map(String);

// D.1.3–4. Cuando se separa un equipo se recalcula la minitabla del subgrupo.
export function positions(book:Book,draw=false){
  const out=disqualified(book.FIXTURE);
  const fixtures=book.FIXTURE.slice(1).filter(r=>!out.has(r[2])&&!out.has(r[4]));
  const teams=book.EQUIPOS.slice(1).map(r=>r[1]).filter(t=>t&&!out.has(t));
  const final=fixtures.length>0&&fixtures.every(r=>+r[7]||+r[8]||r[11]);
  const all=table(teams,fixtures).sort((a,b)=>b.pts-a.pts);
  const tie:string[][]=[],ordered:Total[]=[],pending=new Set<string>();
  const header=book.EquiposEmpatados[0]?.length?book.EquiposEmpatados[0]:['EQUIPOS','PJ','PG','PP','PUNTOS ANOTADOS','PUNTOS RECIBIDOS','DIFERENCIA','ORDEN DESEMPATE'];
  const previous:string[][]=JSON.parse(book.__torneo?.[0]?.[4]||'[]'),lots:string[][]=[];
  function rank(group:Total[],notes:string[]):Total[]{
    if(group.length<2)return group;
    const mini=table(group.map(t=>t.team),fixtures);
    const criteria=['puntos entre empatados','diferencia directa','anotación directa','diferencia general','anotación general'];
    const keys=group.map((t,i)=>[mini[i].pts,diff(mini[i]),mini[i].pf,diff(t),t.pf]);
    for(let k=0;k<criteria.length;k++){
      const values=[...new Set(keys.map(v=>v[k]))].sort((a,b)=>b-a);
      if(values.length===1)continue;
      notes.push(group.map(t=>t.team).join(' / ')+' · '+criteria[k]);
      return values.flatMap(v=>rank(group.filter((_,i)=>keys[i][k]===v),notes));
    }
    let order=previous.find(a=>a.length===group.length&&group.every(t=>a.includes(t.team)));
    if(!order&&draw&&final){
      order=group.map(t=>t.team);
      for(let i=order.length-1;i>0;i--){
        const j=Math.floor(crypto.getRandomValues(new Uint32Array(1))[0]/4294967296*(i+1));
        [order[i],order[j]]=[order[j],order[i]];
      }
    }
    if(order&&final){
      lots.push(order);notes.push('Sorteo registrado · '+order.join(' → '));
      return order.map(name=>group.find(t=>t.team===name)!);
    }
    if(final)group.forEach(t=>pending.add(t.team));
    notes.push(final?'Sorteo pendiente · '+group.map(t=>t.team).join(', '):'Empate provisional hasta el cierre de la liga.');
    return group;
  }
  for(const points of new Set(all.map(t=>t.pts))){
    const group=all.filter(t=>t.pts===points);
    if(group.length<2){ordered.push(...group);continue;}
    const notes:string[]=[],resolved=rank(group,notes);
    ordered.push(...resolved);
    if(tie.length)tie.push([]);
    tie.push(header);
    table(resolved.map(t=>t.team),fixtures).forEach((t,i)=>tie.push([...display(t),pending.has(t.team)?'Sorteo pendiente':(i+1)+'°']));
    tie.push(['Empate a '+points+' puntos de clasificación'],...notes.map(s=>[s]));
  }
  if(book.__torneo?.[0]&&(lots.length||book.__torneo[0][4]))book.__torneo[0][4]=JSON.stringify(lots);
  book.EquiposEmpatados=tie.length?tie:[header];
  const rows=book.TablaPosiciones;
  for(let i=1;i<rows.length;i++)if(rows[i][0])rows[i].splice(0,9,...Array(9).fill(''));
  ordered.forEach((t,i)=>{
    const r=rows[i+1]??=[];
    r.splice(0,9,...display(t),String(t.pts),pending.has(t.team)?'SORTEO PENDIENTE':place[i]);
  });
  [...out].forEach((name,i)=>rows[ordered.length+1+i].splice(0,9,name,'0','0','0','0','0','0','0','DESCALIFICADO'));
}

export function stats(book:Book){
  const totals=new Map<string,string[]>();
  const attendance=new Map<string,number>();
  const stats=book.EstadisticasJugadores,days=daysIn(stats),step=days+1,last=3*step+1;
  const excluded=disqualified(book.FIXTURE);
  let ignored=new Set<number>();
  function skip(team:string){
    return new Set(book.FIXTURE.slice(1).filter(r=>(r[2]===team||r[4]===team)&&(excluded.has(r[2])||excluded.has(r[4]))).map(r=>+r[1]));
  }
  const total=(row:string[],offset=0)=>Array.from({length:days},(_,i)=>ignored.has(i+1)?0:Number(row[offset+i+1])||0).reduce((a,v)=>a+v,0);
  for(let i=0;i<stats.length;i++){
    const r=stats[i];
    if(r[0]?.startsWith('Equipo:')){ignored=skip(r[0].slice(8));continue;}
    if(!r[0]&&r[last]!==undefined&&!r[step]){
      r[last]=String(stats.slice(Math.max(0,i-12),i).reduce((n,x)=>n+(+x[last]||0),0));continue;
    }
    if(!r[0]||r[0]==='Jugador')continue;
    for(const c of [step,2*step,3*step])r[c]=String(total(r,c-step));
    r[last]=String(+r[step]+ +r[2*step]+ +r[3*step]);
    totals.set(r[0],[r[step],r[2*step],r[3*step],r[last]]);
  }
  let count=0;
  for(const r of book.AsistenciasJugadores){
    if(r[0]?.startsWith('Equipo:')){ignored=skip(r[0].slice(8));continue;}
    if(r[0]==='Jugador'){count=total(r);continue;}
    if(!r[0])continue;
    const attended=total(r);
    r[step]=String(attended);r[step+1]=String(count);r[step+2]=attended+'/'+count;
    r[step+3]=(count?Math.round(100*attended/count):0)+'%';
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
  const days=daysIn(book.EstadisticasJugadores);
  if(['FIXTURE','ListaEquipos','TablaPosiciones','PuntosJugadores','EquiposEmpatados'].includes(s))throw Error('Para proteger los cruces y parciales, edita el partido desde el campeonato.');
  const before=change(book,edit),r=book[s][i];
  if((s==='EQUIPOS'||s==='JUGADORES')&&i>0) {
    if(before[1]&&!r[1])throw Error('Para conservar el historial, cambia Activo a FALSE.');
    if(r[1]&&before[1]!==r[1]&&book[s].some((v,j)=>j!==i&&v[1]===r[1]))throw Error('El nombre ya está en uso.');
    rename(book,before[1],r[1]);
  }
  if(s==='EstadisticasJugadores'||s==='AsistenciasJugadores'){
    if(r[0]&&!r[0].startsWith('Equipo:')&&r[0]!=='Jugador') {
      if(s==='AsistenciasJugadores'&&r.slice(1,days+1).some(v=>v&&!['0','1'].includes(v)))throw Error('Usa 1 para asistencia y 0 para ausencia.');
      numbers(r,s==='AsistenciasJugadores'?Array.from({length:days},(_,j)=>j+1):Array.from({length:3*(days+1)},(_,j)=>j+1));
    }
    stats(book);
  }
  if(s==='PLANILLA'&&i>=55&&i<60)for(const c of [28,33]){
    book.PLANILLA[62][c]=String(book.PLANILLA.slice(55,60).reduce((n,row)=>n+sum(row,c,c+2),0));
  }
}
