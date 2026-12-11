-- Flippyy Cloud Sync Schema (Supabase Postgres + Storage)
-- Run this in your Supabase SQL Editor.
-- Note: If you previously ran an earlier v1 schema with single-column primary keys,
-- drop the existing tables first before running this composite-key schema:
-- drop table if exists public.review_logs, public.cards, public.sources, public.decks cascade;

create extension if not exists "pgcrypto";

create table if not exists public.decks (
  id text not null,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  description text not null default '',
  lens text not null default 'auto',
  gradient text not null default 'indigo_sky',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id)
);

create index if not exists decks_user_updated_idx
  on public.decks (user_id, updated_at desc);

create table if not exists public.sources (
  id text not null,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  deck_id text not null,
  file_name text not null,
  mime_type text not null,
  file_size bigint not null default 0,
  kind text not null default 'other',
  storage_path text,
  keep_offline boolean not null default false,
  outline jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id),
  foreign key (user_id, deck_id) references public.decks(user_id, id) on delete cascade
);

create index if not exists sources_user_deck_idx
  on public.sources (user_id, deck_id, updated_at desc);

create table if not exists public.cards (
  id text not null,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  deck_id text not null,
  source_id text,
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
  deleted_at timestamptz,
  primary key (user_id, id),
  foreign key (user_id, deck_id) references public.decks(user_id, id) on delete cascade,
  foreign key (user_id, source_id) references public.sources(user_id, id) on delete set null
);

create index if not exists cards_user_deck_due_idx
  on public.cards (user_id, deck_id, due);

create index if not exists cards_user_updated_idx
  on public.cards (user_id, updated_at desc);

create table if not exists public.review_logs (
  id text not null,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  card_id text not null,
  deck_id text not null,
  rating smallint not null check (rating between 1 and 4),
  state smallint not null,
  due timestamptz not null,
  stability double precision not null,
  difficulty double precision not null,
  elapsed_days integer not null default 0,
  last_elapsed_days integer not null default 0,
  scheduled_days integer not null default 0,
  reviewed_at timestamptz not null default now(),
  primary key (user_id, id),
  foreign key (user_id, card_id) references public.cards(user_id, id) on delete cascade,
  foreign key (user_id, deck_id) references public.decks(user_id, id) on delete cascade
);

create index if not exists review_logs_user_reviewed_idx
  on public.review_logs (user_id, reviewed_at desc);

-- Row-Level Security (explicitly scoped to authenticated users)
alter table public.decks enable row level security;
alter table public.sources enable row level security;
alter table public.cards enable row level security;
alter table public.review_logs enable row level security;

drop policy if exists "decks_owner_all" on public.decks;
create policy "decks_owner_all" on public.decks
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "sources_owner_all" on public.sources;
create policy "sources_owner_all" on public.sources
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "cards_owner_all" on public.cards;
create policy "cards_owner_all" on public.cards
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "review_logs_owner_all" on public.review_logs;
create policy "review_logs_owner_all" on public.review_logs
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Private Storage Bucket for PDFs, PPTX, DOCX, and occluded raster images
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'flippyy-sources',
  'flippyy-sources',
  false,
  20971520,
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-powerpoint',
    'application/vnd.oasis.opendocument.presentation',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/msword',
    'application/vnd.oasis.opendocument.text',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/heic',
    'image/heif'
  ]
)
on conflict (id) do update set
  public = false,
  file_size_limit = 20971520,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "flippyy_storage_select" on storage.objects;
create policy "flippyy_storage_select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'flippyy-sources'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "flippyy_storage_insert" on storage.objects;
create policy "flippyy_storage_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'flippyy-sources'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "flippyy_storage_update" on storage.objects;
create policy "flippyy_storage_update" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'flippyy-sources'
    and auth.uid()::text = (storage.foldername(name))[1]
  )
  with check (
    bucket_id = 'flippyy-sources'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "flippyy_storage_delete" on storage.objects;
create policy "flippyy_storage_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'flippyy-sources'
    and auth.uid()::text = (storage.foldername(name))[1]
  );
