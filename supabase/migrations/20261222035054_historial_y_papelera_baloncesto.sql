-- La edición publicada vive en secciones y su identificador se conserva al recuperarla.
alter table campeonato.ediciones add column papelera boolean not null default false,
  add column revision integer not null default 1;
create unique index edicion_por_torneo on campeonato.ediciones ((libro#>>'{__torneo,0,0}'));
grant update (libro,titulo,modalidad,fecha,revision,papelera) on campeonato.ediciones to gestor_torneo;
create policy gestionar_ediciones on campeonato.ediciones for update to gestor_torneo
  using (true) with check (libro ? '__torneo');

create or replace function campeonato.archivar() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if old.nombre='__torneo' and old.datos#>>'{0,0}' <> 'vacio'
    and old.datos#>>'{0,0}' is distinct from new.datos#>>'{0,0}' then
   insert into campeonato.ediciones as e(titulo,modalidad,libro)
   select old.datos#>>'{0,1}',old.datos#>>'{0,2}',jsonb_object_agg(nombre,datos)
   from campeonato.secciones where nombre<>'Visitas'
   on conflict ((libro#>>'{__torneo,0,0}')) do update set libro=excluded.libro,
     titulo=excluded.titulo,modalidad=excluded.modalidad,fecha=now(),revision=e.revision+1,papelera=false;
 end if;
 return new;
end $$;

create function campeonato.gestionar_edicion(accion text,destino text,esperada integer,versiones jsonb)
returns boolean language plpgsql security invoker set search_path='' as $$
declare actual text; ficha campeonato.ediciones%rowtype; cambios jsonb;
begin
 select datos#>>'{0,0}' into actual from campeonato.secciones where nombre='__torneo' for update;
 if actual is null or destino is null or destino='vacio' or
  exists (select 1 from campeonato.secciones s where s.version is distinct from (versiones->>s.nombre)::integer)
  then raise exception 'version_conflict' using errcode='40001'; end if;
 if accion in ('archive','trashPublished') and actual=destino then
   -- Mantener únicamente los encabezados necesarios para armar el siguiente torneo.
   select jsonb_object_agg(nombre,case
     when nombre='__torneo' then '[["vacio","","Equipos"]]'::jsonb
     when nombre in ('EQUIPOS','JUGADORES','FIXTURE','TablaPosiciones') then jsonb_build_array(datos->0)
     when nombre='PuntosJugadores' then jsonb_build_array('[]'::jsonb,jsonb_set(datos->1,'{0}','""'::jsonb))
     else '[]'::jsonb end) into cambios from campeonato.secciones where nombre<>'Visitas';
   perform public.torneo_guardar('baloncesto',cambios,versiones);
   if accion='trashPublished' then
     update campeonato.ediciones set papelera=true,revision=revision+1,fecha=now()
       where libro#>>'{__torneo,0,0}'=actual;
     if not found then raise exception 'version_conflict' using errcode='40001'; end if;
   end if;
 elsif accion in ('restore','trash','undo') and destino<>actual then
   select * into ficha from campeonato.ediciones
    where libro#>>'{__torneo,0,0}'=destino and revision=esperada and papelera=(accion='undo') for update;
   if not found then raise exception 'version_conflict' using errcode='40001'; end if;
   if accion='restore' then
     perform public.torneo_guardar('baloncesto',ficha.libro-'Visitas',versiones);
   else
     update campeonato.ediciones set papelera=(accion='trash'),revision=revision+1,fecha=now() where id=ficha.id;
   end if;
 else raise exception 'version_conflict' using errcode='40001';
 end if;
 return true;
end $$;
revoke all on function campeonato.gestionar_edicion(text,text,integer,jsonb) from public,anon,authenticated;
grant execute on function campeonato.gestionar_edicion(text,text,integer,jsonb) to gestor_torneo;
