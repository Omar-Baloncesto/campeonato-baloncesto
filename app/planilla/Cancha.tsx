'use client';
import {useState} from 'react';
import type {Papel} from '../lib/papel';
import geometry from './geometria.json';
import './papel.css';

const labels=geometry.labels as unknown as Record<string,[number,number,string,number,number,number]>;
const fixed:Record<string,string>={
  0:'Equipo A',21:'Equipo B',200:'Competencia',209:'Fecha',216:'Hora',221:'Crew chief',
  300:'Juego N.º',309:'Lugar',321:'Umpire 1',328:'Umpire 2',521:'PUNTAJE PROGRESIVO',
  5400:'Apuntador',5600:'Asistente Apuntador',5800:'Cronometrista',6000:'Operador Reloj de Lanzamiento',
  5500: '',5521:'Puntaje',5923:'Prórroga',6200:'Crew Chief',6222:'Puntaje Final',6226:'Equipo A',6231:'Equipo B',
  6400:'Umpire 1',6411:'Umpire 2',6422:'Equipo Vencedor',6700:'Firma del capitán en caso de protesta',6722:'Hora Final del Juego (hh:mm)'
};
for(const side of [0,1]){
  const o=side*2400;
  for(const [k,v] of Object.entries({500:side?'Equipo B':'Equipo A',600:'Tiempos Muertos',609:'Faltas de Equipos',
    706:'Cuarto',708:'1',714:'2',906:'Cuarto',908:'3',914:'4',1100:'Prórroga',1107:'HCC',
    1300:'Licencia N.º',1302:'Jugadores',1313:'N.º',1314:'En juego',1315:'Faltas',2700:'Entrenador',2800:'Asistente Entrenador'}))fixed[o+Number(k)]=v;
  for(let j=0;j<5;j++){
    fixed[o+1415+j]=String(j+1);fixed[5527+j*100+5*side]=side?'B':'A';
    if(j<4){fixed[5523+j*100]='Cuarto';fixed[5525+j*100]=String(j+1);fixed[921+4*j+2*side]=side?'B':'A';}
  }
  for(let n=0;n<160;n++)fixed[1322+side+n%40*100+4*Math.floor(n/40)]=String(n+1);
}
export default function Cancha({paper}:{paper:Papel}){
  const [large,zoom]=useState(false);
  return <div className="paper-view">
    <div className="paper-bar"><b>Planilla de juego · {paper.cells[304]}</b>
      <button type="button" aria-pressed={large} onClick={()=>zoom(!large)}>{large?'Ver completa':'Ampliar'}</button></div>
    {paper.historical&&<p>Se muestran los datos históricos disponibles. No se conserva el orden original de las canastas.</p>}
    {paper.overflow&&<p>El formato admite 160 puntos por lado. El resultado y el registro incluyen todas las canastas.</p>}
    <div className="paper-scroll">
    <svg role="img" aria-label={'Planilla de '+paper.cells[3]+' contra '+paper.cells[24]+' del '+paper.cells[212]} className={large?'big':''} viewBox="0 0 925 1492">
      <image href="/formato-cancha.svg" width="925" height="1492"/>
      {Object.entries({...fixed,...paper.cells}).map(([k,value])=>{
        if(!value)return null;
        const r=Math.floor(+k/100),c=+k%100;
        const [w,h,color,bold,center,size]=labels[k]||[25,geometry.y[r+1]-geometry.y[r],'#161616',0,1,10];
        const coach=[27,28,51,52].includes(r);
        const width=coach&&c===0?144:coach&&c===4?267:r>=54&&c===8?300:w;
        const x=coach&&c===4?148:c*25;
        const mid=width===25||(!coach&&center);
        const font=Math.min(Number(size)*1.34,h*.79,(width-3)/Math.max(1,value.length*.62));
        return <text key={k} x={x+(mid?width/2:2)} y={geometry.y[r]+h/2+font*.33} textAnchor={mid?'middle':'start'}
          fontSize={font} fontWeight={bold?700:500} fill={String(color)}>{value}</text>;
      })}
    </svg></div>
  </div>;
}
