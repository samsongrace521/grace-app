-- 親子尋寶: schema, RLS, photo bucket, share/inherit functions.
-- Run once in Supabase Dashboard -> SQL Editor.

create table public.places (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  category text not null default '自然',
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table public.photos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  place_id uuid not null references public.places(id) on delete cascade,
  file text not null,                       -- storage path: <owner_id>/<uuid>.<ext>
  taken_at timestamptz not null default now(),
  caption text not null default ''
);

create table public.sheets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  place_id uuid not null references public.places(id) on delete cascade,
  age_band text not null check (age_band in ('preschool','lower','upper')),
  title text not null,
  intro text not null default '',
  missions jsonb not null default '[]',
  parent_id uuid references public.sheets(id) on delete set null,
  share_token text unique,
  source text not null check (source in ('ai','template','manual','inherited')),
  created_at timestamptz not null default now()
);

create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  sheet_id uuid not null references public.sheets(id) on delete cascade,
  place_id uuid not null references public.places(id) on delete cascade,
  age_band text not null,
  mission_title text not null,
  rating text not null check (rating in ('fun','ok','bad')),
  note text not null default '',
  created_at timestamptz not null default now(),
  unique (sheet_id, mission_title)
);

create index on public.photos (place_id);
create index on public.sheets (place_id);
create index on public.feedback (place_id, age_band);

-- Row level security: every table is owner-only. Nothing is readable anonymously.
alter table public.places   enable row level security;
alter table public.photos   enable row level security;
alter table public.sheets   enable row level security;
alter table public.feedback enable row level security;

create policy owner_all on public.places   for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy owner_all on public.photos   for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy owner_all on public.sheets   for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy owner_all on public.feedback for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- Private photo bucket; each user may only touch files under their own <user id>/ folder.
insert into storage.buckets (id, name, public) values ('photos', 'photos', false) on conflict do nothing;
create policy photos_owner_all on storage.objects for all to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- 分享連結: anyone holding the token may read exactly that one sheet (never photos, never other rows).
create function public.get_shared_sheet(p_token text) returns setof public.sheets
language sql security definer set search_path = public stable as $$
  select * from public.sheets where share_token = p_token and p_token is not null limit 1;
$$;

-- 傳承: copy a shared sheet (and its place, de-duplicated by name+coordinates) into the caller's library.
-- Photos and feedback are deliberately NOT copied. The original is never modified.
create function public.inherit_shared_sheet(p_token text) returns public.sheets
language plpgsql security definer set search_path = public as $$
declare src public.sheets; pl public.places; mine_place uuid; result public.sheets;
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  select * into src from public.sheets where share_token = p_token and p_token is not null;
  if not found then raise exception 'shared sheet not found' using errcode = 'P0002'; end if;
  select * into pl from public.places where id = src.place_id;
  select id into mine_place from public.places
    where owner_id = auth.uid() and name = pl.name and lat = pl.lat and lng = pl.lng limit 1;
  if mine_place is null then
    insert into public.places (owner_id, name, category, lat, lng, notes)
    values (auth.uid(), pl.name, pl.category, pl.lat, pl.lng, '') returning id into mine_place;
  end if;
  insert into public.sheets (owner_id, place_id, age_band, title, intro, missions, parent_id, source)
  values (auth.uid(), mine_place, src.age_band, src.title, src.intro, src.missions, src.id, 'inherited')
  returning * into result;
  return result;
end $$;

revoke all on function public.get_shared_sheet(text), public.inherit_shared_sheet(text) from public;
grant execute on function public.get_shared_sheet(text) to anon, authenticated;
grant execute on function public.inherit_shared_sheet(text) to authenticated;
