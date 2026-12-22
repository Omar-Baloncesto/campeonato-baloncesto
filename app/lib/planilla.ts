import type {Book} from './gestion-model';

import {daysIn,validateExtra,disqualified} from './competencia';
export type Canasta={numero:string; valor:number};
export type Lado={periodos:string[]; jugadores:string[]; canastas:Canasta[]};
export type Planilla={partido:string; lados:Lado[]; acta?:Record<string,string>};
type Field=[number,number,string];
export const officialFields:Field[]=[[2,4,'Competencia'],[3,12,'Lugar'],[2,25,'Árbitro principal'],[3,24,'Árbitro 1'],[3,31,'Árbitro 2'],[54,8,'Apuntador'],[56,8,'Asistente de mesa'],[58,8,'Cronometrista'],[60,8,'Operador del reloj'],[67,29,'Hora de finalización']];
export function teamFields(side:number):Field[]{
  const base=side*24;
  const fields:Field[]=[[base+27,4,'Entrenador'],[base+28,4,'Asistente'],[base+11,9,'HCC']];
  for(const row of [7,9,11])for(let j=0;j<(row===7?2:3);j++)
    fields.push([base+row,(row===11?3:1)+j,(row===7?'1.ª mitad':row===9?'2.ª mitad':'Prórroga')+' · tiempo '+(j+1)]);
  for(const r of [27,28])for(let j=0;j<3;j++)fields.push([base+r,17+j,(r===27?'Entrenador':'Asistente')+' · falta '+(j+1)]);
  return fields;
}
export const teamFouls=(side:number,q:number)=>Array.from({length:4},(_,i)=>[7+side*24+2*Math.floor(q/2),9+6*(q%2)+i]);
export const editable:number[][]=[...officialFields.map(([r,c])=>[r,c])];
for(const side of [0,1]){
  editable.push(...teamFields(side).map(([r,c])=>[r,c]));
  for(let q=0;q<4;q++)editable.push(...teamFouls(side,q));
  for(let i=0;i<12;i++)for(const col of [0,15,16,17,18,19])editable.push([15+side*24+i,col]);
}
export const cellKey=(r:number,c:number)=>r+'-'+c;


export function nomina(book:Book,team:string){
  const id=book.EQUIPOS.slice(1).find(t=>t[1]===team)?.[0];
  return book.JUGADORES.slice(1).filter(t=>id&&t[2]===id&&t[1]);
}
const fecha=(v:string)=>v?.split(/[/-]/).map(Number).join('/');
const marca=(v:string)=>/^(1|x|sí?|si|v|true|verdadero|✓)$/i.test(v?.trim());
const col=(side:number,pos:number)=>21+3*side+4*Math.floor(pos/40);

export function partidoActual(book:Book){
  const p=book.PLANILLA;
  if(!p[0]||!p[3])return;
  const equipos=[p[0][3],p[0][24]];
  if(p[3][4])return book.FIXTURE.slice(1).find(m=>m[0]===p[3][4]&&equipos.includes(m[2])&&equipos.includes(m[4]));
  return book.FIXTURE.slice(1).find(m=>fecha(m[5])===fecha(p[2][12])&&equipos.includes(m[2])&&equipos.includes(m[4]));
}

