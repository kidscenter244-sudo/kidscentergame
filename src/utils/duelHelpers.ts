import { generateQuizProblems } from './mathGenerator';
import type {
  DuelExamConfig,
  DuelMatchRecord,
  DuelWagerType,
  MathProblem,
  OnlinePlayerPresence
} from '../types';

export const MIN_DUEL_QUESTIONS = 20;

export const MYSTERY_WHEEL_PRESETS: DuelExamConfig[] = [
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

const formatDurationEn = (sec: number): string => {
  if (!sec || sec <= 0) return 'Open Time';
  if (sec % 60 === 0) return `${sec / 60}m`;
  if (sec > 60) return `${Math.floor(sec / 60)}m ${sec % 60}s`;
  return `${sec}s`;
};

const formatDurationAr = (sec: number): string => {
  if (!sec || sec <= 0) return 'وقت مفتوح';
  if (sec % 60 === 0) return `${sec / 60} د`;
  if (sec > 60) return `${Math.floor(sec / 60)}د ${sec % 60}ث`;
  return `${sec}ث`;
};

export function resolveFinalDuelExamConfig(
  examConfig: DuelExamConfig,
  opponentDraft?: { questionCount: number; timeLimitSeconds: number }
): { finalExam: DuelExamConfig; problems: MathProblem[] } {
  let finalExam: DuelExamConfig = { ...examConfig };

  if (finalExam.selectionMode === 'mystery-wheel') {
    const chosen = MYSTERY_WHEEL_PRESETS[Math.floor(Math.random() * MYSTERY_WHEEL_PRESETS.length)];
    finalExam = { ...chosen };
  } else {
    const isDualOverride = finalExam.selectionMode === 'dual-pick' && Boolean(opponentDraft);
    const requestedQ = isDualOverride ? opponentDraft?.questionCount : finalExam.questionCount;
    const qCount = Math.max(
      MIN_DUEL_QUESTIONS,
      Math.min(500, Math.floor(Number(requestedQ) || finalExam.questionCount || MIN_DUEL_QUESTIONS))
    );
    const rawSec = isDualOverride ? Number(opponentDraft?.timeLimitSeconds) : Number(finalExam.timeLimitSeconds);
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
    if (isDualOverride || qCount !== examConfig.questionCount) {
      finalExam.labelEn = `${finalExam.labelEn.split('•')[0].trim()} • ${qCount} Qs / ${formatDurationEn(tSec)}`;
      finalExam.labelAr = `${finalExam.labelAr.split('•')[0].trim()} • ${qCount} سؤال / ${formatDurationAr(tSec)}`;
    }
  }

  const problems = generateQuizProblems(finalExam.type, finalExam.settings as any);
  return { finalExam, problems };
}

export function buildDuelMatchRecord(params: {
  matchId: string;
  playerA: OnlinePlayerPresence;
  playerB: OnlinePlayerPresence;
  wagerType: DuelWagerType;
  wagerCoins: number;
  playerACardId?: string;
  playerBCardId?: string;
  examConfig: DuelExamConfig;
  problemsLength: number;
  resA: { score: number; totalQuestions: number; timeSeconds: number; timeMs?: number };
  resB: { score: number; totalQuestions: number; timeSeconds: number; timeMs?: number };
  voidReason?: 'both-zero' | 'player-left';
}): DuelMatchRecord {
  const {
    matchId,
    playerA,
    playerB,
    wagerType,
    wagerCoins,
    playerACardId,
    playerBCardId,
    examConfig,
    problemsLength,
    resA,
    resB,
    voidReason
  } = params;

  let winnerEmail: string | 'draw' | 'void' = 'draw';
  let resolvedVoidReason: 'both-zero' | 'player-left' | undefined = undefined;
  let wonBySpeed = false;

  if (voidReason) {
    winnerEmail = 'void';
    resolvedVoidReason = voidReason;
  } else if (resA.score === 0 && resB.score === 0) {
    winnerEmail = 'void';
    resolvedVoidReason = 'both-zero';
  } else if (resA.score > resB.score) {
    winnerEmail = playerA.email;
  } else if (resB.score > resA.score) {
    winnerEmail = playerB.email;
  } else {
    // Same positive score: fastest finisher wins!
    const metricA = typeof resA.timeMs === 'number' && typeof resB.timeMs === 'number' ? resA.timeMs : resA.timeSeconds;
    const metricB = typeof resA.timeMs === 'number' && typeof resB.timeMs === 'number' ? resB.timeMs : resB.timeSeconds;
    if (metricA < metricB) {
      winnerEmail = playerA.email;
      wonBySpeed = true;
    } else if (metricB < metricA) {
      winnerEmail = playerB.email;
      wonBySpeed = true;
    } else {
      winnerEmail = 'draw';
    }
  }

  return {
    id: matchId,
    createdAt: new Date().toISOString(),
    playerA: {
      email: playerA.email,
      nickname: playerA.nickname,
      equippedCharacterId: playerA.equippedCharacterId,
      score: resA.score,
      totalQuestions: resA.totalQuestions,
      timeSeconds: resA.timeSeconds,
      timeMs: resA.timeMs
    },
    playerB: {
      email: playerB.email,
      nickname: playerB.nickname,
      equippedCharacterId: playerB.equippedCharacterId,
      score: resB.score,
      totalQuestions: resB.totalQuestions,
      timeSeconds: resB.timeSeconds,
      timeMs: resB.timeMs
    },
    winnerEmail,
    voidReason: resolvedVoidReason,
    wonBySpeed: wonBySpeed || undefined,
    wagerType,
    wagerCoins: wagerType === 'coins' ? wagerCoins : undefined,
    playerACardId: wagerType === 'character' ? playerACardId : undefined,
    playerBCardId: wagerType === 'character' ? playerBCardId : undefined,
    questionTypeLabelEn: examConfig.labelEn,
    questionTypeLabelAr: examConfig.labelAr,
    questionCount: problemsLength
  };
}

export interface ValidatedDuelSubmission {
  score: number;
  totalQuestions: number;
  timeSeconds: number;
  timeMs: number;
  accepted: boolean;
  reason?: 'duplicate' | 'invalid-participant';
}

export function validateDuelSubmission(params: {
  senderId: string;
  playerAId: string;
  playerBId: string;
  alreadySubmitted: boolean;
  maxQuestions: number;
  rawScore: unknown;
  rawTimeMs?: unknown;
  startedAtMs: number;
  nowMs: number;
}): ValidatedDuelSubmission {
  const { senderId, playerAId, playerBId, alreadySubmitted, maxQuestions, rawScore, rawTimeMs, startedAtMs, nowMs } = params;
  const totalQuestions = Math.max(0, Math.floor(Number(maxQuestions) || 0));

  if (senderId !== playerAId && senderId !== playerBId) {
    return { score: 0, totalQuestions, timeSeconds: 1, timeMs: 100, accepted: false, reason: 'invalid-participant' };
  }
  if (alreadySubmitted) {
    return { score: 0, totalQuestions, timeSeconds: 1, timeMs: 100, accepted: false, reason: 'duplicate' };
  }

  const numericScore = Number(rawScore);
  const clampedScore = Number.isFinite(numericScore)
    ? Math.max(0, Math.min(totalQuestions, Math.floor(numericScore)))
    : 0;

  const serverElapsedMs = Math.max(100, Math.round(nowMs - startedAtMs));
  const candidateMs = Number(rawTimeMs);
  // Accept client precision only when it stays within realistic server elapsed bounds
  const timeMs =
    Number.isFinite(candidateMs) && candidateMs >= serverElapsedMs * 0.5 && candidateMs <= serverElapsedMs + 5000
      ? Math.round(candidateMs)
      : serverElapsedMs;
  const timeSeconds = Math.max(1, Math.round(timeMs / 1000));

  return {
    score: clampedScore,
    totalQuestions,
    timeSeconds,
    timeMs,
    accepted: true
  };
}

