'use client';
import Cancha from '../planilla/Cancha';
import {papel} from '../lib/papel';
import {useState} from 'react';
import type {Book} from '../lib/gestion-model';
import {gameRows,openSheet} from '../lib/formato';
import {cellKey,officialFields,teamFields,teamFouls,nomina,partidoActual,type Lado,type Planilla} from '../lib/planilla';

type Props={onExit?:(photo:boolean)=>void;book:Book;busy:boolean;initialGame?:string;process:(data:Planilla,description:string)=>Promise<void>};
const puntos=(team:Lado)=>team.canastas.reduce((n,c)=>n+c.valor,0);

export default function PlanillaPartido({book,busy,process,initialGame,onExit}:Props){
  const matches=gameRows(book);
  const current=partidoActual(book);
  const [data,setData]=useState<Planilla|null>(()=>{const m=matches.find(r=>r[0]===initialGame);return m?openSheet(book,m):null;});
  const [active,switchTeam]=useState(0),[editing,edit]=useState(false);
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
  const saved=!!game&&!!(+game[7]||+game[8]||game[10]||game[11]);
  const writing=editing||!saved;
  const dirty=!!(data&&game&&writing&&JSON.stringify(openSheet(book,game))!==JSON.stringify(data));
  const leave=()=>!dirty||window.confirm('¿Salir sin guardar los cambios de la planilla?');
  const titles=['1.º','2.º','3.º','4.º','Prórroga'];
  const names=game?[game[2],game[4]]:[];
  function select(m?:string[]){
    if(!leave())return;
    setData(m?openSheet(book,m):null);setError('');switchTeam(0);edit(false);
  }
  const totals=data?.lados.map(puntos)??[];
  const scores=game&&saved&&!editing?[game[7],game[8]]:totals;
  const overtime=data?.lados.some(s=>Number(s.periodos[4])>0);
  const canEdit=!!game&&!game[10]&&!game[11];
  const hasSheet=game?.[0]===current?.[0]||book.__torneo?.slice(1).some(r=>r[0]===game?.[0]);
  const recorded=!!data&&data.lados.some(s=>s.jugadores.length>0||s.canastas.length>0);
  const readonly=(label:string,value?:string)=>value?<div key={label} className="act-note"><span>{label}</span><b>{value}</b></div>:null;
  return <div className="mg-card act">
    {onExit?<div className="mg-top">
      <button disabled={busy} onClick={()=>{if(leave())onExit(false);}}>← Partidos</button>
      <button disabled={busy} onClick={()=>{if(leave())onExit(true);}}>Planilla desde Dot</button>
    </div>:<label>Buscar otra planilla
      <select disabled={busy} value={data?.partido||''} onChange={e=>select(matches.find(m=>m[0]===e.target.value))}>
        <option value="">Selecciona un partido</option>
        {matches.map(m=><option key={m[0]} value={m[0]}>{m[0]} · {m[5]} · {m[2]} vs. {m[4]}</option>)}
      </select>
    </label>}
    {!data&&current&&<button disabled={busy} onClick={()=>select(current)}>Abrir planilla actual · {current[0]}</button>}
    {data&&game&&<>
      <div className="act-result">
        <div className="mg-top"><small>{game[0]} · {game[5]}</small><span>{writing?(saved?'Corrección sin guardar':'Registro manual'):'Resultado final'}</span></div>
        <div className="act-score">
          <strong>{names[0]}</strong><b>{scores[0]} – {scores[1]}</b><strong>{names[1]}</strong>
        </div>
        {!writing&&Number(scores[0])!==Number(scores[1])&&<p>Ganó {Number(scores[0])>Number(scores[1])?names[0]:names[1]} por {Math.abs(Number(scores[0])-Number(scores[1]))} {Math.abs(Number(scores[0])-Number(scores[1]))===1?'punto':'puntos'}.</p>}
        {writing&&<p>El marcador suma las canastas de los jugadores.</p>}
      </div>
      {!writing&&<>
        <div className="mg-top"><h2>Puntos por cuarto</h2>
          {canEdit&&<button disabled={busy} onClick={()=>edit(true)}>Corregir planilla</button>}
        </div>
        <table className="act-table" aria-label="Puntos por cuarto">
          <thead><tr><th>Equipo</th>{titles.slice(0,overtime?5:4).map(t=><th key={t}>{t}</th>)}<th>Total</th></tr></thead>
          <tbody>{data.lados.map((s,i)=><tr key={i}><th scope="row">{names[i]}</th>
            {s.periodos.slice(0,overtime?5:4).map((v,j)=><td key={j}>{v||'–'}</td>)}<td>{scores[i]}</td></tr>)}</tbody>
        </table>
        {canEdit&&<p className="act-help">Partido guardado. Toca un equipo y luego el nombre de un jugador para ver sus canastas.</p>}
      </>}
      <details className="sheet-details" key={game[0]}><summary>{writing?'Ver cómo queda la planilla':'Ver formato original de la planilla'}</summary>
        <Cancha paper={papel(book,game,data,true,writing)}/>
      </details>
      {game[0].startsWith('KO-')&&<p className="act-help">Este partido de eliminación se guarda aparte de los promedios de liga.</p>}
      {writing&&<div className="mg-top">
        <h2>{saved?'Corregir planilla':'Anotar a mano'}</h2>
        {saved&&<button disabled={busy} onClick={()=>select(game)}>Cancelar cambios</button>}
      </div>}
      {writing&&<p className="act-help">Elige un equipo, completa sus cuartos y marca a quienes jugaron. Toca el nombre de un jugador para registrar sus canastas. Repite con el otro equipo.</p>}
      {!writing&&<h2>Jugadores y puntos</h2>}
      <div className="act-switch" role="group" aria-label="Seleccionar equipo">
        {names.map((team,i)=><button key={team} aria-pressed={active===i} onClick={()=>switchTeam(i)}>{team}</button>)}
      </div>
      {data.lados.map((side,k)=>{
        if(k!==active)return null;
        const team=names[k],roster=nomina(book,team),score=puntos(side),sum=side.periodos.reduce((n,v)=>n+Number(v),0);
        const empty=side.periodos.findIndex(v=>v==='');
        const closed=side.periodos.slice(0,4).every(v=>v!=='');
        const next=empty>=0&&empty<4?empty:-1;
        const last=side.canastas.at(-1);
        const rows=roster.map(player=>{
          const numero=player[3],checked=side.jugadores.includes(numero);
          const shots=side.canastas.filter(c=>c.numero===numero);
          const hits=[1,2,3].map(v=>shots.filter(c=>c.valor===v).length);
          return {player,numero,checked,shots,hits,points:shots.reduce((n,c)=>n+c.valor,0)};
        });
        const inactive=rows.filter(p=>!p.checked&&!p.points);
        const played=rows.filter(p=>p.checked||p.points);
        return <div className="act-team" key={team}>
          {!writing&&<>
            {!recorded?<p>Solo se guardó el marcador. Faltan las anotaciones por jugador.</p>:<>
              <p className="act-balance">{score===Number(scores[k])?'✓ Los '+score+' puntos de los jugadores coinciden con el marcador.':'Revisa el reparto. Los jugadores suman '+score+' puntos y el marcador indica '+scores[k]+'.'}</p>
              <div className="act-line act-head"><span>Dorsal</span><span>Jugador</span><span>Puntos</span></div>
              {played.map(({player,numero,checked,points,hits})=><details className="act-player" key={numero}>
                <summary><span className="act-number">{numero}</span><strong>{player[1]}{!checked&&<em>Revisar participación</em>}</strong><b>{points}</b></summary>
                <p>Tiros libres {hits[0]} · Dobles {hits[1]} · Triples {hits[2]}</p>
              </details>)}
              <div className="mg-top act-total"><b>Total de {team}</b><b>{score} puntos</b></div>
              {inactive.length>0&&<details><summary>Sin participación registrada ({inactive.length})</summary>
                {inactive.map(({numero,player})=><p key={numero}>#{numero} · {player[1]}</p>)}</details>}
            </>}
          </>}
          {writing&&<fieldset disabled={busy} className="act-entry">
            <legend>1. Puntos de {team} por cuarto</legend>
            <div className="mg-periods">{side.periodos.map((v,i)=><label key={i}>{titles[i]}
              <input inputMode="numeric" aria-label={i===4?'Puntos de prórroga':'Puntos del cuarto '+(i+1)} placeholder={i===4?'–':'0'} value={v} onChange={e=>{
                const x=e.target.value;
                if(/^\d{0,3}$/.test(x))update(k,{periodos:side.periodos.map((p,j)=>j===i?x:p)});
              }}/>
            </label>)}</div>
            <p className="act-help">Si no hubo prórroga, déjala en blanco. Si hubo varias, suma sus puntos.</p>
            <div className="act-balance" aria-live="polite">
              <div className="mg-top"><b>Cuartos · {sum} puntos</b><b>Jugadores · {score} puntos</b></div>
              {!closed?'Completa los cuatro cuartos.':score===sum?'✓ Las dos sumas coinciden.':score<sum?'Faltan '+(sum-score)+' puntos por asignar a jugadores.':'Los jugadores suman '+(score-sum)+' puntos de más.'}
            </div>
            {next>=0&&score>sum&&<button className="act-fill" onClick={()=>update(k,{periodos:side.periodos.map((x,j)=>j===next?String(score-sum):x)})}>
              Asignar {score-sum} puntos al {titles[next]} cuarto</button>}
            <h3>2. ¿Quién jugó y cuánto anotó?</h3>
            <p className="act-help">Marca también a quienes jugaron sin anotar. Cada canasta marca al jugador automáticamente.</p>
            {!roster.length&&<p role="alert">Añade jugadores en Nóminas antes de procesar el partido.</p>}
            {rows.map(({numero,player,checked,hits,points})=><div className="act-edit" key={numero}>
              <label><input type="checkbox" checked={checked} aria-label={player[1]+' jugó'} onChange={()=>{
                if(checked&&points){window.alert('El jugador tiene puntos. Quita sus canastas antes de desmarcar «Jugó».');return;}
                update(k,{jugadores:checked?side.jugadores.filter(n=>n!==numero):[...side.jugadores,numero]});
              }}/>Jugó</label>
              <details className="act-player">
                <summary><span className="act-number">{numero}</span><strong>{player[1]}</strong><b>{points} pts</b></summary>
                <div className="act-shots">
                  {hits.map((count,i)=>{
                    const valor=i+1,kind=['Tiro libre','Doble','Triple'][i];
                    return <div key={kind}><strong>{kind}</strong><span>{count} × {valor}</span>
                      <button className="mg-main" aria-label={'Sumar '+kind+' a '+player[1]} onClick={()=>update(k,{jugadores:checked?side.jugadores:[...side.jugadores,numero],canastas:[...side.canastas,{numero,valor}]})}>+{valor}</button>
                      {count>0&&<button aria-label={'Quitar '+kind+' de '+player[1]} onClick={()=>{
                        const index=side.canastas.map(c=>c.numero===numero&&c.valor===valor).lastIndexOf(true);
                        update(k,{canastas:side.canastas.filter((_,j)=>j!==index)});
                      }}>−{valor}</button>}
                    </div>;
                  })}
                </div>
              </details>
            </div>)}
            {last&&<button className="act-fill" onClick={()=>update(k,{canastas:side.canastas.slice(0,-1)})}>Deshacer última entrada · {last.valor} pts del #{last.numero}</button>}
            {saved&&!hasSheet&&<p className="act-help">El orden de las canastas se reconstruyó a partir de los totales históricos.</p>}
            <details className="sheet-details"><summary>Faltas, tiempos muertos y entrenadores</summary>
              <div className="org-grid">{teamFields(k).map(([r,c,label])=>field(r,c,label))}</div>
              <div className="org-grid">{[0,1,2,3].map(q=>{
                const cells=teamFouls(k,q).map(([r,c])=>cellKey(r,c));
                return <label key={q}>Faltas del cuarto {q+1}
                  <select value={cells.filter(id=>data.acta?.[id]).length} onChange={e=>mark(cells.map((id,i)=>[id,i<+e.target.value?'X':'']))}>
                    {[0,1,2,3,4].map(v=><option key={v} value={v}>{v===4?'4 o más':v}</option>)}</select></label>;
              })}</div>
              {nomina(book,team).map((player,i)=><div key={player[0]}><b>#{player[3]} {player[1]}</b>
                <div className="foul-grid">{[0,15,16,17,18,19].map(c=>field(15+24*k+i,c,c?'F'+(c-14):'Licencia',c?4:35))}</div></div>)}
            </details>
          </fieldset>}
          {!writing&&<details className="sheet-details"><summary>Faltas y tiempos muertos de {team}</summary>
            {!hasSheet?<p>No se conserva el detalle del acta original.</p>:<>
              {[0,1,2,3].map(q=>readonly('Faltas del '+titles[q]+' cuarto',String(teamFouls(k,q).filter(([r,c])=>data.acta?.[cellKey(r,c)]).length)))}
              {teamFields(k).map(([r,c,label])=>readonly(label,data.acta?.[cellKey(r,c)]))}
              {roster.map((player,i)=>readonly(player[1],[15,16,17,18,19].map(c=>data.acta?.[cellKey(15+24*k+i,c)]).filter(Boolean).join(' · ')))}
            </>}
          </details>}
        </div>;
      })}
      <details className="sheet-details"><summary>Datos del partido, árbitros y mesa</summary>
        {writing?<div className="org-grid">{officialFields.map(([r,c,label])=>field(r,c,label))}</div>:
        !hasSheet?<p>No hay datos de mesa en el archivo histórico.</p>:officialFields.map(([r,c,label])=>readonly(label,data.acta?.[cellKey(r,c)]||'–'))}
      </details>
      {writing&&<button onClick={()=>{switchTeam(1-active);document.querySelector('.act-switch')?.scrollIntoView({block:'center'});}}>Revisar {names[1-active]} →</button>}
      {error&&<p role="alert">{error}</p>}
      {writing&&<div className="act-submit">
        <b>{names[0]} {totals[0]} – {totals[1]} {names[1]}</b>
        <button className="mg-main" disabled={busy||!dirty} onClick={async()=>{
          setError('');
          try{await process(data,game[0]+' · '+names[0]+' '+totals[0]+' – '+totals[1]+' '+names[1]);}
          catch(e){setError(e instanceof Error?e.message:'No se pudo procesar la planilla.');}
        }}>{busy?'Validando…':saved?'Guardar corrección':'Procesar partido'}</button>
      </div>}
    </>}
  </div>;
}
