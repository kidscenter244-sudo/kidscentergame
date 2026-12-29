import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { buildDuelMatchRecord, resolveFinalDuelExamConfig } from '../utils/duelHelpers';
import {
  DuelExamConfig,
  DuelMatchRecord,
  DuelWagerType,
  MathProblem,
  OnlinePlayerPresence
} from '../types';

// Optional dedicated external WebSocket server URL (if overriding Supabase Realtime)
const configuredDuelWsUrl = String(import.meta.env.VITE_DUEL_WS_URL || '').trim();

export interface PendingDuelInvite {
  inviteId: string;
  challenger: OnlinePlayerPresence;
  target: OnlinePlayerPresence;
  wagerType: DuelWagerType;
  wagerCoins: number;
  challengerCardId?: string;
  examConfig: DuelExamConfig;
  createdAt: number;
}

export interface ActiveDuelMatch {
  matchId: string;
  playerA: OnlinePlayerPresence;
  playerB: OnlinePlayerPresence;
  wagerType: DuelWagerType;
  wagerCoins: number;
  playerACardId?: string;
  playerBCardId?: string;
  examConfig: DuelExamConfig;
  problems: MathProblem[];
}

export interface OpponentProgressState {
  answeredCount: number;
  correctCount: number;
  finished?: boolean;
  score?: number;
  timeSeconds?: number;
}

interface DuelContextType {
  connected: boolean;
  myClientId: string;
  onlinePlayers: OnlinePlayerPresence[];
  incomingInvite: PendingDuelInvite | null;
  outgoingInvite: PendingDuelInvite | null;
  activeMatch: ActiveDuelMatch | null;
  opponentProgress: OpponentProgressState | null;
  opponentReconnecting: boolean;
  reconnectGraceSec: number;
  lastResult: DuelMatchRecord | null;
  duelHistory: DuelMatchRecord[];
  duelError: string | null;
  invitesBlocked: boolean;
  toggleInvitesBlocked: () => void;
  clearDuelError: () => void;
  clearLastResult: () => void;
  sendInvite: (params: {
    targetClientId: string;
    wagerType: DuelWagerType;
    wagerCoins: number;
    challengerCardId?: string;
    examConfig: DuelExamConfig;
  }) => void;
  cancelInvite: (inviteId: string) => void;
  acceptInvite: (
    inviteId: string,
    opponentCardId?: string,
    opponentDraft?: { questionCount: number; timeLimitSeconds: number }
  ) => void;
  declineInvite: (inviteId: string) => void;
  sendProgress: (matchId: string, answeredCount: number, correctCount: number) => void;
  submitMatchResult: (matchId: string, score: number, totalQuestions: number, timeSeconds: number, timeMs?: number) => void;
  abortMatch: (matchId: string) => void;
}

const LOCAL_DUEL_HISTORY_KEY = 'kids_center_duel_history';
const LOCAL_INVITES_BLOCKED_KEY = 'kids_center_duel_invites_blocked';
const REALTIME_LOBBY_CHANNEL = 'kids-center-duel-lobby-v1';

const readInvitesBlocked = (): boolean => {
  try {
    return localStorage.getItem(LOCAL_INVITES_BLOCKED_KEY) === 'true';
  } catch {
    return false;
  }
};

const isVercelStaticHost = (): boolean =>
  typeof window !== 'undefined' && window.location.hostname.endsWith('.vercel.app');

const shouldUseSupabaseRealtime = (): boolean => isSupabaseConfigured && !configuredDuelWsUrl;

const getTabClientId = (): string => {
  try {
    const existing = sessionStorage.getItem('kids_center_ws_client_id');
    if (existing) return existing;
    const next = `cli-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    sessionStorage.setItem('kids_center_ws_client_id', next);
    return next;
  } catch {
    return `cli-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }
};

