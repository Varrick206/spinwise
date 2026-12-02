-- Spinwise database schema for Supabase (Postgres)
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_url text,
  plan text not null default 'free' check (plan in ('free','plus','creator')),
  created_at timestamptz not null default now()
);

create table if not exists public.tracks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  artist text,
  bpm numeric,
  musical_key text,
  energy numeric,
  audio_path text,
  created_at timestamptz not null default now()
);

create table if not exists public.mixtapes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text,
  visibility text not null default 'private' check (visibility in ('private','unlisted','public')),
  price_minor integer not null default 0 check (price_minor >= 0),
  currency text not null default 'UGX',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.mixtape_tracks (
  mixtape_id uuid not null references public.mixtapes(id) on delete cascade,
  track_id uuid not null references public.tracks(id) on delete cascade,
  position integer not null,
  primary key (mixtape_id, track_id),
  unique (mixtape_id, position)
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null default 'flutterwave',
  provider_tx_ref text unique not null,
  amount integer not null check (amount > 0),
  currency text not null default 'UGX',
  purpose text not null check (purpose in ('subscription','mixtape_purchase')),
  plan text check (plan in ('plus','creator')),
  status text not null default 'pending' check (status in ('pending','successful','failed')),
  created_at timestamptz not null default now(),
  confirmed_at timestamptz
);

create table if not exists public.creator_payouts (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references auth.users(id) on delete cascade,
  amount integer not null check (amount > 0),
  currency text not null default 'UGX',
  status text not null default 'pending' check (status in ('pending','processing','paid','failed')),
  provider_reference text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.tracks enable row level security;
alter table public.mixtapes enable row level security;
alter table public.mixtape_tracks enable row level security;
alter table public.payments enable row level security;
alter table public.creator_payouts enable row level security;

create policy "Profiles are readable by owner" on public.profiles for select using (auth.uid() = id);
create policy "Users can create own profile" on public.profiles for insert with check (auth.uid() = id);
create policy "Users can update own profile" on public.profiles for update using (auth.uid() = id);

create policy "Users manage own tracks" on public.tracks for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Public mixtapes are visible; owners see all" on public.mixtapes for select using (visibility = 'public' or auth.uid() = user_id);
create policy "Users manage own mixtapes" on public.mixtapes for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Mixtape tracks follow mixtape ownership" on public.mixtape_tracks for all
  using (exists (select 1 from public.mixtapes m where m.id = mixtape_id and m.user_id = auth.uid()))
  with check (exists (select 1 from public.mixtapes m where m.id = mixtape_id and m.user_id = auth.uid()));
create policy "Users can read own payments" on public.payments for select using (auth.uid() = user_id);
create policy "Users can read own payouts" on public.creator_payouts for select using (auth.uid() = creator_id);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();
