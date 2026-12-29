import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { generateQuizProblems } from './src/utils/mathGenerator.ts';
import { buildDuelMatchRecord, validateDuelSubmission } from './src/utils/duelHelpers.ts';
import type {
  DuelExamConfig,
  DuelMatchRecord,
  DuelWagerType,
  MathProblem,
  OnlinePlayerPresence
} from './src/types.ts';

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

interface PendingInvite {
  inviteId: string;
  challenger: OnlinePlayerPresence;
  target: OnlinePlayerPresence;
  wagerType: DuelWagerType;
  wagerCoins: number;
  challengerCardId?: string;
  examConfig: DuelExamConfig;
  createdAt: number;
}

interface ActiveMatch {
  matchId: string;
  playerA: OnlinePlayerPresence;
  playerB: OnlinePlayerPresence;
  wagerType: DuelWagerType;
  wagerCoins: number;
  playerACardId?: string;
  playerBCardId?: string;
  examConfig: DuelExamConfig;
  problems: MathProblem[];
  startedAt: number;
  disconnectedAt?: { [clientId: string]: number };
  results: {
    [clientId: string]: {
      score: number;
      totalQuestions: number;
      timeSeconds: number;
      timeMs?: number;
      submittedAt: number;
    };
  };
}

const HISTORY_FILE = '/tmp/kids_center_duel_history.json';
const SOCIAL_FILE = '/tmp/kids_center_social.json';

interface ServerFriendRequest {
  id: string;
  senderUid?: string;
  senderEmail: string;
  senderNickname: string;
  senderAvatarId: string;
  receiverUid?: string;
  receiverEmail: string;
  receiverNickname: string;
  receiverAvatarId: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: string;
  updatedAt?: string;
}

interface ServerCardTrade {
  id: string;
  senderUid?: string;
  senderEmail: string;
  senderNickname: string;
  senderAvatarId: string;
  receiverUid?: string;
  receiverEmail: string;
  receiverNickname: string;
  receiverAvatarId: string;
  offeredCardId: string;
  requestedCardId: string;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  createdAt: string;
  updatedAt?: string;
}

interface ServerTradeSettlement {
  tradeId: string;
  targetUid?: string;
  targetEmail: string;
  removeCardId: string;
  addCardId: string;
  createdAt: string;
}

interface ServerSocialStore {
  friendRequests: ServerFriendRequest[];
  cardTrades: ServerCardTrade[];
  pendingSettlements: ServerTradeSettlement[];
  identityMap: Record<string, { uid?: string; email?: string; nickname?: string; avatarId?: string }>;
}

