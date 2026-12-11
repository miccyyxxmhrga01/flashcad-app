-- Flippyy Cloud Sync Schema (Supabase Postgres + Storage)
-- Run this in your Supabase SQL Editor when enabling cloud sync.

create extension if not exists "pgcrypto";

create table if not exists public.decks (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  description text not null default '',
  lens text not null default 'auto',
  gradient text not null default 'indigo_sky',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists decks_user_updated_idx
  on public.decks (user_id, updated_at desc);

create table if not exists public.sources (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  deck_id text not null references public.decks(id) on delete cascade,
  file_name text not null,
  mime_type text not null,
  file_size bigint not null default 0,
  kind text not null default 'other',
  storage_path text,
  keep_offline boolean not null default false,
  outline jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists sources_user_deck_idx
  on public.sources (user_id, deck_id, updated_at desc);

create table if not exists public.cards (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  deck_id text not null references public.decks(id) on delete cascade,
  source_id text references public.sources(id) on delete set null,
  card_type text not null default 'basic',
  status text not null default 'approved',
  front text not null,
  back text not null,
  cloze_text text,
  hint text,
  source_ref text,
  tags jsonb not null default '[]'::jsonb,
  occlusion_image_id text,
  occlusion_boxes jsonb,
  active_occlusion_box_id text,
  fsrs jsonb not null,
  due timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists cards_user_deck_due_idx
  on public.cards (user_id, deck_id, due);

create index if not exists cards_user_updated_idx
  on public.cards (user_id, updated_at desc);

create table if not exists public.review_logs (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  card_id text not null references public.cards(id) on delete cascade,
  deck_id text not null references public.decks(id) on delete cascade,
  rating smallint not null check (rating between 1 and 4),
  state smallint not null,
  due timestamptz not null,
  stability double precision not null,
  difficulty double precision not null,
  elapsed_days integer not null default 0,
  last_elapsed_days integer not null default 0,
  scheduled_days integer not null default 0,
  reviewed_at timestamptz not null default now()
);

create index if not exists review_logs_user_reviewed_idx
  on public.review_logs (user_id, reviewed_at desc);

-- Row-Level Security
alter table public.decks enable row level security;
alter table public.sources enable row level security;
alter table public.cards enable row level security;
alter table public.review_logs enable row level security;

create policy "decks_owner_all" on public.decks
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "sources_owner_all" on public.sources
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "cards_owner_all" on public.cards
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "review_logs_owner_all" on public.review_logs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Private Storage Bucket for PDFs, PPTX, DOCX, and occluded images
insert into storage.buckets (id, name, public)
values ('flippyy-sources', 'flippyy-sources', false)
on conflict (id) do nothing;

create policy "flippyy_storage_select" on storage.objects
  for select using (
    bucket_id = 'flippyy-sources'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "flippyy_storage_insert" on storage.objects
  for insert with check (
    bucket_id = 'flippyy-sources'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "flippyy_storage_update" on storage.objects
  for update using (
    bucket_id = 'flippyy-sources'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "flippyy_storage_delete" on storage.objects
  for delete using (
    bucket_id = 'flippyy-sources'
    and auth.uid()::text = (storage.foldername(name))[1]
  );