const readLocalHistory = (): DuelMatchRecord[] => {
  try {
    const raw = localStorage.getItem(LOCAL_DUEL_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const mapSupabaseDuelRow = (row: any): DuelMatchRecord => ({
  id: String(row.id),
  createdAt: String(row.created_at || new Date().toISOString()),
  playerA: {
    email: String(row.player_a_email || ''),
    nickname: String(row.player_a_nickname || 'Player A'),
    equippedCharacterId: String(row.player_a_equipped_id || ''),
    score: Number(row.player_a_score || 0),
    totalQuestions: Number(row.player_a_total || 0),
    timeSeconds: Number(row.player_a_time_seconds || 0),
    timeMs: row.player_a_time_ms !== null && row.player_a_time_ms !== undefined ? Number(row.player_a_time_ms) : undefined
  },
  playerB: {
    email: String(row.player_b_email || ''),
    nickname: String(row.player_b_nickname || 'Player B'),
    equippedCharacterId: String(row.player_b_equipped_id || ''),
    score: Number(row.player_b_score || 0),
    totalQuestions: Number(row.player_b_total || 0),
    timeSeconds: Number(row.player_b_time_seconds || 0),
    timeMs: row.player_b_time_ms !== null && row.player_b_time_ms !== undefined ? Number(row.player_b_time_ms) : undefined
  },
  winnerEmail: String(row.winner_email || 'draw'),
  voidReason: row.void_reason === 'both-zero' || row.void_reason === 'player-left' ? row.void_reason : undefined,
  wonBySpeed: Boolean(row.won_by_speed) || undefined,
  wagerType: row.wager_type === 'character' ? 'character' : 'coins',
  wagerCoins: row.wager_coins !== null && row.wager_coins !== undefined ? Number(row.wager_coins) : undefined,
  playerACardId: row.player_a_card_id || undefined,
  playerBCardId: row.player_b_card_id || undefined,
  questionTypeLabelEn: String(row.question_type_label_en || ''),
  questionTypeLabelAr: String(row.question_type_label_ar || ''),
  questionCount: Number(row.question_count || 10)
});

const mergeDuelRecords = (...lists: DuelMatchRecord[][]): DuelMatchRecord[] => {
  const map = new Map<string, DuelMatchRecord>();
  for (const list of lists) {
    for (const item of list) {
      if (item?.id && !map.has(item.id)) {
        map.set(item.id, item);
      }
    }
  }
  return Array.from(map.values())
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 50);
};

const DuelContext = createContext<DuelContextType | undefined>(undefined);

export const DuelProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, spendCoins, addCoins, grantCharacterCopy, consumeCharacterCopy, recordDuelResult } = useAuth();
  const [myClientId] = useState<string>(() => getTabClientId());
  const [connected, setConnected] = useState(false);
  const [onlinePlayers, setOnlinePlayers] = useState<OnlinePlayerPresence[]>([]);
  const [incomingInvite, setIncomingInvite] = useState<PendingDuelInvite | null>(null);
  const [outgoingInvite, setOutgoingInvite] = useState<PendingDuelInvite | null>(null);
  const [activeMatch, setActiveMatch] = useState<ActiveDuelMatch | null>(null);
  const [opponentProgress, setOpponentProgress] = useState<OpponentProgressState | null>(null);
  const [opponentReconnecting, setOpponentReconnecting] = useState(false);
  const [reconnectGraceSec, setReconnectGraceSec] = useState(15);
  const [lastResult, setLastResult] = useState<DuelMatchRecord | null>(null);
  const [duelHistory, setDuelHistory] = useState<DuelMatchRecord[]>(() => readLocalHistory());
  const [duelError, setDuelError] = useState<string | null>(null);
  const [invitesBlocked, setInvitesBlocked] = useState<boolean>(() => readInvitesBlocked());

  const wsRef = useRef<WebSocket | null>(null);
  const realtimeChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const activeMatchRef = useRef<ActiveDuelMatch | null>(null);
  activeMatchRef.current = activeMatch;
  const incomingInviteRef = useRef<PendingDuelInvite | null>(null);
  incomingInviteRef.current = incomingInvite;
  const outgoingInviteRef = useRef<PendingDuelInvite | null>(null);
  outgoingInviteRef.current = outgoingInvite;
  const onlinePlayersRef = useRef<OnlinePlayerPresence[]>([]);
  onlinePlayersRef.current = onlinePlayers;
  const userRef = useRef(user);
  userRef.current = user;
  const invitesBlockedRef = useRef(invitesBlocked);
  invitesBlockedRef.current = invitesBlocked;
  const escrowedMatchesRef = useRef<Set<string>>(new Set());
  const settledMatchesRef = useRef<Set<string>>(new Set());
  const matchSubmissionsRef = useRef<
    Record<string, Record<string, { score: number; totalQuestions: number; timeSeconds: number; timeMs?: number }>>
  >({});
  const opponentDisconnectTimerRef = useRef<number | null>(null);

  const buildPresencePayload = useCallback(
    (overrideStatus?: 'idle' | 'in-duel'): OnlinePlayerPresence | null => {
      const u = userRef.current;
      if (!u || u.role !== 'student') return null;
      const totalSolved = u.stats?.totalSolved || 0;
      const totalCorrect = u.stats?.totalCorrect || 0;
      return {
        clientId: myClientId,
        email: u.email,
        nickname: u.nickname,
        coins: u.coins,
        equippedCharacterId: u.equippedCharacterId,
        unlockedCharacters: u.unlockedCharacters || [],
        characterCounts: u.characterCounts || {},
        accuracy: totalSolved > 0 ? Math.round((totalCorrect / totalSolved) * 100) : 100,
        status: overrideStatus || (activeMatchRef.current ? 'in-duel' : 'idle'),
        invitesBlocked: invitesBlockedRef.current
      };
    },
    [myClientId]
  );

  const startMatchLocally = useCallback(
    (match: ActiveDuelMatch) => {
      setIncomingInvite(null);
      setOutgoingInvite(null);
      setLastResult(null);
      setOpponentProgress({ answeredCount: 0, correctCount: 0 });
      setOpponentReconnecting(false);
      setReconnectGraceSec(15);
      setActiveMatch(match);
      activeMatchRef.current = match;

      if (!escrowedMatchesRef.current.has(match.matchId)) {
        escrowedMatchesRef.current.add(match.matchId);
        const meIsA = match.playerA.clientId === myClientId;
        if (match.wagerType === 'coins') {
          spendCoins(match.wagerCoins);
        } else {
          const myCardId = meIsA ? match.playerACardId : match.playerBCardId;
          if (myCardId) {
            consumeCharacterCopy(myCardId);
          }
        }
      }

      if (realtimeChannelRef.current) {
        const presence = buildPresencePayload('in-duel');
        if (presence) {
          void realtimeChannelRef.current.track(presence);
        }
      }
    },
    [myClientId, spendCoins, consumeCharacterCopy, buildPresencePayload]
  );

  const settleMatchRecord = useCallback(
    (record: DuelMatchRecord, hadActiveMatch: boolean) => {
      if (settledMatchesRef.current.has(record.id)) return;
      settledMatchesRef.current.add(record.id);

      const isVoid = record.winnerEmail === 'void';
      const isDraw = record.winnerEmail === 'draw';

      // Always save finalized match outcomes (including void cancellations & reasons) to history
      setDuelHistory((prev) => {
        const merged = mergeDuelRecords([record], prev);
        try {
          localStorage.setItem(LOCAL_DUEL_HISTORY_KEY, JSON.stringify(merged));
        } catch {}
        return merged;
      });

      const currentEmail = userRef.current?.email?.toLowerCase();
      const iWon = !isVoid && !isDraw && currentEmail && record.winnerEmail.toLowerCase() === currentEmail;
      const meIsA = currentEmail && record.playerA.email.toLowerCase() === currentEmail;
      const myCardId = meIsA ? record.playerACardId : record.playerBCardId;
      const oppCardId = meIsA ? record.playerBCardId : record.playerACardId;

      if (isVoid) {
        // Voided match (both scored 0 or a player left mid-match): refund exact stake, record NO win/loss!
        if (record.wagerType === 'coins' && record.wagerCoins) {
          addCoins(record.wagerCoins);
        } else if (record.wagerType === 'character' && myCardId) {
          grantCharacterCopy(myCardId);
        }
      } else if (record.wagerType === 'coins' && record.wagerCoins) {
        if (isDraw) {
          addCoins(record.wagerCoins);
          recordDuelResult('draw');
        } else if (iWon) {
          addCoins(record.wagerCoins * 2);
          recordDuelResult('win');
        } else {
          recordDuelResult('loss');
        }
      } else if (record.wagerType === 'character') {
        if (isDraw) {
          if (myCardId) grantCharacterCopy(myCardId);
          recordDuelResult('draw');
        } else if (iWon) {
          if (myCardId) grantCharacterCopy(myCardId);
          if (oppCardId) grantCharacterCopy(oppCardId);
          recordDuelResult('win');
        } else {
          recordDuelResult('loss');
        }
      } else if (hadActiveMatch) {
        recordDuelResult(isDraw ? 'draw' : iWon ? 'win' : 'loss');
      }

      if (isSupabaseConfigured) {
        const basePayload = {
          p_id: record.id,
          p_created_at: record.createdAt,
          p_player_a_email: record.playerA.email,
          p_player_a_nickname: record.playerA.nickname,
          p_player_a_equipped_id: record.playerA.equippedCharacterId || '',
          p_player_a_score: record.playerA.score,
          p_player_a_total: record.playerA.totalQuestions,
          p_player_a_time_seconds: record.playerA.timeSeconds,
          p_player_b_email: record.playerB.email,
          p_player_b_nickname: record.playerB.nickname,
          p_player_b_equipped_id: record.playerB.equippedCharacterId || '',
          p_player_b_score: record.playerB.score,
          p_player_b_total: record.playerB.totalQuestions,
          p_player_b_time_seconds: record.playerB.timeSeconds,
          p_winner_email: record.winnerEmail,
          p_wager_type: record.wagerType,
          p_wager_coins: record.wagerCoins ?? null,
          p_player_a_card_id: record.playerACardId ?? null,
          p_player_b_card_id: record.playerBCardId ?? null,
          p_question_type_label_en: record.questionTypeLabelEn,
          p_question_type_label_ar: record.questionTypeLabelAr,
          p_question_count: record.questionCount
        };
        Promise.resolve(
          supabase.rpc('record_duel_match', {
            ...basePayload,
            p_void_reason: record.voidReason ?? null,
            p_won_by_speed: Boolean(record.wonBySpeed),
            p_player_a_time_ms: record.playerA.timeMs ?? null,
            p_player_b_time_ms: record.playerB.timeMs ?? null
          })
        )
          .then(({ error }) => {
            // Fallback to legacy signature if optional columns migration has not been run yet
            if (error) {
              return supabase.rpc('record_duel_match', basePayload);
            }
          })
          .catch(() => {});
      }
    },
    [addCoins, grantCharacterCopy, recordDuelResult]
  );

  const finalizeRealtimeMatch = useCallback(
    (match: ActiveDuelMatch, voidReason?: 'both-zero' | 'player-left') => {
      if (settledMatchesRef.current.has(match.matchId)) return;
      if (opponentDisconnectTimerRef.current) {
        window.clearTimeout(opponentDisconnectTimerRef.current);
        opponentDisconnectTimerRef.current = null;
      }

      const submissions = matchSubmissionsRef.current[match.matchId] || {};
      const resA = submissions[match.playerA.clientId] || {
        score: 0,
        totalQuestions: match.problems.length,
        timeSeconds: match.examConfig.timeLimitSeconds || 9999
      };
      const resB = submissions[match.playerB.clientId] || {
        score: 0,
        totalQuestions: match.problems.length,
        timeSeconds: match.examConfig.timeLimitSeconds || 9999
      };

      const record = buildDuelMatchRecord({
        matchId: match.matchId,
        playerA: match.playerA,
        playerB: match.playerB,
        wagerType: match.wagerType,
        wagerCoins: match.wagerCoins,
        playerACardId: match.playerACardId,
        playerBCardId: match.playerBCardId,
        examConfig: match.examConfig,
        problemsLength: match.problems.length,
        resA,
        resB,
        voidReason
      });

      setActiveMatch(null);
      activeMatchRef.current = null;
      setOpponentProgress(null);
      setOpponentReconnecting(false);
      setLastResult(record);
      settleMatchRecord(record, true);

      if (realtimeChannelRef.current) {
        const presence = buildPresencePayload('idle');
        if (presence) {
          void realtimeChannelRef.current.track(presence);
        }
      }
    },
    [settleMatchRecord, buildPresencePayload]
  );

  const sendWs = useCallback((payload: unknown) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }, []);

  // Load initial duel history from Supabase RPC (when configured) or local Express backend (when running server.ts)
  useEffect(() => {
    let active = true;
    const applyMerged = (incoming: DuelMatchRecord[]) => {
      if (!active || incoming.length === 0) return;
      setDuelHistory((prev) => {
        const merged = mergeDuelRecords(incoming, prev);
        try {
          localStorage.setItem(LOCAL_DUEL_HISTORY_KEY, JSON.stringify(merged));
        } catch {}
        return merged;
      });
    };

    if (isSupabaseConfigured) {
      Promise.resolve(supabase.rpc('get_duel_history', { p_limit: 50 }))
        .then(({ data, error }) => {
          if (!error && Array.isArray(data)) {
            applyMerged(data.map(mapSupabaseDuelRow));
          }
        })
        .catch(() => {});
    } else if (!isVercelStaticHost()) {
      fetch('/api/duels/history')
        .then((res) => {
          const ct = res.headers.get('content-type') || '';
          return res.ok && ct.includes('application/json') ? res.json() : null;
        })
        .then((data) => {
          if (data?.matches && Array.isArray(data.matches)) {
            applyMerged(data.matches);
          }
        })
        .catch(() => {});
    }

    return () => {
      active = false;
    };
  }, []);

  // Realtime transport: Supabase Realtime when Supabase is configured (works natively on Vercel!),
  // otherwise WebSocket when configuredDuelWsUrl is set or /api/health confirms Express server.ts is active.
  useEffect(() => {
    if (!user || user.role !== 'student') {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      if (realtimeChannelRef.current) {
        void supabase.removeChannel(realtimeChannelRef.current);
        realtimeChannelRef.current = null;
      }
      setConnected(false);
      return;
    }

    let alive = true;

    if (shouldUseSupabaseRealtime()) {
      const channel = supabase.channel(REALTIME_LOBBY_CHANNEL, {
        config: {
          presence: { key: myClientId },
          broadcast: { self: false }
        }
      });
      realtimeChannelRef.current = channel;

      channel
        .on('presence', { event: 'sync' }, () => {
          if (!alive) return;
          const state = channel.presenceState<OnlinePlayerPresence>();
          const list: OnlinePlayerPresence[] = [];
          for (const entries of Object.values(state)) {
            if (Array.isArray(entries) && entries.length > 0) {
              const latest = entries[entries.length - 1];
              if (latest?.clientId) {
                list.push(latest);
              }
            }
          }
          setOnlinePlayers(list);

          const currentMatch = activeMatchRef.current;
          if (currentMatch) {
            const oppId =
              currentMatch.playerA.clientId === myClientId
                ? currentMatch.playerB.clientId
                : currentMatch.playerA.clientId;
            const oppOnline = list.some((p) => p.clientId === oppId);
            if (oppOnline) {
              if (opponentDisconnectTimerRef.current) {
                window.clearTimeout(opponentDisconnectTimerRef.current);
                opponentDisconnectTimerRef.current = null;
              }
              setOpponentReconnecting(false);
            } else if (!opponentDisconnectTimerRef.current) {
              setOpponentReconnecting(true);
              setReconnectGraceSec(15);
              opponentDisconnectTimerRef.current = window.setTimeout(() => {
                setOpponentReconnecting(false);
                if (alive && activeMatchRef.current?.matchId === currentMatch.matchId) {
                  finalizeRealtimeMatch(currentMatch, 'player-left');
                }
              }, 15000);
            }
          }
        })
        .on('broadcast', { event: 'duel:invite' }, ({ payload }) => {
          if (!alive || !payload?.invite) return;
          const invite: PendingDuelInvite = payload.invite;
          if (invite.target?.clientId !== myClientId) return;

          if (activeMatchRef.current || incomingInviteRef.current || invitesBlockedRef.current) {
            void channel.send({
              type: 'broadcast',
              event: 'duel:declined',
              payload: {
                inviteId: invite.inviteId,
                toClientId: invite.challenger.clientId,
                byNickname: userRef.current?.nickname || 'Player',
                blocked: invitesBlockedRef.current
              }
            });
            return;
          }
          const clampedInvite: PendingDuelInvite =
            invite.wagerType === 'coins'
              ? { ...invite, wagerCoins: Math.min(1500, Math.max(200, Math.floor(Number(invite.wagerCoins) || 200))) }
              : invite;
          setIncomingInvite(clampedInvite);
        })
        .on('broadcast', { event: 'duel:cancelled' }, ({ payload }) => {
          if (!alive || !payload?.inviteId) return;
          if (payload.targetClientId && payload.targetClientId !== myClientId) return;
          setIncomingInvite((prev) => (prev?.inviteId === payload.inviteId ? null : prev));
        })
        .on('broadcast', { event: 'duel:declined' }, ({ payload }) => {
          if (!alive || !payload?.inviteId) return;
          if (payload.toClientId && payload.toClientId !== myClientId) return;
          setOutgoingInvite((prev) => (prev?.inviteId === payload.inviteId ? null : prev));
          setDuelError(`${payload.byNickname || 'Player'} declined your challenge.`);
        })
        .on('broadcast', { event: 'duel:start' }, ({ payload }) => {
          if (!alive || !payload?.match) return;
          const match: ActiveDuelMatch = payload.match;
          if (match.playerA.clientId !== myClientId && match.playerB.clientId !== myClientId) return;
          startMatchLocally(match);
        })
        .on('broadcast', { event: 'duel:progress' }, () => {
          // Blind duel privacy: do not display or store opponent's live answered/correct counts.
        })
        .on('broadcast', { event: 'duel:finish' }, ({ payload }) => {
          if (!alive || !payload) return;
          const currentMatch = activeMatchRef.current;
          if (!currentMatch || payload.matchId !== currentMatch.matchId || payload.fromClientId === myClientId) return;

          if (!matchSubmissionsRef.current[currentMatch.matchId]) {
            matchSubmissionsRef.current[currentMatch.matchId] = {};
          }
          matchSubmissionsRef.current[currentMatch.matchId][payload.fromClientId] = {
            score: Math.max(0, Number(payload.score || 0)),
            totalQuestions: Number(payload.totalQuestions || currentMatch.problems.length),
            timeSeconds: Number(payload.timeSeconds || 0),
            timeMs: typeof payload.timeMs === 'number' && payload.timeMs > 0 ? Math.round(payload.timeMs) : undefined
          };

          setOpponentProgress({
            answeredCount: 0,
            correctCount: 0,
            finished: true
          });

          const subs = matchSubmissionsRef.current[currentMatch.matchId];
          if (subs[currentMatch.playerA.clientId] && subs[currentMatch.playerB.clientId]) {
            finalizeRealtimeMatch(currentMatch);
          }
        })
        .on('broadcast', { event: 'duel:abort' }, ({ payload }) => {
          if (!alive || !payload) return;
          const currentMatch = activeMatchRef.current;
          if (!currentMatch || payload.matchId !== currentMatch.matchId) return;
          finalizeRealtimeMatch(currentMatch, 'player-left');
        })
        .subscribe((status) => {
          if (!alive) return;
          if (status === 'SUBSCRIBED') {
            setConnected(true);
            const player = buildPresencePayload();
            if (player) {
              void channel.track(player);
            }
          } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            setConnected(false);
          }
        });

      return () => {
        alive = false;
        if (opponentDisconnectTimerRef.current) {
          window.clearTimeout(opponentDisconnectTimerRef.current);
          opponentDisconnectTimerRef.current = null;
        }
        realtimeChannelRef.current = null;
        void supabase.removeChannel(channel);
      };
    }

    // Explicit WS server or local Express server (/ws) fallback
    if (isVercelStaticHost() && !configuredDuelWsUrl) {
      setConnected(false);
      setOnlinePlayers([]);
      return () => {
        alive = false;
      };
    }

    let reconnectTimer: number | null = null;
    let attempt = 0;

    const connectWs = () => {
      if (!alive) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = configuredDuelWsUrl || `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!alive) return;
        attempt = 0;
        setConnected(true);
        const player = buildPresencePayload();
        if (player) {
          ws.send(JSON.stringify({ type: 'presence:register', player }));
        }
      };

      ws.onmessage = (event) => {
        if (!alive) return;
        try {
          const msg = JSON.parse(event.data);

          if (msg.type === 'presence:list' && Array.isArray(msg.players)) {
            setOnlinePlayers(msg.players);
          } else if (msg.type === 'duel:history' && Array.isArray(msg.matches)) {
            setDuelHistory((prev) => {
              const merged = mergeDuelRecords(msg.matches, prev);
              try {
                localStorage.setItem(LOCAL_DUEL_HISTORY_KEY, JSON.stringify(merged));
              } catch {}
              return merged;
            });
          } else if (msg.type === 'duel:invite-sent' && msg.invite) {
            setOutgoingInvite(msg.invite);
          } else if (msg.type === 'duel:incoming' && msg.invite) {
            if (invitesBlockedRef.current) {
              sendWs({ type: 'duel:decline', inviteId: msg.invite.inviteId });
            } else {
              setIncomingInvite(msg.invite);
            }
          } else if (msg.type === 'duel:cancelled') {
            setIncomingInvite((prev) => (prev?.inviteId === msg.inviteId ? null : prev));
            setOutgoingInvite((prev) => (prev?.inviteId === msg.inviteId ? null : prev));
          } else if (msg.type === 'duel:declined') {
            setOutgoingInvite((prev) => (prev?.inviteId === msg.inviteId ? null : prev));
            setDuelError(`${msg.byNickname || 'Player'} declined your challenge.`);
          } else if (msg.type === 'duel:error') {
            setDuelError(msg.message || 'Could not complete duel action.');
          } else if (msg.type === 'duel:start' && msg.match) {
            startMatchLocally(msg.match);
          } else if (msg.type === 'duel:opponent-progress') {
            // Blind duel privacy: never expose opponent's live counts.
          } else if (msg.type === 'duel:opponent-finished') {
            setOpponentProgress({
              answeredCount: 0,
              correctCount: 0,
              finished: true
            });
          } else if (msg.type === 'duel:opponent-reconnecting') {
            setOpponentReconnecting(true);
            setReconnectGraceSec(Number(msg.graceSeconds) || 15);
          } else if (msg.type === 'duel:opponent-reconnected') {
            setOpponentReconnecting(false);
          } else if (msg.type === 'duel:result' && msg.record) {
            const record: DuelMatchRecord = msg.record;
            const currentMatch = activeMatchRef.current;
            setActiveMatch(null);
            activeMatchRef.current = null;
            setOpponentProgress(null);
            setOpponentReconnecting(false);
            setLastResult(record);
            settleMatchRecord(record, Boolean(currentMatch));
          }
        } catch (err) {
          console.error('WS parse error:', err);
        }
      };

      ws.onclose = () => {
        if (!alive) return;
        setConnected(false);
        const delay = Math.min(4000, 500 * Math.pow(1.5, attempt));
        attempt += 1;
        reconnectTimer = window.setTimeout(connectWs, delay);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    if (configuredDuelWsUrl) {
      connectWs();
    } else {
      fetch('/api/health')
        .then((res) => {
          const ct = res.headers.get('content-type') || '';
          return res.ok && ct.includes('application/json') ? res.json() : null;
        })
        .then((health) => {
          if (alive && health?.ok) {
            connectWs();
          }
        })
        .catch(() => {});
    }

    return () => {
      alive = false;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [
    user?.email,
    user?.role,
    myClientId,
    buildPresencePayload,
    startMatchLocally,
    settleMatchRecord,
    finalizeRealtimeMatch
  ]);

  // Re-register updated user stats/coins/inventory whenever user changes
  useEffect(() => {
    if (!connected) return;
    const player = buildPresencePayload();
    if (!player) return;

    if (shouldUseSupabaseRealtime() && realtimeChannelRef.current) {
      void realtimeChannelRef.current.track(player);
    } else {
      sendWs({ type: 'presence:register', player });
    }
  }, [
    connected,
    user?.coins,
    user?.equippedCharacterId,
    user?.unlockedCharacters,
    user?.characterCounts,
    user?.nickname,
    activeMatch?.matchId,
    invitesBlocked,
    buildPresencePayload,
    sendWs
  ]);

  const sendInvite = useCallback(
    (params: {
      targetClientId: string;
      wagerType: DuelWagerType;
      wagerCoins: number;
      challengerCardId?: string;
      examConfig: DuelExamConfig;
    }) => {
      setDuelError(null);

      if (shouldUseSupabaseRealtime()) {
        const channel = realtimeChannelRef.current;
        const challenger = buildPresencePayload();
        const target = onlinePlayersRef.current.find((p) => p.clientId === params.targetClientId);
        if (!channel || !connected || !challenger) {
          setDuelError('Connecting to live duel lobby... please try again in a second.');
          return;
        }
        if (!target) {
          setDuelError('Opponent is no longer online.');
          return;
        }
        if (challenger.status === 'in-duel' || target.status === 'in-duel') {
          setDuelError('One of the players is already in a match.');
          return;
        }
        if (target.invitesBlocked) {
          setDuelError(`${target.nickname} has disabled 1v1 challenge invites.`);
          return;
        }

        const wagerType: DuelWagerType = params.wagerType === 'character' ? 'character' : 'coins';
        const rawWager = Math.floor(Number(params.wagerCoins) || 200);
        if (wagerType === 'coins' && rawWager > 1500) {
          setDuelError('Maximum coin wager for 1v1 duels is 1,500 coins.');
          return;
        }
        const wagerCoins = Math.min(1500, Math.max(200, rawWager));

        if (wagerType === 'coins') {
          if (challenger.coins < wagerCoins) {
            setDuelError('You do not have enough coins for this wager.');
            return;
          }
          if (target.coins < wagerCoins) {
            setDuelError(`${target.nickname} does not have ${wagerCoins.toLocaleString()} coins.`);
            return;
          }
        } else {
          const cardId = String(params.challengerCardId || '');
          if (!cardId || (challenger.characterCounts?.[cardId] || 0) < 1) {
            setDuelError('Select a valid player card you own to wager.');
            return;
          }
          if (!target.unlockedCharacters || target.unlockedCharacters.length === 0) {
            setDuelError(`${target.nickname} has no player cards to wager yet.`);
            return;
          }
        }

        const invite: PendingDuelInvite = {
          inviteId: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          challenger,
          target,
          wagerType,
          wagerCoins,
          challengerCardId: params.challengerCardId,
          examConfig: params.examConfig,
          createdAt: Date.now()
        };
        setOutgoingInvite(invite);
        void channel.send({
          type: 'broadcast',
          event: 'duel:invite',
          payload: { invite }
        });
        return;
      }

      if (!sendWs({ type: 'duel:invite', ...params })) {
        setDuelError('Connecting to duel server... please try again in a second.');
      }
    },
    [connected, buildPresencePayload, sendWs]
  );

  const cancelInvite = useCallback(
    (inviteId: string) => {
      if (shouldUseSupabaseRealtime() && realtimeChannelRef.current) {
        const targetClientId = outgoingInviteRef.current?.target.clientId;
        setOutgoingInvite(null);
        void realtimeChannelRef.current.send({
          type: 'broadcast',
          event: 'duel:cancelled',
          payload: { inviteId, targetClientId }
        });
        return;
      }
      sendWs({ type: 'duel:cancel', inviteId });
      setOutgoingInvite(null);
    },
    [sendWs]
  );

  const acceptInvite = useCallback(
    (
      inviteId: string,
      opponentCardId?: string,
      opponentDraft?: { questionCount: number; timeLimitSeconds: number }
    ) => {
      setDuelError(null);

      if (shouldUseSupabaseRealtime()) {
        const channel = realtimeChannelRef.current;
        const invite = incomingInviteRef.current;
        const me = buildPresencePayload('in-duel');
        if (!channel || !invite || invite.inviteId !== inviteId || !me) {
          setDuelError('Challenge expired or was cancelled.');
          setIncomingInvite(null);
          return;
        }
        const latestChallenger =
          onlinePlayersRef.current.find((p) => p.clientId === invite.challenger.clientId) || invite.challenger;

        const safeCoins = Math.min(1500, Math.max(200, Math.floor(Number(invite.wagerCoins) || 200)));
        if (invite.wagerType === 'coins') {
          if (latestChallenger.coins < safeCoins || me.coins < safeCoins) {
            setDuelError('Insufficient coins to start duel.');
            setIncomingInvite(null);
            return;
          }
        } else {
          const cardId = String(opponentCardId || '');
          if (!cardId || (me.characterCounts?.[cardId] || 0) < 1) {
            setDuelError('Choose one of your owned players to wager!');
            return;
          }
        }

        const { finalExam, problems } = resolveFinalDuelExamConfig(invite.examConfig, opponentDraft);
        const match: ActiveDuelMatch = {
          matchId: `duel-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          playerA: { ...latestChallenger, status: 'in-duel' },
          playerB: me,
          wagerType: invite.wagerType,
          wagerCoins: safeCoins,
          playerACardId: invite.challengerCardId,
          playerBCardId: opponentCardId,
          examConfig: finalExam,
          problems
        };

        void channel.send({
          type: 'broadcast',
          event: 'duel:start',
          payload: { match }
        });
        startMatchLocally(match);
        return;
      }

      sendWs({ type: 'duel:accept', inviteId, opponentCardId, opponentDraft });
    },
    [buildPresencePayload, startMatchLocally, sendWs]
  );

  const declineInvite = useCallback(
    (inviteId: string) => {
      if (shouldUseSupabaseRealtime() && realtimeChannelRef.current) {
        const toClientId = incomingInviteRef.current?.challenger.clientId;
        setIncomingInvite(null);
        void realtimeChannelRef.current.send({
          type: 'broadcast',
          event: 'duel:declined',
          payload: {
            inviteId,
            toClientId,
            byNickname: userRef.current?.nickname || 'Player'
          }
        });
        return;
      }
      sendWs({ type: 'duel:decline', inviteId });
      setIncomingInvite(null);
    },
    [sendWs]
  );

  const sendProgress = useCallback(
    (_matchId: string, _answeredCount: number, _correctCount: number) => {
      // Intentionally no-op: opponents must not see how many questions are answered or correct mid-duel.
    },
    []
  );

  const submitMatchResult = useCallback(
    (matchId: string, score: number, totalQuestions: number, timeSeconds: number, timeMs?: number) => {
      if (shouldUseSupabaseRealtime() && realtimeChannelRef.current) {
        const currentMatch = activeMatchRef.current;
        if (!currentMatch || currentMatch.matchId !== matchId) return;

        if (!matchSubmissionsRef.current[matchId]) {
          matchSubmissionsRef.current[matchId] = {};
        }
        matchSubmissionsRef.current[matchId][myClientId] = {
          score: Math.max(0, score),
          totalQuestions,
          timeSeconds,
          timeMs
        };

        void realtimeChannelRef.current.send({
          type: 'broadcast',
          event: 'duel:finish',
          payload: { matchId, fromClientId: myClientId, score: Math.max(0, score), totalQuestions, timeSeconds, timeMs }
        });

        const subs = matchSubmissionsRef.current[matchId];
        if (subs[currentMatch.playerA.clientId] && subs[currentMatch.playerB.clientId]) {
          finalizeRealtimeMatch(currentMatch);
        }
        return;
      }
      sendWs({ type: 'duel:finish', matchId, score: Math.max(0, score), totalQuestions, timeSeconds, timeMs });
    },
    [myClientId, finalizeRealtimeMatch, sendWs]
  );

  const abortMatch = useCallback(
    (matchId: string) => {
      const currentMatch = activeMatchRef.current;
      if (!currentMatch || currentMatch.matchId !== matchId) return;
      if (shouldUseSupabaseRealtime() && realtimeChannelRef.current) {
        void realtimeChannelRef.current.send({
          type: 'broadcast',
          event: 'duel:abort',
          payload: { matchId, fromClientId: myClientId }
        });
        finalizeRealtimeMatch(currentMatch, 'player-left');
        return;
      }
      if (!sendWs({ type: 'duel:abort', matchId })) {
        finalizeRealtimeMatch(currentMatch, 'player-left');
      }
    },
    [myClientId, finalizeRealtimeMatch, sendWs]
  );

  // Best-effort abort broadcast if user closes or refreshes tab mid-match
  useEffect(() => {
    const handleBeforeUnload = () => {
      const currentMatch = activeMatchRef.current;
      if (!currentMatch) return;
      if (shouldUseSupabaseRealtime() && realtimeChannelRef.current) {
        void realtimeChannelRef.current.send({
          type: 'broadcast',
          event: 'duel:abort',
          payload: { matchId: currentMatch.matchId, fromClientId: myClientId }
        });
      } else {
        sendWs({ type: 'duel:abort', matchId: currentMatch.matchId });
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [myClientId, sendWs]);

  const toggleInvitesBlocked = useCallback(() => {
    setInvitesBlocked((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(LOCAL_INVITES_BLOCKED_KEY, String(next));
      } catch {}
      return next;
    });
  }, []);

  const clearDuelError = useCallback(() => setDuelError(null), []);
  const clearLastResult = useCallback(() => setLastResult(null), []);

  const value = useMemo<DuelContextType>(
    () => ({
      connected,
      myClientId,
      onlinePlayers,
      incomingInvite,
      outgoingInvite,
      activeMatch,
      opponentProgress,
      opponentReconnecting,
      reconnectGraceSec,
      lastResult,
      duelHistory,
      duelError,
      invitesBlocked,
      toggleInvitesBlocked,
      clearDuelError,
      clearLastResult,
      sendInvite,
      cancelInvite,
      acceptInvite,
      declineInvite,
      sendProgress,
      submitMatchResult,
      abortMatch
    }),
    [
      connected,
      myClientId,
      onlinePlayers,
      incomingInvite,
      outgoingInvite,
      activeMatch,
      opponentProgress,
      opponentReconnecting,
      reconnectGraceSec,
      lastResult,
      duelHistory,
      duelError,
      invitesBlocked,
      toggleInvitesBlocked,
      clearDuelError,
      clearLastResult,
      sendInvite,
      cancelInvite,
      acceptInvite,
      declineInvite,
      sendProgress,
      submitMatchResult,
      abortMatch
    ]
  );

  return <DuelContext.Provider value={value}>{children}</DuelContext.Provider>;
};

export const useDuel = () => {
  const ctx = useContext(DuelContext);
  if (!ctx) throw new Error('useDuel must be used within a DuelProvider');
  return ctx;
};
