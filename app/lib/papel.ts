import {editable,cellKey,nomina,partidoActual,type Planilla} from './planilla';
import type {Book} from './gestion-model';
import {openSheet,gameRows} from './formato';

export type Papel={cells:Record<string,string>;historical:boolean;overflow:boolean};
export function papel(b:Book,m:string[],p:Planilla,privado=true,borrador=false):Papel{
  const cells:Record<string,string>={};
  function put(r:number,c:number,v?:string){if(v)cells[r*100+c]=v;}
  const actual=partidoActual(b)?.[0]===m[0];
  const saved=b.__torneo.slice(1).some(row=>row[0]===m[0]);
  const historical=!borrador&&!actual&&!saved&&!!(+m[7]||+m[8]);
  const score:string[]=[];
  put(2,4,b.__torneo[0][1]);put(2,12,m[5]);put(2,18,m[6]);put(3,4,m[0]);
  for(const [r,c] of editable){
    if(!privado&&(r<5||r>52||c===0||((r===27||r===28||r===51||r===52)&&c===4)))continue;
    put(r,c,p.acta?.[cellKey(r,c)]);
  }
  for(const [i,s] of p.lados.entries()){
    const team=m[2+i*2],offset=i*24;
    put(0,3+i*21,team);put(5+offset,3,team);
    nomina(b,team).slice(0,12).forEach((row,j)=>{
      put(15+offset+j,2,row[1]);put(15+offset+j,13,row[3]);
      if(s.jugadores.includes(row[3]))put(15+offset+j,14,'X');
    });
    let total=0;
    for(const hit of s.canastas){
      total+=hit.valor;
      if(!historical&&total<=160)put(13+(total-1)%40,21+3*i+4*Math.floor((total-1)/40),hit.numero);
    }
    s.periodos.forEach((x,j)=>put(55+j,28+5*i,x));
    const n=!borrador&&m[7+i]!==''&&m[7+i]!=null?m[7+i]:s.canastas.length||s.periodos.some(Boolean)?String(total):'';
    score.push(n);put(62,28+5*i,n);
  }
  if(+score[0]!==+score[1])put(64,26,+score[0]>+score[1]?m[2]:m[4]);
  return {cells,historical,overflow:score.some(n=>+n>160)};
}
export function publicSheet(b:Book,id:string){
  const games=gameRows(b).filter(m=>!m[10]&&!m[11]).map(m=>({id:m[0],date:m[5],a:m[2],b:m[4],done:!!(+m[7]||+m[8])}));
  const chosen=id||b.PLANILLA?.[3]?.[4]||games.find(g=>!g.done)?.id||games.at(-1)?.id;
  const m=gameRows(b).find(row=>row[0]===chosen&&!row[10]&&!row[11]);
  if(!m)return {games};
  return {games,id:m[0],sheet:papel(b,m,openSheet(b,m),false)};
}
