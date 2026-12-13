import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  DuelExamConfig,
  DuelMatchRecord,
  DuelWagerType,
  MathProblem,
  OnlinePlayerPresence
} from '../types';

// Vercel serves the frontend but does not host this repository's persistent ws server.
// Configure VITE_DUEL_WS_URL with a separately hosted WebSocket server to enable live duels.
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
  lastResult: DuelMatchRecord | null;
  duelHistory: DuelMatchRecord[];
  duelError: string | null;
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
  submitMatchResult: (matchId: string, score: number, totalQuestions: number, timeSeconds: number) => void;
}

const LOCAL_DUEL_HISTORY_KEY = 'kids_center_duel_history';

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
    timeSeconds: Number(row.player_a_time_seconds || 0)
  },
  playerB: {
    email: String(row.player_b_email || ''),
    nickname: String(row.player_b_nickname || 'Player B'),
    equippedCharacterId: String(row.player_b_equipped_id || ''),
    score: Number(row.player_b_score || 0),
    totalQuestions: Number(row.player_b_total || 0),
    timeSeconds: Number(row.player_b_time_seconds || 0)
  },
  winnerEmail: String(row.winner_email || 'draw'),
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
  const [lastResult, setLastResult] = useState<DuelMatchRecord | null>(null);
  const [duelHistory, setDuelHistory] = useState<DuelMatchRecord[]>(() => readLocalHistory());
  const [duelError, setDuelError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const activeMatchRef = useRef<ActiveDuelMatch | null>(null);
  activeMatchRef.current = activeMatch;
  const userRef = useRef(user);
  userRef.current = user;
  const escrowedMatchesRef = useRef<Set<string>>(new Set());
  const settledMatchesRef = useRef<Set<string>>(new Set());

  const buildPresencePayload = useCallback((): OnlinePlayerPresence | null => {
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
      status: activeMatchRef.current ? 'in-duel' : 'idle'
    };
  }, [myClientId]);

  const sendWs = useCallback((payload: unknown) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }, []);

  // Load initial duel history over HTTP and Supabase RPC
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

    fetch('/api/duels/history')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.matches && Array.isArray(data.matches)) {
          applyMerged(data.matches);
        }
      })
      .catch(() => {});

    if (isSupabaseConfigured) {
      Promise.resolve(supabase.rpc('get_duel_history', { p_limit: 50 }))
        .then(({ data, error }) => {
          if (!error && Array.isArray(data)) {
            applyMerged(data.map(mapSupabaseDuelRow));
          }
        })
        .catch(() => {});
    }

    return () => {
      active = false;
    };
  }, []);

  // WebSocket connection lifecycle
  useEffect(() => {
    if (!user || user.role !== 'student') {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setConnected(false);
      return;
    }

    let alive = true;
    let reconnectTimer: number | null = null;
    let attempt = 0;

    // Never repeatedly call /ws on Vercel: server.ts is a persistent Node server,
    // while a Vercel Vite deployment only serves the frontend bundle.
    if (window.location.hostname.endsWith('.vercel.app') && !configuredDuelWsUrl) {
      setConnected(false);
      setOnlinePlayers([]);
      return () => {
        alive = false;
      };
    }

    const connect = () => {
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
            setIncomingInvite(msg.invite);
          } else if (msg.type === 'duel:cancelled') {
            setIncomingInvite((prev) => (prev?.inviteId === msg.inviteId ? null : prev));
            setOutgoingInvite((prev) => (prev?.inviteId === msg.inviteId ? null : prev));
          } else if (msg.type === 'duel:declined') {
            setOutgoingInvite((prev) => (prev?.inviteId === msg.inviteId ? null : prev));
            setDuelError(`${msg.byNickname || 'Player'} declined your challenge.`);
          } else if (msg.type === 'duel:error') {
            setDuelError(msg.message || 'Could not complete duel action.');
          } else if (msg.type === 'duel:start' && msg.match) {
            const match: ActiveDuelMatch = msg.match;
            setIncomingInvite(null);
            setOutgoingInvite(null);
            setLastResult(null);
            setOpponentProgress({ answeredCount: 0, correctCount: 0 });
            setActiveMatch(match);

            // Escrow my stake once per matchId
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
          } else if (msg.type === 'duel:opponent-progress') {
            setOpponentProgress((prev) => ({
              ...prev,
              answeredCount: Number(msg.answeredCount || 0),
              correctCount: Number(msg.correctCount || 0)
            }));
          } else if (msg.type === 'duel:opponent-finished') {
            setOpponentProgress((prev) => ({
              answeredCount: prev?.answeredCount || 0,
              correctCount: Number(msg.score || 0),
              finished: true,
              score: Number(msg.score || 0),
              timeSeconds: Number(msg.timeSeconds || 0)
            }));
          } else if (msg.type === 'duel:result' && msg.record) {
            const record: DuelMatchRecord = msg.record;
            const currentMatch = activeMatchRef.current;
            setActiveMatch(null);
            setOpponentProgress(null);
            setLastResult(record);

            if (!settledMatchesRef.current.has(record.id)) {
              settledMatchesRef.current.add(record.id);
              const currentEmail = userRef.current?.email?.toLowerCase();
              const isDraw = record.winnerEmail === 'draw';
              const iWon = !isDraw && currentEmail && record.winnerEmail.toLowerCase() === currentEmail;
              const meIsA = currentEmail && record.playerA.email.toLowerCase() === currentEmail;
              const myCardId = meIsA ? record.playerACardId : record.playerBCardId;
              const oppCardId = meIsA ? record.playerBCardId : record.playerACardId;

              if (record.wagerType === 'coins' && record.wagerCoins) {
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
              } else if (currentMatch) {
                recordDuelResult(isDraw ? 'draw' : iWon ? 'win' : 'loss');
              }

              if (isSupabaseConfigured) {
                Promise.resolve(
                  supabase.rpc('record_duel_match', {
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
                  })
                ).catch(() => {});
              }
            }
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
        reconnectTimer = window.setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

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
    spendCoins,
    addCoins,
    grantCharacterCopy,
    consumeCharacterCopy,
    recordDuelResult
  ]);

  // Re-register updated user stats/coins/inventory whenever user changes
  useEffect(() => {
    if (!connected) return;
    const player = buildPresencePayload();
    if (player) {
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
      if (!sendWs({ type: 'duel:invite', ...params })) {
        setDuelError('Connecting to duel server... please try again in a second.');
      }
    },
    [sendWs]
  );

  const cancelInvite = useCallback(
    (inviteId: string) => {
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
      sendWs({ type: 'duel:accept', inviteId, opponentCardId, opponentDraft });
    },
    [sendWs]
  );

  const declineInvite = useCallback(
    (inviteId: string) => {
      sendWs({ type: 'duel:decline', inviteId });
      setIncomingInvite(null);
    },
    [sendWs]
  );

  const sendProgress = useCallback(
    (matchId: string, answeredCount: number, correctCount: number) => {
      sendWs({ type: 'duel:progress', matchId, answeredCount, correctCount });
    },
    [sendWs]
  );

  const submitMatchResult = useCallback(
    (matchId: string, score: number, totalQuestions: number, timeSeconds: number) => {
      sendWs({ type: 'duel:finish', matchId, score, totalQuestions, timeSeconds });
    },
    [sendWs]
  );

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
      lastResult,
      duelHistory,
      duelError,
      clearDuelError,
      clearLastResult,
      sendInvite,
      cancelInvite,
      acceptInvite,
      declineInvite,
      sendProgress,
      submitMatchResult
    }),
    [
      connected,
      myClientId,
      onlinePlayers,
      incomingInvite,
      outgoingInvite,
      activeMatch,
      opponentProgress,
      lastResult,
      duelHistory,
      duelError,
      clearDuelError,
      clearLastResult,
      sendInvite,
      cancelInvite,
      acceptInvite,
      declineInvite,
      sendProgress,
      submitMatchResult
    ]
  );

  return <DuelContext.Provider value={value}>{children}</DuelContext.Provider>;
};

export const useDuel = () => {
  const ctx = useContext(DuelContext);
  if (!ctx) throw new Error('useDuel must be used within a DuelProvider');
  return ctx;
};
