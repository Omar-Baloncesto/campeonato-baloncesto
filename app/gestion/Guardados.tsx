import {type Archive} from '../lib/competencia';
import './guardados.css';

type Props={
  published:Archive[];
  archives:Archive[];
  busy:boolean;
  open:()=>void;
  manage:(action:'archive'|'restore'|'trash'|'trashPublished'|'undo',item:Archive)=>void;
};

const dateFormat=new Intl.DateTimeFormat('es-CO',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Bogota'});

export default function Guardados({published,archives,busy,open,manage}:Props){
  const saved=archives.filter(a=>!a.trash);
  const trash=archives.filter(a=>a.trash);
  function row(a:Archive,active:boolean){
    return <article key={a.id} className={'mg-top org-line '+'tg-row'} aria-label={a.title+' · '+a.mode}>
      <div>
        <div className={'tg-category'}>
          <small>{a.mode}</small>
          {!a.trash&&<span className={active?'tg-public':'tg-saved'}>{active?'Publicado':'Archivado'}</span>}
        </div>
        <h3>{a.title}</h3>
        {a.date&&<time dateTime={a.date}>{a.trash?'Enviado a la papelera':'Último cambio'} · {dateFormat.format(new Date(a.date))}</time>}
      </div>
      {a.trash?<button disabled={busy} onClick={()=>manage('undo',a)}>Recuperar</button>:
        <div className="mg-actions">
          <a href={'/?torneo='+encodeURIComponent(a.id)} target="_blank" rel="noopener" className={'tg-view'}>Consultar ↗</a>
          {active&&<button disabled={busy} onClick={()=>manage('archive',a)}>Archivar</button>}
          <button disabled={busy} className="mg-delete" onClick={()=>manage(active?'trashPublished':'trash',a)}>Borrar</button>
          <button disabled={busy} className="mg-main" onClick={()=>active?open():manage('restore',a)}>
            {active?'Abrir torneo':'Abrir y publicar'}
          </button>
        </div>}
    </article>;
  }
  return <div className="org">
    <section className="org-card">
      <h2>Campeonatos guardados</h2>
      <p className={'tg-note'}>Cada torneo se guarda al publicarlo. Si publicas otro, el anterior queda archivado con todos sus resultados. «Consultar» abre el torneo sin cambiar el que ve el grupo. Para retirarlo del historial usa «Borrar»: irá a la papelera y podrás recuperarlo.</p>
      {!published.length&&!saved.length&&<p>Aún no hay campeonatos guardados.</p>}
      {published.map(a=>row(a,true))}
      {saved.map(a=>row(a,false))}
    </section>
    <details className="org-card">
      <summary>Papelera · {trash.length}</summary>
      <p className={'tg-note'}>Los torneos permanecen aquí hasta que los recuperes. Al recuperarlos vuelven al archivo y puedes elegir cuándo publicarlos.</p>
      {trash.map(a=>row(a,false))}
    </details>
  </div>;
}
