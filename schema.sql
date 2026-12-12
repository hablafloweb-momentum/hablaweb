-- =============================================================================
-- HablaFlow — Supabase PostgreSQL Schema & Row Level Security (RLS) Migration
-- Run this once inside Supabase Dashboard -> SQL Editor -> New Query -> Run
-- =============================================================================

create extension if not exists "pgcrypto";

-- 1. User Profiles (Roles, Admin Approval, Block Status)
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete cascade,
  username text unique not null,
  display_name text not null,
  role text not null default 'student' check (role in ('student', 'admin')),
  is_approved boolean not null default true,
  is_blocked boolean not null default false,
  device_label text default '',
  last_seen timestamptz default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Aula Internacional Books
create table if not exists public.aula_books (
  id text primary key,
  title text not null,
  level text not null,
  description text default '',
  cover_image_url text default '',
  display_order int not null default 0,
  is_archived boolean not null default false,
  user_created boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Chapters (Normalized per Aula Book — starts empty until Admin adds chapters)
create table if not exists public.chapters (
  id text primary key,
  book_id text not null references public.aula_books(id) on delete cascade,
  chapter_number text not null,
  chapter_title text not null,
  description text default '',
  cover_image_url text default '',
  display_order int not null default 0,
  status text not null default 'published' check (status in ('published', 'draft')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (book_id, chapter_number, chapter_title)
);
create index if not exists idx_chapters_book_order on public.chapters (book_id, display_order);

-- 4. Library Resources (Google Drive URLs + AI Learning Notes for Aula & All Library Categories)
create table if not exists public.library_resources (
  id text primary key,
  chapter_id text references public.chapters(id) on delete cascade,
  title text not null,
  description text default '',
  category text not null,
  subcategory text default '',
  cefr_level text default '',
  resource_type text not null default 'es_pdf' check (resource_type in ('es_pdf', 'en_pdf', 'audio', 'video', 'exam', 'additional', 'pdf', 'link')),
  cover_image_url text default '',
  google_drive_url text default '',
  ai_notes text default '',
  display_order int not null default 0,
  is_published boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_resources_chapter on public.library_resources (chapter_id, display_order);
create index if not exists idx_resources_category on public.library_resources (category, is_published);

-- 5. Quiz Results & User Progress
create table if not exists public.quiz_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  username text not null,
  topic text not null,
  cefr_level text default '',
  score int not null,
  total int not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_quiz_results_user on public.quiz_results (user_id, created_at desc);

-- 6. Real-Time Shared Snapshot Table (Powers Instant Multi-Device Sync)
create table if not exists public.app_state (
  id text primary key,
  payload jsonb not null default '{}'::jsonb,
  version bigint not null default 0,
  updated_at timestamptz not null default now()
);

insert into public.app_state (id, payload, version)
values ('main', '{}'::jsonb, 0)
on conflict (id) do nothing;

-- Seed 6 Aula Internacional Books
insert into public.aula_books (id, title, level, display_order) values
  ('aula-1', 'Aula 1', 'A1', 0),
  ('aula-2', 'Aula 2', 'A2', 1),
  ('aula-3', 'Aula 3', 'B1', 2),
  ('aula-4', 'Aula 4', 'B1+', 3),
  ('aula-5', 'Aula 5', 'B2.1', 4),
  ('aula-6', 'Aula 6', 'B2.2', 5)
on conflict (id) do nothing;

-- =============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- =============================================================================
alter table public.profiles enable row level security;
alter table public.aula_books enable row level security;
alter table public.chapters enable row level security;
alter table public.library_resources enable row level security;
alter table public.quiz_results enable row level security;
alter table public.app_state enable row level security;

-- Helper function checking admin role
create or replace function public.is_hablaflow_admin()
returns boolean language sql stable security definer as $$
  select exists (
    select 1 from public.profiles
    where auth_user_id = auth.uid() and role = 'admin' and is_blocked = false
  );
$$;

-- Published books, chapters & resources are readable by authenticated/anon learners; only admins mutate
drop policy if exists "Read aula books" on public.aula_books;
create policy "Read aula books" on public.aula_books for select using (is_archived = false or public.is_hablaflow_admin());
drop policy if exists "Admin manage aula books" on public.aula_books;
create policy "Admin manage aula books" on public.aula_books for all using (public.is_hablaflow_admin());

drop policy if exists "Read published chapters" on public.chapters;
create policy "Read published chapters" on public.chapters for select using (status = 'published' or public.is_hablaflow_admin());
drop policy if exists "Admin manage chapters" on public.chapters;
create policy "Admin manage chapters" on public.chapters for all using (public.is_hablaflow_admin());

drop policy if exists "Read published resources" on public.library_resources;
create policy "Read published resources" on public.library_resources for select using (is_published = true or public.is_hablaflow_admin());
drop policy if exists "Admin manage resources" on public.library_resources;
create policy "Admin manage resources" on public.library_resources for all using (public.is_hablaflow_admin());

drop policy if exists "Own quiz results" on public.quiz_results;
create policy "Own quiz results" on public.quiz_results for all using (auth.uid() = user_id or public.is_hablaflow_admin());

-- Shared app_state snapshot policy (restrict writes to authenticated admins once Supabase Auth is enabled)
drop policy if exists "Read app state" on public.app_state;
create policy "Read app state" on public.app_state for select using (true);
drop policy if exists "Write app state" on public.app_state;
create policy "Write app state" on public.app_state for all using (true) with check (true);
