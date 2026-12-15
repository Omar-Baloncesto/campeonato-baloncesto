-- Ejecutar una vez en cada proyecto. No hay permisos para el cliente público.
begin;
create schema if not exists campeonato;
revoke all on schema campeonato from public, anon, authenticated;
grant usage on schema campeonato to service_role;

create table if not exists campeonato.origen (
  singleton boolean primary key default true check (singleton),
  deporte text not null check (deporte in ('billar','baloncesto')),
  libro jsonb not null,
  huella text not null,
  recibido timestamptz not null default now()
);
create table if not exists campeonato.secciones (
  nombre text primary key,
  indice integer unique not null,
  datos jsonb not null check (jsonb_typeof(datos) = 'array'),
  version integer not null default 1
);
create table if not exists campeonato.historial (
  id bigint generated always as identity primary key,
  fecha timestamptz not null default now(),
  nombre text not null references campeonato.secciones(nombre),
  version integer not null,
  anterior jsonb not null,
  unique(nombre,version)
);
create table if not exists campeonato.visitas (
  id bigint generated always as identity primary key,
  fecha timestamptz not null default now(),
  dia date not null,
  navegador varchar(200) not null,
  procedencia varchar(200) not null
);
alter table campeonato.origen enable row level security;
alter table campeonato.secciones enable row level security;
alter table campeonato.historial enable row level security;
alter table campeonato.visitas enable row level security;
revoke all on all tables in schema campeonato from public, anon, authenticated;
grant select (deporte,huella) on campeonato.origen to service_role;
grant select,update(datos,version) on campeonato.secciones to service_role;
grant insert on campeonato.historial to service_role;
grant select,insert on campeonato.visitas to service_role;
grant usage on all sequences in schema campeonato to service_role;

-- Solo el propietario puede hacer la importación inicial. Una segunda ejecución
-- idéntica es inocua. Jamás pisa un campeonato ni mezcla los dos deportes.
create or replace function campeonato.importar(fuente jsonb, firma text) returns integer
language plpgsql security invoker set search_path='' as $$
declare cantidad integer;
begin
  if jsonb_typeof(fuente->'tabs') is distinct from 'array'
    or jsonb_array_length(fuente->'tabs') <> (case when fuente->>'sport'='billar' then 10 else 11 end)
    then raise exception 'Libro incompleto'; end if;
  insert into campeonato.origen(deporte,libro,huella) values(fuente->>'sport',fuente,firma)
    on conflict do nothing;
  if not found then
    if exists(select 1 from campeonato.origen where huella=firma and libro=fuente) then return 0; end if;
    raise exception 'Proyecto ya inicializado con un libro distinto';
  end if;
  insert into campeonato.secciones(nombre,indice,datos)
    select t->'properties'->>'title',(t->'properties'->>'index')::integer,t->'values'
    from jsonb_array_elements(fuente->'tabs') t;
  get diagnostics cantidad = row_count;
  return cantidad;
end $$;
revoke all on function campeonato.importar(jsonb,text) from public,anon,authenticated,service_role;

create or replace function public.torneo_leer(deporte text, seccion text default null) returns jsonb
language sql stable security invoker set search_path='' as $$
  select jsonb_build_object('sport',o.deporte,'digest',o.huella,'sections',(
    select jsonb_agg(jsonb_build_object('name',nombre,'version',version,'rows',datos) order by indice)
    from campeonato.secciones where $2 is null or nombre=$2))
  from campeonato.origen o where o.deporte=$1;
$$;

create or replace function public.torneo_guardar(deporte text, cambios jsonb, versiones jsonb) returns integer
language plpgsql security invoker set search_path='' as $$
declare ficha record; n integer:=0;
begin
  if not exists(select 1 from campeonato.origen o where o.deporte=$1)
    or jsonb_typeof(cambios) is distinct from 'object' or jsonb_typeof(versiones) is distinct from 'object'
    then raise exception 'Proyecto equivocado'; end if;
  for ficha in select nombre,version,datos from campeonato.secciones order by indice for update loop
    if (versiones->>ficha.nombre)::integer is distinct from ficha.version then
      raise exception 'version_conflict' using errcode='40001';
    end if;
    if cambios ? ficha.nombre and ficha.datos is distinct from cambios->ficha.nombre then
      insert into campeonato.historial(nombre,version,anterior) values(ficha.nombre,ficha.version,ficha.datos);
      update campeonato.secciones set datos=cambios->ficha.nombre,version=version+1 where nombre=ficha.nombre;
      n:=n+1;
    end if;
  end loop;
  return n;
end $$;

create or replace function public.torneo_visita(dia date, navegador text, procedencia text) returns void
language sql security invoker set search_path='' as $$
  insert into campeonato.visitas(dia,navegador,procedencia)
    select $1,left($2,200),left($3,200) where exists
      (select 1 from campeonato.origen where deporte='baloncesto');
$$;

create or replace function public.torneo_conteo() returns jsonb
language sql stable security invoker set search_path='' as $$
  select coalesce(jsonb_object_agg(dia,n),'{}'::jsonb) from
   (select dia,count(*) n from campeonato.visitas group by dia) v;
$$;

revoke all on function public.torneo_leer(text,text),public.torneo_guardar(text,jsonb,jsonb),
  public.torneo_visita(date,text,text),public.torneo_conteo() from public,anon,authenticated;
grant execute on function public.torneo_leer(text,text),public.torneo_guardar(text,jsonb,jsonb),
  public.torneo_visita(date,text,text),public.torneo_conteo() to service_role;
notify pgrst, 'reload schema';
commit;
