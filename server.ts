import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { generateQuizProblems } from './src/utils/mathGenerator.ts';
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
  results: {
    [clientId: string]: {
      score: number;
      totalQuestions: number;
      timeSeconds: number;
    };
  };
}

const HISTORY_FILE = '/tmp/kids_center_duel_history.json';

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

const MYSTERY_WHEEL_PRESETS: DuelExamConfig[] = [
  {
    type: 'add-sub',
    questionCount: 10,
    timeLimitSeconds: 60,
    settings: {
      numbersCount: 3,
      digitsCount: 2,
      questionCount: 10,
      timeLimitSeconds: 60,
      formulaMode: 'simple',
      hasDecimals: false
    },
    labelEn: 'Soroban Blitz (2-Digit Add/Sub • 10 Qs)',
    labelAr: 'سباق السوروبان (جمع وطرح رقمين • 10 أسئلة)',
    selectionMode: 'mystery-wheel'
  },
  {
    type: 'multiplication',
    questionCount: 10,
    timeLimitSeconds: 60,
    settings: {
      digits1: 2,
      digits2: 1,
      questionCount: 10,
      timeLimitSeconds: 60,
      hasDecimals: false
    },
    labelEn: 'Turbo Multiplication (2×1 Digits • 10 Qs)',
    labelAr: 'ضرب التيربو (رقمين × رقم • 10 أسئلة)',
    selectionMode: 'mystery-wheel'
  },
  {
    type: 'division',
    questionCount: 8,
    timeLimitSeconds: 75,
    settings: {
      dividendDigits: 3,
      divisorDigits: 1,
      questionCount: 8,
      timeLimitSeconds: 75,
      hasDecimals: false
    },
    labelEn: 'Precision Division (3÷1 Digits • 8 Qs)',
    labelAr: 'تحدي القسمة الدقيقة (3÷1 أرقام • 8 أسئلة)',
    selectionMode: 'mystery-wheel'
  },
  {
    type: 'mixed',
    questionCount: 10,
    timeLimitSeconds: 90,
    settings: {
      includeAddSub: true,
      addSubCount: 4,
      addSubNumbers: 3,
      addSubDigits: 2,
      addSubFormulaMode: 'friends-10',
      includeMultiplication: true,
      multCount: 4,
      multDigits1: 2,
      multDigits2: 1,
      includeDivision: true,
      divCount: 2,
      divDividendDigits: 3,
      divDivisorDigits: 1,
      timeLimitSeconds: 90
    },
    labelEn: 'All-Rounder Mixed Cup (Add/Sub + Mult + Div • 10 Qs)',
    labelAr: 'كأس التحدي الشامل (جمع وطرح + ضرب + قسمة • 10 أسئلة)',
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
  const matchHistory: DuelMatchRecord[] = loadInitialHistory();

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

  const finalizeMatch = (match: ActiveMatch, forfeitWinnerId?: string) => {
    if (!activeMatches.has(match.matchId)) return;
    activeMatches.delete(match.matchId);

    const resA = match.results[match.playerA.clientId] || {
      score: 0,
      totalQuestions: match.problems.length,
      timeSeconds: match.examConfig.timeLimitSeconds || 999
    };
    const resB = match.results[match.playerB.clientId] || {
      score: 0,
      totalQuestions: match.problems.length,
      timeSeconds: match.examConfig.timeLimitSeconds || 999
    };

    let winnerEmail: string | 'draw' = 'draw';
    if (forfeitWinnerId) {
      winnerEmail =
        forfeitWinnerId === match.playerA.clientId
          ? match.playerA.email
          : match.playerB.email;
    } else if (resA.score > resB.score) {
      winnerEmail = match.playerA.email;
    } else if (resB.score > resA.score) {
      winnerEmail = match.playerB.email;
    } else if (resA.timeSeconds < resB.timeSeconds) {
      winnerEmail = match.playerA.email;
    } else if (resB.timeSeconds < resA.timeSeconds) {
      winnerEmail = match.playerB.email;
    }

    const record: DuelMatchRecord = {
      id: match.matchId,
      createdAt: new Date().toISOString(),
      playerA: {
        email: match.playerA.email,
        nickname: match.playerA.nickname,
        equippedCharacterId: match.playerA.equippedCharacterId,
        score: resA.score,
        totalQuestions: resA.totalQuestions,
        timeSeconds: resA.timeSeconds
      },
      playerB: {
        email: match.playerB.email,
        nickname: match.playerB.nickname,
        equippedCharacterId: match.playerB.equippedCharacterId,
        score: resB.score,
        totalQuestions: resB.totalQuestions,
        timeSeconds: resB.timeSeconds
      },
      winnerEmail,
      wagerType: match.wagerType,
      wagerCoins: match.wagerType === 'coins' ? match.wagerCoins : undefined,
      playerACardId: match.wagerType === 'character' ? match.playerACardId : undefined,
      playerBCardId: match.wagerType === 'character' ? match.playerBCardId : undefined,
      questionTypeLabelEn: match.examConfig.labelEn,
      questionTypeLabelAr: match.examConfig.labelAr,
      questionCount: match.problems.length
    };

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

          const wagerType: DuelWagerType = msg.wagerType === 'character' ? 'character' : 'coins';
          const wagerCoins = Math.max(1000, Math.floor(Number(msg.wagerCoins) || 1000));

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
          } else if (finalExam.selectionMode === 'dual-pick' && msg.opponentDraft) {
            const qCount = Math.max(5, Math.min(20, Number(msg.opponentDraft.questionCount) || finalExam.questionCount));
            const tSec = Math.max(30, Math.min(240, Number(msg.opponentDraft.timeLimitSeconds) || finalExam.timeLimitSeconds));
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
            finalExam.labelEn = `${finalExam.labelEn.split('•')[0].trim()} • ${qCount} Qs / ${tSec}s`;
            finalExam.labelAr = `${finalExam.labelAr.split('•')[0].trim()} • ${qCount} سؤال / ${tSec}ث`;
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
          const match = activeMatches.get(msg.matchId);
          if (!match) return;
          const otherId =
            senderId === match.playerA.clientId ? match.playerB.clientId : match.playerA.clientId;
          sendToClient(otherId, {
            type: 'duel:opponent-progress',
            matchId: match.matchId,
            answeredCount: Number(msg.answeredCount || 0),
            correctCount: Number(msg.correctCount || 0)
          });
          return;
        }

        if (msg.type === 'duel:finish') {
          const match = activeMatches.get(msg.matchId);
          if (!match) return;
          match.results[senderId] = {
            score: Number(msg.score || 0),
            totalQuestions: Number(msg.totalQuestions || match.problems.length),
            timeSeconds: Math.max(1, Number(msg.timeSeconds || 1))
          };
          const otherId =
            senderId === match.playerA.clientId ? match.playerB.clientId : match.playerA.clientId;
          sendToClient(otherId, {
            type: 'duel:opponent-finished',
            matchId: match.matchId,
            score: match.results[senderId].score,
            timeSeconds: match.results[senderId].timeSeconds
          });

          if (match.results[match.playerA.clientId] && match.results[match.playerB.clientId]) {
            finalizeMatch(match);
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

      for (const match of activeMatches.values()) {
        if (match.playerA.clientId === clientId || match.playerB.clientId === clientId) {
          const otherId = match.playerA.clientId === clientId ? match.playerB.clientId : match.playerA.clientId;
          finalizeMatch(match, otherId);
        }
      }

      broadcastPresence();
    });
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, onlineCount: onlinePlayers.size });
  });

  app.get('/api/duels/history', (_req, res) => {
    res.json({ matches: matchHistory });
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