function loadSocialStore(): ServerSocialStore {
  try {
    if (fs.existsSync(SOCIAL_FILE)) {
      const raw = fs.readFileSync(SOCIAL_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      return {
        friendRequests: Array.isArray(parsed?.friendRequests) ? parsed.friendRequests : [],
        cardTrades: Array.isArray(parsed?.cardTrades) ? parsed.cardTrades : [],
        pendingSettlements: Array.isArray(parsed?.pendingSettlements) ? parsed.pendingSettlements : [],
        identityMap: parsed?.identityMap && typeof parsed.identityMap === 'object' ? parsed.identityMap : {}
      };
    }
  } catch {
    // ignore
  }
  return { friendRequests: [], cardTrades: [], pendingSettlements: [], identityMap: {} };
}

function saveSocialStore(store: ServerSocialStore) {
  try {
    fs.writeFileSync(SOCIAL_FILE, JSON.stringify(store), 'utf-8');
  } catch {
    // ignore
  }
}

const normStr = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const normLower = (v: unknown): string => normStr(v).toLowerCase();

function matchesParty(
  recEmail: string | undefined,
  recUid: string | undefined,
  callerEmail: string,
  callerUid: string
): boolean {
  const re = normLower(recEmail);
  const ru = normLower(recUid);
  const ce = normLower(callerEmail);
  const cu = normLower(callerUid);
  if (ce && (re === ce || ru === ce)) return true;
  if (cu && (ru === cu || re === cu)) return true;
  return false;
}

function recordIdentity(
  store: ServerSocialStore,
  email: string,
  uid: string,
  nickname?: string,
  avatarId?: string
): boolean {
  let dirty = false;
  const ce = normLower(email);
  const cu = normLower(uid);
  if (!ce && !cu) return false;
  const entry = {
    uid: cu || store.identityMap[ce]?.uid || '',
    email: ce || store.identityMap[cu]?.email || '',
    nickname: normStr(nickname) || store.identityMap[ce]?.nickname || store.identityMap[cu]?.nickname || '',
    avatarId: normStr(avatarId) || store.identityMap[ce]?.avatarId || store.identityMap[cu]?.avatarId || ''
  };
  if (ce) {
    store.identityMap[ce] = entry;
  }
  if (cu) {
    store.identityMap[cu] = entry;
  }
  // Backfill missing emails/uids on stored social records
  for (const r of store.friendRequests) {
    if (matchesParty(r.senderEmail, r.senderUid, ce, cu)) {
      if (ce && (!r.senderEmail || r.senderEmail === cu)) { r.senderEmail = ce; dirty = true; }
      if (cu && !r.senderUid) { r.senderUid = cu; dirty = true; }
      if (entry.nickname && r.senderNickname !== entry.nickname) { r.senderNickname = entry.nickname; dirty = true; }
      if (entry.avatarId && r.senderAvatarId !== entry.avatarId) { r.senderAvatarId = entry.avatarId; dirty = true; }
    }
    if (matchesParty(r.receiverEmail, r.receiverUid, ce, cu)) {
      if (ce && (!r.receiverEmail || r.receiverEmail === cu)) { r.receiverEmail = ce; dirty = true; }
      if (cu && !r.receiverUid) { r.receiverUid = cu; dirty = true; }
      if (entry.nickname && r.receiverNickname !== entry.nickname) { r.receiverNickname = entry.nickname; dirty = true; }
      if (entry.avatarId && r.receiverAvatarId !== entry.avatarId) { r.receiverAvatarId = entry.avatarId; dirty = true; }
    }
  }
  for (const tr of store.cardTrades) {
    if (matchesParty(tr.senderEmail, tr.senderUid, ce, cu)) {
      if (ce && (!tr.senderEmail || tr.senderEmail === cu)) { tr.senderEmail = ce; dirty = true; }
      if (cu && !tr.senderUid) { tr.senderUid = cu; dirty = true; }
      if (entry.nickname && tr.senderNickname !== entry.nickname) { tr.senderNickname = entry.nickname; dirty = true; }
      if (entry.avatarId && tr.senderAvatarId !== entry.avatarId) { tr.senderAvatarId = entry.avatarId; dirty = true; }
    }
    if (matchesParty(tr.receiverEmail, tr.receiverUid, ce, cu)) {
      if (ce && (!tr.receiverEmail || tr.receiverEmail === cu)) { tr.receiverEmail = ce; dirty = true; }
      if (cu && !tr.receiverUid) { tr.receiverUid = cu; dirty = true; }
      if (entry.nickname && tr.receiverNickname !== entry.nickname) { tr.receiverNickname = entry.nickname; dirty = true; }
      if (entry.avatarId && tr.receiverAvatarId !== entry.avatarId) { tr.receiverAvatarId = entry.avatarId; dirty = true; }
    }
  }
  for (const s of store.pendingSettlements) {
    if (matchesParty(s.targetEmail, s.targetUid, ce, cu)) {
      if (ce && (!s.targetEmail || s.targetEmail === cu)) { s.targetEmail = ce; dirty = true; }
      if (cu && !s.targetUid) { s.targetUid = cu; dirty = true; }
    }
  }
  return dirty;
}

const socialStore: ServerSocialStore = loadSocialStore();

function loadInitialHistory(): DuelMatchRecord[] {
  try {
    if (fs.existsSync(HISTORY_FILE)) {
      const raw = fs.readFileSync(HISTORY_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.slice(0, 100);
    }
  } catch {
    // ignore
  }
  return [];
}

function saveHistoryToDisk(history: DuelMatchRecord[]) {
  try {
    fs.writeFileSync(HISTORY_FILE, JSON.stringify(history.slice(0, 100)), 'utf-8');
  } catch {
    // ignore
  }
}

const MIN_DUEL_QUESTIONS = 20;

const MYSTERY_WHEEL_PRESETS: DuelExamConfig[] = [
  {
    type: 'add-sub',
    questionCount: 20,
    timeLimitSeconds: 120,
    settings: {
      numbersCount: 3,
      digitsCount: 2,
      questionCount: 20,
      timeLimitSeconds: 120,
      formulaMode: 'simple',
      hasDecimals: false
    },
    labelEn: 'Soroban Blitz (2-Digit Add/Sub • 20 Qs)',
    labelAr: 'سباق السوروبان (جمع وطرح رقمين • 20 سؤال)',
    selectionMode: 'mystery-wheel'
  },
  {
    type: 'multiplication',
    questionCount: 20,
    timeLimitSeconds: 120,
    settings: {
      digits1: 2,
      digits2: 1,
      questionCount: 20,
      timeLimitSeconds: 120,
      hasDecimals: false
    },
    labelEn: 'Turbo Multiplication (2×1 Digits • 20 Qs)',
    labelAr: 'ضرب التيربو (رقمين × رقم • 20 سؤال)',
    selectionMode: 'mystery-wheel'
  },
  {
    type: 'division',
    questionCount: 20,
    timeLimitSeconds: 150,
    settings: {
      dividendDigits: 3,
      divisorDigits: 1,
      questionCount: 20,
      timeLimitSeconds: 150,
      hasDecimals: false
    },
    labelEn: 'Precision Division (3÷1 Digits • 20 Qs)',
    labelAr: 'تحدي القسمة الدقيقة (3÷1 أرقام • 20 سؤال)',
    selectionMode: 'mystery-wheel'
  },
  {
    type: 'mixed',
    questionCount: 20,
    timeLimitSeconds: 150,
    settings: {
      includeAddSub: true,
      addSubCount: 8,
      addSubNumbers: 3,
      addSubDigits: 2,
      addSubFormulaMode: 'friends-10',
      includeMultiplication: true,
      multCount: 8,
      multDigits1: 2,
      multDigits2: 1,
      includeDivision: true,
      divCount: 4,
      divDividendDigits: 3,
      divDivisorDigits: 1,
      timeLimitSeconds: 150
    },
    labelEn: 'All-Rounder Mixed Cup (Add/Sub + Mult + Div • 20 Qs)',
    labelAr: 'كأس التحدي الشامل (جمع وطرح + ضرب + قسمة • 20 سؤال)',
    selectionMode: 'mystery-wheel'
  }
];

async function startServer() {
  const app = express();
  app.use(express.json());

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  const socketsByClientId = new Map<string, WebSocket>();
  const clientIdBySocket = new Map<WebSocket, string>();
  const onlinePlayers = new Map<string, OnlinePlayerPresence>();
  const pendingInvites = new Map<string, PendingInvite>();
  const activeMatches = new Map<string, ActiveMatch>();
  const disconnectTimers = new Map<string, NodeJS.Timeout>();
  const matchHistory: DuelMatchRecord[] = loadInitialHistory();
  const RECONNECT_GRACE_MS = 15000;

  const sendToClient = (clientId: string, payload: unknown) => {
    const ws = socketsByClientId.get(clientId);
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  };

  const broadcastAll = (payload: unknown) => {
    const raw = JSON.stringify(payload);
    for (const ws of socketsByClientId.values()) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(raw);
      }
    }
  };

  const broadcastPresence = () => {
    broadcastAll({
      type: 'presence:list',
      players: Array.from(onlinePlayers.values())
    });
  };

  const clearDisconnectTimer = (matchId: string, clientId: string) => {
    const key = `${matchId}:${clientId}`;
    const existing = disconnectTimers.get(key);
    if (existing) {
      clearTimeout(existing);
      disconnectTimers.delete(key);
    }
  };

  const finalizeMatch = (match: ActiveMatch, voidReason?: 'both-zero' | 'player-left') => {
    if (!activeMatches.has(match.matchId)) return;
    activeMatches.delete(match.matchId);
    clearDisconnectTimer(match.matchId, match.playerA.clientId);
    clearDisconnectTimer(match.matchId, match.playerB.clientId);

    const resA = match.results[match.playerA.clientId] || {
      score: 0,
      totalQuestions: match.problems.length,
      timeSeconds: match.examConfig.timeLimitSeconds || 9999
    };
    const resB = match.results[match.playerB.clientId] || {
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

    // Always save competition outcome (including void cancellations & reasons) for full auditability
    matchHistory.unshift(record);
    if (matchHistory.length > 100) matchHistory.length = 100;
    saveHistoryToDisk(matchHistory);

    const pA = onlinePlayers.get(match.playerA.clientId);
    if (pA) pA.status = 'idle';
    const pB = onlinePlayers.get(match.playerB.clientId);
    if (pB) pB.status = 'idle';

    sendToClient(match.playerA.clientId, { type: 'duel:result', record });
    sendToClient(match.playerB.clientId, { type: 'duel:result', record });
    broadcastAll({ type: 'duel:history', matches: matchHistory });
    broadcastPresence();
  };

  wss.on('connection', (ws) => {
    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());

        if (msg.type === 'presence:register' && msg.player?.clientId) {
          const player: OnlinePlayerPresence = {
            ...msg.player,
            status: onlinePlayers.get(msg.player.clientId)?.status || 'idle'
          };
          socketsByClientId.set(player.clientId, ws);
          clientIdBySocket.set(ws, player.clientId);
          onlinePlayers.set(player.clientId, player);

          // Check if this player is reconnecting to an active match within the grace window
          for (const match of activeMatches.values()) {
            const isA = match.playerA.clientId === player.clientId;
            const isB = match.playerB.clientId === player.clientId;
            if (isA || isB) {
              clearDisconnectTimer(match.matchId, player.clientId);
              if (match.disconnectedAt) delete match.disconnectedAt[player.clientId];
              player.status = 'in-duel';
              const otherId = isA ? match.playerB.clientId : match.playerA.clientId;
              sendToClient(otherId, {
                type: 'duel:opponent-reconnected',
                matchId: match.matchId
              });
            }
          }

          ws.send(JSON.stringify({ type: 'presence:list', players: Array.from(onlinePlayers.values()) }));
          ws.send(JSON.stringify({ type: 'duel:history', matches: matchHistory }));
          broadcastPresence();
          return;
        }

        const senderId = clientIdBySocket.get(ws);
        if (!senderId) return;

        if (msg.type === 'duel:invite') {
          const challenger = onlinePlayers.get(senderId);
          const target = onlinePlayers.get(msg.targetClientId);
          if (!challenger || !target) {
            sendToClient(senderId, { type: 'duel:error', message: 'Opponent is no longer online.' });
            return;
          }
          if (challenger.status === 'in-duel' || target.status === 'in-duel') {
            sendToClient(senderId, { type: 'duel:error', message: 'One of the players is already in a match.' });
            return;
          }
          if (target.invitesBlocked) {
            sendToClient(senderId, { type: 'duel:error', message: `${target.nickname} has disabled 1v1 challenge invites.` });
            return;
          }

          const wagerType: DuelWagerType = msg.wagerType === 'character' ? 'character' : 'coins';
          const rawWager = Math.floor(Number(msg.wagerCoins) || 200);
          if (wagerType === 'coins' && rawWager > 1500) {
            sendToClient(senderId, { type: 'duel:error', message: 'Maximum coin wager for 1v1 duels is 1,500 coins.' });
            return;
          }
          const wagerCoins = Math.min(1500, Math.max(200, rawWager));

          if (wagerType === 'coins') {
            if (challenger.coins < wagerCoins) {
              sendToClient(senderId, { type: 'duel:error', message: 'You do not have enough coins for this wager.' });
              return;
            }
            if (target.coins < wagerCoins) {
              sendToClient(senderId, { type: 'duel:error', message: `${target.nickname} does not have ${wagerCoins.toLocaleString()} coins.` });
              return;
            }
          } else {
            const cardId = String(msg.challengerCardId || '');
            if (!cardId || (challenger.characterCounts?.[cardId] || 0) < 1) {
              sendToClient(senderId, { type: 'duel:error', message: 'Select a valid player card you own to wager.' });
              return;
            }
            if (!target.unlockedCharacters || target.unlockedCharacters.length === 0) {
              sendToClient(senderId, { type: 'duel:error', message: `${target.nickname} has no player cards to wager yet.` });
              return;
            }
          }

          const inviteId = `inv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
          const invite: PendingInvite = {
            inviteId,
            challenger,
            target,
            wagerType,
            wagerCoins,
            challengerCardId: msg.challengerCardId,
            examConfig: msg.examConfig,
            createdAt: Date.now()
          };
          pendingInvites.set(inviteId, invite);
          sendToClient(target.clientId, { type: 'duel:incoming', invite });
          sendToClient(challenger.clientId, { type: 'duel:invite-sent', invite });
          return;
        }

        if (msg.type === 'duel:cancel') {
          const invite = pendingInvites.get(msg.inviteId);
          if (invite && invite.challenger.clientId === senderId) {
            pendingInvites.delete(invite.inviteId);
            sendToClient(invite.target.clientId, { type: 'duel:cancelled', inviteId: invite.inviteId });
          }
          return;
        }

        if (msg.type === 'duel:decline') {
          const invite = pendingInvites.get(msg.inviteId);
          if (invite && invite.target.clientId === senderId) {
            pendingInvites.delete(invite.inviteId);
            sendToClient(invite.challenger.clientId, {
              type: 'duel:declined',
              inviteId: invite.inviteId,
              byNickname: invite.target.nickname
            });
          }
          return;
        }

        if (msg.type === 'duel:accept') {
          const invite = pendingInvites.get(msg.inviteId);
          if (!invite || invite.target.clientId !== senderId) {
            sendToClient(senderId, { type: 'duel:error', message: 'Challenge expired or was cancelled.' });
            return;
          }
          const challenger = onlinePlayers.get(invite.challenger.clientId);
          const target = onlinePlayers.get(invite.target.clientId);
          if (!challenger || !target || challenger.status === 'in-duel' || target.status === 'in-duel') {
            pendingInvites.delete(invite.inviteId);
            sendToClient(senderId, { type: 'duel:error', message: 'Challenger is unavailable.' });
            return;
          }

          if (invite.wagerType === 'coins') {
            if (challenger.coins < invite.wagerCoins || target.coins < invite.wagerCoins) {
              pendingInvites.delete(invite.inviteId);
              sendToClient(senderId, { type: 'duel:error', message: 'Insufficient coins to start duel.' });
              return;
            }
          } else {
            const oppCardId = String(msg.opponentCardId || '');
            if (!oppCardId || (target.characterCounts?.[oppCardId] || 0) < 1) {
              sendToClient(senderId, { type: 'duel:error', message: 'Choose one of your owned players to wager!' });
              return;
            }
          }

          pendingInvites.delete(invite.inviteId);

          // Determine final exam config:
          // - mystery-wheel: server spins a fair random preset
          // - dual-pick: challenger chose math type & difficulty; opponent chose questionCount & timeLimitSeconds!
          let finalExam = { ...invite.examConfig };
          if (finalExam.selectionMode === 'mystery-wheel') {
            const chosen = MYSTERY_WHEEL_PRESETS[Math.floor(Math.random() * MYSTERY_WHEEL_PRESETS.length)];
            finalExam = { ...chosen };
          } else {
            const isDualOverride = finalExam.selectionMode === 'dual-pick' && Boolean(msg.opponentDraft);
            const requestedQ = isDualOverride ? msg.opponentDraft?.questionCount : finalExam.questionCount;
            const qCount = Math.max(
              MIN_DUEL_QUESTIONS,
              Math.min(500, Math.floor(Number(requestedQ) || finalExam.questionCount || MIN_DUEL_QUESTIONS))
            );
            const rawSec = isDualOverride ? Number(msg.opponentDraft?.timeLimitSeconds) : Number(finalExam.timeLimitSeconds);
            const tSec = Number.isFinite(rawSec) && rawSec >= 0 ? Math.min(10800, Math.round(rawSec)) : (finalExam.timeLimitSeconds || 0);
            finalExam.questionCount = qCount;
            finalExam.timeLimitSeconds = tSec;
            const s: any = { ...(finalExam.settings || {}) };
            if (finalExam.type === 'mixed') {
              const enabledOps =
                [s.includeAddSub, s.includeMultiplication, s.includeDivision].filter(Boolean).length || 1;
              const perOp = Math.max(1, Math.floor(qCount / enabledOps));
              let rem = qCount - perOp * enabledOps;
              s.addSubCount = s.includeAddSub ? perOp + (rem-- > 0 ? 1 : 0) : 0;
              s.multCount = s.includeMultiplication ? perOp + (rem-- > 0 ? 1 : 0) : 0;
              s.divCount = s.includeDivision ? perOp + (rem-- > 0 ? 1 : 0) : 0;
              s.timeLimitSeconds = tSec;
            } else {
              s.questionCount = qCount;
              s.timeLimitSeconds = tSec;
            }
            finalExam.settings = s;
            if (isDualOverride || qCount !== invite.examConfig.questionCount) {
              const tEn = !tSec ? 'Open Time' : tSec % 60 === 0 ? `${tSec / 60}m` : `${tSec}s`;
              const tAr = !tSec ? 'وقت مفتوح' : tSec % 60 === 0 ? `${tSec / 60} د` : `${tSec}ث`;
              finalExam.labelEn = `${finalExam.labelEn.split('•')[0].trim()} • ${qCount} Qs / ${tEn}`;
              finalExam.labelAr = `${finalExam.labelAr.split('•')[0].trim()} • ${qCount} سؤال / ${tAr}`;
            }
          }

          const problems = generateQuizProblems(finalExam.type, finalExam.settings as any);
          const matchId = `duel-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

          challenger.status = 'in-duel';
          target.status = 'in-duel';

          const match: ActiveMatch = {
            matchId,
            playerA: { ...challenger },
            playerB: { ...target },
            wagerType: invite.wagerType,
            wagerCoins: invite.wagerCoins,
            playerACardId: invite.challengerCardId,
            playerBCardId: msg.opponentCardId,
            examConfig: finalExam,
            problems,
            startedAt: Date.now(),
            results: {}
          };

          activeMatches.set(matchId, match);

          const startPayload = {
            type: 'duel:start',
            match: {
              matchId,
              playerA: match.playerA,
              playerB: match.playerB,
              wagerType: match.wagerType,
              wagerCoins: match.wagerCoins,
              playerACardId: match.playerACardId,
              playerBCardId: match.playerBCardId,
              examConfig: match.examConfig,
              problems: match.problems
            }
          };

          sendToClient(challenger.clientId, startPayload);
          sendToClient(target.clientId, startPayload);
          broadcastPresence();
          return;
        }

        if (msg.type === 'duel:progress') {
          // Blind duel privacy: never relay live answered/correct counts to the opponent.
          return;
        }

        if (msg.type === 'duel:finish') {
          const match = activeMatches.get(msg.matchId);
          if (!match) return;
          const nowMs = Date.now();
          const validated = validateDuelSubmission({
            senderId,
            playerAId: match.playerA.clientId,
            playerBId: match.playerB.clientId,
            alreadySubmitted: Boolean(match.results[senderId]),
            maxQuestions: match.problems.length,
            rawScore: msg.score,
            rawTimeMs: msg.timeMs,
            startedAtMs: match.startedAt,
            nowMs
          });
          if (!validated.accepted) return;

          match.results[senderId] = {
            score: validated.score,
            totalQuestions: validated.totalQuestions,
            timeSeconds: validated.timeSeconds,
            timeMs: validated.timeMs,
            submittedAt: nowMs
          };
          const otherId =
            senderId === match.playerA.clientId ? match.playerB.clientId : match.playerA.clientId;
          sendToClient(otherId, {
            type: 'duel:opponent-finished',
            matchId: match.matchId
          });

          if (match.results[match.playerA.clientId] && match.results[match.playerB.clientId]) {
            finalizeMatch(match);
          }
          return;
        }

        if (msg.type === 'duel:abort') {
          const match = activeMatches.get(msg.matchId);
          if (!match) return;
          if (senderId === match.playerA.clientId || senderId === match.playerB.clientId) {
            finalizeMatch(match, 'player-left');
          }
          return;
        }
      } catch (err) {
        console.error('WebSocket message error:', err);
      }
    });

    ws.on('close', () => {
      const clientId = clientIdBySocket.get(ws);
      clientIdBySocket.delete(ws);
      if (!clientId) return;

      if (socketsByClientId.get(clientId) === ws) {
        socketsByClientId.delete(clientId);
        onlinePlayers.delete(clientId);
      }

      for (const [invId, inv] of pendingInvites.entries()) {
        if (inv.challenger.clientId === clientId || inv.target.clientId === clientId) {
          pendingInvites.delete(invId);
          const otherId = inv.challenger.clientId === clientId ? inv.target.clientId : inv.challenger.clientId;
          sendToClient(otherId, { type: 'duel:cancelled', inviteId: invId });
        }
      }

      // Temporary network drop: grant a reconnection grace window before voiding
      for (const match of activeMatches.values()) {
        if (match.playerA.clientId === clientId || match.playerB.clientId === clientId) {
          const otherId = match.playerA.clientId === clientId ? match.playerB.clientId : match.playerA.clientId;
          if (!match.disconnectedAt) match.disconnectedAt = {};
          match.disconnectedAt[clientId] = Date.now();
          sendToClient(otherId, {
            type: 'duel:opponent-reconnecting',
            matchId: match.matchId,
            graceSeconds: Math.round(RECONNECT_GRACE_MS / 1000)
          });
          const key = `${match.matchId}:${clientId}`;
          clearDisconnectTimer(match.matchId, clientId);
          disconnectTimers.set(
            key,
            setTimeout(() => {
              disconnectTimers.delete(key);
              const live = activeMatches.get(match.matchId);
              if (live && !socketsByClientId.has(clientId)) {
                finalizeMatch(live, 'player-left');
              }
            }, RECONNECT_GRACE_MS)
          );
        }
      }

      broadcastPresence();
    });
  });

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, onlineCount: onlinePlayers.size });
  });

  app.get('/api/duels/history', (_req, res) => {
    res.json({ matches: matchHistory });
  });

  app.get('/api/social/inbox', (req, res) => {
    const email = normLower(req.query.email);
    const uid = normLower(req.query.uid);
    const nickname = normStr(req.query.nickname);
    const avatarId = normStr(req.query.avatarId);
    if (!email && !uid) {
      res.status(400).json({ ok: false, message: 'Missing user identity' });
      return;
    }

    if (recordIdentity(socialStore, email, uid, nickname, avatarId)) {
      saveSocialStore(socialStore);
    }

    const friend_requests = socialStore.friendRequests.filter(
      (r) =>
        matchesParty(r.senderEmail, r.senderUid, email, uid) ||
        matchesParty(r.receiverEmail, r.receiverUid, email, uid)
    );
    const card_trades = socialStore.cardTrades.filter(
      (tr) =>
        matchesParty(tr.senderEmail, tr.senderUid, email, uid) ||
        matchesParty(tr.receiverEmail, tr.receiverUid, email, uid)
    );
    const pending_settlements = socialStore.pendingSettlements.filter((s) =>
      matchesParty(s.targetEmail, s.targetUid, email, uid)
    );

    res.json({ ok: true, friend_requests, card_trades, pending_settlements });
  });

  app.post('/api/social/friend-request', (req, res) => {
    const senderEmail = normLower(req.body?.senderEmail);
    const senderUid = normLower(req.body?.senderUid);
    const senderNickname = normStr(req.body?.senderNickname) || senderEmail.split('@')[0] || 'Player';
    const senderAvatarId = normStr(req.body?.senderAvatarId);

    const rawTargetEmail = normLower(req.body?.receiverEmail);
    const rawTargetUid = normLower(req.body?.receiverUid);
    const targetKey = rawTargetEmail || rawTargetUid;

    if ((!senderEmail && !senderUid) || !targetKey) {
      res.status(400).json({ ok: false, message: 'Missing sender or target identifier.' });
      return;
    }
    if (matchesParty(rawTargetEmail, rawTargetUid, senderEmail, senderUid)) {
      res.json({ ok: false, message: 'Cannot add yourself as a friend.' });
      return;
    }

    const knownTarget =
      (rawTargetEmail ? socialStore.identityMap[rawTargetEmail] : undefined) ||
      (rawTargetUid ? socialStore.identityMap[rawTargetUid] : undefined);

    const receiverEmail = normLower(rawTargetEmail || knownTarget?.email || rawTargetUid);
    const receiverUid = normLower(rawTargetUid || knownTarget?.uid);
    const receiverNickname =
      normStr(req.body?.receiverNickname) ||
      knownTarget?.nickname ||
      (receiverEmail.includes('@') ? receiverEmail.split('@')[0] : 'Player');
    const receiverAvatarId = normStr(req.body?.receiverAvatarId) || knownTarget?.avatarId || '';

    recordIdentity(socialStore, senderEmail, senderUid, senderNickname, senderAvatarId);

    const betweenPair = (r: ServerFriendRequest) => {
      const aToB =
        matchesParty(r.senderEmail, r.senderUid, senderEmail, senderUid) &&
        matchesParty(r.receiverEmail, r.receiverUid, receiverEmail, receiverUid);
      const bToA =
        matchesParty(r.senderEmail, r.senderUid, receiverEmail, receiverUid) &&
        matchesParty(r.receiverEmail, r.receiverUid, senderEmail, senderUid);
      return aToB || bToA;
    };

    const alreadyFriends = socialStore.friendRequests.some((r) => r.status === 'accepted' && betweenPair(r));
    if (alreadyFriends) {
      res.json({ ok: false, message: 'You are already friends!' });
      return;
    }

    const existingPending = socialStore.friendRequests.find((r) => r.status === 'pending' && betweenPair(r));
    if (existingPending) {
      if (matchesParty(existingPending.receiverEmail, existingPending.receiverUid, senderEmail, senderUid)) {
        res.json({ ok: false, message: 'This player already sent you a friend request! Check your Inbox.' });
      } else {
        res.json({ ok: false, message: 'Friend request already sent.' });
      }
      return;
    }

    const newReq: ServerFriendRequest = {
      id: `fr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      senderUid: senderUid || undefined,
      senderEmail: senderEmail || senderUid,
      senderNickname,
      senderAvatarId,
      receiverUid: receiverUid || undefined,
      receiverEmail: receiverEmail || receiverUid,
      receiverNickname,
      receiverAvatarId,
      status: 'pending',
      createdAt: new Date().toISOString()
    };

    socialStore.friendRequests.unshift(newReq);
    saveSocialStore(socialStore);
    res.json({ ok: true, message: 'Friend request sent!', request: newReq });
  });

  app.post('/api/social/friend-respond', (req, res) => {
    const requestId = normStr(req.body?.requestId);
    const accept = Boolean(req.body?.accept);
    const callerEmail = normLower(req.body?.email);
    const callerUid = normLower(req.body?.uid);
    const callerNickname = normStr(req.body?.nickname);
    const callerAvatarId = normStr(req.body?.avatarId);

    const found = socialStore.friendRequests.find((r) => r.id === requestId);
    if (!found) {
      res.json({ ok: false, message: 'Friend request not found.' });
      return;
    }
    if (!matchesParty(found.receiverEmail, found.receiverUid, callerEmail, callerUid)) {
      res.json({ ok: false, message: 'Not authorized to respond to this request.' });
      return;
    }
    if (found.status !== 'pending') {
      res.json({ ok: false, message: 'Friend request already handled.' });
      return;
    }

    found.status = accept ? 'accepted' : 'declined';
    found.updatedAt = new Date().toISOString();
    if (callerEmail) found.receiverEmail = callerEmail;
    if (callerUid) found.receiverUid = callerUid;
    if (callerNickname) found.receiverNickname = callerNickname;
    if (callerAvatarId) found.receiverAvatarId = callerAvatarId;

    recordIdentity(socialStore, callerEmail, callerUid, callerNickname, callerAvatarId);
    saveSocialStore(socialStore);
    res.json({
      ok: true,
      message: accept ? 'Friend request accepted!' : 'Friend request declined.',
      request: found
    });
  });

  app.post('/api/social/trade-propose', (req, res) => {
    const senderEmail = normLower(req.body?.senderEmail);
    const senderUid = normLower(req.body?.senderUid);
    const senderNickname = normStr(req.body?.senderNickname) || senderEmail.split('@')[0] || 'Player';
    const senderAvatarId = normStr(req.body?.senderAvatarId);

    const rawRecEmail = normLower(req.body?.receiverEmail);
    const rawRecUid = normLower(req.body?.receiverUid);
    const offeredCardId = normStr(req.body?.offeredCardId);
    const requestedCardId = normStr(req.body?.requestedCardId);

    if ((!senderEmail && !senderUid) || (!rawRecEmail && !rawRecUid) || !offeredCardId || !requestedCardId) {
      res.status(400).json({ ok: false, message: 'Missing trade parameters.' });
      return;
    }
    if (offeredCardId === requestedCardId) {
      res.json({ ok: false, message: 'Choose two different cards to trade.' });
      return;
    }

    const knownRec =
      (rawRecEmail ? socialStore.identityMap[rawRecEmail] : undefined) ||
      (rawRecUid ? socialStore.identityMap[rawRecUid] : undefined);
    const receiverEmail = normLower(rawRecEmail || knownRec?.email || rawRecUid);
    const receiverUid = normLower(rawRecUid || knownRec?.uid);
    const receiverNickname =
      normStr(req.body?.receiverNickname) ||
      knownRec?.nickname ||
      (receiverEmail.includes('@') ? receiverEmail.split('@')[0] : 'Player');
    const receiverAvatarId = normStr(req.body?.receiverAvatarId) || knownRec?.avatarId || '';

    const areFriends = socialStore.friendRequests.some(
      (r) =>
        r.status === 'accepted' &&
        ((matchesParty(r.senderEmail, r.senderUid, senderEmail, senderUid) &&
          matchesParty(r.receiverEmail, r.receiverUid, receiverEmail, receiverUid)) ||
          (matchesParty(r.senderEmail, r.senderUid, receiverEmail, receiverUid) &&
            matchesParty(r.receiverEmail, r.receiverUid, senderEmail, senderUid)))
    );
    if (!areFriends) {
      res.json({ ok: false, message: 'You must be friends before proposing a player trade.' });
      return;
    }

    const dup = socialStore.cardTrades.some(
      (tr) =>
        tr.status === 'pending' &&
        matchesParty(tr.senderEmail, tr.senderUid, senderEmail, senderUid) &&
        matchesParty(tr.receiverEmail, tr.receiverUid, receiverEmail, receiverUid) &&
        tr.offeredCardId === offeredCardId &&
        tr.requestedCardId === requestedCardId
    );
    if (dup) {
      res.json({ ok: false, message: 'This exact trade offer is already pending.' });
      return;
    }

    const trade: ServerCardTrade = {
      id: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      senderUid: senderUid || undefined,
      senderEmail: senderEmail || senderUid,
      senderNickname,
      senderAvatarId,
      receiverUid: receiverUid || undefined,
      receiverEmail: receiverEmail || receiverUid,
      receiverNickname,
      receiverAvatarId,
      offeredCardId,
      requestedCardId,
      status: 'pending',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    socialStore.cardTrades.unshift(trade);
    saveSocialStore(socialStore);
    res.json({ ok: true, message: 'Trade offer sent! Waiting for your friend to accept.', trade });
  });

  app.post('/api/social/trade-respond', (req, res) => {
    const tradeId = normStr(req.body?.tradeId);
    const accept = Boolean(req.body?.accept);
    const callerEmail = normLower(req.body?.email);
    const callerUid = normLower(req.body?.uid);
    const callerNickname = normStr(req.body?.nickname);
    const callerAvatarId = normStr(req.body?.avatarId);

    const trade = socialStore.cardTrades.find((tr) => tr.id === tradeId);
    if (!trade || trade.status !== 'pending') {
      res.json({ ok: false, message: 'Trade offer not found or already closed.' });
      return;
    }
    if (!matchesParty(trade.receiverEmail, trade.receiverUid, callerEmail, callerUid)) {
      res.json({ ok: false, message: 'Not authorized to respond to this trade.' });
      return;
    }

    trade.status = accept ? 'accepted' : 'declined';
    trade.updatedAt = new Date().toISOString();
    if (callerEmail) trade.receiverEmail = callerEmail;
    if (callerUid) trade.receiverUid = callerUid;
    if (callerNickname) trade.receiverNickname = callerNickname;
    if (callerAvatarId) trade.receiverAvatarId = callerAvatarId;

    if (accept) {
      socialStore.pendingSettlements.push({
        tradeId: trade.id,
        targetUid: trade.senderUid,
        targetEmail: trade.senderEmail,
        removeCardId: trade.offeredCardId,
        addCardId: trade.requestedCardId,
        createdAt: new Date().toISOString()
      });
    }

    saveSocialStore(socialStore);
    res.json({
      ok: true,
      message: accept ? 'Trade completed! Players swapped between both accounts.' : 'Trade offer declined.',
      trade
    });
  });

  app.post('/api/social/trade-cancel', (req, res) => {
    const tradeId = normStr(req.body?.tradeId);
    const callerEmail = normLower(req.body?.email);
    const callerUid = normLower(req.body?.uid);

    const trade = socialStore.cardTrades.find((tr) => tr.id === tradeId);
    if (!trade || trade.status !== 'pending') {
      res.json({ ok: false, message: 'Trade offer not found or already closed.' });
      return;
    }
    if (!matchesParty(trade.senderEmail, trade.senderUid, callerEmail, callerUid)) {
      res.json({ ok: false, message: 'Not authorized to cancel this trade.' });
      return;
    }

    trade.status = 'cancelled';
    trade.updatedAt = new Date().toISOString();
    saveSocialStore(socialStore);
    res.json({ ok: true, message: 'Trade offer cancelled.' });
  });

  app.post('/api/social/settlement-ack', (req, res) => {
    const tradeId = normStr(req.body?.tradeId);
    const callerEmail = normLower(req.body?.email);
    const callerUid = normLower(req.body?.uid);
    if (!tradeId) {
      res.json({ ok: true });
      return;
    }
    const prevLen = socialStore.pendingSettlements.length;
    socialStore.pendingSettlements = socialStore.pendingSettlements.filter(
      (s) => !(s.tradeId === tradeId && matchesParty(s.targetEmail, s.targetUid, callerEmail, callerUid))
    );
    if (socialStore.pendingSettlements.length !== prevLen) {
      saveSocialStore(socialStore);
    }
    res.json({ ok: true });
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: process.env.DISABLE_HMR !== 'true' },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(import.meta.dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Kids Center Pro server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
