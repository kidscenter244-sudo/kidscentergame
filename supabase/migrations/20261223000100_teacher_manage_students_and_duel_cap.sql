-- Teacher Student Management (Edit Coins & Permanent Delete) + 1v1 Duel Wager Cap (200 - 1,500)
create extension if not exists pgcrypto;

-- 1. Teacher RPC: Set any student's exact coin balance (0 .. 2,000,000,000)
drop function if exists public.teacher_set_coins(text, uuid, bigint);
create or replace function public.teacher_set_coins(
  p_passcode text,
  p_student_id uuid,
  p_new_coins bigint
)
returns bigint
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_code text := trim(coalesce(p_passcode, ''));
  v_current_coins bigint;
  v_current_stats jsonb;
  v_target bigint;
  v_diff bigint;
  v_prev_earned bigint;
  v_next_earned bigint;
  v_next_stats jsonb;
  v_stamp text;
begin
  if v_code = '' or not exists (
    select 1 from public.teacher_access_codes c
    where crypt(v_code, c.passcode_hash) = c.passcode_hash
  ) then
    raise exception 'Invalid teacher passcode';
  end if;

  if p_new_coins is null or p_new_coins < 0 or p_new_coins > 2000000000 then
    raise exception 'Coins must be between 0 and 2000000000';
  end if;

  v_target := p_new_coins;

  select coalesce(coins, 0)::bigint, coalesce(stats, '{}'::jsonb)
  into v_current_coins, v_current_stats
  from public.profiles
  where id = p_student_id and role = 'student'
  for update;

  if not found then
    raise exception 'Student profile not found';
  end if;

  v_diff := v_target - v_current_coins;
  v_prev_earned := public.safe_stat_bigint(v_current_stats->>'totalCoinsEarned');
  v_next_earned := case when v_diff > 0 then v_prev_earned + v_diff else v_prev_earned end;
  v_stamp := to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');

  v_next_stats := jsonb_set(
    v_current_stats,
    '{totalCoinsEarned}',
    to_jsonb(v_next_earned),
    true
  );
  v_next_stats := jsonb_set(
    v_next_stats,
    '{teacherCoinsUpdatedAt}',
    to_jsonb(v_stamp),
    true
  );

  update public.profiles
  set coins = v_target::integer,
      stats = v_next_stats,
      updated_at = now()
  where id = p_student_id and role = 'student';

  return v_target;
end;
$$;

-- 2. Teacher RPC: Permanently delete a student account from Supabase (related records, profile, and auth.users)
drop function if exists public.teacher_delete_student(text, uuid);
create or replace function public.teacher_delete_student(
  p_passcode text,
  p_student_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  v_code text := trim(coalesce(p_passcode, ''));
  v_email text;
begin
  if v_code = '' or not exists (
    select 1 from public.teacher_access_codes c
    where crypt(v_code, c.passcode_hash) = c.passcode_hash
  ) then
    raise exception 'Invalid teacher passcode';
  end if;

  select lower(coalesce(email, ''))
  into v_email
  from public.profiles
  where id = p_student_id and role = 'student'
  for update;

  if not found then
    raise exception 'Student profile not found (only student accounts can be deleted)';
  end if;

  if to_regclass('public.duel_matches') is not null and v_email <> '' then
    delete from public.duel_matches
    where lower(player_a_email) = v_email
       or lower(player_b_email) = v_email;
  end if;

  if to_regclass('public.matchday_tournaments') is not null then
    execute 'delete from public.matchday_tournaments where player_id = $1'
    using p_student_id;
  end if;

  if to_regclass('public.friend_requests') is not null then
    delete from public.friend_requests
    where sender_id = p_student_id or receiver_id = p_student_id;
  end if;

  if to_regclass('public.card_trades') is not null then
    delete from public.card_trades
    where sender_id = p_student_id or receiver_id = p_student_id;
  end if;

  delete from public.profiles
  where id = p_student_id and role = 'student';

  delete from auth.users
  where id = p_student_id;

  return true;
end;
$$;

-- 3. Enforce 1v1 coin wager bounds (200 .. 1,500) for newly recorded coin duels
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
  if p_wager_type = 'coins' and (p_wager_coins is null or p_wager_coins < 200 or p_wager_coins > 1500) then
    raise exception 'Duel coin wager must be between 200 and 1500';
  end if;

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

revoke all on function public.teacher_set_coins(text, uuid, bigint) from public;
grant execute on function public.teacher_set_coins(text, uuid, bigint) to anon, authenticated;

revoke all on function public.teacher_delete_student(text, uuid) from public;
grant execute on function public.teacher_delete_student(text, uuid) to anon, authenticated;

revoke all on function public.record_duel_match(
  text, timestamptz, text, text, text, integer, integer, integer,
  text, text, text, integer, integer, integer, text, text, integer, text, text, text, text, integer
) from public;
grant execute on function public.record_duel_match(
  text, timestamptz, text, text, text, integer, integer, integer,
  text, text, text, integer, integer, integer, text, text, integer, text, text, text, text, integer
) to anon, authenticated;

notify pgrst, 'reload schema';
