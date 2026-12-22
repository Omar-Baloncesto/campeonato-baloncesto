'use client';
import {useEdition} from '../components/Torneos';
import Link from 'next/link';
import {NAV_ITEMS} from '../lib/constants';
export default function Inicio(){
  const {edition,suffix}=useEdition();
  return <section className="mx-auto max-w-4xl px-4 py-7">
    <div className="text-xs uppercase tracking-widest text-gold font-bold">Campeonato · {edition?.active?'Publicado':'Archivo'}</div>
    <h1 className="font-bold text-3xl my-3">{edition?.title}</h1>
    {edition?.active&&<a className="inline-block rounded-xl bg-gold font-bold text-black px-5 py-3 my-2" href="/gestion">Organizar o crear campeonato</a>}
    {['Participantes','Calendario y partido','Resultados y clasificación','Estadísticas'].map((title,k)=>
      <section key={title} className="my-6"><h2 className="font-semibold text-xl mb-3">{k+1}. {title}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">{NAV_ITEMS.slice([1,3,6,10][k],[3,6,10,14][k]).map(v=>
          <Link key={v.href} href={v.href+suffix} className="rounded-xl border border-border-light p-4 flex items-center gap-3 font-semibold">
            <span>{v.icon}</span>{v.label}<span className="ml-auto" aria-hidden>→</span></Link>)}</div></section>)}
  </section>;
}
