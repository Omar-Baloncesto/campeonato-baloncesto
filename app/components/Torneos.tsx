'use client';
import {createContext,useContext,useEffect,useState,type ReactNode} from 'react';
import {usePathname} from 'next/navigation';
import type {Archive} from '../lib/competencia';
import './torneos.css';
import Header from './Header';

type Edition=Pick<Archive,'id'|'title'|'active'|'date'|'revision'>;
type List={revision:number;editions:Edition[]};
const Current=createContext<{edition?:Edition;suffix:string}>({suffix:''});
export const useEdition=()=>useContext(Current);
const date=new Intl.DateTimeFormat('es-CO',{dateStyle:'medium',timeZone:'America/Bogota'});

export default function Torneos({children,enabled}:{children:ReactNode;enabled:boolean}){
  const path=usePathname();
  const admin=path==='/gestion'||path==='/admin';
  const [menu,show]=useState(false);
  const [failed,fail]=useState(false);
  const [status,set]=useState<{list:List;id:string}|null>(null);
  useEffect(()=>{
    if(!enabled)return;
    const id=new URLSearchParams(location.search).get('torneo')||'';
    let active=true,reading=false,last='';
    const check=async()=>{
      if(document.visibilityState==='hidden'||reading)return;
      reading=true;
      try{
        const r=await fetch('/api/campeonato',{cache:'no-store'});
        if(!r.ok)throw Error();
        const list:List=await r.json();
        if(!Array.isArray(list.editions))throw Error();
        if(!active)return;
        const target=list.editions.find(a=>id?a.id===id:a.active);
        const version=target?target.id+'-'+(target.active?list.revision:'archivo'+target.revision):'sin-torneo';
        if(last&&last!==version&&!/^\/(gestion|admin)/.test(location.pathname)){location.reload();return;}
        last=version;fail(false);set({list,id});
      }catch{if(active)fail(true);}finally{reading=false;}
    };
    check();
    const interval=setInterval(check,12000);
    document.addEventListener('visibilitychange',check);
    return ()=>{active=false;clearInterval(interval);document.removeEventListener('visibilitychange',check);};
  },[enabled]);
  const items=status?.list.editions||[];
  const edition=items.find(a=>status?.id?a.id===status.id:a.active);
  const suffix=status?.id?'?torneo='+encodeURIComponent(status.id):'';
  const controls=<section className="tournaments" aria-label="Campeonatos guardados">
    <button className="tour-toggle" aria-expanded={menu} onClick={()=>show(!menu)}>
      <span><small>{edition?.active?'Publicado':edition?'Archivo · Solo consulta':'Baloncesto'}</small>
      <strong>{edition?.title||'Sin campeonato publicado'}</strong></span>
      <b>Campeonatos {menu?'▴':'▾'}</b>
    </button>
    {(menu||!edition)&&<div className="tour-list">
      <h2>Campeonatos guardados</h2>
      <p>Elige un torneo para consultar sus partidos, posiciones y estadísticas.</p>
      {!items.length&&<p>Aún no hay torneos disponibles.</p>}
      {items.map(a=><a key={a.id} href={a.active?'/':'/?torneo='+encodeURIComponent(a.id)}
        aria-current={a.id===edition?.id?'true':undefined}>
        <span>{a.title}<small>{a.active?'Publicado':'Archivado'+(a.date?' · '+date.format(new Date(a.date)):'')}</small></span>
        <b>{a.id===edition?.id?'En pantalla':'Consultar →'}</b></a>)}
    </div>}
    {edition&&!edition.active&&items.some(a=>a.active)&&<button className="tour-return" onClick={()=>location.assign('/')}>← Volver al campeonato publicado</button>}
    {status?.id&&!edition&&<p>Este torneo ya no está disponible. Elige otro campeonato.</p>}
  </section>;
  if(!enabled)return <><Header/>{children}</>;
  return <Current.Provider value={{edition,suffix}}>
    <Header suffix={suffix}/>
    {!admin&&status&&controls}
    {admin||edition?children:!status?<div className="tournaments" role="status">
      {failed?<button onClick={()=>location.reload()}>No se pudo abrir el historial. Reintentar</button>:'Consultando campeonatos…'}
    </div>:<a className="tour-return" href="/gestion">Organizar</a>}
  </Current.Provider>;
}
