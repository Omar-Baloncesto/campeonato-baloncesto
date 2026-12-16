'use client';
import {useState} from 'react';
import type {Book} from '../lib/gestion-model';
import {leerPlanilla,nomina,partidoActual,type Lado,type Planilla} from '../lib/planilla';

type Props={book:Book;busy:boolean;initialGame?:string;process:(data:Planilla,description:string)=>Promise<void>};
const puntos=(team:Lado)=>team.canastas.reduce((n,c)=>n+c.valor,0);

export default function PlanillaPartido({book,busy,process,initialGame}:Props){
  const matches=book.FIXTURE.slice(1).filter(r=>r[0]&&r[2]&&r[4]);
  const current=partidoActual(book);
  const [data,setData]=useState<Planilla|null>(()=>{const m=matches.find(r=>r[0]===initialGame);return m?leerPlanilla(book,m):null;});
  const [error,setError]=useState('');
  const game=matches.find(r=>r[0]===data?.partido);
  const update=(side:number,change:Partial<Lado>)=>{
    if(!data)return;
    setError('');
    setData({...data,lados:data.lados.map((x,i)=>i===side?{...x,...change}:x)});
  };
  return <div className="mg-card">
    <label>Partido de la fase regular
      <select disabled={busy} value={data?.partido||''} onChange={e=>{
        if(data&&!window.confirm('¿Descartar los cambios de esta planilla sin procesar?'))return;
        const m=matches.find(r=>r[0]===e.target.value);
        setData(m?leerPlanilla(book,m):null);setError('');
      }}>
        <option value="">Selecciona un partido</option>
        {matches.map(m=><option key={m[0]} value={m[0]}>{m[0]} · {m[5]} · {m[2]} vs. {m[4]}{current===m?' · Planilla actual':''}</option>)}
      </select>
    </label>
    {!data&&current&&<button disabled={busy} onClick={()=>setData(leerPlanilla(book,current))}>Abrir planilla actual · {current[0]}</button>}
    {data&&game&&<>
      <p className="mg-hint">{game===current||book.__torneo?.some(r=>r[0]===game[0])?'Planilla guardada.':(+game[7]||+game[8])?'Los datos históricos se reconstruyeron por jugador. El orden original de las canastas puede variar.':''} Revisa los puntos de cada período y marca a quienes jugaron. Usa + para anotar y − para quitar una canasta. Si dejas ambas nóminas sin marcar, se conservan las asistencias previas.</p>
      <div className="mg-sides">
        {data.lados.map((side,k)=>{
          const team=game[k?4:2],score=puntos(side),sum=side.periodos.reduce((n,v)=>n+Number(v),0);
          const last=side.canastas.at(-1);
          return <fieldset key={team} disabled={busy}>
            <legend>{team}</legend>
            {!nomina(book,team).length&&<p role="alert">Vuelve al campeonato y añade jugadores en Nóminas antes de procesar el partido.</p>}
            {side.canastas.some(c=>!side.jugadores.includes(c.numero))&&<p role="alert">Hay puntos sin asistencia para el dorsal {[...new Set(side.canastas.filter(c=>!side.jugadores.includes(c.numero)).map(c=>c.numero))].join(', ')}. Revisa la asistencia y las canastas.</p>}
            <div className="mg-periods">{side.periodos.map((v,i)=><label key={i}>{i===4?'Extra':'C'+(i+1)}
              <input inputMode="numeric" value={v} onChange={e=>{
                const x=e.target.value;
                if(/^\d{0,3}$/.test(x))update(k,{periodos:side.periodos.map((p,j)=>j===i?x:p)});
              }}/>
            </label>)}</div>
            <div className="mg-top"><b>{score} de {sum} puntos</b><button disabled={!last} onClick={()=>update(k,{canastas:side.canastas.slice(0,-1)})}>Deshacer {last?'+'+last.valor+' (#'+last.numero+')':''}</button></div>
            {nomina(book,team).map(p=>{
              const numero=p[3],checked=side.jugadores.includes(numero);
              return <div className="mg-athlete" key={p[0]}>
                <label><input type="checkbox" checked={checked} onChange={()=>update(k,{jugadores:checked?side.jugadores.filter(n=>n!==numero):[...side.jugadores,numero]})}/>
                #{numero} {p[1]}</label>
                <b>{side.canastas.reduce((n,c)=>n+(c.numero===numero?c.valor:0),0)}</b>
                {[1,2,3].map(valor=>{
                  const count=side.canastas.filter(c=>c.numero===numero&&c.valor===valor).length;
                  return <div key={valor}><button aria-label={p[1]+' suma '+valor} onClick={()=>update(k,{jugadores:checked?side.jugadores:[...side.jugadores,numero],canastas:[...side.canastas,{numero,valor}]})}>+{valor}</button>
                    {!!count&&<button aria-label={p[1]+' resta '+valor} onClick={()=>{
                      const index=side.canastas.map(c=>c.numero===numero&&c.valor===valor).lastIndexOf(true);
                      update(k,{canastas:side.canastas.filter((_,i)=>i!==index)});
                    }}>−{valor}</button>}</div>;
                })}
              </div>;
            })}
          </fieldset>;
        })}
      </div>
      {error&&<p role="alert">{error}</p>}
      <div className="mg-top">
        <b>{game[2]} {puntos(data.lados[0])} – {puntos(data.lados[1])} {game[4]}</b>
        <button className="mg-main" disabled={busy} onClick={async()=>{
          setError('');
          try{await process(data,game[0]+' · '+game[2]+' '+puntos(data.lados[0])+' – '+puntos(data.lados[1])+' '+game[4]);}
          catch(e){setError(e instanceof Error?e.message:'No se pudo procesar la planilla.');}
        }}>{busy?'Validando…':'Procesar partido'}</button>
      </div>
    </>}
  </div>;
}
