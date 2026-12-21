'use client';
import {useState} from 'react';
import type {Book} from '../lib/gestion-model';
import {gameRows,openSheet} from '../lib/formato';
import {cellKey,officialFields,teamFields,teamFouls,nomina,partidoActual,type Lado,type Planilla} from '../lib/planilla';

type Props={book:Book;busy:boolean;initialGame?:string;process:(data:Planilla,description:string)=>Promise<void>};
const puntos=(team:Lado)=>team.canastas.reduce((n,c)=>n+c.valor,0);

export default function PlanillaPartido({book,busy,process,initialGame}:Props){
  const matches=gameRows(book);
  const current=partidoActual(book);
  const [data,setData]=useState<Planilla|null>(()=>{const m=matches.find(r=>r[0]===initialGame);return m?openSheet(book,m):null;});
  const [error,setError]=useState('');
  const game=matches.find(r=>r[0]===data?.partido);
  const update=(side:number,change:Partial<Lado>)=>{
    if(!data)return;
    setError('');
    setData({...data,lados:data.lados.map((x,i)=>i===side?{...x,...change}:x)});
  };
  function mark(entries:[string,string][]){
    if(data)setData({...data,acta:{...data.acta,...Object.fromEntries(entries)}});
  }
  function field(r:number,c:number,label:string,limit=90){
    const id=cellKey(r,c);
    return <label key={id}>{label}<input maxLength={limit} disabled={busy} value={data?.acta?.[id]||''} onChange={e=>mark([[id,e.target.value]])}/></label>;
  }
  return <div className="mg-card">
    <label>Partido de liga o eliminatoria
      <select disabled={busy} value={data?.partido||''} onChange={e=>{
        if(data&&!window.confirm('¿Descartar los cambios de esta planilla sin procesar?'))return;
        const m=matches.find(r=>r[0]===e.target.value);
        setData(m?openSheet(book,m):null);setError('');
      }}>
        <option value="">Selecciona un partido</option>
        {matches.map(m=><option key={m[0]} value={m[0]}>{m[0]} · {m[5]} · {m[2]} vs. {m[4]}{current===m?' · Planilla actual':''}</option>)}
      </select>
    </label>
    {!data&&current&&<button disabled={busy} onClick={()=>setData(openSheet(book,current))}>Abrir planilla actual · {current[0]}</button>}
    {data&&game&&<>
      {game[0].startsWith('KO-')&&<p className="mg-hint">Eliminatoria · El acta guarda las canastas y los asistentes de este partido por separado. Los promedios de la fase regular no cambian.</p>}
      <p className="mg-hint">{game===current||book.__torneo?.some(r=>r[0]===game[0])?'Planilla guardada.':(+game[7]||+game[8])?game[0].startsWith('KO-')?'Hay parciales, sin anotadores registrados.':'Se recuperaron los registros individuales disponibles. El orden original puede variar.':''} Revisa los puntos de cada período y marca a quienes jugaron. Usa + para anotar y − para quitar una canasta. Si hay varias prórrogas, suma sus puntos en Extra.</p>
      <div className="live-score"><strong>{game[2]}</strong><b>{puntos(data.lados[0])} – {puntos(data.lados[1])}</b><strong>{game[4]}</strong></div>
      <details><summary>Datos del partido, árbitros y mesa</summary><div className="org-grid">{officialFields.map(([r,c,label])=>field(r,c,label))}</div></details>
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
            <button type="button" onClick={()=>{
              const i=side.periodos.findIndex(x=>!x);
              if(i<0||score<sum)return;
              update(k,{periodos:side.periodos.map((x,j)=>i===j?String(score-sum):x)});
            }} disabled={!side.periodos.includes('')||score<sum}>Cerrar periodo con las canastas anotadas</button>
            <details className="sheet-details"><summary>Faltas, tiempos muertos y entrenadores</summary>
              <div className="org-grid">{teamFields(k).map(([r,c,label])=>field(r,c,label))}</div>
              <div className="org-grid">{[0,1,2,3].map(q=>{
                const cells=teamFouls(k,q).map(([r,c])=>cellKey(r,c));
                return <label key={q}>Faltas de equipo · C{q+1}
                  <select value={cells.filter(id=>data.acta?.[id]).length} onChange={e=>mark(cells.map((id,i)=>[id,i<+e.target.value?'X':'']))}>
                    {[0,1,2,3,4].map(v=><option key={v} value={v}>{v===4?'4 o más':v}</option>)}</select></label>;
              })}</div>
              {nomina(book,team).map((player,i)=><div key={player[0]}><b>#{player[3]} {player[1]}</b>
                <div className="foul-grid">{[0,15,16,17,18,19].map(c=>field(15+24*k+i,c,c?'F'+(c-14):'Licencia',c?4:35))}</div></div>)}
            </details>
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
