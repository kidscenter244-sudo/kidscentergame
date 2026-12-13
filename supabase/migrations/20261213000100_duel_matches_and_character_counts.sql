-- Kids Center Pro Games: 1v1 Duel History, Duplicate Character Counts & Pack Support

-- 1. Add duplicate character_counts and 1v1 PvP win/loss columns to profiles
alter table public.profiles
  add column if not exists character_counts jsonb not null default '{}'::jsonb,
  add column if not exists duel_wins integer not null default 0,
  add column if not exists duel_losses integer not null default 0;

-- Backfill character_counts = 1 for any existing unlocked_characters where character_counts is empty
update public.profiles p
set character_counts = (
  select coalesce(jsonb_object_agg(char_id, 1), '{}'::jsonb)
  from unnest(coalesce(p.unlocked_characters, array[]::text[])) as char_id
)
where (p.character_counts is null or p.character_counts = '{}'::jsonb)
  and cardinality(coalesce(p.unlocked_characters, array[]::text[])) > 0;

-- 2. Create 1v1 Duel Matches Leaderboard & History table
create table if not exists public.duel_matches (
  id text primary key,
  created_at timestamptz not null default now(),
  player_a_email text not null,
  player_a_nickname text not null,
  player_a_equipped_id text not null default '',
  player_a_score integer not null default 0,
  player_a_total integer not null default 0,
  player_a_time_seconds integer not null default 0,
  player_b_email text not null,
  player_b_nickname text not null,
  player_b_equipped_id text not null default '',
  player_b_score integer not null default 0,
  player_b_total integer not null default 0,
  player_b_time_seconds integer not null default 0,
  winner_email text not null,
  wager_type text not null check (wager_type in ('coins', 'character')),
  wager_coins integer,
  player_a_card_id text,
  player_b_card_id text,
  question_type_label_en text not null,
  question_type_label_ar text not null,
  question_count integer not null default 10
);

create index if not exists duel_matches_created_at_idx
  on public.duel_matches (created_at desc);

alter table public.duel_matches enable row level security;

drop policy if exists "Anyone can view 1v1 duel matches" on public.duel_matches;
create policy "Anyone can view 1v1 duel matches"
  on public.duel_matches for select
  to anon, authenticated
  using (true);

drop policy if exists "Authenticated users can record 1v1 duel matches" on public.duel_matches;
create policy "Authenticated users can record 1v1 duel matches"
  on public.duel_matches for insert
  to authenticated
  with check (true);

grant select on public.duel_matches to anon, authenticated;
grant insert on public.duel_matches to authenticated;

-- 3. RPC to fetch recent 1v1 matches for the leaderboard
create or replace function public.get_duel_history(p_limit integer default 50)
returns setof public.duel_matches
language sql
stable
security definer
set search_path = public
as $$
  select *
  from public.duel_matches
  order by created_at desc
  limit greatest(1, least(coalesce(p_limit, 50), 100));
$$;

-- 4. Idempotent RPC to save a finished 1v1 match
create or replace function public.record_duel_match(
  p_id text,
  p_created_at timestamptz,
  p_player_a_email text,
  p_player_a_nickname text,
  p_player_a_equipped_id text,
  p_player_a_score integer,
  p_player_a_total integer,
  p_player_a_time_seconds integer,
  p_player_b_email text,
  p_player_b_nickname text,
  p_player_b_equipped_id text,
  p_player_b_score integer,
  p_player_b_total integer,
  p_player_b_time_seconds integer,
  p_winner_email text,
  p_wager_type text,
  p_wager_coins integer default null,
  p_player_a_card_id text default null,
  p_player_b_card_id text default null,
  p_question_type_label_en text default '',
  p_question_type_label_ar text default '',
  p_question_count integer default 10
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.duel_matches (
    id, created_at,
    player_a_email, player_a_nickname, player_a_equipped_id, player_a_score, player_a_total, player_a_time_seconds,
    player_b_email, player_b_nickname, player_b_equipped_id, player_b_score, player_b_total, player_b_time_seconds,
    winner_email, wager_type, wager_coins, player_a_card_id, player_b_card_id,
    question_type_label_en, question_type_label_ar, question_count
  )
  values (
    p_id, coalesce(p_created_at, now()),
    p_player_a_email, p_player_a_nickname, coalesce(p_player_a_equipped_id, ''), p_player_a_score, p_player_a_total, p_player_a_time_seconds,
    p_player_b_email, p_player_b_nickname, coalesce(p_player_b_equipped_id, ''), p_player_b_score, p_player_b_total, p_player_b_time_seconds,
    p_winner_email, p_wager_type, p_wager_coins, p_player_a_card_id, p_player_b_card_id,
    p_question_type_label_en, p_question_type_label_ar, p_question_count
  )
  on conflict (id) do nothing;
end;
$$;

revoke all on function public.get_duel_history(integer) from public;
grant execute on function public.get_duel_history(integer) to anon, authenticated;

revoke all on function public.record_duel_match(
  text, timestamptz, text, text, text, integer, integer, integer,
  text, text, text, integer, integer, integer, text, text, integer, text, text, text, text, integer
) from public;
grant execute on function public.record_duel_match(
  text, timestamptz, text, text, text, integer, integer, integer,
  text, text, text, integer, integer, integer, text, text, integer, text, text, text, text, integer
) to anon, authenticated;
