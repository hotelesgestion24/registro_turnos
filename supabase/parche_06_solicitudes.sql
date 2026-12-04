-- =====================================================================
-- Parche 06: solapa Solicitudes (solicitudes y avisos con destinatarios, estado y respuesta)
--            + permisos que faltaban sobre empleado_hoteles (por eso Estructura no guardaba hoteles).
-- Se puede ejecutar más de una vez sin problemas.
-- Ejecutar en: Supabase → SQL Editor → New query → Run
-- Requiere haber ejecutado antes el parche 03.
-- =====================================================================

-- 0) Permisos de empleado_hoteles (la administración guarda con el rol de servicio)
grant select, insert, update, delete on public.empleado_hoteles to authenticated, service_role;

-- 1) Datos nuevos en cada cambio
alter table cambios add column if not exists clase text not null default 'solicitud';
alter table cambios add column if not exists motivo_tipo text;
alter table cambios add column if not exists remitente_id uuid references perfiles(id);

alter table cambios drop constraint if exists cambios_clase_chk;
alter table cambios add constraint cambios_clase_chk check (clase in ('solicitud','aviso'));
alter table cambios drop constraint if exists cambios_motivo_tipo_chk;
alter table cambios add constraint cambios_motivo_tipo_chk
  check (motivo_tipo is null or motivo_tipo in ('perm_turno','reprog_franco','aviso_emergencia','aviso_reprog'));

-- El modo nuevo 'destinatarios' (la respuesta la dan los destinatarios) y su regla de "aceptada completa"
do $$
declare r record;
begin
  for r in
    select conname from pg_constraint
    where conrelid = 'public.cambios'::regclass and contype = 'c'
      and (
        (pg_get_constraintdef(oid) ilike '%aceptada%' and pg_get_constraintdef(oid) ilike '%fecha_cambiado%')
        or (pg_get_constraintdef(oid) ilike '%modo%' and pg_get_constraintdef(oid) ilike '%solicitud%')
      )
  loop
    execute format('alter table public.cambios drop constraint %I', r.conname);
  end loop;
end $$;

alter table cambios add constraint cambios_modo_check
  check (modo in ('solicitud','con_reemplazante','directo','empresa','destinatarios'));
alter table cambios add constraint cambios_aceptada_completa_chk
  check (estado <> 'aceptada' or (fecha_cambiado is not null and (reemplazante_id is not null or modo in ('empresa','destinatarios'))));

-- 2) Destinatarios de cada solicitud o aviso, con su lectura y su respuesta
create table if not exists cambio_destinatarios (
  cambio_id bigint not null references cambios(id) on delete cascade,
  destinatario_id uuid not null references perfiles(id),
  leido_en timestamptz,
  respuesta text check (respuesta in ('notificado','aceptada','rechazada')),
  observaciones text,
  respondido_en timestamptz,
  primary key (cambio_id, destinatario_id)
);
alter table cambio_destinatarios enable row level security;
-- Sin políticas para usuarios: se leen por las vistas de abajo y se escriben desde el servidor.
grant select, insert, update, delete on public.cambio_destinatarios to service_role;

