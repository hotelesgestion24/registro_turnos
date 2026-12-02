-- =====================================================================
-- Parche 04 (OPCIONAL): turnos extendidos X1, X2 y X3 para conserjes.
--   X1 = mañana hasta la tarde   (antes MT)
--   X2 = tarde hasta la noche    (antes TN)
--   X3 = noche hasta la mañana   (antes NM)
-- Mantienen el mismo horario y la misma cantidad de horas que tenían MT, TN y NM.
-- Los turnos y cambios ya cargados con MT, TN o NM pasan a X1, X2 o X3.
-- Se puede ejecutar más de una vez sin problemas.
-- Si querés que las horas sean otras, cambialas después en Table Editor → codigos_turno.
-- =====================================================================

insert into codigos_turno (hotel_id, codigo, descripcion, grupo, desde, horas)
select hotel_id,
       case codigo when 'MT' then 'X1' when 'TN' then 'X2' else 'X3' end,
       case codigo when 'MT' then 'Extensión 1: mañana hasta la tarde'
                   when 'TN' then 'Extensión 2: tarde hasta la noche'
                   else 'Extensión 3: noche hasta la mañana' end,
       grupo, desde, horas
from codigos_turno
where codigo in ('MT','TN','NM')
on conflict (hotel_id, codigo) do nothing;

update turnos
   set codigo = case codigo when 'MT' then 'X1' when 'TN' then 'X2' else 'X3' end
 where codigo in ('MT','TN','NM');

update efectos_cambio
   set codigo = case codigo when 'MT' then 'X1' when 'TN' then 'X2' else 'X3' end
 where codigo in ('MT','TN','NM');

update cambios
   set turno_origen = case turno_origen when 'MT' then 'X1' when 'TN' then 'X2' else 'X3' end
 where turno_origen in ('MT','TN','NM');

update cambios
   set turno_cambiado = case turno_cambiado when 'MT' then 'X1' when 'TN' then 'X2' else 'X3' end
 where turno_cambiado in ('MT','TN','NM');

delete from codigos_turno where codigo in ('MT','TN','NM');
