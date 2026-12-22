'use client';
import {useState} from 'react';
import {norm} from '../lib/competencia';
import type {Book} from '../lib/gestion-model';
import {Roster} from './Nuevo';

export default function Participantes({book,teams,busy,open,add}:{book:Book;teams:boolean;busy:boolean;open:(idx:number)=>void;add:(id:string,players:string)=>Promise<void>}){
  const [team,pick]=useState(''),[search,find]=useState(''),[players,write]=useState('');
  const list=book.EQUIPOS.map((r,i)=>({r,i})).filter(({r,i})=>i&&r[1]);
  const roster=book.JUGADORES.map((r,i)=>({r,i})).filter(({r,i})=>i&&r[1]);
  const all=list.filter(({r})=>!team||r[0]===team);
  return <div className="org">
    <section className="org-card">
      <h2>{teams?'Equipos y nóminas':'Jugadores inscritos'} · {teams?list.length:roster.length}</h2>
      <div className="org-grid">
        <label>Equipo<select disabled={busy} value={team} onChange={e=>{
          if(players.trim()&&!confirm('¿Cambiar de equipo y descartar los jugadores sin guardar?'))return;
          pick(e.target.value);write('');
        }}><option value="">Todos los equipos</option>{list.map(({r})=><option key={r[0]} value={r[0]}>{r[1]}</option>)}</select></label>
        <label>Buscar jugador<input type="search" value={search} onChange={e=>find(e.target.value)} placeholder="Nombre o dorsal"/></label>
      </div>
      {!teams&&(team?<><Roster key={team} name={all[0]?.r[1]} value={players} onChange={write}/>
        <button className="mg-main" disabled={busy||!players.trim()} onClick={async()=>{try{await add(team,players);write('');}catch{/* El mensaje se muestra en el panel. */}}}>Guardar jugadores</button></>:
        <p>Selecciona un equipo para añadir jugadores. Pulsa «Editar» para cambiar el nombre, el dorsal o el equipo.</p>)}
    </section>
    <div className="team-cards">{all.map(({r,i})=>{
      const members=roster.filter(p=>p.r[2]===r[0]);
      const filtered=members.filter(p=>norm(p.r[1]+' '+p.r[3]).includes(norm(search)));
      if(search&&!filtered.length)return null;
      return <section key={i} className="org-card" style={{borderTop:'4px solid '+(r[5]||'#dcad36')}}>
        <div className="mg-top"><h2>{r[1]}</h2>{teams&&<button disabled={busy} onClick={()=>open(i)}>Editar equipo</button>}</div>
        <p>{members.length} de 12 jugadores {r[2]?'· '+r[2]:''}</p>
        {filtered.map(({r:p,i:index})=><div className="org-side org-line" key={index}>
          <strong>#{p[3]} · {p[1]}</strong>{!teams&&<button disabled={busy} onClick={()=>open(index)}>Editar</button>}
        </div>)}
      </section>;
    })}</div>
  </div>;
}
