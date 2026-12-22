import {rename,type Book} from './gestion-model';
import {norm,unique} from './competencia';
import type {Planilla} from './planilla';

export function participante(b:Book,section:string,index:number,prior:string[],row:string[]){
  if(!index||!prior[1]||prior[0]!==row[0]||!row[1]?.trim())throw Error('Usa la inscripción del torneo para añadir participantes. Los identificadores son fijos.');
  row[1]=row[1].trim();
  const isTeam=section==='EQUIPOS';
  const names=[...b.JUGADORES.slice(1),...b.EQUIPOS.slice(1)].filter(r=>r!==row&&r[1]);
  unique([row[1],'EQUIPOS']);
  if(names.some(p=>norm(p[1])===norm(row[1])))throw Error('Ese nombre ya está registrado.');
  if(isTeam){
    if(row[5]&&row[5]!==prior[5]&&!/^#[a-f0-9]{6}$/i.test(row[5]))throw Error('Revisa el color del equipo.');
  }else{
    const team=b.EQUIPOS.slice(1).find(t=>t[0]&&t[0]===row[2]&&t[1]);
    const old=b.EQUIPOS.find(t=>t[0]===prior[2]&&t[1]);
    if(!team||!old||!/^([1-9]\d?|0|00)$/.test(row[3]))throw Error('Elige equipo y dorsal de 0 a 99 o 00.');
    const others=b.JUGADORES.slice(1).filter(r=>r!==row&&r[1]&&r[2]===team[0]);
    if(others.length>=12||others.some(r=>r[3]===row[3]))throw Error('Máximo 12 jugadores por equipo, cada uno con un dorsal diferente.');
    if(prior[2]!==row[2]){
      const clubs=[team[1],old[1]];
      if(b.FIXTURE.slice(1).some(r=>(clubs.includes(r[2])||clubs.includes(r[4]))&&(+r[7]||+r[8]||r[11])))
        throw Error('Ya hay resultados de estos equipos. Para conservar el historial, solo puedes trasladar jugadores antes de que jueguen.');
      for(const [rows,start] of [[b.AsistenciasJugadores,3],[b.EstadisticasJugadores,3],[b.PuntosJugadores,1]] as const){
        const a=rows.findIndex(r=>r[0]==='Equipo: '+old[1]),c=rows.findIndex(r=>r[0]==='Equipo: '+team[1]);
        const origin=rows.slice(a+start,a+start+12).find(r=>r[0]===prior[1]);
        const free=rows.slice(c+start,c+start+12).find(r=>!r[0]);
        if(a<0||c<0||!origin||!free)throw Error('Revisa los cupos de las dos nóminas.');
        origin[0]='';free[0]=prior[1];
      }
    }else if(prior[3]!==row[3]){
      for(const entry of b.__torneo.slice(1)){
        const fixture=b.FIXTURE.find(m=>m[0]===entry[0]),ko=Number(entry[0].slice(3));
        const teams=fixture?[fixture[2],fixture[4]]:[b.TablaPosiciones[ko]?.[11],b.TablaPosiciones[ko+1]?.[11]];
        const side=teams.indexOf(team[1]);if(side<0)continue;
        const data:Planilla=JSON.parse(entry[1]),s=data.lados[side];
        s.jugadores=s.jugadores.map(n=>n===prior[3]?row[3]:n);
        for(const hit of s.canastas)if(hit.numero===prior[3])hit.numero=row[3];
        entry[1]=JSON.stringify(data);
      }
      const p=b.PLANILLA;
      const side=[p[0]?.[3],p[0]?.[24]].indexOf(team[1]);
      if(side>=0){
        for(let j=15+24*side;j<27+24*side;j++)if(p[j][13]===prior[3])p[j][13]=row[3];
        for(let j=0;j<160;j++){
          const r=p[13+j%40],c=21+3*side+4*Math.floor(j/40);
          if(r[c]===prior[3])r[c]=row[3];
        }
      }
    }
  }
  rename(b,prior[1],row[1]);
}
