-- Una sola cuenta para la gestión y el panel de visitas de baloncesto.
-- La clave inicial se valida en el servidor hasta el primer cambio.
create table campeonato.acceso_admin (
  id smallint primary key check (id = 1),
  firma uuid not null default gen_random_uuid(),
  resumen text check (resumen is null or resumen ~ '^s1:[0-9a-f]{32}:[0-9a-f]{128}$')
);
insert into campeonato.acceso_admin (id) values (1);
alter table campeonato.acceso_admin enable row level security;
revoke all on campeonato.acceso_admin from public, anon, authenticated, service_role, gestor_torneo;
grant select, update (firma, resumen) on campeonato.acceso_admin to gestor_torneo;
create policy acceso_lectura on campeonato.acceso_admin
  for select to gestor_torneo using (id = 1);
create policy acceso_cambio on campeonato.acceso_admin
  for update to gestor_torneo using (id = 1) with check (id = 1 and resumen is not null);
