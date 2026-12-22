'use client';
import {useEffect,useRef,useState} from 'react';
import {pedido} from '../lib/lectura-dot';
import {photoForDot,shareOptions} from '../lib/foto-local';
import './camara.css';

type Ready=Awaited<ReturnType<typeof photoForDot>> & {options:ShareData|null};
function CameraIcon(){
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
    <path d="M4 6h3l2-3h6l2 3h3a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="4"/>
  </svg>;
}

function Preview({photo,close,retake,pending,notice,done}:{
  photo:Ready;close:()=>void;retake:(input:HTMLInputElement)=>void;pending:boolean;notice:string;done:(msg:string)=>void;
}){
  const modal=useRef<HTMLDialogElement>(null),camera=useRef<HTMLInputElement>(null);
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
    if(!photo.options||pending||sending)return;
    send(true);fail('');
    try{
      await navigator.share(photo.options);
      done('Cuando Dot termine, revisa la planilla antes de publicar. Si te devuelve un archivo, abre «Recibir lectura de Dot».');
    }catch(e){
      if((e as Error)?.name!=='AbortError')fail('No se pudo compartir. Guarda la foto y adjúntala en Dot.');
    }finally{send(false);}
  }
  const locked=sending||pending;
  return <dialog ref={modal} aria-label="Revisar foto de la planilla" onCancel={e=>{e.preventDefault();if(!locked)close();}}>
    <div className="dot-review">
      <div className="dot-head"><strong>¿Se lee bien la planilla?</strong>
        <button type="button" className="dot-close" aria-label="Cancelar foto" disabled={locked} onClick={close}>×</button></div>
      <div className="dot-view">
        {/* La guía se añade después del área visible de la hoja. */}
        <div style={{aspectRatio:String(photo.aspect),maxWidth:'min(100%, '+(photo.aspect*43)+'dvh)'}}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img ref={image} alt="Vista previa de la planilla completa"/>
        </div>
      </div>
      <p>{photo.options?'Elige Dot en Compartir. Si no aparece, guarda la foto y adjúntala en Dot.':'Guarda la foto y adjúntala en Dot.'} Las instrucciones van incluidas.</p>
      {pending?<p role="status">Preparando la nueva foto…</p>:(failure||notice)&&<p role="alert">{failure||notice}</p>}
      <div className="dot-buttons">
        {photo.options&&<button type="button" className="dot-primary" onClick={share} disabled={locked}>{sending?'Compartiendo…':'Usar foto y compartir'}</button>}
        <a ref={download} className={photo.options?'dot-save':'dot-primary'} download={photo.file.name}
          aria-disabled={locked} onClick={e=>{if(locked){e.preventDefault();return;}
            mark(true);}}>
          {photo.options?'Guardar para Dot':'Usar foto y guardar para Dot'}</a>
        <button type="button" className="dot-retake" disabled={locked} onClick={()=>{fail('');camera.current?.click();}}>Volver a tomar</button>
      </div>
      {saved&&<button type="button" onClick={()=>done('Adjunta la imagen guardada en Dot. Las instrucciones ya están debajo de la foto.')}>Listo</button>}
      <input hidden ref={camera} type="file" accept="image/*" capture="environment" onChange={e=>retake(e.currentTarget)}/>
    </div>
  </dialog>;
}

export default function CamaraDot({busy=false}:{busy?:boolean}){
  const camera=useRef<HTMLInputElement>(null),gallery=useRef<HTMLInputElement>(null);
  const [photo,show]=useState<Ready>(),[pending,prepare]=useState(false);
  const [notice,warn]=useState(''),[info,say]=useState('');
  async function take(input:HTMLInputElement){
    const file=input.files?.[0];
    input.value='';
    if(!file||busy||pending)return;
    prepare(true);warn('');say('');
    try{
      const ready=await photoForDot(file,pedido);
      show({...ready,options:shareOptions(navigator,ready.file,pedido)});
    }catch(e){warn(e instanceof Error?e.message:'Prueba otra foto con buena luz.');}
    finally{prepare(false);}
  }
  function finish(message:string){show(undefined);warn('');say(message);}
  return <div className="dot-capture">
    <input hidden ref={camera} type="file" accept="image/*" capture="environment" onChange={e=>take(e.currentTarget)}/>
    <input hidden ref={gallery} type="file" accept="image/*" onChange={e=>take(e.currentTarget)}/>
    <div className="dot-actions">
      <button type="button" className="dot-primary" disabled={busy||pending} onClick={()=>camera.current?.click()}><CameraIcon/>Tomar foto</button>
      <button type="button" disabled={busy||pending} onClick={()=>gallery.current?.click()}>Elegir de la galería</button>
    </div>
    <p>Encuadra toda la hoja y cubre las firmas y licencias. Las instrucciones para Dot se añaden al pie de la foto.</p>
    {photo?<Preview key={photo.file.name} photo={photo} pending={pending} notice={notice?notice+' Se mantiene la foto anterior.':''} retake={take} close={()=>finish('')} done={finish}/>:
      notice?<p role="alert">{notice}</p>:(pending||info)&&<p role="status">{pending?'Preparando la foto…':info}</p>}
  </div>;
}