-- 3) Responder: el destinatario acepta/rechaza una solicitud o confirma la lectura de un aviso
create or replace function responder_solicitud(p_cambio bigint, p_respuesta text, p_obs text)
returns void
language plpgsql security definer set search_path = public as $$
declare c cambios; d cambio_destinatarios; rechazadas int; pendientes int;
begin
  select * into c from cambios where id = p_cambio for update;
  if not found then raise exception 'La solicitud no existe.'; end if;
  select * into d from cambio_destinatarios where cambio_id = p_cambio and destinatario_id = auth.uid() for update;
  if not found then raise exception 'Esta solicitud no está dirigida a vos.'; end if;

  if c.clase = 'aviso' then
    if p_respuesta <> 'leido' then raise exception 'Un aviso solo se confirma como leído.'; end if;
    update cambio_destinatarios
       set leido_en = coalesce(leido_en, now()), respuesta = 'notificado', respondido_en = coalesce(respondido_en, now())
     where cambio_id = p_cambio and destinatario_id = auth.uid();
  else
    if c.estado <> 'solicitada' then raise exception 'La solicitud ya fue resuelta.'; end if;
    if d.respuesta is not null then raise exception 'Ya respondiste esta solicitud.'; end if;
    if p_respuesta not in ('aceptada','rechazada') then raise exception 'Respuesta inválida.'; end if;
    update cambio_destinatarios
       set respuesta = p_respuesta, observaciones = nullif(left(trim(coalesce(p_obs, '')), 300), ''),
           respondido_en = now(), leido_en = coalesce(leido_en, now())
     where cambio_id = p_cambio and destinatario_id = auth.uid();

    select count(*) filter (where respuesta = 'rechazada'), count(*) filter (where respuesta is null)
      into rechazadas, pendientes
      from cambio_destinatarios where cambio_id = p_cambio;
    -- Alguien rechaza: la solicitud queda rechazada. Todos aceptan: queda aceptada y se aplica en los turnos.
    if rechazadas > 0 then
      update cambios set estado = 'rechazada', resuelto_por = auth.uid(), resuelto_en = now() where id = p_cambio;
    elsif pendientes = 0 then
      update cambios set estado = 'aceptada', resuelto_por = auth.uid(), resuelto_en = now() where id = p_cambio;
    end if;
  end if;
end $$;

revoke execute on function responder_solicitud(bigint, text, text) from public, anon;
grant execute on function responder_solicitud(bigint, text, text) to authenticated;

-- 4) Vistas: cada persona ve lo suyo (la administración ve todo)
create or replace view v_solicitudes as
select c.id, c.creado, c.fecha_registro, c.clase, c.motivo_tipo, c.modo, c.tipo, c.estado,
       c.hotel_id, h.nombre as hotel,
       coalesce(c.remitente_id, c.solicitante_id) as remitente_id,
       coalesce(rm.apellido_nombre, s.apellido_nombre) as remitente,
       c.solicitante_id, s.apellido_nombre as responsable, s.legajo as responsable_legajo, s.grupo,
       c.fecha_origen, c.turno_origen,
       c.reemplazante_id, r.apellido_nombre as reemplazante,
       c.fecha_cambiado, c.turno_cambiado,
       c.reemplazante_acepta, c.solicitante_acepta,
       c.motivo as comentarios, c.resuelto_en
from cambios c
join hoteles h on h.id = c.hotel_id
join perfiles s on s.id = c.solicitante_id
left join perfiles r on r.id = c.reemplazante_id
left join perfiles rm on rm.id = c.remitente_id
where es_admin()
   or c.solicitante_id = auth.uid() or c.reemplazante_id = auth.uid() or c.remitente_id = auth.uid()
   or exists (select 1 from cambio_destinatarios d where d.cambio_id = c.id and d.destinatario_id = auth.uid());

create or replace view v_destinatarios as
select d.cambio_id, d.destinatario_id, p.apellido_nombre as destinatario, p.rol as destinatario_rol,
       d.leido_en, d.respuesta, d.observaciones, d.respondido_en
from cambio_destinatarios d
join perfiles p on p.id = d.destinatario_id
join cambios c on c.id = d.cambio_id
where es_admin()
   or c.solicitante_id = auth.uid() or c.reemplazante_id = auth.uid() or c.remitente_id = auth.uid()
   or exists (select 1 from cambio_destinatarios d2 where d2.cambio_id = d.cambio_id and d2.destinatario_id = auth.uid());

-- Usuarios que se pueden elegir como destinatario: la administración y los compañeros del mismo grupo
-- (la administración elige entre todos)
create or replace view v_usuarios as
select p.id, p.legajo, p.apellido_nombre, p.alias, p.rol, p.grupo
from perfiles p
where p.activo
  and (es_admin() or p.rol = 'admin' or p.grupo = (select grupo from perfiles where id = auth.uid()));

revoke all on v_solicitudes, v_destinatarios, v_usuarios from anon;
grant select on v_solicitudes, v_destinatarios, v_usuarios to authenticated;

notify pgrst, 'reload schema';
