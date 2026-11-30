-- =====================================================================
-- Parche 01 (auditoría). Se puede ejecutar más de una vez sin problemas.
-- Ejecutar en: Supabase → SQL Editor → New query → Run
-- =====================================================================

alter table cambios alter column fecha_registro
  set default (now() at time zone 'America/Argentina/Buenos_Aires')::date;

revoke execute on function es_admin() from public, anon;
grant execute on function es_admin() to authenticated;

create or replace function validar_cambio() returns trigger
language plpgsql security definer set search_path = public as $$
declare vigente text; g_sol text; g_rem text; act boolean;
begin
  if tg_op = 'INSERT' then
    select codigo into vigente from v_turnos
     where hotel_id = new.hotel_id and empleado_id = new.solicitante_id and fecha = new.fecha_origen;
    if vigente is distinct from new.turno_origen then
      raise exception 'El solicitante no tiene ese turno cargado en esa fecha y hotel.';
    end if;
  elsif new.reemplazante_id is not distinct from old.reemplazante_id then
    return new;
  end if;
  if new.reemplazante_id is not null then
    select grupo into g_sol from perfiles where id = new.solicitante_id;
    select grupo, activo into g_rem, act from perfiles where id = new.reemplazante_id;
    if g_rem is distinct from g_sol or not coalesce(act, false) then
      raise exception 'El reemplazante debe ser una persona activa del mismo grupo.';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists cambios_validar on cambios;
create trigger cambios_validar
before insert or update on cambios
for each row execute function validar_cambio();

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

drop policy if exists cambios_pedir on cambios;
create policy cambios_pedir on cambios for insert to authenticated
  with check (solicitante_id = auth.uid() and estado = 'solicitada'
              and modo in ('solicitud','con_reemplazante') and reemplazante_acepta is null
              and resuelto_por is null and resuelto_en is null);
