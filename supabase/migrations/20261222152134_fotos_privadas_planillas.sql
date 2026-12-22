-- Las fotos privadas se mantienen fuera de las secciones y de las vistas públicas.
create table campeonato.fotos_planilla (
  id uuid primary key default gen_random_uuid(),
  edicion text not null check (length(edicion) between 1 and 90),
  fecha timestamptz not null default now(),
  huella text not null check (huella ~ '^[a-f0-9]{64}$'),
  foto bytea not null check (octet_length(foto) between 200 and 3500000),
  lectura jsonb check (lectura is null or (jsonb_typeof(lectura)='object' and octet_length(lectura::text)<=30000)),
  unique (edicion,huella)
);
create index fotos_por_edicion on campeonato.fotos_planilla (edicion,fecha desc);
alter table campeonato.fotos_planilla enable row level security;
revoke all on campeonato.fotos_planilla from public,anon,authenticated,service_role,gestor_torneo;
grant select,delete,insert (edicion,huella,foto) on campeonato.fotos_planilla to gestor_torneo;
create policy fotos_leer on campeonato.fotos_planilla for select to gestor_torneo
  using (edicion=(select datos#>>'{0,0}' from campeonato.secciones where nombre='__torneo'));
create policy fotos_subir on campeonato.fotos_planilla for insert to gestor_torneo
  with check (edicion<>'vacio' and edicion=(select datos#>>'{0,0}' from campeonato.secciones where nombre='__torneo'));
create policy fotos_quitar on campeonato.fotos_planilla for delete to gestor_torneo
  using (edicion=(select datos#>>'{0,0}' from campeonato.secciones where nombre='__torneo'));
