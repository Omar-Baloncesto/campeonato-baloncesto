'use client';
import {useEffect,useRef,useState} from 'react';

export type Pdf={id:string;titulo:string;partido:string;fecha:string;local:string;visitante:string;a:string;b:string;listo:boolean};
export default function Archivo({pdfs,busy,exportar}:{pdfs:Pdf[]|null;busy:boolean;exportar:()=>void}){
  const [query,set]=useState('');
  const tried=useRef('');
  const pending=pdfs?.filter(p=>!p.listo)??[];
  const first=pending.at(-1);
  useEffect(()=>{
    if(first&&!busy&&tried.current!==first.id){
      tried.current=first.id;
      exportar();
    }
  },[first,busy,exportar]);
  if(!pdfs)return <p role="alert">No se pudo consultar el archivo de planillas. Actualiza para verificarlo.</p>;
  const ready=pdfs.filter(p=>p.listo);
  const visible=pdfs.filter(p=>[p.titulo,p.partido,p.fecha,p.local,p.visitante].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  return <section className="org-card archive-card">
    <div className="mg-top"><div><small>Archivo privado</small><h2>Planillas en PDF · {ready.length}</h2></div>
    {ready[0]&&<a href={'/api/gestion?pdf='+ready[0].id}>Descargar última · {ready[0].partido}</a>}</div>
    {first&&<div className="mg-top"><p role="status">{pending.length} por exportar · {first.partido}. Los datos están guardados. Se completará esta copia antes de pasar a la siguiente.</p>
      <button disabled={busy} onClick={exportar}>Reintentar PDF</button></div>}
    <details><summary>Ver todas las planillas</summary>
      <input type="search" value={query} onChange={e=>set(e.target.value)} placeholder="Torneo, partido, fecha o equipo" aria-label="Buscar planillas PDF"/>
      {!visible.length&&<p>Sin planillas para mostrar.</p>}
      {visible.map(p=><div key={p.id} className="mg-top org-line"><div>
        <span>{p.titulo} · {p.fecha} · Copia {p.id}</span><br/>
        <strong>{p.partido} · {p.local} {p.a} – {p.b} {p.visitante}</strong>
      </div>{p.listo?<a href={'/api/gestion?pdf='+p.id}>Descargar PDF</a>:<span>En espera</span>}</div>)}
    </details>
    <p className="mg-hint">Se conserva cada versión procesada, incluida la final. La hoja PLANILLA muestra la última exportada. Las correcciones conservan las copias anteriores.</p>
  </section>;
}
