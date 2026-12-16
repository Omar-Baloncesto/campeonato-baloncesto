'use client';
import {useState} from 'react';
import {sport,type Book} from '../lib/gestion-model';
import {type Setup,type Match,type Entry,modeOf} from '../lib/competencia';
export type Send=(edit:object,preview?:boolean)=>Promise<Match[]>;
const pool=String(sport)==='billar';
const colors=['#1277c7','#e15245','#17926a','#d4ac19','#7552b2','#e36924'];
function entry(i:number,name='',partner=''):Entry{
  return {name,partner,goal:20,category:'Primera',players:'',city:'',color:colors[i%6]};
}
function shuffle<T,>(values:T[]){
  const arr=values.slice();
  for(let i=arr.length-1;i>0;i--){
    const j=Math.floor(crypto.getRandomValues(new Uint32Array(1))[0]/4294967296*(i+1));
    [arr[i],arr[j]]=[arr[j],arr[i]];
  }
  return arr;
}
const up=()=>window.scrollTo({top:0,behavior:'smooth'});
export default function Nuevo({book,send,close}:{book:Book;send:Send;close:()=>void}){
  const [s,set]=useState<Setup>(()=>({mode:pool?'':'Equipos',title:'',start:new Date(Date.now()-18000000).toISOString().slice(0,10),
    time:pool?'17:00':'16:30',size:4,legs:2,days:pool?1:7,duration:pool?60:75,seconds:40,limit:30,teams:[]}));
  const [step,go]=useState(pool?0:1);
  const [list,write]=useState('');
  const [busy,wait]=useState(false);
  const [error,warn]=useState('');
  const [preview,show]=useState<Match[]>([]);
  const pair=s.mode==='Parejas',unit=pool?pair?'parejas':'jugadores':'equipos';
  function move(i:number){go(i);warn('');up();}
  function change(p:Partial<Setup>){set({...s,...p});warn('');}
  function edit(i:number,p:Partial<Entry>){change({teams:s.teams.map((t,j)=>i===j?{...t,...p}:t)});}
  function paste(names:string[],random=false){
    let arr=names.map(v=>v.trim()).filter(Boolean);
    if(!arr.length)return warn('Escribe los nombres para añadirlos.');
    if(random)arr=shuffle(arr);
    if(pair&&arr.length%2)return warn('Falta una persona para completar la última pareja.');
    const teams=s.teams.slice();
    for(let i=0;i<arr.length;i+=pair?2:1)teams.push(entry(teams.length,arr[i],pair?arr[i+1]:''));
    change({teams});write('');
  }
  function load(){
    if(s.teams.length&&!confirm('¿Reemplazar la lista del borrador por los inscritos actuales?'))return;
    if(pool){
      const rows=book['Base de Datos'].slice(2).filter(r=>r[1]);
      const names=rows.flatMap(r=>modeOf(book)==='Parejas'?r[1].split(' / '):[r[1]]);
      if(pair&&names.length%2){write(names.join('\n'));warn('Hay un número impar de personas. Completa la lista antes de formar parejas.');return;}
      const teams:Entry[]=[];
      for(let i=0;i<names.length;i+=pair?2:1){
        const r=rows.find(t=>t[1]===names[i]||t[1]===names[i]+' / '+names[i+1]);
        teams.push({...entry(i,names[i],pair?names[i+1]:''),category:r?.[2]==='Segunda'?'Segunda':'Primera',goal:Number(r?.[4])||20,city:r?.[3]||''});
      }
      change({teams});
    }else change({teams:book.EQUIPOS.slice(1).filter(r=>r[1]).map((r,i)=>({...entry(i,r[1]),city:r[2]||'',color:r[5]||colors[i%6],
      players:book.JUGADORES.slice(1).filter(p=>p[2]===r[0]&&p[1]&&p[5]!=='FALSE').map(p=>p[3]+' '+p[1]).join('\n')}))});
  }
  async function draw(random:boolean,publish=false){
    if(publish&&!confirm('¿Publicar este campeonato? El actual quedará guardado en el historial y podrás recuperarlo.'))return;
    wait(true);warn('');
    try{
      const teams=s.teams.map(t=>({...t,name:t.name.trim(),partner:t.partner.trim()}));
      const setup={...s,title:s.title.trim(),teams:random?shuffle(teams):teams};
      const games=await send({action:'new',setup},!publish);
      if(publish){close();up();return;}
      set(setup);show(games);move(3);
    }catch(e){warn((e as Error).message);}finally{wait(false);}
  }
  const fields:[keyof Pick<Setup,'duration'|'days'|'seconds'|'limit'>,string][]=[['duration','Minutos por partido'],['days','Días entre jornadas']];
  if(pool)fields.push(['limit','Límite de entradas'],['seconds','Segundos por entrada']);
  const groups=new Map<string,Set<string>>();
  for(const m of preview.filter(m=>!m.blocked)){
    const key=m.label.split(' · ')[0],g=groups.get(key)||new Set<string>();g.add(m.home);g.add(m.away);groups.set(key,g);
  }
  return <div className="org-card org-wizard">
    <div className="mg-top"><small>Nuevo campeonato · {step+(pool?1:0)} de {pool?4:3} {s.mode&&' · '+s.mode}</small>
      <button disabled={busy} onClick={()=>{if((!s.title&&!s.teams.length)||confirm('¿Salir y descartar este borrador?'))close();}}>Cancelar</button></div>
    {step===0&&<><h2>¿Cómo se juega el campeonato?</h2><div className="org-grid">
      {['Individual','Parejas'].map((v,i)=><button key={v} className="org-mode" onClick={()=>{
        if(s.mode!==v&&s.teams.length&&!confirm('¿Cambiar de modalidad y reiniciar los inscritos del borrador?'))return;
        change({mode:v,teams:v===s.mode?s.teams:[]});move(1);
      }}><strong>{v}</strong><div>{i?'Dos personas por inscripción, con una meta y una clasificación compartidas.':'Cada participante tiene su categoría, meta y clasificación.'}</div></button>)}</div></>}
    {step===1&&<><h2>Configura el torneo</h2>
      <label>Nombre del campeonato<input maxLength={90} value={s.title} placeholder="Ej. Copa de verano" onChange={e=>change({title:e.target.value})}/></label>
      <div className="org-grid">
        <label>Primera jornada<input type="date" value={s.start} onChange={e=>change({start:e.target.value})}/></label>
        <label>Hora de inicio<input type="time" value={s.time} onChange={e=>change({time:e.target.value})}/></label>
        {fields.map(([k,label])=><label key={k}>{label}<input type="number" min="1" value={s[k]||''} onChange={e=>change({[k]:+e.target.value})}/></label>)}
        {pool?<label>Integrantes por grupo (aprox.)<select value={s.size} onChange={e=>change({size:+e.target.value})}>{[2,3,4,5].map(v=><option key={v}>{v}</option>)}</select></label>:
          <label>Fase regular<select value={s.legs} onChange={e=>change({legs:+e.target.value})}><option value="2">Ida y vuelta</option><option value="1">Solo ida</option></select></label>}
      </div>
      <p>{pool?'Grupos equilibrados de 2 a 5, con una mesa por grupo. La clasificación define los cruces de eliminación directa.':'Con 6 equipos hay play-in para los puestos 3 a 6. Con 4 o 5, los cuatro mejores pasan a semifinales.'}</p>
      <div className="mg-actions">{pool&&<button onClick={()=>move(0)}>Modalidad</button>}<button className="mg-main" disabled={!s.title.trim()||!s.start||!s.time} onClick={()=>move(2)}>Inscribir {unit} →</button></div></>}
    {step===2&&<><div className="mg-top"><h2>{s.teams.length} {unit} · {pool?'2 a 64':'4 a 6'}</h2><button onClick={load}>Usar inscritos actuales</button></div>
      <details open={!s.teams.length}><summary>Añadir varios de una vez</summary>
        <textarea rows={4} aria-label="Lista de nombres" placeholder={pair?'Un nombre por línea o dos nombres separados por /':pool?'Un jugador por línea':'Un equipo por línea'} value={list} onChange={e=>write(e.target.value)}/>
        <div className="mg-actions"><button onClick={()=>paste(list.split(pair?/[\n/]/:/\n/))}>{pair?'Formar en orden':'Añadir lista'}</button>
        {pair&&<button onClick={()=>paste(list.split(/[\n/]/),true)}>Sortear parejas</button>}</div>
      </details>
      {!pool&&<p>Para llevar puntos y asistencia por jugador, incluye la nómina de cada equipo. Puedes pegar hasta 12 líneas con dorsal y nombre.</p>}
      {s.teams.map((t,i)=><div className="org-entry" key={i}>
        <b>{i+1}</b>
        <label>{pair?'Integrante A':pool?'Jugador':'Equipo'}<input value={t.name} onChange={e=>edit(i,{name:e.target.value})}/></label>
        {pair&&<label>Integrante B<input value={t.partner} onChange={e=>edit(i,{partner:e.target.value})}/></label>}
        {pool&&!pair&&<label>Categoría<select value={t.category} onChange={e=>edit(i,{category:e.target.value,goal:e.target.value==='Primera'?20:17})}><option>Primera</option><option>Segunda</option></select></label>}
        {pool?<label>Meta<input type="number" min="1" value={t.goal||''} onChange={e=>edit(i,{goal:+e.target.value})}/></label>:<label>Color<input type="color" value={t.color} onChange={e=>edit(i,{color:e.target.value})}/></label>}
        <label>Ciudad<input value={t.city} onChange={e=>edit(i,{city:e.target.value})}/></label>
        <button aria-label={'Quitar inscripción '+(i+1)} onClick={()=>change({teams:s.teams.filter((_,j)=>i!==j)})}>×</button>
        {!pool&&<details><summary>Nómina · {t.players.split('\n').filter(v=>v.trim()).length} jugadores</summary><textarea rows={5} aria-label={'Nómina '+t.name} placeholder={'7 Ana Pérez\n12 Juan Díaz'} value={t.players} onChange={e=>edit(i,{players:e.target.value})}/></details>}
      </div>)}
      <div className="mg-top"><button onClick={()=>change({teams:[...s.teams,entry(s.teams.length)]})}>+ Añadir {pair?'pareja':pool?'jugador':'equipo'}</button>
        {pair&&s.teams.length>1&&<button onClick={()=>{const a=shuffle(s.teams.flatMap(t=>[t.name,t.partner]));change({teams:s.teams.map((t,i)=>({...t,name:a[i*2],partner:a[i*2+1]}))});}}>Mezclar integrantes</button>}</div>
      <div className="mg-actions"><button onClick={()=>move(1)}>Atrás</button><button disabled={busy} onClick={()=>draw(false)}>Usar este orden</button>
      <button disabled={busy} className="mg-main" onClick={()=>draw(true)}>Sortear {pool?'grupos':'calendario'} →</button></div></>}
    {step===3&&<><h2>{s.title} · Vista previa</h2>
      <p>{s.teams.length} {unit} · {preview.length} partidos en total. El campeonato actual sigue publicado hasta que confirmes.</p>
      {pool&&<div className="org-grid">{[...groups].map(([g,names])=><div key={g} className="org-box"><small>{g}</small>{[...names].map(n=><div key={n}>{n}</div>)}</div>)}</div>}
      <div className="mg-actions"><button disabled={busy} onClick={()=>move(2)}>Editar inscritos</button><button disabled={busy} onClick={()=>draw(true)}>Repetir sorteo</button>
        <button disabled={busy} className="mg-main" onClick={()=>draw(false,true)}>Publicar campeonato</button></div>
      <div className="org-preview">{preview.map(m=><div key={m.stage+m.index}><span>{m.label} · {m.date} {m.time}</span><div>{m.home||'Por definir'} vs. {m.away||'Por definir'}</div></div>)}</div></>}
    {busy&&<p role="status">Procesando…</p>}{error&&<p role="alert">{error}</p>}
  </div>;
}
