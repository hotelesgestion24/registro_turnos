-- =====================================================================
-- Parche 02: mucamas que también cubren turnos como conserje.
-- Se puede ejecutar más de una vez sin problemas.
-- Ejecutar en: Supabase → SQL Editor → New query → Run
-- IMPORTANTE: ejecutarlo ANTES de publicar la versión nueva de la aplicación.
-- =====================================================================
alter table perfiles add column if not exists tambien_conserje boolean not null default false;
alter table perfiles drop constraint if exists perfiles_tambien_conserje_chk;
alter table perfiles add constraint perfiles_tambien_conserje_chk
  check (not tambien_conserje or grupo = 'Mucama');
