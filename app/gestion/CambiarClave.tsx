'use client';
import {useRef,useState} from 'react';

type Props={busy:boolean;save:(values:object)=>Promise<void>};
export default function CambiarClave({busy,save}:Props){
  const modal=useRef<HTMLDialogElement>(null);
  const [visible,show]=useState(false),[sending,send]=useState(false),[error,warn]=useState('');
  const type=visible?'text':'password';
  return <>
    <button type="button" disabled={busy} onClick={()=>modal.current?.showModal()}>Cambiar clave</button>
    <dialog ref={modal} className="mg-key" aria-labelledby="mg-key-title"
      onCancel={e=>{if(sending)e.preventDefault();}}
      onClose={()=>{modal.current?.querySelector('form')?.reset();warn('');show(false);}}>
      <form method="post" onInput={()=>warn('')} onSubmit={async e=>{
        e.preventDefault();
        if(sending)return;
        const data=new FormData(e.currentTarget);
        const actual=data.get('actual'),nueva=data.get('nueva'),repetida=data.get('repetida');
        if(nueva!==repetida){warn('Las claves nuevas no coinciden.');return;}
        if(nueva===actual){warn('Elige una clave diferente de la actual.');return;}
        warn('');send(true);
        try{await save({action:'cambiarClave',actual,nueva,repetida});modal.current?.close();}
        catch(e){warn(e instanceof Error?e.message:'No se pudo cambiar la clave.');}
        finally{send(false);}
      }}>
        <h2 id="mg-key-title">Cambiar clave de administrador</h2>
        <p>Esta clave da acceso a todos tus campeonatos y al panel de visitas.</p>
        <label>Clave actual<input name="actual" type={type} autoComplete="current-password" required disabled={sending}/></label>
        <label>Nueva clave<input name="nueva" type={type} autoComplete="new-password" minLength={16} maxLength={128} required disabled={sending} aria-describedby="mg-key-help"/>
          <span id="mg-key-help">De 16 a 128 caracteres. Puedes usar una frase.</span></label>
        <label>Repite la nueva clave<input name="repetida" type={type} autoComplete="new-password" minLength={16} maxLength={128} required disabled={sending}/></label>
        <label className="mg-reveal"><input type="checkbox" checked={visible} onChange={e=>show(e.target.checked)}/>Mostrar claves</label>
        <p>Al guardar, se cerrarán las demás sesiones. Seguirás conectado aquí.</p>
        {error&&<p role="alert">{error}</p>}
        <div className="mg-actions">
          <button type="button" disabled={sending} onClick={()=>modal.current?.close()}>Cancelar</button>
          <button className="mg-main" type="submit" disabled={sending}>{sending?'Guardando…':'Guardar nueva clave'}</button>
        </div>
      </form>
    </dialog>
  </>;
}
