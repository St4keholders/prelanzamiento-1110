-- ===========================================================================
-- Evento en vivo (5 dic): estado de los juegos que maneja el panel admin y que
-- muestra el proyector (/pantalla). Una sola fila; las reglas viven en la app
-- (lib/live/engine.ts). `version` evita que dos admins se pisen los cambios.
-- Solo la usa el servidor con la llave secreta: RLS activo y sin políticas.
-- ===========================================================================

create table if not exists public.live_event (
  id int primary key default 1 check (id = 1),
  data jsonb not null default '{}'::jsonb,
  version int not null default 0,
  updated_at timestamptz not null default now()
);

insert into public.live_event (id) values (1) on conflict (id) do nothing;

alter table public.live_event enable row level security;
revoke all on public.live_event from anon, authenticated;