export function leerPlanilla(book:Book,m:string[]):Planilla{
  const saved=book.__torneo?.slice(1).find(r=>r[0]===m[0]);
  if(saved)return JSON.parse(saved[1]);
  const p=book.PLANILLA;
  const actual=partidoActual(book)===m;
  const registros=book.ListaEquipos.filter(r=>r[5]&&book.EQUIPOS.slice(1).some(t=>t[1]===r[5]));
  const acta:Record<string,string>={};
  if(actual)for(const [r,c] of editable)if(p[r]?.[c])acta[cellKey(r,c)]=p[r][c];
  if(!actual)acta[cellKey(2,4)]=book.__torneo?.[0]?.[1]||'';
  return {partido:m[0],acta,lados:[m[2],m[4]].map((team,sideIndex)=>{
    const side=p[0][3]===team?0:1;
    const jugadores:string[]=[],canastas:Canasta[]=[];
    const periodos=['','','','',''];
    if(actual){
      for(let i=0;i<12;i++){
        const r=p[15+24*side+i];
        if(marca(r[14]))jugadores.push(r[13]);
      }
      let last=0;
      for(let i=0;i<160;i++){
        const numero=p[13+i%40][col(side,i)]?.trim();
        if(numero){canastas.push({numero,valor:i+1-last});last=i+1;}
      }
      let previous=0;
      for(let i=0;i<5;i++){
        const r=p[55+i],acum=r[26+5*side];
        const partial=r[28+5*side]||'';
        periodos[i]=acum&&!(i===4&&+acum===0)?String(+acum-previous):partial;
        previous+=Number(periodos[i]||0);
      }
    }
    if(!actual&&(+m[7]||+m[8])){
      const row=registros[(book.FIXTURE.indexOf(m)-1)*2+sideIndex];
      if(row?.[5]===team)for(let i=0;i<5;i++)periodos[i]=row[6+i]||'';
      const day=+m[1];
      for(const p of nomina(book,team)){
        const stats=book.EstadisticasJugadores.find(r=>r[0]===p[1]);
        const attendance=book.AsistenciasJugadores.find(r=>r[0]===p[1]);
        if(attendance?.[day]==='1')jugadores.push(p[3]);
        if(stats)for(const valor of [1,2,3]){
          const pts=Number(stats[day+(valor-1)*(daysIn(book.EstadisticasJugadores)+1)]||0);
          if(pts<=4995&&pts%valor===0)for(let j=0;j<pts;j+=valor)canastas.push({numero:p[3],valor});
        }
      }
    }
    return {jugadores,canastas,periodos};
  })};
}

