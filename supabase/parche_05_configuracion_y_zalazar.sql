-- =====================================================================
-- Parche 05: turnos por hotel y grupo (solapa Configuración) + Zalazar Miguel solo housekeeping.
-- Se puede ejecutar más de una vez sin problemas.
-- Ejecutar en: Supabase → SQL Editor → New query → Run
-- Antes tienen que estar ejecutados los parches 03 y 04 (04 = turnos X1, X2 y X3).
-- No hace falta ejecutarlo ANTES de publicar la app: la solapa Configuración usa la tabla que ya existe.
-- =====================================================================

-- 1) Completa los turnos que falten, según la planilla "Configuración de turnos".
--    No pisa ni cambia los que ya existen (lo que edites en Configuración queda como está).
--    Dentro de un mismo hotel el código es único, por eso en Niyat Urban el housekeeping usa
--    MD/ML (y no D/M, porque M ya es la Mañana de conserjes).
insert into codigos_turno (hotel_id, codigo, descripcion, grupo, desde, horas) values
 -- Niyat Urban · conserjes
 (1,'M','Mañana','Conserje','07:00',8),
 (1,'T','Tarde','Conserje','15:00',8),
 (1,'N','Noche','Conserje','23:00',8),
 -- Niyat Urban · housekeeping
 (1,'MD','Turno desayuno','Mucama','07:00',8),
 (1,'ML','Turno limpieza','Mucama','08:00',8),
 (1,'MD1','Turno desayuno extendido 1 hora','Mucama','07:00',9),
 (1,'MD2','Turno desayuno extendido 2 horas','Mucama','07:00',10),
 (1,'ML1','Turno limpieza extendido 1 hora','Mucama','08:00',9),
 (1,'ML2','Turno limpieza extendido 2 horas','Mucama','08:00',10),
 -- Niyat Urban · ambos
 (1,'L','Franco','Ambos',null,0),
 (1,'FC','Franco compensatorio','Ambos',null,0),
 (1,'V','Vacaciones','Ambos',null,0),
 (1,'E','Enfermedad','Ambos',null,0),
 (1,'A','Ausencia','Ambos',null,0),
 -- Xpres · conserjes y housekeeping
 (2,'M','Mañana','Ambos','06:00',8),
 (2,'T','Tarde','Ambos','14:00',8),
 (2,'N','Noche','Ambos','22:00',8),
 -- Xpres · conserjes
 (2,'M4A','Mañana 1ª parte (4 hs)','Conserje','06:00',4),
 (2,'M4B','Mañana 2ª parte (4 hs)','Conserje','10:00',4),
 (2,'M6','Mañana jornada reducida (6 hs)','Conserje','07:00',6),
 (2,'T9','Tarde desde las 12 (9 hs)','Conserje','12:00',9),
 (2,'N9','Noche desde las 21 (9 hs)','Conserje','21:00',9),
 -- Xpres · housekeeping
 (2,'M1','Media mañana','Mucama','10:00',8),
 (2,'M2','Medio día','Mucama','12:00',8),
 (2,'T1','Tarde anticipado','Mucama','13:00',8),
 (2,'NX','Noche extendido','Mucama','21:00',9),
 -- Xpres · ambos
 (2,'L','Franco','Ambos',null,0),
 (2,'FC','Franco compensatorio','Ambos',null,0),
 (2,'V','Vacaciones','Ambos',null,0),
 (2,'E','Enfermedad','Ambos',null,0),
 (2,'A','Ausencia','Ambos',null,0)
on conflict (hotel_id, codigo) do nothing;

-- 2) Zalazar Miguel va solo como housekeeping (no como conserje).
--    Primero mirá a quién va a modificar (tiene que salir una sola fila):
--      select id, apellido_nombre, grupo, tambien_conserje from perfiles
--       where apellido_nombre ilike '%zalazar%' and apellido_nombre ilike '%miguel%';
update perfiles
   set grupo = 'Mucama', tambien_conserje = false
 where apellido_nombre ilike '%zalazar%' and apellido_nombre ilike '%miguel%';
