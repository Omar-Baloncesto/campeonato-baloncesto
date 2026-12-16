-- Cada cambio de edición se archiva dentro de la misma transacción que publica el cuadro.
begin;
create table if not exists campeonato.ediciones (
 id bigint generated always as identity primary key,
 fecha timestamptz not null default now(),
 titulo text not null, modalidad text not null,
 libro jsonb not null
);
alter table campeonato.ediciones enable row level security;
revoke all on campeonato.ediciones from public,anon,authenticated;
grant select,insert on campeonato.ediciones to gestor_torneo;
grant usage on sequence campeonato.ediciones_id_seq to gestor_torneo;
drop policy if exists gestor_ediciones on campeonato.ediciones;
create policy gestor_ediciones on campeonato.ediciones for select to gestor_torneo using(true);
drop policy if exists archivar_ediciones on campeonato.ediciones;
create policy archivar_ediciones on campeonato.ediciones for insert to gestor_torneo with check (libro ? '__torneo');
insert into campeonato.secciones(nombre,indice,datos)
select '__torneo',-1,jsonb_build_array(jsonb_build_array('original',case when deporte='billar' then 'Billar · Club Tennis 2026' else 'Baloncesto · Segundo semestre 2026' end,case when deporte='billar' then 'Individual' else 'Equipos' end))
from campeonato.origen on conflict(nombre) do nothing;
-- torneo_guardar procesa las secciones por índice. La cabecera se bloquea y escribe primero.
create or replace function campeonato.archivar() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if old.nombre='__torneo' and old.datos#>>'{0,0}' is distinct from new.datos#>>'{0,0}' then
   insert into campeonato.ediciones(titulo,modalidad,libro)
   select old.datos#>>'{0,1}',old.datos#>>'{0,2}',jsonb_object_agg(nombre,datos)
   from campeonato.secciones where nombre<>'Visitas';
 end if;
 return new;
end $$;
revoke all on function campeonato.archivar() from public, anon, authenticated;
create or replace trigger archivar_edicion before update of datos on campeonato.secciones
for each row when (old.nombre='__torneo') execute function campeonato.archivar();
commit;