export function procesar(book:Book,data:Planilla){
  const m=book.FIXTURE.slice(1).find(r=>r[0]===data.partido);
  if(!m||!m[2]||!m[4]||!m[5]||!/^\d+$/.test(m[1])||+m[1]<1||+m[1]>daysIn(book.EstadisticasJugadores))throw Error('Revisa los equipos, la fecha y la jornada.');
  if([m[2],m[4]].some(t=>disqualified(book.FIXTURE).has(t)))throw Error('Este partido está anulado por descalificación.');
  if(m[10]||m[11])throw Error('Los retiros y W.O. se registran desde Partidos y resultados.');
  if(!Array.isArray(data.lados)||data.lados.length!==2)throw Error('Faltan los datos de un equipo.');
  const asistencias=data.lados.some(t=>t.jugadores.length);
  if(!asistencias&&data.lados.some(t=>t.canastas.length))throw Error("Marca a quienes jugaron para registrar las anotaciones.");
  const p=book.PLANILLA,actual=partidoActual(book)===m;
  if(!actual)for(const r of [11,35])for(const c of [1,2,8])p[r][c]='';
  const registros=book.ListaEquipos.filter(r=>r[5]&&book.EQUIPOS.slice(1).some(t=>t[1]===r[5]));
  const jornada=Number(m[1]);
  const totales:number[]=[];
  for(const [side,equipo] of [m[2],m[4]].entries()){
    const {periodos,jugadores,canastas}=data.lados[side];
    if(!Array.isArray(periodos)||periodos.length!==5||periodos.some((x,i)=>!(i===4&&x==='')&&!/^\d{1,3}$/.test(x)))throw Error('Completa los puntos de los cuatro períodos de '+equipo+'.');
    const total=periodos.reduce((n,x)=>n+Number(x),0);

    const roster=nomina(book,equipo),dorsales=roster.map(r=>r[3]);
    if(!roster.length||roster.length>12||dorsales.some(n=>!n)||new Set(dorsales).size!==roster.length)throw Error('Revisa la nómina y los dorsales de '+equipo+'.');
    if(!Array.isArray(jugadores)||jugadores.some(n=>!dorsales.includes(n))||(asistencias&&!jugadores.length))throw Error('Marca quién jugó en los dos equipos o deja ambas nóminas sin marcar.');
    if(new Set(jugadores).size!==jugadores.length)throw Error("Hay jugadores duplicados en la planilla.");
    if(!Array.isArray(canastas)||canastas.length>4995)throw Error('Revisa el puntaje progresivo.');
    const anotaciones=new Map(roster.map(t=>[t[3],[0,0,0]]));
    for(let i=0;i<160;i++)p[13+i%40][col(side,i)]='';
    let puntos=0;
    for(const {numero,valor} of canastas){
      const counts=anotaciones.get(numero);
      if(!counts||![1,2,3].includes(valor))throw Error('Hay un dorsal o una anotación inválida en '+equipo+'.');
      if(asistencias&&!jugadores.includes(numero))throw Error('El dorsal '+numero+' anotó y debe figurar en juego en '+equipo+'.');
      counts[valor-1]+=valor;puntos+=valor;
      // La vista heredada tiene 160 casillas. El registro de eventos guarda todas las canastas.
      if(puntos<=160)p[13+(puntos-1)%40][col(side,puntos-1)]=numero;
    }
    if(total!==puntos)throw Error(equipo+' tiene '+puntos+' puntos individuales y '+total+' por períodos. Revisa el marcador.');
    const stats=book.EstadisticasJugadores,asis=book.AsistenciasJugadores;
    const start=stats.findIndex(r=>r[0]==='Equipo: '+equipo),a=asis.findIndex(r=>r[0]==='Equipo: '+equipo);
    if(start<0||a<0)throw Error('No se encontró el bloque de '+equipo+'.');
    asis[a+2][jornada]=asistencias?'1':'';
    for(let i=0;i<12;i++){
      const row=p[15+side*24+i],player=roster[i];
      if(!actual)row.splice(15,5,'','','','','');
      row[2]=player?.[1]||'';row[13]=player?.[3]||'';
      row[14]=player&&jugadores.includes(player[3])?'X':'';
      if(!player)continue;
      const line=stats.slice(start+3,start+15).find(r=>r[0]===player[1]);
      const att=asis.slice(a+3,a+15).find(r=>r[0]===player[1]);
      if(!line||!att)throw Error('Falta un jugador en las estadísticas o asistencias de '+equipo+'.');
      anotaciones.get(player[3])!.forEach((x,k)=>{line[jornada+k*(daysIn(stats)+1)]=String(x);});
      att[jornada]=asistencias?(row[14]?'1':'0'):'';
    }
    const record=registros[(book.FIXTURE.indexOf(m)-1)*2+side];
    if(!record||record[5]!==equipo)throw Error('El orden de los equipos no coincide con Marcadores por periodo.');
    let acum=0;
    periodos.forEach((x,i)=>{
      acum+=Number(x);
      record[i+6]=String(+x);
      p[55+i][26+side*5]=x?String(acum):'';
      p[55+i][28+side*5]=x;
      p[55+i][29+side*5]='';
    });
    record[11]=p[62][28+side*5]=m[7+side]=String(total);
    p[0][3+21*side]=p[5+24*side][3]=equipo;
    totales.push(total);
  }
  validateExtra(data.lados.map(l=>l.periodos));
  if(totales[0]===totales[1])throw Error('Completa el desempate antes de procesar la planilla.');
  if(!actual){
    // El acta previa queda en el historial. No atribuir sus faltas y oficiales al nuevo partido.
    for(const base of [7,31])for(const row of [base,base+2]){
      for(const c of [1,2,3,4,9,10,11,12,15,16,17,18])p[row][c]='';
    }
    for(const [r,c] of [[2,25],[3,24],[3,31],[51,17],[54,8],[58,8],[64,26],[67,29]])p[r][c]='';
  }
  p[2][12]=m[5];p[2][18]=m[6]||'';
  if(data.acta||!actual)for(const [r,c] of editable){
    const value=data.acta?.[cellKey(r,c)]??'';
    if(typeof value!=='string'||value.length>100)throw Error('Revisa los datos de mesa y las faltas.');
    p[r][c]=value.trim();
  }
  if(!p[2][4])p[2][4]=book.__torneo?.[0]?.[1]||'';
  p[64][26]=totales[0]>totales[1]?m[2]:m[4];
  p[3][4]=m[0];
  m[9]=String(totales[0]-totales[1]);
  if(book.__torneo){
    book.__torneo=book.__torneo.filter((r,i)=>!i||r[0]!==m[0]);
    book.__torneo.push([m[0],JSON.stringify(data)]);
  }
}
