-- Un usuario distinto por proyecto. La clave se configura fuera de Git.
begin;
create role gestor_torneo nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant usage on schema campeonato, public to gestor_torneo;
grant select (deporte,huella) on campeonato.origen to gestor_torneo;
grant select,update(datos,version) on campeonato.secciones to gestor_torneo;
grant insert on campeonato.historial to gestor_torneo;
grant select,insert on campeonato.visitas to gestor_torneo;
grant usage on all sequences in schema campeonato to gestor_torneo;
grant execute on function public.torneo_leer(text,text),public.torneo_guardar(text,jsonb,jsonb),
  public.torneo_visita(date,text,text),public.torneo_conteo() to gestor_torneo;
create policy origen_lectura on campeonato.origen for select to gestor_torneo using (true);
create policy secciones_lectura on campeonato.secciones for select to gestor_torneo using (true);
create policy secciones_edicion on campeonato.secciones for update to gestor_torneo using (true) with check (version>1);
create policy historial_registro on campeonato.historial for insert to gestor_torneo with check (version>0);
create policy visitas_registro on campeonato.visitas for insert to gestor_torneo with check (dia is not null);
create policy visitas_lectura on campeonato.visitas for select to gestor_torneo using (true);
commit;
