-- CodeYTell: favoritos e historial.
-- Pégalo en el editor SQL de Supabase y ejecútalo una vez.
-- La clave publicable no puede crear tablas; por eso este paso es manual.

create table if not exists public.favorites (
  id bigint generated always as identity primary key,
  client_id text not null,
  entity_type text not null check (entity_type in ('team', 'player')),
  entity_id text not null,
  name text not null,
  crest text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (client_id, entity_type, entity_id)
);

create table if not exists public.view_history (
  id bigint generated always as identity primary key,
  client_id text not null,
  entity_type text not null,
  entity_id text not null,
  title text not null,
  href text not null,
  viewed_at timestamptz not null default now()
);

create index if not exists view_history_client_idx
  on public.view_history (client_id, viewed_at desc);

alter table public.favorites enable row level security;
alter table public.view_history enable row level security;

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.favorites to anon, authenticated;
grant select, insert, update, delete on public.view_history to anon, authenticated;
grant usage, select on all sequences in schema public to anon, authenticated;

drop policy if exists favorites_anon_all on public.favorites;
create policy favorites_anon_all on public.favorites
  for all to anon, authenticated
  using (true) with check (true);

drop policy if exists history_anon_all on public.view_history;
create policy history_anon_all on public.view_history
  for all to anon, authenticated
  using (true) with check (true);
