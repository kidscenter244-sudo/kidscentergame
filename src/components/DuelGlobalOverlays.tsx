import React, { useEffect, useRef, useState } from 'react';
import { useDuel, ActiveDuelMatch } from '../context/DuelContext';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { CHARACTERS, getPlayerPhotoUrl } from '../data/characters';
import { sounds } from '../utils/audio';
import { Swords, Clock, Check, X, CornerDownLeft, Trophy, Coins, Loader2, ShieldAlert, Ban, Zap, LogOut } from 'lucide-react';
import confetti from 'canvas-confetti';

const normalizeNumericInput = (raw: string): string => {
  const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
  let normalized = '';
  for (const ch of raw) {
    const idx = arabicDigits.indexOf(ch);
    if (idx !== -1) {
      normalized += String(idx);
    } else if (ch === ',' || ch === '،' || ch === '٫') {
      normalized += '.';
    } else {
      normalized += ch;
    }
  }
  return normalized.replace(/[^0-9.-]/g, '');
};

const ActiveDuelRunner: React.FC<{ match: ActiveDuelMatch }> = ({ match }) => {
  const { myClientId, opponentProgress, opponentReconnecting, reconnectGraceSec, sendProgress, submitMatchResult, abortMatch } = useDuel();
  const { t } = useLanguage();

  const meIsA = match.playerA.clientId === myClientId;
  const me = meIsA ? match.playerA : match.playerB;
  const opponent = meIsA ? match.playerB : match.playerA;
  const myCard = CHARACTERS.find((c) => c.id === (meIsA ? match.playerACardId : match.playerBCardId));
  const oppCard = CHARACTERS.find((c) => c.id === (meIsA ? match.playerBCardId : match.playerACardId));
  const myAvatar = CHARACTERS.find((c) => c.id === me.equippedCharacterId);
  const oppAvatar = CHARACTERS.find((c) => c.id === opponent.equippedCharacterId);

  const hasTimer = (match.examConfig.timeLimitSeconds || 0) > 0;
  const [currentIndex, setCurrentIndex] = useState(0);
  const [inputVal, setInputVal] = useState('');
  const [correctCount, setCorrectCount] = useState(0);
  const [feedback, setFeedback] = useState<{ isCorrect: boolean } | null>(null);
  const [timeLeft, setTimeLeft] = useState(hasTimer ? match.examConfig.timeLimitSeconds : 0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [waitingForOpponent, setWaitingForOpponent] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);

  const startTimeRef = useRef(Date.now());
  const submittedRef = useRef(false);
  const correctRef = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const isSubmittingRef = useRef(false);
  const inputValRef = useRef('');
  inputValRef.current = inputVal;

  const currentProblem = match.problems[currentIndex];

  const finishMyRun = (finalCorrect: number) => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    const elapsedMs = Math.max(1, Date.now() - startTimeRef.current);
    const elapsed = Math.max(1, Math.round(elapsedMs / 1000));
    setWaitingForOpponent(true);
    submitMatchResult(match.matchId, finalCorrect, match.problems.length, elapsed, elapsedMs);
  };

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!hasTimer) {
        setElapsedSec((prev) => prev + 1);
        return;
      }
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          finishMyRun(correctRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [match.matchId, hasTimer]);

  useEffect(() => {
    setInputVal('');
    inputValRef.current = '';
    setFeedback(null);
    isSubmittingRef.current = false;
    const tmr = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(tmr);
  }, [currentIndex]);

  const handleSubmit = () => {
    const raw = inputValRef.current.trim();
    if (!raw || feedback !== null || isSubmittingRef.current || waitingForOpponent || !currentProblem) return;
    isSubmittingRef.current = true;

    const parsed = parseFloat(raw);
    const isCorrect = !isNaN(parsed) && Math.abs(parsed - currentProblem.correctAnswer) < 1e-6;
    const nextCorrect = isCorrect ? correctRef.current + 1 : correctRef.current;
    correctRef.current = nextCorrect;
    setCorrectCount(nextCorrect);

    if (isCorrect) {
      sounds.playCorrect();
    } else {
      sounds.playWrong();
    }

    setFeedback({ isCorrect });
    sendProgress(match.matchId, currentIndex + 1, nextCorrect);

    window.setTimeout(() => {
      isSubmittingRef.current = false;
      if (currentIndex + 1 < match.problems.length) {
        setCurrentIndex((prev) => prev + 1);
      } else {
        finishMyRun(nextCorrect);
      }
    }, 500);
  };

  return (
    <div className="fixed inset-0 z-50 bg-neutral-950/90 overflow-y-auto p-3 sm:p-6 flex items-center justify-center">
      <div className="w-full max-w-2xl space-y-4 my-auto">
        {/* Live VS Banner */}
        <div className="bg-neutral-900 border-3 border-amber-400 rounded-3xl p-4 text-white shadow-[0_10px_0_0_#000000]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs font-semibold">
            <span className="text-amber-300 flex items-center gap-1.5 whitespace-nowrap">
              <Swords className="w-3.5 h-3.5" />
              <span>{t('Live 1v1 Duel', 'تحدي 1 ضد 1 مباشر')}</span>
            </span>
            <span className="font-mono tabular-nums text-slate-200 whitespace-nowrap" dir="ltr">
              {match.wagerType === 'coins'
                ? `${(match.wagerCoins * 2).toLocaleString()} ${t('Coins Pot', 'كوين جائزة')}`
                : `${myCard?.name || 'Card'} vs ${oppCard?.name || 'Card'}`}
            </span>
            <div className="flex items-center gap-2">
              <span
                className={`px-2.5 py-1 rounded-lg font-mono tabular-nums flex items-center gap-1 ${
                  hasTimer && timeLeft <= 10 ? 'bg-rose-600 text-white' : 'bg-slate-800 text-white'
                }`}
                dir="ltr"
              >
                <Clock className="w-3.5 h-3.5" />
                {hasTimer
                  ? `${Math.floor(timeLeft / 60)}:${String(timeLeft % 60).padStart(2, '0')}`
                  : `${Math.floor(elapsedSec / 60)}:${String(elapsedSec % 60).padStart(2, '0')}`}
              </span>
              <button
                type="button"
                onClick={() => {
                  sounds.playKeyClick();
                  setConfirmLeave((prev) => !prev);
                }}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-rose-900/70 text-rose-300 border border-slate-700 hover:border-rose-500/60 flex items-center gap-1 text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{t('Leave', 'خروج')}</span>
              </button>
            </div>
          </div>

          {confirmLeave && (
            <div className="mb-3 p-3 rounded-xl bg-rose-950/70 border border-rose-500/50 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-rose-100 font-medium">
                {t(
                  'Leave mid-match? The duel will be cancelled and both players get refunded.',
                  'هل تريد الخروج الآن؟ سيتم إلغاء التحدي وإرجاع الرهان للاعبين بدون فوز أو خسارة.'
                )}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmLeave(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
                >
                  {t('Stay', 'الاستمرار')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sounds.playWrong();
                    abortMatch(match.matchId);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer"
                >
                  {t('Cancel Match', 'إلغاء التحدي')}
                </button>
              </div>
            </div>
          )}

          {opponentReconnecting && (
            <div className="mb-3 p-2.5 rounded-xl bg-amber-950/70 border border-amber-400/60 flex items-center gap-2 text-xs text-amber-200 font-medium">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-amber-400" />
              <span>
                {t(
                  `Opponent connection interrupted — waiting up to ${reconnectGraceSec}s to reconnect...`,
                  `انقطع اتصال المنافس مؤقتاً — في انتظار إعادة الاتصال خلال ${reconnectGraceSec} ثانية...`
                )}
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Me */}
            <div className="bg-neutral-800 border border-emerald-500/60 rounded-2xl p-3 flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl overflow-hidden border-2 border-emerald-400 bg-neutral-900 shrink-0 flex items-center justify-center">
                {myAvatar ? (
                  <img src={getPlayerPhotoUrl(myAvatar)} alt={me.nickname} className="w-full h-full object-cover object-top" />
                ) : (
                  <span>⚽</span>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between text-xs font-black">
                  <span className="truncate text-emerald-300">{me.nickname} ({t('You', 'أنت')})</span>
                  <span className="font-mono text-white" dir="ltr">{correctCount}/{match.problems.length}</span>
                </div>
                <div className="w-full h-2 bg-neutral-900 rounded-full overflow-hidden mt-1.5">
                  <div
                    className="h-full bg-emerald-400 transition-all duration-300"
                    style={{ width: `${(correctCount / Math.max(1, match.problems.length)) * 100}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Opponent */}
            <div className="bg-neutral-800 border border-rose-500/60 rounded-2xl p-3 flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl overflow-hidden border-2 border-rose-400 bg-neutral-900 shrink-0 flex items-center justify-center">
                {oppAvatar ? (
                  <img src={getPlayerPhotoUrl(oppAvatar)} alt={opponent.nickname} className="w-full h-full object-cover object-top" />
                ) : (
                  <span>⚽</span>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between text-xs font-black">
                  <span className="truncate text-rose-300">{opponent.nickname}</span>
                  <span className="font-mono text-white" dir="ltr">
                    {opponentProgress?.correctCount ?? 0}/{match.problems.length}
                    {opponentProgress?.finished ? ' ✓' : ''}
                  </span>
                </div>
                <div className="w-full h-2 bg-neutral-900 rounded-full overflow-hidden mt-1.5">
                  <div
                    className="h-full bg-rose-400 transition-all duration-300"
                    style={{
                      width: `${((opponentProgress?.correctCount ?? 0) / Math.max(1, match.problems.length)) * 100}%`
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Quiz Card or Waiting Screen */}
        {waitingForOpponent ? (
          <div className="bg-white border-3 border-neutral-900 rounded-3xl p-8 text-center shadow-[0_10px_0_0_#171717] space-y-4">
            <Loader2 className="w-12 h-12 text-amber-500 animate-spin mx-auto" />
            <h3 className="text-2xl font-black text-neutral-900">
              {t('You Finished! Waiting for Opponent...', 'أنهيت التحدي! في انتظار المنافس...')}
            </h3>
            <p className="text-sm font-bold text-neutral-600">
              {t(
                `Your score: ${correctCount} / ${match.problems.length}. Opponent is at ${opponentProgress?.answeredCount ?? 0} / ${match.problems.length} answered.`,
                `نتيجتك: ${correctCount} / ${match.problems.length}. المنافس حل ${opponentProgress?.answeredCount ?? 0} / ${match.problems.length}.`
              )}
            </p>
          </div>
        ) : (
          currentProblem && (
            <div
              onClick={() => inputRef.current?.focus()}
              className="relative bg-white border-3 border-neutral-900 rounded-3xl p-6 sm:p-8 shadow-[0_10px_0_0_#171717] min-h-[280px] flex flex-col justify-center items-center cursor-text"
            >
              <div className="absolute top-3 left-4 font-mono text-xs font-black text-neutral-500" dir="ltr">
                {t('Q', 'س')} {currentIndex + 1} / {match.problems.length}
              </div>

              {feedback && (
                <div
                  className={`absolute top-3 right-3 px-3 py-1 rounded-xl border-2 border-neutral-900 font-black text-xs flex items-center gap-1 ${
                    feedback.isCorrect ? 'bg-emerald-300 text-emerald-950' : 'bg-rose-300 text-rose-950'
                  }`}
                >
                  {feedback.isCorrect ? <Check className="w-4 h-4 stroke-[3]" /> : <X className="w-4 h-4 stroke-[3]" />}
                  <span>{feedback.isCorrect ? t('CORRECT!', 'صحيح!') : `${t('Answer:', 'الإجابة:')} ${currentProblem.correctAnswer}`}</span>
                </div>
              )}

              {currentProblem.type === 'add-sub' && currentProblem.terms ? (
                <div className="flex flex-col items-end my-2" dir="ltr">
                  <div className="space-y-1.5 pr-2">
                    {currentProblem.terms.map((term, idx) => (
                      <div key={idx} className="flex items-center justify-end gap-3 font-mono text-3xl sm:text-4xl font-black text-neutral-900">
                        <span className="w-6 text-center text-rose-600">{term < 0 ? '−' : ''}</span>
                        <span className={term < 0 ? 'text-rose-600' : 'text-neutral-900'}>{Math.abs(term)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="w-52 sm:w-64 h-1 bg-neutral-900 my-3 rounded-full" />
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSubmit();
                    }}
                    className="w-52 sm:w-64 space-y-3"
                  >
                    <input
                      ref={inputRef}
                      type="text"
                      inputMode="decimal"
                      autoFocus
                      value={inputVal}
                      onChange={(e) => setInputVal(normalizeNumericInput(e.target.value))}
                      placeholder={t('Type answer & Enter', 'اكتب الإجابة واضغط Enter')}
                      disabled={feedback !== null}
                      className="w-full h-14 bg-neutral-50 border-3 border-neutral-900 rounded-2xl text-right px-4 font-mono text-3xl font-black text-neutral-950 placeholder:text-neutral-500 focus:outline-none focus:ring-4 focus:ring-amber-400"
                    />
                    <button
                      type="submit"
                      disabled={!inputVal.trim() || feedback !== null}
                      className="w-full py-3 bg-emerald-400 hover:bg-emerald-500 disabled:bg-neutral-200 disabled:text-neutral-400 border-2 border-neutral-900 rounded-2xl font-black text-xs uppercase flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>{t('Submit Answer', 'إرسال الإجابة')}</span>
                      <CornerDownLeft className="w-4 h-4" />
                    </button>
                  </form>
                </div>
              ) : (
                <div className="flex flex-col items-center my-4 space-y-5 w-full" dir="ltr">
                  <div className="flex items-center justify-center gap-3 font-mono text-3xl sm:text-4xl font-black text-neutral-900">
                    <span>{currentProblem.numA}</span>
                    <span className="text-amber-500 text-4xl">{currentProblem.symbol}</span>
                    <span>{currentProblem.numB}</span>
                    <span className="text-neutral-400">=</span>
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSubmit();
                    }}
                    className="w-56 sm:w-64 space-y-3"
                  >
                    <input
                      ref={inputRef}
                      type="text"
                      inputMode="decimal"
                      autoFocus
                      value={inputVal}
                      onChange={(e) => setInputVal(normalizeNumericInput(e.target.value))}
                      placeholder={t('Type answer & Enter', 'اكتب الإجابة واضغط Enter')}
                      disabled={feedback !== null}
                      className="w-full h-14 bg-neutral-50 border-3 border-neutral-900 rounded-2xl text-center px-4 font-mono text-3xl font-black text-neutral-950 placeholder:text-neutral-500 focus:outline-none focus:ring-4 focus:ring-amber-400"
                    />
                    <button
                      type="submit"
                      disabled={!inputVal.trim() || feedback !== null}
                      className="w-full py-3 bg-emerald-400 hover:bg-emerald-500 disabled:bg-neutral-200 disabled:text-neutral-400 border-2 border-neutral-900 rounded-2xl font-black text-xs uppercase flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>{t('Submit Answer', 'إرسال الإجابة')}</span>
                      <CornerDownLeft className="w-4 h-4" />
                    </button>
                  </form>
                </div>
              )}
            </div>
          )
        )}
      </div>
    </div>
  );
};

export const DuelGlobalOverlays: React.FC = () => {
  const { user } = useAuth();
  const { t, lang } = useLanguage();
  const {
    incomingInvite,
    outgoingInvite,
    activeMatch,
    lastResult,
    duelError,
    clearDuelError,
    clearLastResult,
    cancelInvite,
    acceptInvite,
    declineInvite
  } = useDuel();

  const [selectedOppCardId, setSelectedOppCardId] = useState<string>('');
  const [oppQuestionStr, setOppQuestionStr] = useState<string>('10');
  const [oppTimeMinutesStr, setOppTimeMinutesStr] = useState<string>('2');

  useEffect(() => {
    if (incomingInvite) {
      sounds.playStreak();
      setSelectedOppCardId(user?.equippedCharacterId || user?.unlockedCharacters?.[0] || '');
      setOppQuestionStr(String(incomingInvite.examConfig.questionCount || 10));
      const mins = (incomingInvite.examConfig.timeLimitSeconds ?? 120) / 60;
      setOppTimeMinutesStr(String(Number.isInteger(mins) ? mins : Number(mins.toFixed(1))));
    }
  }, [incomingInvite?.inviteId, user?.equippedCharacterId]);

  useEffect(() => {
    if (!lastResult || !user) return;
    const isVoid = lastResult.winnerEmail === 'void';
    const isDraw = lastResult.winnerEmail === 'draw';
    const iWon = !isVoid && !isDraw && lastResult.winnerEmail.toLowerCase() === user.email.toLowerCase();
    if (iWon) {
      sounds.playVictoryFanfare();
      try {
        confetti({ particleCount: 90, spread: 75, origin: { y: 0.55 } });
      } catch {}
    } else if (isVoid || isDraw) {
      sounds.playCoin();
    } else {
      sounds.playWrong();
    }
  }, [lastResult?.id]);

  const ownedCards = CHARACTERS.filter((c) => (user?.characterCounts?.[c.id] || (user?.unlockedCharacters.includes(c.id) ? 1 : 0)) > 0);

  return (
    <>
      {/* 1. Active Live 1v1 Duel Runner */}
      {activeMatch && <ActiveDuelRunner match={activeMatch} />}

      {/* 2. Incoming Challenge Modal */}
      {incomingInvite && !activeMatch && (
        <div className="fixed inset-0 z-50 bg-neutral-900/70 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-lg bg-white border-3 border-neutral-900 rounded-3xl shadow-[0_12px_0_0_#171717] overflow-hidden my-auto animate-in zoom-in-95 duration-200">
            <div className="bg-gradient-to-r from-rose-600 via-amber-500 to-rose-600 p-5 text-white border-b-2 border-neutral-900 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-neutral-900 flex items-center justify-center">
                  <Swords className="w-6 h-6 text-amber-400" />
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-amber-200 block">
                    {t('Incoming 1v1 Challenge!', 'تحدي 1 ضد 1 وارد!')}
                  </span>
                  <h3 className="text-xl font-black leading-tight">
                    {incomingInvite.challenger.nickname} {t('challenges you!', 'يتحداك!')}
                  </h3>
                </div>
              </div>
            </div>

            <div className="p-5 space-y-4">
              {/* Wager Details */}
              <div className="p-4 bg-amber-50 border-2 border-neutral-900 rounded-2xl space-y-2">
                <span className="text-[10px] font-black uppercase text-amber-900 block">
                  {t('Match Stakes (Winner Takes All)', 'رهان المباراة (الفائز يأخذ الكل)')}
                </span>
                {incomingInvite.wagerType === 'coins' ? (
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 font-black text-neutral-900 text-base">
                      <Coins className="w-5 h-5 text-amber-600" />
                      <span dir="ltr">{incomingInvite.wagerCoins.toLocaleString()} {t('Coins Each', 'عملة لكل لاعب')}</span>
                    </div>
                    <span className="font-mono text-xs font-black bg-amber-300 border border-neutral-900 px-2.5 py-1 rounded-xl" dir="ltr">
                      {t('Pot:', 'الجائزة:')} {(incomingInvite.wagerCoins * 2).toLocaleString()} 🪙
                    </span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center gap-3">
                      {(() => {
                        const cCard = CHARACTERS.find((c) => c.id === incomingInvite.challengerCardId);
                        return (
                          <>
                            <img
                              src={getPlayerPhotoUrl(cCard)}
                              alt={cCard?.name}
                              className="w-11 h-11 rounded-xl object-cover object-top border-2 border-neutral-900"
                            />
                            <div>
                              <span className="text-xs font-bold text-neutral-600 block">
                                {incomingInvite.challenger.nickname} {t('puts up:', 'يراهن على:')}
                              </span>
                              <span className="text-sm font-black text-neutral-900">
                                🃏 {cCard?.name} (🪙 {cCard?.price.toLocaleString()})
                              </span>
                            </div>
                          </>
                        );
                      })()}
                    </div>

                    <div className="pt-2 border-t border-amber-200">
                      <label className="text-xs font-black text-neutral-800 block mb-1.5">
                        {t('Choose Your Player Card to Wager:', 'اختر لاعبك الذي ستلعب به في الرهان:')}
                      </label>
                      {ownedCards.length === 0 ? (
                        <p className="text-xs font-bold text-rose-600">
                          {t('You own 0 player cards to wager!', 'لا تمتلك أي لاعب للرهان به حالياً!')}
                        </p>
                      ) : (
                        <div className="grid grid-cols-2 gap-2 max-h-36 overflow-y-auto">
                          {ownedCards.map((card) => {
                            const count = user?.characterCounts?.[card.id] || 1;
                            const active = selectedOppCardId === card.id;
                            return (
                              <button
                                key={card.id}
                                type="button"
                                onClick={() => {
                                  sounds.playKeyClick();
                                  setSelectedOppCardId(card.id);
                                }}
                                className={`flex items-center gap-2 p-2 rounded-xl border-2 text-left cursor-pointer transition-all ${
                                  active
                                    ? 'bg-neutral-900 text-amber-300 border-neutral-900'
                                    : 'bg-white text-neutral-900 border-neutral-300 hover:border-neutral-900'
                                }`}
                              >
                                <img
                                  src={getPlayerPhotoUrl(card)}
                                  alt={card.name}
                                  className="w-8 h-8 rounded-lg object-cover object-top shrink-0"
                                />
                                <div className="min-w-0">
                                  <span className="text-[11px] font-black block truncate">{card.name}</span>
                                  <span className="text-[10px] font-mono opacity-80">
                                    {count > 1 ? `×${count} · ` : ''}🪙 {(card.price / 1000).toFixed(0)}K
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Exam Mode & Dual-Pick Draft */}
              <div className="p-4 bg-sky-50 border-2 border-neutral-900 rounded-2xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase text-sky-900">
                    {t('Exam Mode', 'نظام الامتحان')}
                  </span>
                  <span className="text-[10px] font-black bg-sky-200 text-sky-950 px-2 py-0.5 rounded">
                    {incomingInvite.examConfig.selectionMode === 'dual-pick'
                      ? t('🤝 Fair Dual-Pick Draft', '🤝 التحديد المشترك العادل')
                      : incomingInvite.examConfig.selectionMode === 'mystery-wheel'
                      ? t('🎲 Mystery Wheel', '🎲 عجلة الحظ')
                      : t('⚡ Challenger Preset', '⚡ اختيار المتحدي')}
                  </span>
                </div>
                <p className="text-sm font-black text-neutral-900">
                  {lang === 'ar' ? incomingInvite.examConfig.labelAr : incomingInvite.examConfig.labelEn}
                </p>

                {incomingInvite.examConfig.selectionMode === 'dual-pick' && (
                  <div className="pt-2 border-t border-sky-200 space-y-2.5">
                    <span className="text-xs font-black text-sky-950 block">
                      {t('Your Turn! Pick Any Questions & Minutes:', 'دورك! اختار عدد المسائل والوقت بالدقائق براحتك:')}
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold text-neutral-700 block">
                          {t('Questions Count', 'عدد المسائل')}
                        </span>
                        <input
                          type="number"
                          min={1}
                          max={500}
                          value={oppQuestionStr}
                          onChange={(e) => setOppQuestionStr(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-white border-2 border-neutral-900 rounded-xl font-mono text-xs font-black text-neutral-950 placeholder:text-neutral-500"
                        />
                        <div className="flex flex-wrap gap-1">
                          {[5, 10, 20, 30].map((n) => (
                            <button
                              key={n}
                              type="button"
                              onClick={() => setOppQuestionStr(String(n))}
                              className={`px-2 py-1 rounded-lg border text-[10px] font-black cursor-pointer ${
                                Number(oppQuestionStr) === n
                                  ? 'bg-neutral-900 text-amber-300 border-neutral-900'
                                  : 'bg-white text-neutral-800 border-neutral-300'
                              }`}
                            >
                              {n}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold text-neutral-700 block">
                          {t('Minutes (0 = Open)', 'الدقائق (0 = وقت مفتوح)')}
                        </span>
                        <input
                          type="number"
                          min={0}
                          max={180}
                          step={0.5}
                          value={oppTimeMinutesStr}
                          onChange={(e) => setOppTimeMinutesStr(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-white border-2 border-neutral-900 rounded-xl font-mono text-xs font-black text-neutral-950 placeholder:text-neutral-500"
                        />
                        <div className="flex flex-wrap gap-1">
                          {[
                            { val: 0, label: t('∞', 'مفتوح') },
                            { val: 1, label: t('1m', '1د') },
                            { val: 2, label: t('2m', '2د') },
                            { val: 5, label: t('5m', '5د') }
                          ].map((opt) => (
                            <button
                              key={opt.val}
                              type="button"
                              onClick={() => setOppTimeMinutesStr(String(opt.val))}
                              className={`px-2 py-1 rounded-lg border text-[10px] font-black cursor-pointer ${
                                Number(oppTimeMinutesStr === '' ? 0 : oppTimeMinutesStr) === opt.val
                                  ? 'bg-neutral-900 text-amber-300 border-neutral-900'
                                  : 'bg-white text-neutral-800 border-neutral-300'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="flex items-center gap-3">
                <button
                  onClick={() => {
                    sounds.playKeyClick();
                    declineInvite(incomingInvite.inviteId);
                  }}
                  className="flex-1 py-3 bg-neutral-100 hover:bg-neutral-200 text-neutral-900 border-2 border-neutral-900 rounded-2xl font-black text-xs uppercase cursor-pointer"
                >
                  {t('Decline', 'رفض')}
                </button>
                <button
                  onClick={() => {
                    sounds.playUnlock();
                    const safeQ = Math.max(1, Math.min(500, Math.floor(Number(oppQuestionStr) || 10)));
                    const safeMin = Math.max(0, Math.min(180, Number(oppTimeMinutesStr === '' ? 0 : oppTimeMinutesStr) || 0));
                    acceptInvite(
                      incomingInvite.inviteId,
                      incomingInvite.wagerType === 'character' ? selectedOppCardId : undefined,
                      incomingInvite.examConfig.selectionMode === 'dual-pick'
                        ? { questionCount: safeQ, timeLimitSeconds: Math.round(safeMin * 60) }
                        : undefined
                    );
                  }}
                  disabled={
                    (incomingInvite.wagerType === 'coins' && (user?.coins ?? 0) < incomingInvite.wagerCoins) ||
                    (incomingInvite.wagerType === 'character' && !selectedOppCardId)
                  }
                  className="flex-[1.6] py-3 bg-emerald-400 hover:bg-emerald-500 disabled:bg-neutral-200 disabled:text-neutral-400 text-neutral-900 border-2 border-neutral-900 rounded-2xl font-black text-xs uppercase shadow-[0_4px_0_0_#171717] cursor-pointer"
                >
                  ⚔️ {t('Accept & Start Duel!', 'قبول وبدء التحدي!')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. Outgoing Waiting Modal */}
      {outgoingInvite && !activeMatch && (
        <div className="fixed inset-0 z-50 bg-neutral-900/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white border-3 border-neutral-900 rounded-3xl p-6 text-center shadow-[0_10px_0_0_#171717] space-y-4">
            <Loader2 className="w-10 h-10 text-amber-500 animate-spin mx-auto" />
            <h3 className="text-xl font-black text-neutral-900">
              {t(`Waiting for ${outgoingInvite.target.nickname}...`, `في انتظار قبول ${outgoingInvite.target.nickname}...`)}
            </h3>
            <p className="text-xs font-bold text-neutral-500">
              {outgoingInvite.wagerType === 'coins'
                ? `${t('Stake:', 'الرهان:')} 🪙 ${outgoingInvite.wagerCoins.toLocaleString()}`
                : t('Player Card Duel Invite Sent!', 'تم إرسال تحدي اللعب على بطاقة لاعب!')}
            </p>
            <button
              onClick={() => cancelInvite(outgoingInvite.inviteId)}
              className="w-full py-2.5 bg-rose-100 hover:bg-rose-200 text-rose-800 border-2 border-neutral-900 rounded-xl font-black text-xs cursor-pointer"
            >
              {t('Cancel Challenge', 'إلغاء التحدي')}
            </button>
          </div>
        </div>
      )}

      {/* 4. 1v1 Match Result Modal */}
      {lastResult && !activeMatch && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden my-auto">
            {(() => {
              const isVoid = lastResult.winnerEmail === 'void';
              const isDraw = lastResult.winnerEmail === 'draw';
              const iWon = !isVoid && !isDraw && user && lastResult.winnerEmail.toLowerCase() === user.email.toLowerCase();
              const meIsA = user && lastResult.playerA.email.toLowerCase() === user.email.toLowerCase();
              const oppCardId = meIsA ? lastResult.playerBCardId : lastResult.playerACardId;
              const oppCard = CHARACTERS.find((c) => c.id === oppCardId);
              const myCardId = meIsA ? lastResult.playerACardId : lastResult.playerBCardId;
              const myCard = CHARACTERS.find((c) => c.id === myCardId);
              const formatPlayerTime = (p: typeof lastResult.playerA) =>
                typeof p.timeMs === 'number' && p.timeMs > 0
                  ? `${(p.timeMs / 1000).toFixed(1)}s`
                  : `${p.timeSeconds}s`;

              return (
                <>
                  <div
                    className={`p-6 text-center border-b border-slate-200 dark:border-slate-800 ${
                      isVoid
                        ? 'bg-slate-100 dark:bg-slate-800'
                        : isDraw
                        ? 'bg-sky-50 dark:bg-sky-950/50'
                        : iWon
                        ? 'bg-emerald-50 dark:bg-emerald-950/40'
                        : 'bg-rose-50 dark:bg-rose-950/40'
                    }`}
                  >
                    <div className="w-12 h-12 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 mx-auto mb-3 flex items-center justify-center">
                      {isVoid ? (
                        <Ban className="w-6 h-6 text-slate-600 dark:text-slate-300" />
                      ) : isDraw ? (
                        <Zap className="w-6 h-6 text-sky-600 dark:text-sky-400" />
                      ) : (
                        <Trophy
                          className={`w-6 h-6 ${
                            iWon ? 'text-amber-500' : 'text-rose-500'
                          }`}
                        />
                      )}
                    </div>
                    <h3 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                      {isVoid
                        ? t('Match Cancelled', 'تم إلغاء التحدي')
                        : isDraw
                        ? t("Exact Tie — Stakes Refunded", 'تعادل تام — تم إرجاع الرهان')
                        : iWon
                        ? t('Victory — You Won the Duel', 'فوز مستحق في التحدي')
                        : t('Match Finished', 'انتهى التحدي')}
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                      {isVoid
                        ? lastResult.voidReason === 'both-zero'
                          ? t(
                              'Both players scored 0. Nobody wins or loses.',
                              'الاتنين جابوا صفر — محدش كسب ومحدش خسر.'
                            )
                          : t(
                              'A player left mid-match. Nobody wins or loses.',
                              'أحد اللاعبين خرج في منتصف التحدي — تم إلغاء النتيجة.'
                            )
                        : lastResult.wonBySpeed
                        ? t(
                            'Same score — winner decided by fastest finish time.',
                            'نفس النتيجة — الفائز هو الأسرع في إنهاء التحدي.'
                          )
                        : lang === 'ar'
                        ? lastResult.questionTypeLabelAr
                        : lastResult.questionTypeLabelEn}
                    </p>
                  </div>

                  <div className="p-6 space-y-5">
                    {/* Scoreboard */}
                    <div className="grid grid-cols-2 gap-3 text-center">
                      {[lastResult.playerA, lastResult.playerB].map((p, idx) => {
                        const isWinner =
                          !isVoid && !isDraw && lastResult.winnerEmail.toLowerCase() === p.email.toLowerCase();
                        return (
                          <div
                            key={idx}
                            className={`p-4 rounded-xl border ${
                              isWinner
                                ? 'bg-amber-50 dark:bg-amber-950/25 border-amber-400 dark:border-amber-500/60'
                                : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 block truncate">
                              {isWinner ? `${t('Winner · ', 'الفائز · ')}` : ''}
                              {p.nickname}
                            </span>
                            <span className="font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white block mt-1" dir="ltr">
                              {p.score}/{p.totalQuestions}
                            </span>
                            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 block mt-0.5" dir="ltr">
                              {formatPlayerTime(p)}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {/* Payout Banner */}
                    <div className="p-4 bg-slate-900 dark:bg-slate-950 border border-slate-800 text-white rounded-xl text-center">
                      {lastResult.wagerType === 'coins' && lastResult.wagerCoins ? (
                        isVoid || isDraw ? (
                          <span className="font-semibold text-sm text-sky-300 tabular-nums">
                            {lastResult.wagerCoins.toLocaleString()} {t('coins refunded to both players', 'كوين رجعت لرصيد اللاعبين')}
                          </span>
                        ) : iWon ? (
                          <span className="font-semibold text-base text-amber-300 tabular-nums">
                            +{(lastResult.wagerCoins * 2).toLocaleString()} {t('coins added (+', 'كوين أضيفت لرصيدك (صافي +')}
                            {lastResult.wagerCoins.toLocaleString()})
                          </span>
                        ) : (
                          <span className="font-semibold text-sm text-rose-300 tabular-nums">
                            -{lastResult.wagerCoins.toLocaleString()} {t('coins lost in wager', 'كوين خسرها الرهان')}
                          </span>
                        )
                      ) : isVoid || isDraw ? (
                        <span className="font-semibold text-sm text-sky-300">
                          {myCard?.name || t('Card', 'بطاقتك')} {t('returned safely to your locker.', 'عادت بأمان إلى خزنتك.')}
                        </span>
                      ) : iWon && oppCard ? (
                        <div className="flex items-center justify-center gap-3">
                          <img src={getPlayerPhotoUrl(oppCard)} alt={oppCard.name} className="w-10 h-10 rounded-lg object-cover object-top border border-amber-400" />
                          <span className="font-semibold text-sm text-amber-300">
                            {t(`You won ${oppCard.name} into your Locker.`, `ربحت بطاقة ${oppCard.name} وأضيفت للاعبيك.`)}
                          </span>
                        </div>
                      ) : (
                        <span className="font-semibold text-sm text-rose-300">
                          {t(`You lost ${myCard?.name || 'your player card'}.`, `خسرت بطاقة ${myCard?.name || 'لاعبك'}.`)}
                        </span>
                      )}
                    </div>

                    <button
                      onClick={() => {
                        sounds.playKeyClick();
                        clearLastResult();
                      }}
                      className="w-full py-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-xl font-bold text-sm cursor-pointer transition-colors"
                    >
                      {t('Back to Arena', 'العودة للساحة')}
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* 5. Toast Error */}
      {duelError && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 bg-rose-600 text-white border-2 border-neutral-900 px-4 py-2.5 rounded-2xl shadow-lg flex items-center gap-2 text-xs font-black">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{duelError}</span>
          <button onClick={clearDuelError} className="ml-2 underline cursor-pointer">
            OK
          </button>
        </div>
      )}
    </>
  );
};
