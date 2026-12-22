'use client';
import {useState,useEffect} from 'react';
import {useEdition} from '../components/Torneos';
import type {publicSheet} from '../lib/papel';
import CamaraDot from './CamaraDot';
import Cancha from './Cancha';
export default function Planilla(){
  const {edition,suffix}=useEdition();
  const [data,set]=useState<ReturnType<typeof publicSheet>>();
  const [admin,session]=useState(false);
  useEffect(()=>{
    if(!edition?.active)return;
    const ctrl=new AbortController();
    fetch('/api/gestion?sesion=1',{signal:ctrl.signal,cache:'no-store'})
      .then(r=>r.ok?r.json():null).then(v=>{if(!ctrl.signal.aborted)session(v?.ok===true);})
      .catch(()=>{if(!ctrl.signal.aborted)session(false);});
    return ()=>ctrl.abort();
  },[edition?.active]);
  const [game,pick]=useState(''),[error,warn]=useState('');
  useEffect(()=>{
    const ctrl=new AbortController();
    fetch('/api/planilla'+suffix+(suffix?'&':'?')+'partido='+encodeURIComponent(game),{signal:ctrl.signal,cache:'no-store'})
      .then(r=>r.json()).then(v=>{if(!ctrl.signal.aborted){if(v.error)warn(v.error);else set(v);}})
      .catch(()=>{if(!ctrl.signal.aborted)warn('No se pudo consultar la planilla.');});
    return ()=>ctrl.abort();
  },[game,suffix]);
  const loading=!data||!!game&&game!==data.id;
  return <section className="public-form">
    <h1>Planilla de juego</h1>
    <p>{edition?.title} · Solo consulta. Los datos privados de los oficiales y las licencias se reservan para el administrador.</p>
    {edition?.active&&admin&&<CamaraDot key={edition.id} edition={edition.id}/>}
    {edition?.active&&<a href={'/gestion?vista=planilla'+(data?.id?'&partido='+encodeURIComponent(data.id):'')}>{admin?'Recibir lectura de Dot o editar planilla':'Ingresar como administrador para tomar foto o editar'}</a>}
    {data&&<label>Partido y fecha<select value={game||data.id||''} onChange={e=>{warn('');pick(e.target.value);}}>
      {data.games.map(m=><option key={m.id} value={m.id}>{m.id} · {m.date} · {m.a} vs. {m.b}{m.done?'':' · Pendiente'}</option>)}
    </select></label>}
    {error?<p role="alert">{error}</p>:loading?<p role="status">Abriendo planilla…</p>:data?.sheet?<Cancha paper={data.sheet}/>:<p>Sin partidos disponibles.</p>}
  </section>;
}
