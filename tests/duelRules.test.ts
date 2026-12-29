import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MIN_DUEL_QUESTIONS,
  buildDuelMatchRecord,
  resolveFinalDuelExamConfig,
  validateDuelSubmission
} from '../src/utils/duelHelpers.ts';
import type { DuelExamConfig, OnlinePlayerPresence } from '../src/types.ts';

const playerA: OnlinePlayerPresence = {
  clientId: 'cli-a',
  email: 'player.a@example.com',
  nickname: 'Alpha',
  coins: 1000,
  equippedCharacterId: 'messi',
  unlockedCharacters: ['messi'],
  characterCounts: { messi: 1 },
  accuracy: 92,
  status: 'in-duel'
};

const playerB: OnlinePlayerPresence = {
  clientId: 'cli-b',
  email: 'player.b@example.com',
  nickname: 'Bravo',
  coins: 1000,
  equippedCharacterId: 'ronaldo',
  unlockedCharacters: ['ronaldo'],
  characterCounts: { ronaldo: 1 },
  accuracy: 90,
  status: 'in-duel'
};

const examConfig: DuelExamConfig = {
  type: 'add-sub',
  questionCount: 10,
  timeLimitSeconds: 60,
  settings: { numbersCount: 3, digitsCount: 2, questionCount: 10, timeLimitSeconds: 60, formulaMode: 'simple' },
  labelEn: 'Add/Sub Duel',
  labelAr: 'تحدي جمع وطرح',
  selectionMode: 'challenger-pick'
};

describe('Duel Competition Rules (A–E)', () => {
  it('Rule A: cancels match as void with both-zero reason when both players score 0', () => {
    const rec = buildDuelMatchRecord({
      matchId: 'm-rule-a',
      playerA,
      playerB,
      wagerType: 'coins',
      wagerCoins: 500,
      examConfig,
      problemsLength: 10,
      resA: { score: 0, totalQuestions: 10, timeSeconds: 20, timeMs: 20000 },
      resB: { score: 0, totalQuestions: 10, timeSeconds: 18, timeMs: 18000 }
    });
    assert.equal(rec.winnerEmail, 'void');
    assert.equal(rec.voidReason, 'both-zero');
    assert.equal(rec.wonBySpeed, undefined);
  });

  it('Rule B: cancels match as void with player-left reason when a competitor exits mid-match', () => {
    const rec = buildDuelMatchRecord({
      matchId: 'm-rule-b',
      playerA,
      playerB,
      wagerType: 'coins',
      wagerCoins: 600,
      examConfig,
      problemsLength: 10,
      resA: { score: 7, totalQuestions: 10, timeSeconds: 30, timeMs: 30000 },
      resB: { score: 0, totalQuestions: 10, timeSeconds: 60, timeMs: 60000 },
      voidReason: 'player-left'
    });
    assert.equal(rec.winnerEmail, 'void');
    assert.equal(rec.voidReason, 'player-left');
    assert.equal(rec.wonBySpeed, undefined);
  });

  it('Rule C: awards win to faster finisher when equal positive scores (ms precision)', () => {
    const rec = buildDuelMatchRecord({
      matchId: 'm-rule-c-ms',
      playerA,
      playerB,
      wagerType: 'coins',
      wagerCoins: 400,
      examConfig,
      problemsLength: 10,
      resA: { score: 9, totalQuestions: 10, timeSeconds: 45, timeMs: 45000 },
      resB: { score: 9, totalQuestions: 10, timeSeconds: 38, timeMs: 38000 }
    });
    assert.equal(rec.winnerEmail, playerB.email);
    assert.equal(rec.wonBySpeed, true);
    assert.equal(rec.voidReason, undefined);
  });

  it('Rule C: breaks same-second ties using timeMs precision', () => {
    const rec = buildDuelMatchRecord({
      matchId: 'm-rule-c-subsec',
      playerA,
      playerB,
      wagerType: 'coins',
      wagerCoins: 300,
      examConfig,
      problemsLength: 10,
      resA: { score: 8, totalQuestions: 10, timeSeconds: 30, timeMs: 29600 },
      resB: { score: 8, totalQuestions: 10, timeSeconds: 30, timeMs: 30100 }
    });
    assert.equal(rec.winnerEmail, playerA.email);
    assert.equal(rec.wonBySpeed, true);
  });

  it('Rule D: declares exact draw when both positive score and completion time are identical', () => {
    const rec = buildDuelMatchRecord({
      matchId: 'm-rule-d',
      playerA,
      playerB,
      wagerType: 'coins',
      wagerCoins: 500,
      examConfig,
      problemsLength: 10,
      resA: { score: 9, totalQuestions: 10, timeSeconds: 40, timeMs: 40000 },
      resB: { score: 9, totalQuestions: 10, timeSeconds: 40, timeMs: 40000 }
    });
    assert.equal(rec.winnerEmail, 'draw');
    assert.equal(rec.voidReason, undefined);
    assert.equal(rec.wonBySpeed, undefined);
  });

  it('Rule E: awards normal win to higher score regardless of slower completion time', () => {
    const rec = buildDuelMatchRecord({
      matchId: 'm-rule-e',
      playerA,
      playerB,
      wagerType: 'coins',
      wagerCoins: 750,
      examConfig,
      problemsLength: 10,
      resA: { score: 8, totalQuestions: 10, timeSeconds: 55, timeMs: 55000 },
      resB: { score: 6, totalQuestions: 10, timeSeconds: 20, timeMs: 20000 }
    });
    assert.equal(rec.winnerEmail, playerA.email);
    assert.equal(rec.wonBySpeed, undefined);
    assert.equal(rec.voidReason, undefined);
  });
});

