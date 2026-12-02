-- =====================================================================
-- Parche 03: hoteles por empleado + propuestas de cambio de la empresa.
-- Se puede ejecutar más de una vez sin problemas.
-- Ejecutar en: Supabase → SQL Editor → New query → Run
-- IMPORTANTE: ejecutarlo ANTES de publicar la versión nueva de la aplicación.
-- =====================================================================

-- ---------- 1) Hoteles donde trabaja cada empleado ----------
create table if not exists empleado_hoteles (
  empleado_id uuid not null references perfiles(id) on delete cascade,
  hotel_id smallint not null references hoteles(id),
  primary key (empleado_id, hotel_id)
);

alter table empleado_hoteles enable row level security;

drop policy if exists eh_leer on empleado_hoteles;
create policy eh_leer on empleado_hoteles for select to authenticated
  using (empleado_id = auth.uid() or es_admin());
drop policy if exists eh_admin on empleado_hoteles;
create policy eh_admin on empleado_hoteles for all to authenticated
  using (es_admin()) with check (es_admin());

-- Carga inicial (solo la primera vez, con la tabla vacía), para que nadie desaparezca de las grillas:
--  * cada persona queda asignada a los hoteles donde ya tiene turnos cargados
--  * quien no tiene turnos queda asignado a todos los hoteles (después se ajusta en Estructura)
do $$
begin
  if not exists (select 1 from empleado_hoteles) then
    insert into empleado_hoteles (empleado_id, hotel_id)
    select distinct empleado_id, hotel_id from turnos
    on conflict do nothing;

    insert into empleado_hoteles (empleado_id, hotel_id)
    select p.id, h.id
    from perfiles p cross join hoteles h
    where p.rol = 'empleado'
      and not exists (select 1 from empleado_hoteles eh where eh.empleado_id = p.id)
    on conflict do nothing;
  end if;
end $$;

-- ---------- 2) Propuestas de cambio de la empresa (el empleado confirma) ----------
alter table cambios add column if not exists solicitante_acepta boolean;

-- Se reemplazan dos validaciones: 'empresa' pasa a ser un modo válido y,
-- en ese modo, el reemplazante es opcional.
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
  check (modo in ('solicitud','con_reemplazante','directo','empresa'));
alter table cambios add constraint cambios_aceptada_completa_chk
  check (estado <> 'aceptada' or (fecha_cambiado is not null and (reemplazante_id is not null or modo = 'empresa')));

-- Efecto de un cambio aceptado sobre la programación (acepta que no haya reemplazante)
create or replace function aplicar_cambio() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from efectos_cambio where cambio_id = new.id;
  if new.estado = 'aceptada' then
    if new.reemplazante_id is not null then
      insert into efectos_cambio values (new.id, new.hotel_id, new.reemplazante_id, new.fecha_origen, new.turno_origen);
    end if;
    if not (new.turno_cambiado is not null and new.fecha_cambiado = new.fecha_origen) then
      insert into efectos_cambio values (new.id, new.hotel_id, new.solicitante_id, new.fecha_origen, null);
    end if;
    if new.turno_cambiado is not null then
      insert into efectos_cambio values (new.id, new.hotel_id, new.solicitante_id, new.fecha_cambiado, new.turno_cambiado);
    end if;
    if new.tipo = 'permutacion' and new.reemplazante_id is not null and new.fecha_cambiado <> new.fecha_origen then
      insert into efectos_cambio values (new.id, new.hotel_id, new.reemplazante_id, new.fecha_cambiado, null);
    end if;
  end if;
  return new;
end $$;

-- El empleado confirma o rechaza lo que le propone la empresa
create or replace function responder_propuesta(p_id bigint, p_acepta boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  update cambios
     set solicitante_acepta = p_acepta,
         estado = case when p_acepta then 'aceptada' else 'rechazada' end,
         resuelto_por = auth.uid(),
         resuelto_en = now()
   where id = p_id and solicitante_id = auth.uid()
     and modo = 'empresa' and estado = 'solicitada' and solicitante_acepta is null;
  if not found then raise exception 'No se puede responder esta propuesta.'; end if;
end $$;

revoke execute on function responder_propuesta(bigint, boolean) from public, anon;
grant execute on function responder_propuesta(bigint, boolean) to authenticated;

-- El administrador acepta o rechaza pedidos de empleados.
-- Una propuesta de la empresa no la puede aceptar el administrador: la confirma el empleado
-- (sí puede anularla).
create or replace function resolver_cambio(
  p_id bigint, p_estado text, p_reemplazante uuid, p_fecha date, p_turno text
) returns void
language plpgsql security definer set search_path = public as $$
declare c cambios;
begin
  if not es_admin() then raise exception 'Sin permiso.'; end if;
  select * into c from cambios where id = p_id for update;
  if not found or c.estado <> 'solicitada' then raise exception 'El cambio ya fue resuelto.'; end if;
  if p_estado = 'aceptada' then
    if c.modo = 'empresa' then
      raise exception 'El empleado debe confirmar esta propuesta.';
    end if;
    if c.modo = 'con_reemplazante' and coalesce(c.reemplazante_acepta, false) = false then
      raise exception 'El reemplazante todavía no aceptó el cambio.';
    end if;
    if c.modo = 'con_reemplazante' and p_reemplazante is not null and p_reemplazante <> c.reemplazante_id then
      raise exception 'No se puede cambiar el reemplazante: el cambio lo aceptó otra persona.';
    end if;
    if coalesce(p_reemplazante, c.reemplazante_id) is null then
      raise exception 'Falta indicar el reemplazante.';
    end if;
    if coalesce(p_fecha, c.fecha_cambiado) is null then
      raise exception 'Falta indicar la fecha del turno cambiado.';
    end if;
    update cambios set
      reemplazante_id = coalesce(p_reemplazante, reemplazante_id),
      fecha_cambiado = coalesce(p_fecha, fecha_cambiado),
      turno_cambiado = coalesce(nullif(p_turno, ''), turno_cambiado),
      estado = 'aceptada', resuelto_por = auth.uid(), resuelto_en = now()
    where id = p_id;
  elsif p_estado = 'rechazada' then
    update cambios set estado = 'rechazada', resuelto_por = auth.uid(), resuelto_en = now() where id = p_id;
  else
    raise exception 'Estado inválido.';
  end if;
end $$;

-- Un empleado solo puede retirar sus propios pedidos, no las propuestas de la empresa
drop policy if exists cambios_retirar on cambios;
create policy cambios_retirar on cambios for delete to authenticated
  using (solicitante_id = auth.uid() and estado = 'solicitada' and modo in ('solicitud','con_reemplazante'));

-- La vista de cambios suma la respuesta del empleado (columna nueva al final)
create or replace view v_cambios as
select c.id, c.creado, c.fecha_registro, c.modo, c.tipo, c.estado, c.hotel_id, h.nombre as hotel,
       c.solicitante_id, s.apellido_nombre as solicitante, s.legajo as solicitante_legajo, s.grupo,
       c.fecha_origen, c.turno_origen,
       c.reemplazante_id, r.apellido_nombre as reemplazante, r.legajo as reemplazante_legajo,
       c.fecha_cambiado, c.turno_cambiado, c.reemplazante_acepta, c.motivo, c.resuelto_en,
       c.solicitante_acepta
from cambios c
join hoteles h on h.id = c.hotel_id
join perfiles s on s.id = c.solicitante_id
left join perfiles r on r.id = c.reemplazante_id
where es_admin() or c.solicitante_id = auth.uid() or c.reemplazante_id = auth.uid();

revoke all on v_cambios from anon;
grant select on v_cambios to authenticated;
