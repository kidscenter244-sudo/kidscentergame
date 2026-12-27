-- Kids Center Pro Games — Safe, Non-Destructive Upgrade
-- Adds void cancellation reasons, speed-win tiebreak flag, and millisecond timings
-- to public.duel_matches WITHOUT deleting or modifying any existing user data.
-- Note: Saved tactical squads persist inside existing public.profiles.stats JSONB
-- (stats->'savedSquads'), so no extra table or column is required on profiles.

alter table public.duel_matches
  add column if not exists void_reason text,
  add column if not exists won_by_speed boolean not null default false,
  add column if not exists player_a_time_ms bigint,
  add column if not exists player_b_time_ms bigint;

-- Optional safety check for void_reason values (allows null or valid reasons)
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'duel_matches_void_reason_check'
  ) then
    alter table public.duel_matches
      add constraint duel_matches_void_reason_check
      check (void_reason is null or void_reason in ('both-zero', 'player-left'));
  end if;
end $$;

-- Update record_duel_match RPC (keeps 200..1500 coin wager guard + idempotent on conflict do nothing)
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
  p_question_count integer default 10,
  p_void_reason text default null,
  p_won_by_speed boolean default false,
  p_player_a_time_ms bigint default null,
  p_player_b_time_ms bigint default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_wager_type = 'coins' and (p_wager_coins is null or p_wager_coins < 200 or p_wager_coins > 1500) then
    raise exception 'Duel coin wager must be between 200 and 1500';
  end if;

  if p_void_reason is not null and p_void_reason not in ('both-zero', 'player-left') then
    raise exception 'Invalid void_reason value';
  end if;

  insert into public.duel_matches (
    id, created_at,
    player_a_email, player_a_nickname, player_a_equipped_id, player_a_score, player_a_total, player_a_time_seconds, player_a_time_ms,
    player_b_email, player_b_nickname, player_b_equipped_id, player_b_score, player_b_total, player_b_time_seconds, player_b_time_ms,
    winner_email, void_reason, won_by_speed,
    wager_type, wager_coins, player_a_card_id, player_b_card_id,
    question_type_label_en, question_type_label_ar, question_count
  )
  values (
    p_id, coalesce(p_created_at, now()),
    p_player_a_email, p_player_a_nickname, coalesce(p_player_a_equipped_id, ''), p_player_a_score, p_player_a_total, p_player_a_time_seconds, p_player_a_time_ms,
    p_player_b_email, p_player_b_nickname, coalesce(p_player_b_equipped_id, ''), p_player_b_score, p_player_b_total, p_player_b_time_seconds, p_player_b_time_ms,
    p_winner_email, p_void_reason, coalesce(p_won_by_speed, false),
    p_wager_type, p_wager_coins, p_player_a_card_id, p_player_b_card_id,
    p_question_type_label_en, p_question_type_label_ar, p_question_count
  )
  on conflict (id) do nothing;
end;
$$;

revoke all on function public.record_duel_match(
  text, timestamptz, text, text, text, integer, integer, integer,
  text, text, text, integer, integer, integer, text, text, integer, text, text, text, text, integer,
  text, boolean, bigint, bigint
) from public;
grant execute on function public.record_duel_match(
  text, timestamptz, text, text, text, integer, integer, integer,
  text, text, text, integer, integer, integer, text, text, integer, text, text, text, text, integer,
  text, boolean, bigint, bigint
) to anon, authenticated;

notify pgrst, 'reload schema';
