'use client';

import {useState,useEffect,useRef} from 'react';
import {sport,sections,column,type Edit} from '../lib/gestion-model';
import type {State} from '../lib/torneo-db';
import PlanillaPartido from './PlanillaPartido';
import type {Planilla} from '../lib/planilla';
import './gestion.css';
import {daysIn} from '../lib/competencia';
import Participantes from './Participantes';
import {gameRows,openSheet} from '../lib/formato';
import {papel} from '../lib/papel';
import Cancha from '../planilla/Cancha';
import Centro from './Centro';
import Nuevo from './Nuevo';
import Guardados from './Guardados';
import type {Archive} from '../lib/competencia';
import Archivo,{type Pdf} from './Archivo';
import CambiarClave from './CambiarClave';
import FotoPartido from './FotoPartido';

async function call(method='GET',body?:object) {
  const res=await fetch('/api/gestion',{method,cache:'no-store',headers:{'Content-Type':'application/json','X-Gestion':'1'},
    body:body?JSON.stringify(body):undefined});
  const data=await res.json();
  if(!res.ok)throw Error(data.error||'No se pudo consultar la aplicación.');
  return data;
}
const message=(e:unknown)=>e instanceof Error?e.message:'No se pudo completar la operación.';
const normal=(v:string)=>v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const pageSize=25;
function calculated(section:string,index:number,row:string[],days:number){
  if(index<sections[section].header)return [];
  switch(section){
    case 'RESULTADOS':return [5,9,10,14,15];
    case 'Eliminación Simple':return +row[0]>0?[5,9,10,11,12]:[];
    case 'FIXTURE':return [9];
    case 'EstadisticasJugadores':
    case 'AsistenciasJugadores':
      if(!row[0]||row[0].startsWith('Equipo:')||row[0]==='Jugador')return [];
      return section==='EstadisticasJugadores'?[days+1,2*(days+1),3*(days+1),3*(days+1)+1]:[days+1,days+2,days+3,days+4];
    default:return [];
  }
}
const steps=[['torneo','Torneo'],['jugadores','Jugadores'],['equipos','Equipos'],['fixture','Fixture'],['planilla','Planilla'],['pdf','PDF']];
export default function Gestion(){
  const [view,viewAs]=useState('torneo');
  const [sheetId,selectSheet]=useState('');
  function navigate(key:string){
    viewAs(key);tab(false);setSection(key==='equipos'?'EQUIPOS':key==='jugadores'?'JUGADORES':'FIXTURE');
    setPage(0);setSearch('');selectSheet('');
  }
  const [advanced,advancedMode]=useState(false);
  const [history,showHistory]=useState(false);
  const [game,chooseGame]=useState('');
  const [state,setState]=useState<State|null>(null);
  const [section,setSection]=useState(Object.keys(sections)[0]);
  const [draft,setDraft]=useState<Edit|null>(null);
  const [search,setSearch]=useState('');
  const [page,setPage]=useState(0);
  const [error,setError]=useState('');
  const [info,setInfo]=useState('');
  const [busy,setBusy]=useState(false);
  const modal=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    let active=true;
    const target=new URLSearchParams(location.search).get('vista');
    if(target&&(target==='nuevo'||steps.some(s=>s[0]===target)))queueMicrotask(()=>{
      if(!active)return;
      navigate(target);
      const id=new URLSearchParams(location.search).get('partido');
      if(target==='planilla'&&id)selectSheet(id);
    });
    call().then(data=>{if(active)setState(data);}).catch(()=>{});
    return ()=>{active=false;};
  },[]);
  async function run(action:()=>Promise<void>){
    setBusy(true);setError('');setInfo('');
    try{await action();}catch(e){setError(message(e));}finally{setBusy(false);}
  }
  const editions=(state as (State&{archives?:Archive[]})|null)?.archives||[];
  const empty=state?.sections.find(s=>s.name==='__torneo')?.rows[0]?.[0]==='vacio';
  function tab(saved:boolean){
    showHistory(saved);advancedMode(false);chooseGame('');setError('');setInfo('');window.scrollTo(0,0);
  }
  function manage(action:'restore'|'archive'|'trashPublished'|'trash'|'undo',item:Archive){
    if(!state||busy)return;
    const {title,id,revision}=item;
    const ask={
      restore:'¿Publicar «'+title+'» para todo el grupo? El campeonato que esté publicado pasará al historial.',
      archive:'¿Archivar «'+title+'»? Seguirá disponible para consultar, sin quedar como el torneo publicado.',
      trashPublished:'¿Retirar «'+title+'» del grupo y enviarlo a la papelera? Podrás recuperar todos sus resultados.',
      trash:'¿Mover «'+title+'» a la papelera? Dejará de estar disponible para el grupo.',
      undo:'¿Recuperar «'+title+'» en el historial sin cambiar el campeonato publicado?'
    };
    if(!window.confirm(ask[action]))return;
    run(async()=>{
      const versions=Object.fromEntries(state.sections.map(s=>[s.name,s.version]));
      await call('PATCH',{edit:{action,id,revision},versions});
      setState(await call());if(action==='restore')navigate('torneo');else tab(true);
      setInfo('«'+title+'» '+({archive:'guardado en el historial.',restore:'publicado.',trash:'en la papelera.',trashPublished:'en la papelera.',undo:'recuperado en el historial.'})[action]);
    });
  }
  const selected=state?.sections.find(s=>s.name===section);
  async function processMatch(planilla:Planilla,description:string){
    setBusy(true);setInfo('');setError('');
    try{
      const versions=Object.fromEntries(state!.sections.map(s=>[s.name,s.version]));
      const existing=games.find(r=>r[0]===planilla.partido);
      const edit={planilla,correccion:!!(existing&&(+existing[7]||+existing[8]))};
      const {affected}=await call('PATCH',{edit,versions,preview:true}) as {affected:string[]};
      if(!affected.length){advancedMode(false);chooseGame('');setInfo('El partido ya estaba procesado.');return;}
      if(!window.confirm(description+'\n\nSe actualizará la planilla y se reemplazarán los datos de este partido en '+affected.map(k=>sections[k]?.label||'historial').join(', ')+'. ¿Confirmas?'))return;
      await call('PATCH',{edit,versions});
      setState(await call());navigate('planilla');selectSheet(planilla.partido);setInfo('Partido procesado. '+description);window.scrollTo(0,0);
    }finally{setBusy(false);}
  }
  async function sendEdit(edit:object,preview=false){
    if(!state)throw Error('Inicia sesión para administrar el campeonato.');
    setBusy(true);setError('');setInfo('');
    try{
      const versions=Object.fromEntries(state.sections.map(s=>[s.name,s.version]));
      const response=await call('PATCH',{edit,versions,preview});
      if(!preview)setState(await call());
      return response.matches||[];
    }finally{setBusy(false);}
  }
  const book=Object.fromEntries((state?.sections||[]).map(t=>[t.name,t.rows]));
  const games=state&&!empty?gameRows(book).filter(m=>!m[10]&&!m[11]):[];
  const sheet=games.find(r=>r[0]===sheetId)||games.find(r=>r[0]===book.PLANILLA?.[3]?.[4])||games.find(r=>!(+r[7]||+r[8]))||games.at(-1);
  const openGame=(id:string)=>{chooseGame(id);setSection('PLANILLA');advancedMode(true);setInfo('');setError('');window.scrollTo(0,0);};
  const rows=selected?.rows||[];
  const meta=sections[section];
  const days=daysIn(state?.sections.find(s=>s.name==='EstadisticasJugadores')?.rows||[]);
  const guarded=['PLANILLA','EQUIPOS','JUGADORES','FIXTURE','ListaEquipos','TablaPosiciones','PuntosJugadores','EquiposEmpatados'].includes(section);
  const fields=section==='EQUIPOS'?['Identificador','Nombre del equipo','Ciudad','Nombre del color','Activo','Color de la camiseta']:
    section==='JUGADORES'?['Identificador','Nombre y apellido','Equipo','Dorsal','Posición','Activo']:
    section==='AsistenciasJugadores'?['Jugador',...Array.from({length:days},(_,i)=>'Jornada '+(i+1)),'Total','Jugados','Fracción','%']:meta.fields;
  const width=Math.max(section==='EstadisticasJugadores'?3*days+5:section==='AsistenciasJugadores'?days+5:meta.width,...rows.map(r=>r.length));
  const titles=Array.from({length:width},(_,i)=>fields?.[i]||rows[meta.header-1]?.[i]||column(i));
  const automatic=draft?.row?calculated(section,draft.index,draft.row,days):[];
  const filtered=rows.map((r,i)=>({r,i})).filter(({r,i})=>i!==meta.header-1&&r.some(Boolean)&&normal(r.join(' ')).includes(normal(search)));
  function open(index:number){
    const row=rows[index]||[];
    setError('');setInfo('');
    setDraft({section,index,row:Array.from({length:width},(_,j)=>row[j]||'')});
    modal.current?.showModal();
  }
  function close(){
    modal.current?.close();setDraft(null);setError('');
  }
  async function save(edit:Edit){
    if(edit.row && rows[edit.index] && edit.row.every((x,i)=>x===(rows[edit.index][i]||''))){
      close();setInfo('No hay cambios para guardar.');return;
    }
    const versions=Object.fromEntries(state!.sections.map(s=>[s.name,s.version]));
    const {affected}=await call('PATCH',{edit,versions,preview:true}) as {affected:string[]};
    if(!affected.length){close();return;}
    const question=(edit.row?'Guardar cambios':'Vaciar esta fila')+' en '+affected.map(k=>sections[k]?.label||k).join(', ')+'?';
    if(!window.confirm('¿'+question))return;
    await call('PATCH',{edit,versions});
    close();setInfo('Cambios guardados.');if(!edit.row&&page>0&&filtered.length===page*pageSize+1)setPage(page-1);
    setState(await call());
  }
  if(state&&advanced&&section==='PLANILLA'&&game)return <div className={'management '+sport}>
    <PlanillaPartido initialGame={game} book={Object.fromEntries(state.sections.map(t=>[t.name,t.rows]))}
      busy={busy} process={processMatch} onExit={photo=>{
        navigate(photo?'planilla':'fixture');
      }}/>
  </div>;
  return <div className={'management '+sport}>
    <div className="mg-top">
      <div><small>Administración · {sport}</small><h1>Gestión del campeonato</h1></div>
      {state&&<div className="mg-actions">
        <button disabled={busy||history||empty||view==='nuevo'} onClick={()=>{if(advanced)navigate(view);else{advancedMode(true);setInfo('');setError('');chooseGame('');}}}>{advanced?'Volver al campeonato':'Opciones avanzadas'}</button>
        <button onClick={()=>run(async()=>{setState(await call());setInfo('Datos actualizados.');})} disabled={busy}>Actualizar</button>
        <CambiarClave busy={busy} save={async values=>{
          setError('');setInfo('');
          await call('POST',values);
          setInfo('Clave actualizada. Las demás sesiones se cerraron.');
        }}/>
        <button disabled={busy} onClick={()=>run(async()=>{await call('DELETE');setState(null);viewAs('torneo');showHistory(false);advancedMode(false);setSearch('');setPage(0);})}>Cerrar sesión</button>
      </div>}
    </div>
    {state&&<nav className="tg-tabs" aria-label="Administrar campeonatos">
      <button disabled={busy} aria-pressed={!history&&view!=='nuevo'} onClick={()=>navigate('torneo')}>Campeonato actual<span>{empty?'Sin publicar':'Publicado'}</span></button>
      <button disabled={busy} aria-pressed={!history&&view==='nuevo'} onClick={()=>navigate('nuevo')}>Nuevo campeonato<span>Empezar desde cero</span></button>
      <button disabled={busy} aria-pressed={history} onClick={()=>tab(true)}>Campeonatos guardados<span>{editions.filter(a=>!a.trash&&!a.active).length} archivados · Papelera</span></button>
    </nav>}
    {state&&!history&&!advanced&&!empty&&view!=='nuevo'&&<nav className="work-steps" aria-label="Pasos del campeonato">
      {steps.map(([key,label],i)=><button key={key} disabled={busy} onClick={()=>navigate(key)} aria-pressed={view===key}><span>{i+1}</span>{label}</button>)}
    </nav>}
    {error&&!draft&&<p role="alert">{error}</p>}
    {info&&<p role="status">{info}</p>}
    {!state?<form className="mg-login" onSubmit={e=>{
      e.preventDefault();const password=new FormData(e.currentTarget).get('password');
      run(async()=>{await call('POST',{password});setState(await call());});
    }}>
      <h2>Acceso del organizador</h2>
      <label>Clave de administración<input type="password" autoComplete="current-password" name="password" required/></label>
      <button className="mg-main" disabled={busy}>{busy?'Consultando…':'Entrar'}</button>
    </form>:history?<Guardados published={editions.filter(a=>a.active)} archives={editions.filter(a=>!a.active)} busy={busy} open={()=>navigate('torneo')} manage={manage}/>:view==='nuevo'?<Nuevo
      key={book.__torneo?.[0]?.[0]||'vacio'} book={book} send={sendEdit} close={()=>navigate('torneo')}/>:!advanced||empty?<>
    {!empty&&['jugadores','equipos'].includes(view)&&<Participantes key={view} book={book} teams={view==='equipos'} busy={busy} open={open}
      add={async(team,players)=>{
        setBusy(true);setInfo('');setError('');
        try{
          await call('PATCH',{edit:{action:'roster',team,players},versions:Object.fromEntries(state.sections.map(s=>[s.name,s.version]))});
          setState(await call());setInfo('Nómina guardada.');
        }catch(e){setError(message(e));throw e;}finally{setBusy(false);}
      }}/>}
    {!empty&&view==='planilla'&&<FotoPartido key={editions.find(a=>a.active)?.id} busy={busy} lock={setBusy} book={Object.fromEntries(state.sections.map(t=>[t.name,t.rows]))} save={async(planilla,lectura)=>{
      const versions=Object.fromEntries(state.sections.map(s=>[s.name,s.version]));
      await call('PATCH',{edit:{partido:planilla.partido,foto:true,lectura,edicion:book.__torneo[0][0]},versions});
      selectSheet(planilla.partido);
      setInfo('');setError('');
      try{setState(await call());}catch{setInfo('Resultado guardado. Actualiza la pantalla para ver los cambios.');}
    }}/>}
    {!empty&&view==='planilla'&&sheet&&<section className="org org-card">
      <div className="mg-top"><h2>Planillas del campeonato</h2>
        <button className="mg-main" onClick={()=>openGame(sheet[0])}>{+sheet[7]||+sheet[8]?'Ver o corregir':'Llenar a mano'}</button></div>
      <label>Partido y fecha<select value={sheet[0]} onChange={e=>selectSheet(e.target.value)}>
        {games.map(m=><option key={m[0]} value={m[0]}>{m[0]} · {m[5]} · {m[2]} vs. {m[4]} · {+m[7]||+m[8]?m[7]+' – '+m[8]:'Pendiente'}</option>)}
      </select></label>
      <Cancha paper={papel(book,sheet,openSheet(book,sheet))}/>
    </section>}
    {(view==='pdf'||empty)&&<Archivo pdfs={(state as State&{pdfs:Pdf[]|null}).pdfs} busy={busy} exportar={()=>run(async()=>{
      await call('PATCH',{archivar:true});setState(await call());
    })}/>}
    {(empty||view==='torneo'||view==='fixture')&&<Centro view={view} key={view+'-'+(editions.find(a=>a.active)?.id||'vacio')}
      book={Object.fromEntries(state.sections.map(t=>[t.name,t.rows]))}
      planilla={openGame} onNew={()=>navigate('nuevo')}
      send={sendEdit}/> }</>:<div className="mg-layout">
      <aside>{Object.entries(sections).map(([key,tab])=><button key={key} aria-pressed={section===key}
        onClick={()=>{setPage(0);setSection(key);setSearch('');setInfo('');setError('');}}>{tab.label}</button>)}</aside>
      <section>
        <div className="mg-top"><h2>{meta.label}</h2>
          {guarded?<button onClick={()=>navigate(section==='JUGADORES'?'jugadores':section==='EQUIPOS'?'equipos':section==='PLANILLA'?'planilla':'fixture')}>Abrir edición</button>:<button className="mg-main" onClick={()=>open(rows.length)}>+ Añadir registro</button>}
        </div>
        {section==='PLANILLA'&&<PlanillaPartido initialGame={game} key={state.sections.map(t=>t.version).join('-')} book={Object.fromEntries(state.sections.map(t=>[t.name,t.rows]))} busy={busy} process={processMatch}/>}
        <input aria-label="Buscar" placeholder="Buscar en esta sección" type="search" value={search}
          onChange={e=>{setSearch(e.target.value);setPage(0);}}/>
        <div className="mg-table"><table>
          <thead><tr><th>Fila</th>{titles.map((t,j)=><th key={j}>{t}</th>)}</tr></thead>
          <tbody>{filtered.slice(page*pageSize,(page+1)*pageSize).map(({r,i})=><tr key={i}>
            <td>{guarded?i+1:<button onClick={()=>open(i)}>Editar {i+1}</button>}</td>
            {titles.map((_,j)=><td key={j}>{r[j]||'—'}</td>)}
          </tr>)}</tbody>
        </table></div>
        <div className="mg-top">
          <span>{filtered.length} filas · Página {page+1} de {Math.max(1,Math.ceil(filtered.length/pageSize))}</span>
          <div className="mg-actions">
            <button disabled={!page} onClick={()=>setPage(page-1)}>Anterior</button>
            <button disabled={(page+1)*pageSize>=filtered.length} onClick={()=>setPage(page+1)}>Siguiente</button>
          </div>
        </div>
      </section>
    </div>}
    <dialog ref={modal} onCancel={e=>{e.preventDefault();if(!busy)close();}}>
      {draft?.row&&<form onSubmit={e=>{e.preventDefault();run(()=>save(draft));}}>
        <div className="mg-top"><h2>{meta.label}</h2><span>Fila {draft.index+1}</span></div>
        {automatic.length>0&&<p className="mg-hint">Los campos grises se calculan al guardar.</p>}
        <div className="mg-fields">{titles.map((title,i)=>!advanced&&['EQUIPOS','JUGADORES'].includes(section)&&(i===0||i>=6)?null:<label key={i}>
          {column(i)===title?'Columna '+title:column(i)+' · '+title}
          {section==='JUGADORES'&&i===2?<select value={draft.row?.[2]||''} onChange={e=>{
            const row=[...draft.row!];row[2]=e.target.value;setDraft({...draft,row});
          }}>{book.EQUIPOS.slice(1).filter(t=>t[1]).map(t=><option key={t[0]} value={t[0]}>{t[1]}</option>)}</select>:
          (section==='JUGADORES'&&i===5||section==='EQUIPOS'&&i===4)?<select value={draft.row?.[i]||'TRUE'} onChange={e=>{
            const row=[...draft.row!];row[i]=e.target.value;setDraft({...draft,row});
          }}><option value="TRUE">Sí</option><option value="FALSE">No</option></select>:
          <input type={section==='EQUIPOS'&&i===5?'color':'text'} readOnly={automatic.includes(i)||(['EQUIPOS','JUGADORES'].includes(section)&&i===0)} disabled={busy} value={draft.row?.[i]||''} maxLength={3000} onChange={e=>{
            const row=[...draft.row!];row[i]=e.target.value;
            if(section==='EQUIPOS'&&i===5&&row[3]?.startsWith('#'))row[3]=e.target.value;
            setDraft({...draft,row});
          }}/> }
        </label>)}</div>
        {error&&<p role="alert">{error}</p>}
        <div className="mg-actions">
          {!['EQUIPOS','JUGADORES'].includes(section)&&draft.index<rows.length&&<button className="mg-delete" type="button" disabled={busy}
            onClick={()=>run(()=>save({...draft,row:null}))}>Vaciar fila</button>}
          <button type="button" disabled={busy} onClick={close}>Cancelar</button>
          <button className="mg-main" disabled={busy}>{busy?'Validando…':'Guardar'}</button>
        </div>
      </form>}
    </dialog>
  </div>
}
