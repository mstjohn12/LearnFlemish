-- Taayd – Supabase schema (optional cloud sync + multi-user + multi-dialect).
-- The app works fully offline without this. Apply with: supabase db push  (or paste in the SQL editor).

create table if not exists dialects (
  id text primary key,                 -- 'waregem'
  name text not null,
  region text
);
insert into dialects (id, name, region) values ('waregem', 'Waregems', 'West Flanders, Belgium') on conflict do nothing;

create table if not exists sources (
  id text primary key, title text not null, url text, tier text not null check (tier in ('academic','community','anecdotal','family')), note text
);

-- Dialect reference database (mirrors public/content/lexicon.json)
create table if not exists lexicon_entries (
  id text primary key,
  dialect_id text not null references dialects(id),
  dialect text not null, english text not null, dutch text, respelling text,
  category text, pos text, literal text, notes text,
  variants jsonb default '[]', example jsonb, compare jsonb, focus text[] default '{}', asr_hints text[] default '{}',
  source_ids text[] not null default '{}',
  confidence text not null check (confidence in ('academic','community','anecdotal','family')),
  native_verified boolean not null default false, verified_by text,
  created_by uuid references auth.users(id), created_at timestamptz default now()
);

create table if not exists audio_recordings (
  id uuid primary key default gen_random_uuid(),
  entry_id text not null references lexicon_entries(id) on delete cascade,
  storage_path text not null,           -- Supabase Storage bucket 'audio'
  speaker text, origin text, born int, verified boolean default false,
  created_by uuid references auth.users(id), created_at timestamptz default now()
);

create table if not exists curriculum (
  dialect_id text primary key references dialects(id),
  doc jsonb not null,                   -- mirrors public/content/curriculum.json
  updated_at timestamptz default now()
);

-- Per-user progress (XP, streaks, hearts, SRS, badges...) as one JSON document
create table if not exists progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state jsonb not null,
  updated_at timestamptz default now()
);

create table if not exists pronunciation_attempts (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  entry_id text not null,
  score int, text_score int, acoustic_score int, transcript text, method text,
  created_at timestamptz default now()
);

alter table progress enable row level security;
alter table pronunciation_attempts enable row level security;
alter table lexicon_entries enable row level security;
alter table audio_recordings enable row level security;
alter table sources enable row level security;
alter table curriculum enable row level security;
alter table dialects enable row level security;

create policy "own progress" on progress for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own attempts" on pronunciation_attempts for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "read content" on lexicon_entries for select using (true);
create policy "read audio" on audio_recordings for select using (true);
create policy "read sources" on sources for select using (true);
create policy "read curriculum" on curriculum for select using (true);
create policy "read dialects" on dialects for select using (true);
-- Family contributions: signed-in users may add entries/recordings they own (moderate before publishing).
create policy "add family entries" on lexicon_entries for insert with check (auth.uid() = created_by and confidence = 'family');
create policy "add recordings" on audio_recordings for insert with check (auth.uid() = created_by);
