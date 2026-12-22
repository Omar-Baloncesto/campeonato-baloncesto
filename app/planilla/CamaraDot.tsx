'use client';
import {useEffect,useRef,useState} from 'react';
import {pedido} from '../lib/lectura-dot';
import {jpeg,photoForDot,shareOptions} from '../lib/foto-local';
import './camara.css';

type Ready=Awaited<ReturnType<typeof photoForDot>> & {options:ShareData|null};
function CameraIcon(){
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
    <path d="M4 6h3l2-3h6l2 3h3a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="4"/>
  </svg>;
}

function Preview({photo,close,done}:{
  photo:Ready;close:()=>void;done:(msg:string)=>void;
}){
  const modal=useRef<HTMLDialogElement>(null);
  const image=useRef<HTMLImageElement>(null),download=useRef<HTMLAnchorElement>(null);
  const [sending,send]=useState(false),[failure,fail]=useState(''),[saved,mark]=useState(false);
  useEffect(()=>{
    const dialog=modal.current!;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  useEffect(()=>{
    const url=URL.createObjectURL(photo.file);
    image.current!.src=url;
    download.current!.href=url;
    return ()=>URL.revokeObjectURL(url);
  },[photo]);
  async function share(){
    if(!photo.options||sending)return;
    send(true);fail('');
    try{
      await navigator.share(photo.options);
      done('Cuando Dot termine, revisa la planilla antes de publicar. Si te devuelve un archivo, abre «Recibir lectura de Dot».');
    }catch(e){
      if((e as Error)?.name!=='AbortError')fail('No se pudo compartir. Guarda la foto y adjúntala en Dot.');
    }finally{send(false);}
  }
  const locked=sending;
  return <dialog ref={modal} aria-label="Enviar una copia a Dot" onCancel={e=>{e.preventDefault();if(!locked)close();}}>
    <div className="dot-review">
      <div className="dot-head"><strong>Compartir una copia con Dot</strong>
        <button type="button" className="dot-close" aria-label="Cancelar foto" disabled={locked} onClick={close}>×</button></div>
      <div className="dot-view">
        {/* La guía se añade después del área visible de la hoja. */}
        <div style={{aspectRatio:String(photo.aspect),maxWidth:'min(100%, '+(photo.aspect*43)+'dvh)'}}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img ref={image} alt="Vista previa de la planilla completa"/>
        </div>
      </div>
      <p>{photo.options?'Elige Dot en Compartir. Si no aparece, guarda la foto y adjúntala en Dot.':'Guarda la foto y adjúntala en Dot.'} Las instrucciones van incluidas.</p>
      {failure&&<p role="alert">{failure}</p>}
      <div className="dot-buttons">
        {photo.options&&<button type="button" className="dot-primary" onClick={share} disabled={locked}>{sending?'Compartiendo…':'Usar foto y compartir'}</button>}
        <a ref={download} className={photo.options?'dot-save':'dot-primary'} download={photo.file.name}
          aria-disabled={locked} onClick={e=>{if(locked){e.preventDefault();return;}
            mark(true);}}>
          {photo.options?'Guardar para Dot':'Usar foto y guardar para Dot'}</a>
      </div>
      {saved&&<button type="button" onClick={()=>done('Adjunta la imagen guardada en Dot. Las instrucciones ya están debajo de la foto.')}>Listo</button>}
    </div>
  </dialog>;
}

type Entry={id:string;fecha:string;ready:boolean};
const date=new Intl.DateTimeFormat('es-CO',{dateStyle:'short',timeStyle:'medium',timeZone:'America/Bogota'});
const label=(item:Entry)=>date.format(new Date(item.fecha));
async function request(url:string,method='GET',body?:Blob){
  const r=await fetch(url,{method,headers:{'X-Gestion':'1',...(body?{'Content-Type':'image/jpeg'}:{})},body,cache:'no-store',signal:AbortSignal.timeout(60000)});
  const data=await r.json().catch(()=>null);
  if(!data||!r.ok)throw Error(data?.error||'No se confirmó la operación. Vuelve a intentarlo.');
  return data;
}
type Props={edition:string;busy?:boolean;receive?:(value:unknown)=>void};
export default function CamaraDot({edition,busy=false,receive}:Props){
  const camera=useRef<HTMLInputElement>(null),gallery=useRef<HTMLInputElement>(null);
  const [items,setItems]=useState<Entry[]>([]),[picked,pick]=useState('');
  const [retry,hold]=useState<File>(),[copy,preview]=useState<Ready>();
  const [working,work]=useState(false),[notice,warn]=useState(''),[info,say]=useState('');
  const generation=useRef(0);
  const url='/api/gestion/fotos?torneo='+encodeURIComponent(edition);
  const item=items.find(m=>m.id===picked)||items[0];
  const src=item?url+'&id='+encodeURIComponent(item.id):'';
  const locked=busy||working;
  useEffect(()=>{
    let active=true;
    async function refresh(){
      if(document.visibilityState==='hidden')return;
      const n=++generation.current;
      try{
        const data=await request(url);
        if(active&&n===generation.current)setItems(data.items);
      }catch{if(active&&n===generation.current)warn('No se pudieron consultar las fotos. Revisa tu sesión o conexión.');}
    }
    void refresh();
    document.addEventListener('visibilitychange',refresh);
    return ()=>{active=false;document.removeEventListener('visibilitychange',refresh);};
  },[url]);

  async function run(task:()=>Promise<void>){
    if(locked)return;
    ++generation.current;
    work(true);warn('');say('');
    try{await task();}
    catch(e){say('');warn(e instanceof Error&&e.name==='Error'?e.message:'Revisa la conexión e inténtalo de nuevo.');}
    finally{++generation.current;work(false);}
  }
  function upload(file:File){
    void run(async()=>{
      hold(file);
      say('Subiendo la foto a Planilla…');
      const image=await jpeg(file);
      const data=await request(url,'PUT',image);
      hold(undefined);
      pick(data.id);
      setItems(list=>[data,...list.filter(x=>x.id!==data.id)]);
      say(data.duplicate?'Esta foto ya estaba en Planilla. Se conserva una sola copia.':'Foto guardada en Planilla.');
      const refreshed=await request(url).catch(()=>null);
      if(refreshed)setItems(refreshed.items);
    });
  }
  function take(input:HTMLInputElement){
    const file=input.files?.[0];
    input.value='';
    if(file)upload(file);
  }
  async function shareCopy(){
    say('Preparando una copia para Dot…');
    const r=await fetch(src,{cache:'no-store'});
    if(!r.ok)throw Error('Vuelve a entrar para compartir la foto.');
    const ready=await photoForDot(new File([await r.blob()],'foto.jpg',{type:'image/jpeg'}),pedido);
    preview({...ready,options:shareOptions(navigator,ready.file,pedido)});
    say('');
  }
  return <div className="dot-capture">
    <input hidden ref={camera} type="file" accept="image/*" capture="environment" onChange={e=>take(e.currentTarget)}/>
    <input hidden ref={gallery} type="file" accept="image/*" onChange={e=>take(e.currentTarget)}/>
    <div className="dot-actions">
      <button type="button" className="dot-primary" disabled={locked} onClick={()=>camera.current?.click()}><CameraIcon/>Tomar foto</button>
      <button type="button" disabled={locked} onClick={()=>gallery.current?.click()}>Elegir foto o archivo</button>
    </div>
    <p>Al aceptar la foto se guarda aquí, solo para el administrador. Cubre firmas y licencias antes de tomarla.</p>
    {info&&<p role="status">{info}</p>}
    {notice&&<p role="alert">{notice}</p>}
    {retry&&!working&&<button type="button" disabled={locked} onClick={()=>upload(retry)}>Reintentar subida</button>}
    {item&&<section className="dot-inbox" aria-label="Fotos guardadas del campeonato">
      <div className="dot-inbox-head"><strong>Fotos de la planilla · {items.length}</strong><span>Privado</span></div>
      {items.length>1?<select aria-label="Foto guardada" value={item.id} disabled={locked} onChange={e=>{pick(e.target.value);say('');warn('');}}>
        {items.map(x=><option key={x.id} value={x.id}>{label(x)}{x.ready?' · Lectura disponible':''}</option>)}
      </select>:<p>{label(item)}</p>}
      <a className="dot-zoom" target="_blank" rel="noopener" href={src} aria-label="Ampliar la foto guardada">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={src} src={src} alt="Planilla fotografiada" onError={()=>warn('No se pudo mostrar la foto guardada. Actualiza la página.')}/>
      </a>
      <p><strong>{item.ready?'Lectura disponible para revisar':'Foto guardada · Sin lectura automática'}</strong></p>
      <p>Guardar la foto no cambia el marcador ni las estadísticas.</p>
      {item.ready&&(receive?<button type="button" className="dot-primary" disabled={locked} onClick={()=>void run(async()=>{
        const data=await request(src+'&lectura=1');
        receive(data.lectura);
      })}>Revisar lectura en la planilla</button>:<a href="/gestion?vista=planilla">Revisar lectura en Organizar</a>)}
      <details><summary>Opciones de la foto</summary>
        <button type="button" disabled={locked} onClick={()=>void run(shareCopy)}>Compartir una copia con Dot</button>
        <button type="button" disabled={locked} onClick={()=>{
          if(confirm('¿Eliminar solo la foto del '+label(item)+' y su lectura? Los resultados no cambian.'))void run(async()=>{
            await request(src,'DELETE');setItems(list=>list.filter(x=>x.id!==item.id));pick('');say('Foto eliminada. Los resultados se conservan.');
          });
        }}>Eliminar esta foto</button>
      </details>
    </section>}
    {copy&&<Preview photo={copy} close={()=>preview(undefined)} done={msg=>{preview(undefined);say(msg);}}/>}
  </div>;
}