describe('Server-Authoritative Submission Validation', () => {
  it('rejects duplicate submissions for the same participant', () => {
    const res = validateDuelSubmission({
      senderId: 'cli-a',
      playerAId: 'cli-a',
      playerBId: 'cli-b',
      alreadySubmitted: true,
      maxQuestions: 10,
      rawScore: 10,
      rawTimeMs: 25000,
      startedAtMs: 0,
      nowMs: 25000
    });
    assert.equal(res.accepted, false);
    assert.equal(res.reason, 'duplicate');
  });

  it('rejects submissions from non-participants', () => {
    const res = validateDuelSubmission({
      senderId: 'cli-intruder',
      playerAId: 'cli-a',
      playerBId: 'cli-b',
      alreadySubmitted: false,
      maxQuestions: 10,
      rawScore: 10,
      rawTimeMs: 25000,
      startedAtMs: 0,
      nowMs: 25000
    });
    assert.equal(res.accepted, false);
    assert.equal(res.reason, 'invalid-participant');
  });

  it('clamps forged scores above maxQuestions or below 0', () => {
    const high = validateDuelSubmission({
      senderId: 'cli-a',
      playerAId: 'cli-a',
      playerBId: 'cli-b',
      alreadySubmitted: false,
      maxQuestions: 10,
      rawScore: 999,
      rawTimeMs: 30000,
      startedAtMs: 0,
      nowMs: 30000
    });
    assert.equal(high.accepted, true);
    assert.equal(high.score, 10);

    const low = validateDuelSubmission({
      senderId: 'cli-b',
      playerAId: 'cli-a',
      playerBId: 'cli-b',
      alreadySubmitted: false,
      maxQuestions: 10,
      rawScore: -5,
      rawTimeMs: 30000,
      startedAtMs: 0,
      nowMs: 30000
    });
    assert.equal(low.accepted, true);
    assert.equal(low.score, 0);
  });

  it('replaces artificially lowered client timeMs with server elapsed time', () => {
    const res = validateDuelSubmission({
      senderId: 'cli-a',
      playerAId: 'cli-a',
      playerBId: 'cli-b',
      alreadySubmitted: false,
      maxQuestions: 10,
      rawScore: 9,
      rawTimeMs: 1000, // forged 1s when server elapsed is 40s
      startedAtMs: 10000,
      nowMs: 50000
    });
    assert.equal(res.accepted, true);
    assert.equal(res.timeMs, 40000);
    assert.equal(res.timeSeconds, 40);
  });

  it('accepts realistic client timeMs within server elapsed bounds', () => {
    const res = validateDuelSubmission({
      senderId: 'cli-a',
      playerAId: 'cli-a',
      playerBId: 'cli-b',
      alreadySubmitted: false,
      maxQuestions: 10,
      rawScore: 9,
      rawTimeMs: 38450,
      startedAtMs: 10000,
      nowMs: 49200
    });
    assert.equal(res.accepted, true);
    assert.equal(res.timeMs, 38450);
    assert.equal(res.timeSeconds, 38);
  });
});

describe('Minimum 20 Questions Enforcement', () => {
  it('clamps dual-pick opponent drafts below 20 up to 20 questions', () => {
    const dualConfig: DuelExamConfig = {
      ...examConfig,
      questionCount: 5,
      selectionMode: 'dual-pick'
    };
    const { finalExam, problems } = resolveFinalDuelExamConfig(dualConfig, {
      questionCount: 7,
      timeLimitSeconds: 120
    });
    assert.equal(finalExam.questionCount, MIN_DUEL_QUESTIONS);
    assert.equal(problems.length, MIN_DUEL_QUESTIONS);
  });

  it('clamps challenger-pick configs below 20 up to 20 questions', () => {
    const { finalExam, problems } = resolveFinalDuelExamConfig(examConfig);
    assert.equal(finalExam.questionCount, MIN_DUEL_QUESTIONS);
    assert.equal(problems.length, MIN_DUEL_QUESTIONS);
  });
});
