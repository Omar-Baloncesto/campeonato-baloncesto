'use client';
import {useRef,useState} from 'react';
import type {Book} from '../lib/gestion-model';
import {nomina,officialFields,type Planilla} from '../lib/planilla';
import {comparePhoto,decodePhoto,fromPhoto,identify,inverted,photoGames,tokens,type Lectura,type FotoLado} from '../lib/foto';
import './foto.css';

async function jpeg(file:File){
  if(file.size>35000000)throw Error('Usa una foto de menos de 35 MB.');
  const src=URL.createObjectURL(file);
  try{
    const img=new Image();
    img.src=src;
    await img.decode().catch(()=>{throw Error('El celular no pudo abrir esa foto. Prueba con un JPG.');});
    const canvas=document.createElement('canvas');
    const size=Math.max(img.naturalWidth,img.naturalHeight);
    if(size<750)throw Error('La foto es muy pequeña. Acércate y fotografía la hoja completa.');
    for(const limit of [2600,2100,1700]){
      const scale=Math.min(1,limit/size);
      canvas.width=Math.round(img.naturalWidth*scale);canvas.height=Math.round(img.naturalHeight*scale);
      const ctx=canvas.getContext('2d');
      if(!ctx)throw Error('No se pudo preparar la imagen.');
      ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
      const blob=await new Promise<Blob|null>(ok=>canvas.toBlob(ok,'image/jpeg',.93));
      if(blob&&blob.size<=3500000)return blob;
    }
    throw Error('Prueba con una imagen más liviana.');
  }finally{URL.revokeObjectURL(src);}
}
type Props={book:Book;busy:boolean;lock:(v:boolean)=>void;save:(p:Planilla)=>Promise<void>};
export default function FotoPartido({book,busy,lock,save}:Props){
  const camera=useRef<HTMLInputElement>(null),gallery=useRef<HTMLInputElement>(null),fileInput=useRef<HTMLInputElement>(null);
  const games=photoGames(book).filter(m=>!m.blocked);
  const [status,say]=useState(''),[error,warn]=useState('');
  const [test,trial]=useState(false),[chosen,choose]=useState(''),[reverse,flip]=useState(false);
  const [draft,review]=useState<Lectura>(),[other,second]=useState<Lectura>();
  const [hint,note]=useState('');
  const chosenMatch=games.find(m=>m.id===chosen);
  const [show,expand]=useState(false);
  function clear(){review(undefined);second(undefined);warn('');say('');note('');choose('');flip(false);expand(false);}
  function change(i:number,v:Partial<FotoLado>){
    if(draft)review({...draft,lados:draft.lados.map((s,k)=>i===k?{...s,...v}:s)});
    warn('');
  }
  async function publish(f:Lectura,id:string,rev:boolean,verify:boolean){
    const sheet=fromPhoto(book,f,id,rev,verify);
    const m=games.find(g=>g.id===id)!;
    const score=sheet.lados.map(s=>s.canastas.reduce((n,c)=>n+c.valor,0));
    const title=id+' · '+m.home+' '+score[0]+' – '+score[1]+' '+m.away;
    if(verify){
      say('Lectura comprobada · '+title+(m.done?' · Marcador registrado '+m.scores.join('–'):'')+'. No se guardó nada.');
      return;
    }
    say('Guardando la planilla y actualizando estadísticas…');
    await save(sheet);
    clear();say('Publicado · '+title+'. Estadísticas actualizadas.');
  }
  async function run(work:()=>Promise<void>){
    lock(true);warn('');say('');
    try{await work();}catch(e){say('');warn(e instanceof Error?e.message:'Revisa la conexión y actualiza antes de volver a intentarlo.');}
    finally{lock(false);}
  }
  function read(input:HTMLInputElement,imported=false){
    const file=input.files?.[0];input.value='';
    if(!file||busy)return;
    clear();
    void run(async()=>{
      let readings:Lectura[];
      if(imported){
        if(file.size>30000)throw Error('Selecciona una lectura JSON de la planilla.');
        readings=[decodePhoto(JSON.parse(await file.text()))];
      }else{
        say('Preparando la foto…');
        const image=await jpeg(file);
        say('Comparando dos lecturas del marcador y los dorsales. Mantén abierta esta pantalla…');
        const r=await fetch('/api/gestion',{method:'PUT',body:image,headers:{'Content-Type':'image/jpeg','X-Gestion':'1'},cache:'no-store'});
        const result=await r.json().catch(()=>({error:'No se pudo leer la foto. Intenta de nuevo con buena conexión.'}));
        if(!r.ok||!result.readings)throw Error(result.error||'No se pudo leer la planilla.');
        readings=result.readings.map(decodePhoto);
      }
      // Priorizar la lectura que identifica el encuentro. Si hay dudas, siempre se revisa.
      const rank=(f:Lectura)=>Number(!!identify(book,f))*1000+f.lados.reduce((n,s)=>n+tokens(s.progresivo).filter(p=>!p.includes('?')).length,0);
      const [f,g]=readings.sort((a,b)=>rank(b)-rank(a));
      const m=identify(book,f),rev=!!m&&inverted(f,m.home);
      const reason=imported?'Lectura importada. Comprueba los datos antes de continuar.':comparePhoto(book,f,g);
      review(f);second(g);choose(m?.id||'');flip(rev);say('');note(reason);
      if(m&&(!reason||test))await publish(f,m.id,rev,test);
    });
  }
  return <section className="org-card photo">
    <div className="mg-top"><div><small>Mesa de control</small><h2>Foto de la planilla</h2></div>
      {!draft&&<label className="photo-check"><input type="checkbox" checked={test} disabled={busy} onChange={e=>{trial(e.target.checked);warn('');say('');}}/>Solo probar</label>}</div>
    {!draft&&<>
      <p>{test?'Podrás comparar una planilla antigua sin modificar los resultados.':'Al terminar, encuadra toda la hoja de frente. Si coinciden las dos lecturas y el partido está pendiente, se publica automáticamente.'}</p>
      <div className="photo-controls">
        <button disabled={busy} className="mg-main" onClick={()=>camera.current?.click()}>
          <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M3 6h4l2-3h6l2 3h4a1 1 0 0 1 1 1v13H2V7a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="4"/></svg>
          Tomar foto</button>
        <button disabled={busy} onClick={()=>gallery.current?.click()}>Elegir de galería</button>
      </div>
      <input hidden ref={camera} type="file" accept="image/*" capture="environment" onChange={e=>read(e.currentTarget)}/>
      <input hidden ref={gallery} type="file" accept="image/*" onChange={e=>read(e.currentTarget)}/>
      <p className="mg-hint">La foto se envía a dos modelos de IA por Vercel y consume créditos. La app no la guarda. Cubre firmas y licencias sin tapar los dorsales, las X ni el marcador.</p>
      <details><summary>¿Ya tienes una lectura en archivo?</summary>
        <p>Importa los datos JSON de una planilla transcrita para revisarlos sin usar créditos.</p>
        <input hidden type="file" accept=".json,application/json" ref={fileInput} onChange={e=>read(e.currentTarget,true)}/>
        <button disabled={busy} onClick={()=>fileInput.current?.click()}>Importar lectura</button>
      </details>
    </>}
    {status&&<p role="status">{status}</p>}
    {error&&<p role="alert">{error}</p>}
    {draft&&!busy&&<>
      <p className="photo-notice">{test?'Prueba sin guardar. ':'Todavía no se ha publicado. '}{hint}</p>
      <strong>{draft.fecha} · {draft.lados[0].equipo} {draft.lados[0].total} – {draft.lados[1].total} {draft.lados[1].equipo}</strong>
      <label>Partido del calendario<select value={chosen} onChange={e=>{choose(e.target.value);flip(inverted(draft,games.find(m=>m.id===e.target.value)?.home||''));warn('');}}>
        <option value="">Selecciona el partido de la foto</option>
        {games.map(m=><option key={m.id} value={m.id}>{m.id} · {m.date} · {m.home} vs. {m.away}{m.done?' · Registrado':''}</option>)}
      </select></label>
      {chosenMatch&&<label className="photo-check"><input type="checkbox" checked={reverse} onChange={e=>flip(e.target.checked)}/>El equipo A de la foto es el visitante</label>}
      <details><summary>Datos del partido, árbitros y mesa</summary><div className="org-grid">
        {officialFields.map(([, ,name],j)=><label key={j}>{name}<input maxLength={95} value={draft.mesa?.[j]||''} onChange={e=>review({...draft,mesa:officialFields.map((_,k)=>k===j?e.target.value:draft.mesa?.[k]||'')})}/></label>)}
      </div>{other?.mesa&&<p>Segunda lectura · {other.mesa.join(' / ')}</p>}</details>
      <div className="photo-sides">{draft.lados.map((s,i)=>{
        const t=chosenMatch?(i===Number(reverse)?chosenMatch.home:chosenMatch.away):s.equipo;
        const players=nomina(book,t).map(p=>p[3]),active=tokens(s.enJuego);
        const alt=other?.lados[i],pairs=tokens(s.progresivo);
        const doubtful=pairs.map((pair,index)=>{
          const [point,n]=pair.split(':');
          const option=tokens(alt?.progresivo||'').find(x=>x.split(':')[0]===point)?.split(':')[1];
          return {point,n,option,index};
        }).filter(({n,option})=>!players.includes(n)||!active.includes(n)||!!alt&&n!==option);
        return <fieldset key={i}><legend>{i?'B':'A'} · {t}</legend>
          <div className="photo-row">{[...s.parciales,s.total].map((v,j)=><label key={j}>{['C1','C2','C3','C4','Extra','Final'][j]}
            <input inputMode="numeric" maxLength={3} value={v} onChange={e=>change(i,j===5?{total:e.target.value}:{parciales:s.parciales.map((p,h)=>h===j?e.target.value:p)})}/>
          </label>)}</div>
          {alt&&s.parciales.some((x,j)=>Number(x)!==Number(alt.parciales[j]))&&<p className="photo-notice">Los parciales difieren. La segunda lectura indica {alt.parciales.slice(0,4).join(' · ')} y {alt.parciales[4]||'0'} en prórroga.</p>}
          <label>Dorsales en juego<input value={s.enJuego} onChange={e=>change(i,{enJuego:e.target.value})}/></label>
          {active.some(n=>!players.includes(n))&&<p className="photo-notice">Sin inscripción · {active.filter(n=>!players.includes(n)).join(', ')}. Confirma el dorsal en el papel antes de cambiarlo. El 0 y el 00 son distintos.</p>}
          <div className="photo-roster">{players.map(n=><button key={n} aria-pressed={active.includes(n)} onClick={()=>change(i,{enJuego:(active.includes(n)?active.filter(p=>p!==n):[...active,n]).join(' ')})}>{n}</button>)}</div>
          {!!doubtful.length&&<div className="photo-notice"><strong>Revisar dorsales · {doubtful.length}</strong>
            <p>Comprueba el dorsal escrito junto a cada punto acumulado. Las opciones incluyen a todos los inscritos.</p>
            <div className="org-grid">{doubtful.map(({point,n,option,index})=><label key={index}>Punto {point} · {n||'?'}{option&&option!==n?' o '+option:''}
              <select value={n||''} onChange={e=>{
                const value=e.target.value;
                change(i,{progresivo:pairs.map((p,j)=>j===index?point+':'+value:p).join(' ')});
              }}>{!players.includes(n)&&<option value={n||''}>{n||'?'} · Verificar</option>}
              {players.map(num=><option key={num} value={num}>{num}{active.includes(num)?'':' · sin X'}</option>)}</select>
            </label>)}</div></div>}
          <label>Progresivo · acumulado y dorsal<textarea rows={4} spellCheck={false} value={s.progresivo} onChange={e=>change(i,{progresivo:e.target.value})}/></label>
          <p className="mg-hint">Por ejemplo, 2:7 5:00 indica dos puntos del 7 y un triple del 00.</p>
          <details><summary>Faltas, tiempos muertos y técnicos</summary>
            {(['faltas','colectivas','tiempos','tecnico','auxiliar'] as const).map((k,j)=><label key={k}>{['Faltas por dorsal · 7:P1,P2 00:P','Faltas de equipo por cuarto · 1 2 4 0','Tiempos muertos por casilla · guion si vacía','Entrenador','Asistente'][j]}
              <input maxLength={k==='faltas'?450:95} value={s[k]||''} onChange={e=>change(i,{[k]:e.target.value})}/>
              {alt&&alt[k]!==s[k]&&<span>Segunda lectura · {alt[k]||'Vacío'}</span>}</label>)}
          </details>
          {alt&&<details><summary>Ver segunda lectura</summary><p>{alt.equipo} · {alt.parciales.join(' / ')} · Total {alt.total}</p><p>En juego · {alt.enJuego}</p><p>{alt.progresivo}</p></details>}
        </fieldset>;
      })}</div>
      {chosenMatch?.done&&!test&&<p role="alert">El resultado ya está guardado. Para corregirlo, abre Planilla en Partidos.</p>}
      {show&&<p>Comprueba el partido, la fecha y ambos equipos. Al confirmar se actualizará el campeonato del grupo.</p>}
      <div className="mg-actions"><button onClick={clear}>Descartar lectura</button>
        <button className="mg-main" disabled={!chosenMatch||(!test&&chosenMatch.done)} onClick={()=>{
          if(!test&&!show){expand(true);return;}
          void run(()=>publish(draft,chosen,reverse,test));
        }}>{test?'Comprobar sin guardar':show?'Confirmar y publicar':'Revisar y publicar'}</button></div>
    </>}
  </section>;
}
