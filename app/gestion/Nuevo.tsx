'use client';
import {useState,useEffect} from 'react';
import type {Book} from '../lib/gestion-model';
import {type Setup,type Match,type Entry,parseRoster,unique,norm} from '../lib/competencia';
export type Send=(edit:object,preview?:boolean)=>Promise<Match[]>;
const colors=['#1277c7','#e15245','#17926a','#d4ac19','#7552b2','#e36924','#2b9fb0','#da4689','#526178','#8da02e'];
function entry(i:number,name=''):Entry{
  return {name,partner:'',goal:20,category:'',players:'',city:'',color:colors[i%10]};
}
function shuffle(teams:Entry[]){
  const arr=teams.slice();
  for(let i=arr.length-1;i>0;i--){
    const j=Math.floor(crypto.getRandomValues(new Uint32Array(1))[0]/4294967296*(i+1));
    [arr[i],arr[j]]=[arr[j],arr[i]];
  }
  return arr;
}
export function Roster({name,value,onChange}:{name:string;value:string;onChange:(v:string)=>void}){
  const [number,num]=useState(''),[player,set]=useState(''),[error,warn]=useState('');
  const count=value.split('\n').filter(x=>x.trim()).length;
  function add(){
    try{
      const line=(value.trim()+'\n'+number+' '+player.trim()).trim();
      parseRoster(line,name||'Equipo');
      onChange(line);num('');set('');warn('');
    }catch(e){warn((e as Error).message);}
  }
  return <div className="roster">
    <div className="player-add">
      <label>Dorsal<input inputMode="numeric" maxLength={2} placeholder="7" value={number} onChange={e=>num(e.target.value)}/></label>
      <label>Nombre y apellido<input value={player} placeholder="Ana Pérez" onKeyDown={e=>{if(e.key==='Enter'&&number&&player.trim())add();}} onChange={e=>set(e.target.value)}/></label>
      <button disabled={!number||!player.trim()||count>=12} onClick={add}>Añadir</button>
    </div>
    {error&&<p role="alert">{error}</p>}
    <label>Lista editable · {count} de 12. También puedes pegar una nómina
      <textarea aria-label={'Nómina '+name} placeholder={'7 Ana Pérez\n12 Juan Díaz'} value={value} rows={Math.min(12,Math.max(3,count))} onChange={e=>{warn('');onChange(e.target.value);}}/>
    </label>
    {(number||player)&&<p>Pulsa Añadir para incluir el jugador en la lista.</p>}
  </div>;
}
export default function Nuevo({book,send,close}:{book:Book;send:Send;close:()=>void}){
  const key='basket.draft.'+book.__torneo?.[0]?.[0];
  const [s,set]=useState<Setup & {pool?:string}>(()=>{
    try{const data=sessionStorage.getItem(key);if(data)return JSON.parse(data);}catch{}
    return {mode:'Equipos',title:'',start:new Date(Date.now()-18000000).toISOString().slice(0,10),
      time:'16:30',size:6,legs:2,days:7,duration:75,seconds:40,limit:30,teams:[]};
  });
  useEffect(()=>{try{sessionStorage.setItem(key,JSON.stringify(s));}catch{}},[s,key]);
  const [step,go]=useState(1),[list,write]=useState(''),[busy,wait]=useState(false);
  const [error,warn]=useState(''),[preview,show]=useState<Match[]>([]);
  const n=s.size,rounds=(n-1+n%2)*s.legs,games=n*(n-1)*s.legs/2;
  function move(i:number){go(i);warn('');window.scrollTo(0,0);}
  function change(p:Partial<Setup & {pool?:string}>){set({...s,...p});warn('');}
  function edit(i:number,p:Partial<Entry>){change({teams:s.teams.map((t,j)=>i===j?{...t,...p}:t)});}
  function resize(size:number){
    if(size<n&&s.teams.slice(size).some(t=>t.name||t.players)&&!confirm('¿Retirar los últimos equipos del borrador con sus jugadores?'))return;
    change({size,teams:Array.from({length:size},(_,i)=>s.teams[i]||entry(i))});
  }
  function load(){
    if(s.teams.some(t=>t.name||t.players)&&!confirm('¿Reemplazar los inscritos del borrador por los del torneo activo?'))return;
    const teams=book.EQUIPOS.slice(1).filter(r=>r[1]).map((r,i)=>({...entry(i,r[1]),city:r[2]||'',color:r[5]||colors[i%10],
      players:book.JUGADORES.slice(1).filter(p=>p[2]===r[0]&&p[1]&&p[5]!=='FALSE').map(p=>p[3]+' '+p[1]).join('\n')}));
    change({size:Math.max(teams.length,n),teams:Array.from({length:Math.max(teams.length,n)},(_,i)=>teams[i]||entry(i))});
  }
  function paste(){
    const names=list.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
    if(!names.length||names.length>s.teams.filter(t=>!t.name.trim()).length)return warn('Pega un nombre por línea, sin exceder los cupos libres.');
    change({teams:s.teams.map(t=>t.name.trim()||!names.length?t:{...t,name:names.shift()!})});write('');
  }
  const pool=(s.pool||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  const players=s.teams.flatMap(t=>t.players.split('\n').filter(Boolean).map(x=>norm(x.replace(/^#?\d+[.\s,-]+/,''))));
  const pending=pool.filter(p=>!players.includes(norm(p)));
  function checkNames(){
    try{
      unique(pool);
      if(pool.length>n*12)throw Error('Hay más jugadores que cupos. Máximo 12 por equipo.');
      move(3);
    }catch(e){warn((e as Error).message);}
  }
  function distribute(names:string[],target?:number){
    try{
      const teams=structuredClone(s.teams);
      const rows=teams.map(t=>parseRoster(t.players,t.name));
      for(const player of names){
        const i=target??rows.reduce((best,r,j)=>r.length<rows[best].length?j:best,0);
        if(rows[i].length>=12)throw Error('Equipo completo. Máximo 12 jugadores.');
        const free=Array.from({length:99},(_,k)=>String(k+1)).find(number=>!rows[i].some(p=>p[0]===number))!;
        rows[i].push([free,player]);teams[i].players=rows[i].map(p=>p.join(' ')).join('\n');
      }
      change({teams});
    }catch(e){warn((e as Error).message);}
  }
  function discard(){try{sessionStorage.removeItem(key);}catch{} close();}
  async function draw(random:boolean,publish=false){
    if(publish&&!confirm(book.__torneo[0][0]==='vacio'?'¿Guardar y publicar este campeonato?':'¿Guardar y publicar este campeonato? El actual quedará en Campeonatos guardados con todos sus resultados.'))return;
    wait(true);warn('');
    try{
      if(pending.length)throw Error('Asigna a todos los jugadores inscritos antes de generar el calendario.');
      const setup={...s,title:s.title.trim(),teams:random?shuffle(s.teams):s.teams};
      const games=await send({action:'new',setup},!publish);
      if(publish){discard();window.scrollTo(0,0);return;}
      set(setup);show(games);move(4);
    }catch(e){warn((e as Error).message);}finally{wait(false);}
  }
  return <div className="org-card org-wizard">
    <div className="mg-top"><small>Nuevo campeonato · Paso {step} de 4</small>
      <div className="mg-actions"><button disabled={busy} onClick={close}>Salir y conservar</button>
      <button disabled={busy} onClick={()=>{if(confirm('¿Descartar el borrador de esta pestaña?'))discard();}}>Descartar</button></div>
    </div>
    <div className="wizard-steps">{['Torneo','Jugadores','Equipos','Fixture'].map((v,i)=><span key={v} aria-current={i+1===step?'step':undefined}>{i+1} · {v}</span>)}</div>
    {step===1&&<>
      <h2>Configura el campeonato</h2>
      <p>{book.__torneo?.[0]?.[0]!=='vacio'?'El campeonato actual seguirá publicado mientras preparas este borrador. Al publicar el nuevo, el anterior quedará guardado íntegro en Campeonatos guardados.':'El nuevo campeonato se inicia desde cero.'}</p>
      <label>Nombre del campeonato<input maxLength={90} value={s.title} placeholder="Ej. Copa de verano" onChange={e=>change({title:e.target.value})}/></label>
      <fieldset><legend>¿Cuántos equipos juegan?</legend>
        <div className="team-count">{[4,5,6,7,8,9,10].map(k=><button key={k} aria-pressed={n===k} onClick={()=>resize(k)}>{k}</button>)}</div>
      </fieldset>
      <div className="org-grid">
        <label>Fase regular<select value={s.legs} onChange={e=>change({legs:+e.target.value})}><option value="2">Ida y vuelta</option><option value="1">Solo ida</option></select></label>
        <label>Primera jornada<input type="date" value={s.start} onChange={e=>change({start:e.target.value})}/></label>
        <label>Inicio<input type="time" value={s.time} onChange={e=>change({time:e.target.value})}/></label>
        <label>Minutos por partido<input type="number" min={5} max={360} value={s.duration||''} onChange={e=>change({duration:+e.target.value})}/></label>
        <label>Días entre jornadas<input type="number" min={1} max={30} value={s.days||''} onChange={e=>change({days:+e.target.value})}/></label>
      </div>
      <div className="org-box org-cover"><h2>{rounds} jornadas · {games} partidos de liga</h2>
        <div>{n%2?'Descansa un equipo por jornada. ':''}{n>=6?'Los dos primeros pasan a semifinales. El 3.º juega con el 6.º y el 4.º con el 5.º por los otros dos cupos.':'Semifinales entre el 1.º y el 4.º, y entre el 2.º y el 3.º.'} Los ganadores de semifinales juegan la final.</div></div>
      <div className="mg-top"><p>El borrador se conserva en esta pestaña hasta cerrarla.</p><button className="mg-main" disabled={!s.title.trim()||!s.start||!s.time} onClick={()=>{resize(n);move(2);}}>Inscribir jugadores →</button></div>
    </>}
    {step===2&&<>
      <h2>Jugadores del campeonato</h2>
      <label>Escribe o pega un nombre completo por línea, sin dorsal
        <textarea rows={7} value={s.pool||''} onChange={e=>change({pool:e.target.value})} placeholder={'Ana Pérez\nDaniel Rojas'}/></label>
      <strong>{pool.length} de {n*12} cupos</strong>
      <p>Puedes completar esta lista después. Los dorsales se asignan al formar los equipos.</p>
      {book.JUGADORES.some((r,i)=>i&&r[1])&&<button onClick={()=>{
        const names=book.JUGADORES.slice(1).filter(p=>p[1]&&p[5]!=='FALSE').map(p=>p[1]);
        change({pool:[...new Set([...pool,...names])].join('\n')});
      }}>Añadir los jugadores del torneo actual</button>}
      <div className="mg-actions"><button onClick={()=>move(1)}>Atrás</button>
        <button className="mg-main" onClick={checkNames}>Formar {n} equipos →</button></div>
    </>}
    {step===3&&<>
      <div className="mg-top"><h2>{s.teams.filter(t=>t.name.trim()).length} de {n} equipos</h2><button onClick={load}>Usar inscritos actuales</button></div>
      <details><summary>Pegar nombres de equipos</summary><textarea rows={4} placeholder="Un equipo por línea" value={list} onChange={e=>write(e.target.value)}/><button onClick={paste}>Completar campos vacíos</button></details>
      {pool.length>0&&<div className="org-box">
        <div className="mg-top"><h2>{pending.length} por asignar</h2>
          {!!pending.length&&<button onClick={()=>distribute(pending)}>Repartir por igual</button>}</div>
        <p>Elige un equipo por jugador o reparte los pendientes por cantidad. Puedes cambiar los dorsales en cada nómina. Al quitar un nombre de la nómina vuelve a esta lista.</p>
        <div className="org-grid">{pending.map(player=><label key={player}>{player}
          <select value="" onChange={e=>{if(e.target.value!=='')distribute([player],+e.target.value);}}>
            <option value="">Elegir equipo</option>{s.teams.map((t,j)=><option key={j} value={j}>{t.name||'Equipo '+(j+1)}</option>)}
          </select></label>)}</div>
      </div>}
      <p>Puedes inscribir jugadores ahora o más adelante. Usa los dorsales 0, 00 o del 1 al 99.</p>
      {s.teams.map((t,i)=><div className="org-entry" key={i} style={{borderLeftColor:t.color}}>
        <b>{i+1}</b><label>Equipo<input value={t.name} onChange={e=>edit(i,{name:e.target.value})}/></label>
        <label>Color<input type="color" value={t.color} onChange={e=>edit(i,{color:e.target.value})}/></label>
        <label>Ciudad<input value={t.city} onChange={e=>edit(i,{city:e.target.value})}/></label>
        <details><summary>Nómina · {t.players.split('\n').filter(v=>v.trim()).length} jugadores</summary>
          <Roster name={t.name} value={t.players} onChange={players=>edit(i,{players})}/></details>
      </div>)}
      <div className="mg-actions"><button onClick={()=>move(2)}>Atrás</button><button disabled={busy} onClick={()=>draw(false)}>Usar este orden</button>
      <button disabled={busy} className="mg-main" onClick={()=>draw(true)}>Sortear calendario →</button></div>
    </>}
    {step===4&&<><h2>{s.title} · Vista previa</h2>
      <p>{n} equipos · {games} partidos de liga y {preview.length-games} de eliminación. Al publicar, el nuevo campeonato quedará activo; el anterior, si existe, se archivará con todos sus datos.</p>
      <div className="mg-actions"><button disabled={busy} onClick={()=>move(3)}>Editar inscritos</button><button disabled={busy} onClick={()=>draw(true)}>Repetir sorteo</button>
        <button disabled={busy} className="mg-main" onClick={()=>draw(false,true)}>Publicar campeonato</button></div>
      <div className="org-preview">{preview.map((m,i)=>{
        const rest=n%2&&i<games&&(i+1)%Math.floor(n/2)===0?s.teams.find(t=>!preview.slice(i+1-Math.floor(n/2),i+1).some(g=>[g.home,g.away].includes(t.name.trim()))):null;
        return <div key={m.stage+m.index}><span>{m.label} · {m.date} {m.time}</span><div>{m.home||'Por definir'} vs. {m.away||'Por definir'}</div>{rest&&<strong>Descansa {rest.name}</strong>}</div>;
      })}</div></>}
    {busy&&<p role="status">Procesando…</p>}{error&&<p role="alert">{error}</p>}
  </div>;
}
