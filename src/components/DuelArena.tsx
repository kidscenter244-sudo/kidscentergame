import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useDuel } from '../context/DuelContext';
import { useLanguage } from '../context/LanguageContext';
import { CHARACTERS, getPlayerPhotoUrl } from '../data/characters';
import { DuelExamConfig, DuelWagerType, OnlinePlayerPresence } from '../types';
import { sounds } from '../utils/audio';
import { Swords, Users, Trophy, Coins, Dices, Handshake, Zap, X, Clock, Shield, Hash, Layers, User, Bell, BellOff } from 'lucide-react';

interface DuelArenaProps {
  onViewProfile?: (email: string, nickname?: string) => void;
}

const MIN_DUEL_COINS = 200;
const MAX_DUEL_COINS = 1500;
const DUEL_COIN_PRESETS = [200, 500, 750, 1000, 1500];

export const DuelArena: React.FC<DuelArenaProps> = ({ onViewProfile }) => {
  const { user } = useAuth();
  const { connected, myClientId, onlinePlayers, duelHistory, sendInvite, invitesBlocked, toggleInvitesBlocked } = useDuel();
  const { t, lang } = useLanguage();

  const [subTab, setSubTab] = useState<'online' | 'history'>('online');
  const [selectedTarget, setSelectedTarget] = useState<OnlinePlayerPresence | null>(null);

  // Challenge builder state
  const [wagerType, setWagerType] = useState<DuelWagerType>('coins');
  const [wagerCoins, setWagerCoins] = useState<number>(MIN_DUEL_COINS);
  const [selectedCardId, setSelectedCardId] = useState<string>(
    user?.equippedCharacterId || user?.unlockedCharacters?.[0] || ''
  );
  const [selectionMode, setSelectionMode] = useState<'dual-pick' | 'mystery-wheel' | 'challenger-pick'>('dual-pick');
  const [examType, setExamType] = useState<'add-sub' | 'multiplication' | 'division' | 'mixed'>('multiplication');
  const [questionCountStr, setQuestionCountStr] = useState<string>('20');
  const [timeMinutesStr, setTimeMinutesStr] = useState<string>('2');

  // Arena-style exact digits & numbers controls
  const [addSubNumbers, setAddSubNumbers] = useState<number>(3);
  const [addSubDigits, setAddSubDigits] = useState<number>(2);
  const [addSubFormulaMode, setAddSubFormulaMode] = useState<'simple' | 'friends-5' | 'friends-10'>('simple');
  const [addSubDecimals, setAddSubDecimals] = useState<boolean>(false);
  const [addSubDecimalPlaces, setAddSubDecimalPlaces] = useState<number>(1);

  const [multDigits1, setMultDigits1] = useState<number>(2);
  const [multDigits2, setMultDigits2] = useState<number>(1);
  const [multDecimals, setMultDecimals] = useState<boolean>(false);
  const [multDecimalPlaces, setMultDecimalPlaces] = useState<number>(1);

  const [divDividendDigits, setDivDividendDigits] = useState<number>(3);
  const [divDivisorDigits, setDivDivisorDigits] = useState<number>(1);
  const [divDecimals, setDivDecimals] = useState<boolean>(false);
  const [divDecimalPlaces, setDivDecimalPlaces] = useState<number>(1);

  const [mixedIncludeAddSub, setMixedIncludeAddSub] = useState<boolean>(true);
  const [mixedIncludeMult, setMixedIncludeMult] = useState<boolean>(true);
  const [mixedIncludeDiv, setMixedIncludeDiv] = useState<boolean>(false);

  const otherOnlinePlayers = useMemo(
    () => onlinePlayers.filter((p) => p.clientId !== myClientId),
    [onlinePlayers, myClientId]
  );

  const ownedCards = useMemo(() => {
    const counts = user?.characterCounts || {};
    return CHARACTERS.filter((c) => (counts[c.id] || (user?.unlockedCharacters.includes(c.id) ? 1 : 0)) > 0);
  }, [user?.characterCounts, user?.unlockedCharacters]);

  // Build PvP leaderboard from match history
  const pvpStandings = useMemo(() => {
    const map = new Map<
      string,
      { email: string; nickname: string; equippedCharacterId: string; wins: number; losses: number; draws: number; matches: number }
    >();

    const ensure = (p: { email: string; nickname: string; equippedCharacterId: string }) => {
      const key = p.email.toLowerCase();
      let row = map.get(key);
      if (!row) {
        row = {
          email: p.email,
          nickname: p.nickname,
          equippedCharacterId: p.equippedCharacterId,
          wins: 0,
          losses: 0,
          draws: 0,
          matches: 0
        };
        map.set(key, row);
      }
      return row;
    };

    for (const m of duelHistory) {
      if (m.winnerEmail === 'void') continue;
      const rowA = ensure(m.playerA);
      const rowB = ensure(m.playerB);
      rowA.matches += 1;
      rowB.matches += 1;
      if (m.winnerEmail === 'draw') {
        rowA.draws += 1;
        rowB.draws += 1;
      } else if (m.winnerEmail.toLowerCase() === m.playerA.email.toLowerCase()) {
        rowA.wins += 1;
        rowB.losses += 1;
      } else {
        rowB.wins += 1;
        rowA.losses += 1;
      }
    }

    return Array.from(map.values()).sort((a, b) => b.wins - a.wins || a.losses - b.losses);
  }, [duelHistory]);

  const parsedQuestionCount = Math.max(20, Math.min(500, Math.floor(Number(questionCountStr) || 20)));
  const parsedTimeMinutes = Math.max(0, Math.min(180, Number(timeMinutesStr === '' ? 0 : timeMinutesStr) || 0));
  const parsedTimeSeconds = Math.round(parsedTimeMinutes * 60);

  const buildExamConfig = (): DuelExamConfig => {
    const qCount = parsedQuestionCount;
    const tSec = parsedTimeSeconds;
    const durEn = tSec === 0 ? 'Open Time' : tSec % 60 === 0 ? `${tSec / 60}m` : `${parsedTimeMinutes}m`;
    const durAr = tSec === 0 ? 'وقت مفتوح' : tSec % 60 === 0 ? `${tSec / 60} د` : `${parsedTimeMinutes} د`;

    if (selectionMode === 'mystery-wheel') {
      return {
        type: 'mixed',
        questionCount: 20,
        timeLimitSeconds: 150,
        settings: {
          includeAddSub: true,
          addSubCount: 8,
          addSubNumbers: 3,
          addSubDigits: 2,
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
        labelEn: 'Mystery Wheel Spin (Random Fair Mix • 20 Qs)',
        labelAr: 'عجلة الحظ (تحدي عشوائي عادل • 20 سؤال)',
        selectionMode: 'mystery-wheel'
      };
    }

    if (examType === 'add-sub') {
      const safeNumbers = Math.max(2, Math.min(10, addSubNumbers || 3));
      const safeDigits = Math.max(1, Math.min(5, addSubDigits || 2));
      const formulaLabelEn =
        addSubFormulaMode === 'friends-5'
          ? 'Formulas of 5'
          : addSubFormulaMode === 'friends-10'
          ? 'Formulas of 10'
          : 'Simple';
      const formulaLabelAr =
        addSubFormulaMode === 'friends-5'
          ? 'أصدقاء 5'
          : addSubFormulaMode === 'friends-10'
          ? 'أصدقاء 10'
          : 'مباشر';
      return {
        type: 'add-sub',
        questionCount: qCount,
        timeLimitSeconds: tSec,
        settings: {
          numbersCount: safeNumbers,
          digitsCount: safeDigits,
          questionCount: qCount,
          timeLimitSeconds: tSec,
          formulaMode: addSubFormulaMode,
          hasDecimals: addSubDecimals,
          decimalPlaces: addSubDecimals ? addSubDecimalPlaces : 0
        },
        labelEn: `Add & Sub (${safeNumbers} Rows × ${safeDigits}D, ${formulaLabelEn}${addSubDecimals ? `, ${addSubDecimalPlaces} Dec` : ''}) • ${qCount} Qs / ${durEn}`,
        labelAr: `جمع وطرح (${safeNumbers} أرقام × ${safeDigits} خانات، ${formulaLabelAr}${addSubDecimals ? `، ${addSubDecimalPlaces} عشري` : ''}) • ${qCount} سؤال / ${durAr}`,
        selectionMode
      };
    }

    if (examType === 'multiplication') {
      const d1 = Math.max(1, Math.min(5, multDigits1 || 2));
      const d2 = Math.max(1, Math.min(5, multDigits2 || 1));
      return {
        type: 'multiplication',
        questionCount: qCount,
        timeLimitSeconds: tSec,
        settings: {
          digits1: d1,
          digits2: d2,
          questionCount: qCount,
          timeLimitSeconds: tSec,
          hasDecimals: multDecimals,
          decimalPlaces: multDecimals ? multDecimalPlaces : 0
        },
        labelEn: `Multiplication (${d1}D × ${d2}D${multDecimals ? `, ${multDecimalPlaces} Dec` : ''}) • ${qCount} Qs / ${durEn}`,
        labelAr: `ضرب (${d1}×${d2} خانات${multDecimals ? `، ${multDecimalPlaces} عشري` : ''}) • ${qCount} سؤال / ${durAr}`,
        selectionMode
      };
    }

    if (examType === 'division') {
      const div1 = Math.max(2, Math.min(6, divDividendDigits || 3));
      const div2 = Math.max(1, Math.min(div1 - 1, divDivisorDigits || 1));
      return {
        type: 'division',
        questionCount: qCount,
        timeLimitSeconds: tSec,
        settings: {
          dividendDigits: div1,
          divisorDigits: div2,
          questionCount: qCount,
          timeLimitSeconds: tSec,
          hasDecimals: divDecimals,
          decimalPlaces: divDecimals ? divDecimalPlaces : 0
        },
        labelEn: `Division (${div1}D ÷ ${div2}D${divDecimals ? `, ${divDecimalPlaces} Dec` : ''}) • ${qCount} Qs / ${durEn}`,
        labelAr: `قسمة (${div1}÷${div2} خانات${divDecimals ? `، ${divDecimalPlaces} عشري` : ''}) • ${qCount} سؤال / ${durAr}`,
        selectionMode
      };
    }

    const incAdd = mixedIncludeAddSub || (!mixedIncludeMult && !mixedIncludeDiv);
    const incMult = mixedIncludeMult;
    const incDiv = mixedIncludeDiv;
    const enabledOps = [incAdd, incMult, incDiv].filter(Boolean).length;
    const perOp = Math.max(1, Math.floor(qCount / enabledOps));
    let rem = qCount - perOp * enabledOps;
    const safeDiv1 = Math.max(2, Math.min(6, divDividendDigits || 3));
    const safeDiv2 = Math.max(1, Math.min(safeDiv1 - 1, divDivisorDigits || 1));

    return {
      type: 'mixed',
      questionCount: qCount,
      timeLimitSeconds: tSec,
      settings: {
        includeAddSub: incAdd,
        addSubCount: incAdd ? perOp + (rem-- > 0 ? 1 : 0) : 0,
        addSubNumbers: Math.max(2, Math.min(10, addSubNumbers || 3)),
        addSubDigits: Math.max(1, Math.min(5, addSubDigits || 2)),
        addSubFormulaMode,
        addSubHasDecimals: addSubDecimals,
        addSubDecimalPlaces: addSubDecimals ? addSubDecimalPlaces : 0,
        includeMultiplication: incMult,
        multCount: incMult ? perOp + (rem-- > 0 ? 1 : 0) : 0,
        multDigits1: Math.max(1, Math.min(5, multDigits1 || 2)),
        multDigits2: Math.max(1, Math.min(5, multDigits2 || 1)),
        multHasDecimals: multDecimals,
        multDecimalPlaces: multDecimals ? multDecimalPlaces : 0,
        includeDivision: incDiv,
        divCount: incDiv ? perOp + (rem-- > 0 ? 1 : 0) : 0,
        divDividendDigits: safeDiv1,
        divDivisorDigits: safeDiv2,
        divHasDecimals: divDecimals,
        divDecimalPlaces: divDecimals ? divDecimalPlaces : 0,
        timeLimitSeconds: tSec
      },
      labelEn: `Mixed Arena (${incAdd ? `${addSubNumbers}×${addSubDigits}D± ` : ''}${incMult ? `${multDigits1}×${multDigits2}D× ` : ''}${incDiv ? `${safeDiv1}÷${safeDiv2}D` : ''}) • ${qCount} Qs / ${durEn}`,
      labelAr: `تحدي شامل (${incAdd ? `${addSubNumbers}×${addSubDigits} جمع ` : ''}${incMult ? `${multDigits1}×${multDigits2} ضرب ` : ''}${incDiv ? `${safeDiv1}÷${safeDiv2} قسمة` : ''}) • ${qCount} سؤال / ${durAr}`,
      selectionMode
    };
  };

  const handleSendChallenge = () => {
    if (!selectedTarget) return;
    sounds.playUnlock();
    const safeWager = Math.min(MAX_DUEL_COINS, Math.max(MIN_DUEL_COINS, Math.floor(wagerCoins || MIN_DUEL_COINS)));
    sendInvite({
      targetClientId: selectedTarget.clientId,
      wagerType,
      wagerCoins: safeWager,
      challengerCardId: wagerType === 'character' ? selectedCardId : undefined,
      examConfig: buildExamConfig()
    });
    setSelectedTarget(null);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 text-white shadow-xl">
        <img
          src="/src/assets/images/duel_rivalry_banner_1798409883698.jpg"
          alt="Stadium duel tunnel"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/95 via-slate-950/75 to-slate-950/45" />
        <div className="relative z-10 p-6 sm:p-8 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300 font-medium">
              <span>{t('Live 1v1 Math Duels', 'تحديات 1 ضد 1 المباشرة')}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5 text-emerald-300 tabular-nums" dir="ltr">
                <span className={`w-2 h-2 rounded-full ${connected ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                {connected ? `${onlinePlayers.length} ${t('Online', 'متصل')}` : t('Connecting...', 'جاري الاتصال...')}
              </span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
              {t('1v1 Duel Arena', 'حلبة التحدي 1 ضد 1')}
            </h1>
            <p className="text-sm text-slate-300 max-w-xl leading-relaxed">
              {t(
                'Challenge any online player for 200 to 1,500 coins or wager a player card.',
                'اختر أي لاعب متصل الآن وراهن من 200 حتى 1,500 كوين أو على بطاقة لاعب.'
              )}
            </p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs text-amber-200/90">
              <span>{t('Min 20 questions', 'أقل عدد 20 سؤال')}</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span>{t('Results revealed at the end', 'النتيجة تظهر في الآخر')}</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span>{t('Tie goes to fastest finisher', 'التعادل يُحسم للأسرع')}</span>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0 border-t lg:border-t-0 lg:border-l border-white/15 pt-4 lg:pt-0 lg:pl-6 w-full lg:w-auto">
            <div>
              <span className="text-xs text-slate-400 block">{t('1v1 Record', 'سجلك')}</span>
              <span className="font-mono tabular-nums text-xl font-bold text-amber-400 block mt-0.5" dir="ltr">
                {user?.stats?.duelWins || 0}W - {user?.stats?.duelLosses || 0}L
              </span>
            </div>
            <div className="w-px h-9 bg-white/15" />
            <div>
              <span className="text-xs text-slate-400 block">{t('Your Coins', 'عملاتك')}</span>
              <span className="font-mono tabular-nums text-xl font-bold text-white block mt-0.5" dir="ltr">
                {(user?.coins ?? 0).toLocaleString()}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex items-center gap-2 bg-white border-2 border-neutral-900 p-1.5 rounded-2xl shadow-[0_4px_0_0_#171717] w-full sm:w-fit">
        <button
          onClick={() => {
            sounds.playKeyClick();
            setSubTab('online');
          }}
          className={`flex-1 sm:flex-initial px-4 py-2 rounded-xl text-xs font-black flex items-center justify-center gap-2 cursor-pointer transition-all ${
            subTab === 'online' ? 'bg-neutral-900 text-amber-300' : 'text-neutral-700 hover:bg-neutral-100'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>{t(`Online Players (${otherOnlinePlayers.length})`, `المتصلون الآن (${otherOnlinePlayers.length})`)}</span>
        </button>

        <button
          onClick={() => {
            sounds.playKeyClick();
            setSubTab('history');
          }}
          className={`flex-1 sm:flex-initial px-4 py-2 rounded-xl text-xs font-black flex items-center justify-center gap-2 cursor-pointer transition-all ${
            subTab === 'history' ? 'bg-neutral-900 text-amber-300' : 'text-neutral-700 hover:bg-neutral-100'
          }`}
        >
          <Trophy className="w-4 h-4" />
          <span>{t(`1v1 Leaderboard & Match Log (${duelHistory.length})`, `ليدر بورد وسجل 1v1 (${duelHistory.length})`)}</span>
        </button>
      </div>

      {/* TAB 1: ONLINE PLAYERS */}
      {subTab === 'online' && (
        <div className="bg-white border-3 border-neutral-900 rounded-3xl p-5 sm:p-6 shadow-[0_8px_0_0_#171717] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b-2 border-neutral-200 pb-3">
            <div>
              <h2 className="text-lg font-black text-neutral-900">
                {t('Players Currently Online on the Site', 'اللاعبون المتواجدون على الموقع الآن')}
              </h2>
              <p className="text-xs font-bold text-neutral-500">
                {t(
                  'Select an online challenger to set up a coin wager (200 - 1,500) or player card duel.',
                  'اختر أي منافس متصل لبدء تحدي عملات (من 200 إلى 1,500) أو تحدي على بطاقة لاعب.'
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => {
                  sounds.playKeyClick();
                  toggleInvitesBlocked();
                }}
                aria-pressed={invitesBlocked}
                className={`px-3 py-1.5 rounded-xl border-2 font-black text-xs flex items-center gap-1.5 cursor-pointer transition-all shadow-[0_3px_0_0_#171717] active:translate-y-0.5 whitespace-nowrap ${
                  invitesBlocked
                    ? 'bg-rose-600 hover:bg-rose-700 text-white border-neutral-900'
                    : 'bg-white hover:bg-neutral-100 text-neutral-900 border-neutral-900'
                }`}
              >
                {invitesBlocked ? <BellOff className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5 text-emerald-600" />}
                <span>
                  {invitesBlocked
                    ? t('Invites Blocked (Click to Allow)', 'طلبات التحدي مغلقة (اضغط للفتح)')
                    : t('Block Duel Invites', 'قفل طلبات التحدي')}
                </span>
              </button>
              <span className="text-xs font-black bg-emerald-100 text-emerald-900 border border-emerald-400 px-3 py-1 rounded-xl">
                {t('You are visible as:', 'أنت ظاهر باسم:')} {user?.nickname}
              </span>
            </div>
          </div>

          {otherOnlinePlayers.length === 0 ? (
            <div className="py-12 text-center space-y-3 bg-neutral-50 rounded-2xl border-2 border-dashed border-neutral-300 px-4">
              <div className="w-14 h-14 rounded-2xl bg-amber-100 border-2 border-neutral-900 mx-auto flex items-center justify-center text-3xl">
                ⚔️
              </div>
              <h3 className="text-lg font-black text-neutral-900">
                {t('No Other Players Online Right Now', 'لا يوجد لاعبون آخرون متصلون في هذه اللحظة')}
              </h3>
              <p className="text-xs font-bold text-neutral-500 max-w-md mx-auto">
                {t(
                  'Share the app link with a friend—or open another browser tab/window with a second account—and they will appear here live right away!',
                  'شارك رابط الموقع مع صديقك — أو افتح تبويب متصفح آخر بحساب ثانٍ — وسيظهر هنا فوراً للدخول في تحدي مباشر!'
                )}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {otherOnlinePlayers.map((player) => {
                const avatar = CHARACTERS.find((c) => c.id === player.equippedCharacterId);
                const isBusy = player.status === 'in-duel';
                const isBlocked = Boolean(player.invitesBlocked);
                const cannotChallenge = isBusy || isBlocked;
                return (
                  <div
                    key={player.clientId}
                    className="border-2 border-neutral-900 rounded-2xl p-4 bg-neutral-50 flex items-center justify-between gap-3 shadow-[0_4px_0_0_#171717]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-14 h-14 rounded-2xl border-2 border-neutral-900 overflow-hidden bg-neutral-900 shrink-0 flex items-center justify-center">
                        {avatar ? (
                          <img src={getPlayerPhotoUrl(avatar)} alt={player.nickname} className="w-full h-full object-cover object-top" />
                        ) : (
                          <span className="text-2xl">⚽</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="font-black text-base text-neutral-900 truncate">{player.nickname}</h3>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-black shrink-0 ${
                              isBusy
                                ? 'bg-rose-100 text-rose-800'
                                : isBlocked
                                ? 'bg-neutral-200 text-neutral-700'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {isBusy
                              ? t('In Match', 'في مباراة')
                              : isBlocked
                              ? t('Invites Off', 'مغلق الطلبات')
                              : t('Online', 'متاح')}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-neutral-600 mt-1" dir="ltr">
                          <span>🪙 {player.coins.toLocaleString()}</span>
                          <span>•</span>
                          <span>🃏 {player.unlockedCharacters.length} {t('Stars', 'لاعب')}</span>
                          <span>•</span>
                          <span>🎯 {player.accuracy}%</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {onViewProfile && (
                        <button
                          type="button"
                          onClick={() => {
                            sounds.playKeyClick();
                            onViewProfile(player.email, player.nickname);
                          }}
                          className="px-3 py-2.5 rounded-xl border-2 border-neutral-900 bg-white hover:bg-amber-100 text-neutral-900 font-black text-xs cursor-pointer shadow-[0_3px_0_0_#171717] active:translate-y-0.5 flex items-center gap-1"
                          title={t('View Squad & Profile', 'عرض البروفايل والتشكيلة')}
                        >
                          <User className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">{t('Profile', 'بروفايل')}</span>
                        </button>
                      )}
                      <button
                        disabled={cannotChallenge}
                        onClick={() => {
                          sounds.playKeyClick();
                          setSelectedCardId(user?.equippedCharacterId || ownedCards[0]?.id || '');
                          setSelectedTarget(player);
                        }}
                        className={`px-4 py-2.5 rounded-xl border-2 font-black text-xs uppercase shrink-0 transition-all ${
                          cannotChallenge
                            ? 'bg-neutral-200 text-neutral-400 border-neutral-400 cursor-not-allowed'
                            : 'bg-rose-500 hover:bg-rose-600 text-white border-neutral-900 shadow-[0_3px_0_0_#171717] active:translate-y-0.5 cursor-pointer'
                        }`}
                      >
                        {isBlocked ? t('Invites Off', 'مغلق') : `⚔️ ${t('Challenge', 'تحدي')}`}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: 1v1 MATCH HISTORY & LEADERBOARD */}
      {subTab === 'history' && (
        <div className="space-y-6">
          {/* PvP Leaderboard */}
          <div className="bg-white border-3 border-neutral-900 rounded-3xl p-5 sm:p-6 shadow-[0_8px_0_0_#171717] space-y-4">
            <h2 className="text-lg font-black text-neutral-900 flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-500" />
              <span>{t('1v1 Duel Champions Leaderboard', 'ترتيب أبطال تحديات 1 ضد 1')}</span>
            </h2>

            {pvpStandings.length === 0 ? (
              <p className="text-xs font-bold text-neutral-500 py-4 text-center">
                {t('No 1v1 duels completed yet. Challenge an online player to claim Rank #1!', 'لم تُلعب تحديات 1 ضد 1 بعد. تحدَّ لاعباً الآن لتتصدر الترتيب!')}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-bold border-collapse">
                  <thead>
                    <tr className="border-b-2 border-neutral-900 bg-neutral-100 text-[11px] font-black uppercase text-neutral-600">
                      <th className="py-2.5 px-3">{t('Rank', 'المركز')}</th>
                      <th className="py-2.5 px-3">{t('Player', 'اللاعب')}</th>
                      <th className="py-2.5 px-3">{t('Matches', 'المباريات')}</th>
                      <th className="py-2.5 px-3">{t('Wins', 'فوز')}</th>
                      <th className="py-2.5 px-3">{t('Losses', 'خسارة')}</th>
                      <th className="py-2.5 px-3 text-right">{t('Win Rate', 'نسبة الفوز')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200">
                    {pvpStandings.map((row, idx) => {
                      const avatar = CHARACTERS.find((c) => c.id === row.equippedCharacterId);
                      const winRate = row.matches > 0 ? Math.round((row.wins / row.matches) * 100) : 0;
                      return (
                        <tr key={row.email} className="hover:bg-amber-50/50">
                          <td className="py-3 px-3 font-mono font-black">#{idx + 1}</td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2">
                              <div className="w-7 h-7 rounded-lg border border-neutral-900 overflow-hidden bg-neutral-900 flex items-center justify-center shrink-0">
                                {avatar ? <img src={getPlayerPhotoUrl(avatar)} alt={row.nickname} className="w-full h-full object-cover object-top" /> : '⚽'}
                              </div>
                              <span className="font-black text-neutral-900">{row.nickname}</span>
                            </div>
                          </td>
                          <td className="py-3 px-3 font-mono">{row.matches}</td>
                          <td className="py-3 px-3 font-mono text-emerald-700 font-black">{row.wins}</td>
                          <td className="py-3 px-3 font-mono text-rose-600 font-black">{row.losses}</td>
                          <td className="py-3 px-3 text-right font-mono font-black text-amber-700">{winRate}%</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Match Log Feed */}
          <div className="bg-white border-3 border-neutral-900 rounded-3xl p-5 sm:p-6 shadow-[0_8px_0_0_#171717] space-y-4">
            <h2 className="text-lg font-black text-neutral-900 flex items-center gap-2">
              <Swords className="w-5 h-5 text-rose-600" />
              <span>{t('Recent 1v1 Matches Feed', 'سجل مباريات 1 ضد 1 التفصيلي')}</span>
            </h2>

            {duelHistory.length === 0 ? (
              <p className="text-xs font-bold text-neutral-500 py-6 text-center">
                {t('Completed matches will appear here with scores, stakes, and question types.', 'المباريات المكتملة ستظهر هنا بالنتيجة والرهان ونوع الأسئلة.')}
              </p>
            ) : (
              <div className="space-y-3">
                {duelHistory.map((m) => {
                  const isVoid = m.winnerEmail === 'void';
                  const isDraw = m.winnerEmail === 'draw';
                  const aWon = !isVoid && !isDraw && m.winnerEmail.toLowerCase() === m.playerA.email.toLowerCase();
                  const bWon = !isVoid && !isDraw && m.winnerEmail.toLowerCase() === m.playerB.email.toLowerCase();
                  const cardA = CHARACTERS.find((c) => c.id === m.playerACardId);
                  const cardB = CHARACTERS.find((c) => c.id === m.playerBCardId);
                  const avA = CHARACTERS.find((c) => c.id === m.playerA.equippedCharacterId);
                  const avB = CHARACTERS.find((c) => c.id === m.playerB.equippedCharacterId);
                  const fmtTime = (p: typeof m.playerA) =>
                    typeof p.timeMs === 'number' && p.timeMs > 0 ? `${(p.timeMs / 1000).toFixed(1)}s` : `${p.timeSeconds}s`;

                  return (
                    <div
                      key={m.id}
                      className={`border rounded-2xl p-4 space-y-3 transition-colors ${
                        isVoid
                          ? 'bg-slate-100/90 dark:bg-slate-800/60 border-slate-300 dark:border-slate-700'
                          : 'bg-white dark:bg-slate-900/70 border-slate-200 dark:border-slate-700/80'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        {/* Player A vs Player B & Score */}
                        <div className="flex items-center gap-2 flex-wrap">
                          <div className={`flex items-center gap-2 px-2.5 py-1 rounded-xl border ${aWon ? 'bg-amber-100 dark:bg-amber-950/40 border-amber-500 font-bold' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'}`}>
                            <div className="w-6 h-6 rounded-md overflow-hidden bg-slate-900 shrink-0 flex items-center justify-center">
                              {avA ? <img src={getPlayerPhotoUrl(avA)} alt={m.playerA.nickname} className="w-full h-full object-cover object-top" /> : '⚽'}
                            </div>
                            <span className="text-xs text-slate-900 dark:text-slate-100">{aWon ? '👑 ' : ''}{m.playerA.nickname}</span>
                          </div>

                          <span className="font-mono tabular-nums font-bold text-sm px-2.5 py-1 bg-slate-900 dark:bg-slate-950 text-amber-300 rounded-xl" dir="ltr">
                            {m.playerA.score}/{m.playerA.totalQuestions} — {m.playerB.score}/{m.playerB.totalQuestions}
                          </span>

                          <div className={`flex items-center gap-2 px-2.5 py-1 rounded-xl border ${bWon ? 'bg-amber-100 dark:bg-amber-950/40 border-amber-500 font-bold' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'}`}>
                            <div className="w-6 h-6 rounded-md overflow-hidden bg-slate-900 shrink-0 flex items-center justify-center">
                              {avB ? <img src={getPlayerPhotoUrl(avB)} alt={m.playerB.nickname} className="w-full h-full object-cover object-top" /> : '⚽'}
                            </div>
                            <span className="text-xs text-slate-900 dark:text-slate-100">{bWon ? '👑 ' : ''}{m.playerB.nickname}</span>
                          </div>

                          {isVoid && (
                            <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                              {m.voidReason === 'both-zero'
                                ? t('Cancelled · Both scored 0', 'ملغاة · التعادل صفر–صفر')
                                : t('Cancelled · Player left', 'ملغاة · خروج لاعب')}
                            </span>
                          )}
                          {isDraw && (
                            <span className="text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                              {t('Exact Tie · Refunded', 'تعادل تام · استرجاع')}
                            </span>
                          )}
                          {!isVoid && !isDraw && m.wonBySpeed && (
                            <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                              {t('Won by speed', 'فوز بالسرعة')}
                            </span>
                          )}
                        </div>

                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                          {new Date(m.createdAt).toLocaleString()}
                        </span>
                      </div>

                      {/* Stake & Question Type Metadata */}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-200 dark:border-slate-700/70">
                        <span>
                          {t('Played For:', 'الرهان:')}{' '}
                          <strong className="text-amber-600 dark:text-amber-400">
                            {m.wagerType === 'coins' && m.wagerCoins
                              ? `${m.wagerCoins.toLocaleString()} ${t('Coins Each', 'عملة لكل لاعب')}`
                              : `${cardA?.name || 'Card'} vs ${cardB?.name || 'Card'}`}
                          </strong>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {t('Questions:', 'نوع الأسئلة:')}{' '}
                          <strong className="text-slate-900 dark:text-white">
                            {lang === 'ar' ? m.questionTypeLabelAr : m.questionTypeLabelEn}
                          </strong>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400" dir="ltr">
                          {fmtTime(m.playerA)} vs {fmtTime(m.playerB)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* CHALLENGE SETUP MODAL */}
      {selectedTarget && (
        <div className="fixed inset-0 z-50 bg-neutral-900/70 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-xl bg-white border-3 border-neutral-900 rounded-3xl shadow-[0_12px_0_0_#171717] overflow-hidden my-auto animate-in zoom-in-95 duration-200">
            <div className="bg-neutral-900 text-white p-5 flex items-center justify-between border-b-2 border-neutral-900">
              <div className="flex items-center gap-3">
                <Swords className="w-6 h-6 text-amber-400" />
                <div>
                  <span className="text-[10px] font-black uppercase text-amber-300 block">
                    {t('Configure 1v1 Challenge', 'إعداد تحدي 1 ضد 1')}
                  </span>
                  <h3 className="text-lg font-black">
                    {t(`Challenging ${selectedTarget.nickname}`, `تحدي ضد ${selectedTarget.nickname}`)}
                  </h3>
                </div>
              </div>
              <button
                onClick={() => setSelectedTarget(null)}
                className="w-8 h-8 rounded-xl bg-neutral-800 hover:bg-neutral-700 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-5 max-h-[80vh] overflow-y-auto">
              {/* 1. Wager Mode */}
              <div className="space-y-2.5">
                <label className="text-xs font-black uppercase text-neutral-700 block">
                  {t('1. Choose What You Play For:', '1. اختر نوع الرهان:')}
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      sounds.playKeyClick();
                      setWagerType('coins');
                    }}
                    className={`p-3 rounded-2xl border-2 text-left cursor-pointer transition-all ${
                      wagerType === 'coins'
                        ? 'bg-amber-100 border-neutral-900 shadow-[0_3px_0_0_#171717]'
                        : 'bg-neutral-50 border-neutral-300'
                    }`}
                  >
                    <Coins className="w-5 h-5 text-amber-600 mb-1" />
                    <span className="font-black text-xs text-neutral-900 block">{t('Coins Wager', 'رهان الكوينز')}</span>
                    <span className="text-[10px] font-bold text-neutral-600">{t('200 – 1,500 coins each', 'من 200 إلى 1,500 لكل لاعب')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      sounds.playKeyClick();
                      setWagerType('character');
                    }}
                    className={`p-3 rounded-2xl border-2 text-left cursor-pointer transition-all ${
                      wagerType === 'character'
                        ? 'bg-rose-100 border-neutral-900 shadow-[0_3px_0_0_#171717]'
                        : 'bg-neutral-50 border-neutral-300'
                    }`}
                  >
                    <Shield className="w-5 h-5 text-rose-600 mb-1" />
                    <span className="font-black text-xs text-neutral-900 block">{t('Player Card Duel', 'رهان على لاعب')}</span>
                    <span className="text-[10px] font-bold text-neutral-600">{t('Winner takes opponent card!', 'الفائز يأخذ بطاقة التاني!')}</span>
                  </button>
                </div>

                {wagerType === 'coins' ? (
                  <div className="p-3.5 bg-amber-50 border-2 border-amber-300 rounded-2xl space-y-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      {DUEL_COIN_PRESETS.map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setWagerCoins(amt)}
                          className={`px-3 py-1.5 rounded-xl border text-xs font-mono font-black cursor-pointer ${
                            wagerCoins === amt
                              ? 'bg-neutral-900 text-amber-300 border-neutral-900'
                              : 'bg-white text-neutral-900 border-neutral-300'
                          }`}
                        >
                          🪙 {amt.toLocaleString()}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-black text-neutral-800">{t('Custom (200 – 1,500):', 'مبلغ مخصص (200 – 1,500):')}</span>
                      <input
                        type="number"
                        min={MIN_DUEL_COINS}
                        max={MAX_DUEL_COINS}
                        step={50}
                        value={wagerCoins}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          if (!Number.isFinite(val)) return setWagerCoins(MIN_DUEL_COINS);
                          setWagerCoins(Math.min(MAX_DUEL_COINS, Math.max(0, Math.floor(val))));
                        }}
                        onBlur={() =>
                          setWagerCoins((prev) => Math.min(MAX_DUEL_COINS, Math.max(MIN_DUEL_COINS, Math.floor(prev || MIN_DUEL_COINS))))
                        }
                        className="w-28 px-2.5 py-1.5 bg-white border-2 border-neutral-900 rounded-xl font-mono text-xs font-black text-neutral-950 placeholder:text-neutral-500"
                      />
                    </div>
                    <p className="text-[11px] font-bold text-amber-900">
                      {t(
                        `Both players put up 🪙 ${Math.min(MAX_DUEL_COINS, Math.max(MIN_DUEL_COINS, wagerCoins)).toLocaleString()} coins (max 1,500). Winner takes 🪙 ${(Math.min(MAX_DUEL_COINS, Math.max(MIN_DUEL_COINS, wagerCoins)) * 2).toLocaleString()}!`,
                        `كل لاعب يدخل بـ 🪙 ${Math.min(MAX_DUEL_COINS, Math.max(MIN_DUEL_COINS, wagerCoins)).toLocaleString()} عملة (الحد الأقصى 1,500). الفائز يأخذ 🪙 ${(Math.min(MAX_DUEL_COINS, Math.max(MIN_DUEL_COINS, wagerCoins)) * 2).toLocaleString()}!`
                      )}
                    </p>
                  </div>
                ) : (
                  <div className="p-3.5 bg-rose-50 border-2 border-rose-300 rounded-2xl space-y-2">
                    <span className="text-xs font-black text-rose-950 block">
                      {t('Pick Your Player Card to Put on the Line:', 'اختر بطاقة لاعبك للمراهنة بها:')}
                    </span>
                    {ownedCards.length === 0 ? (
                      <p className="text-xs font-bold text-rose-700">
                        {t('You do not own any players yet. Unlock a star or open a Pack first!', 'لا تمتلك أي لاعبين بعد. افتح لاعباً أو باكة أولاً!')}
                      </p>
                    ) : (
                      <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto">
                        {ownedCards.map((card) => {
                          const count = user?.characterCounts?.[card.id] || 1;
                          const active = selectedCardId === card.id;
                          return (
                            <button
                              key={card.id}
                              type="button"
                              onClick={() => setSelectedCardId(card.id)}
                              className={`flex items-center gap-2 p-2 rounded-xl border-2 text-left cursor-pointer ${
                                active
                                  ? 'bg-neutral-900 text-amber-300 border-neutral-900'
                                  : 'bg-white text-neutral-900 border-neutral-300'
                              }`}
                            >
                              <img src={getPlayerPhotoUrl(card)} alt={card.name} className="w-8 h-8 rounded-lg object-cover object-top shrink-0" />
                              <div className="min-w-0">
                                <span className="text-[11px] font-black block truncate">{card.name}</span>
                                <span className="text-[10px] font-mono opacity-80">
                                  {count > 1 ? `×${count} · ` : ''}🪙 {card.price.toLocaleString()}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* 2. Who Chooses the Exam? */}
              <div className="space-y-2.5">
                <label className="text-xs font-black uppercase text-neutral-700 block">
                  {t('2. How Should the Exam Be Chosen?', '2. كيف يتم تحديد الامتحان بينكما؟')}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    {
                      id: 'dual-pick',
                      icon: <Handshake className="w-4 h-4" />,
                      title: t('Fair Dual-Pick', 'تحديد مشترك عادل'),
                      desc: t('You pick Math Type; Opponent picks Questions & Time', 'أنت تختار نوع الأسئلة والمنافس يختار العدد والوقت')
                    },
                    {
                      id: 'mystery-wheel',
                      icon: <Dices className="w-4 h-4" />,
                      title: t('Mystery Wheel', 'عجلة الحظ'),
                      desc: t('Server spins a random fair exam for both', 'السيرفر يختار امتحاناً عشوائياً عادلاً للطرفين')
                    },
                    {
                      id: 'challenger-pick',
                      icon: <Zap className="w-4 h-4" />,
                      title: t('Full Pick', 'اختيار المتحدي'),
                      desc: t('You set all exam rules upfront', 'أنت تحدد كل تفاصيل الامتحان')
                    }
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        sounds.playKeyClick();
                        setSelectionMode(m.id as any);
                      }}
                      className={`p-2.5 rounded-xl border-2 text-left cursor-pointer ${
                        selectionMode === m.id
                          ? 'bg-sky-100 border-neutral-900 shadow-[0_2px_0_0_#171717]'
                          : 'bg-neutral-50 border-neutral-300'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-black text-xs text-neutral-900">
                        {m.icon}
                        <span>{m.title}</span>
                      </div>
                      <p className="text-[10px] font-bold text-neutral-600 mt-1">{m.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              {/* 3. Math Topic & Difficulty (when not Mystery Wheel) */}
              {selectionMode !== 'mystery-wheel' && (
                <div className="p-3.5 bg-neutral-100 border-2 border-neutral-300 rounded-2xl space-y-3">
                  <div>
                    <span className="text-[11px] font-black text-neutral-700 block mb-1.5">
                      {t('Math Operation:', 'نوع العمليات الحسابية:')}
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {[
                        { id: 'add-sub', label: t('Add / Sub ±', 'جمع وطرح ±') },
                        { id: 'multiplication', label: t('Multiply ×', 'ضرب ×') },
                        { id: 'division', label: t('Divide ÷', 'قسمة ÷') },
                        { id: 'mixed', label: t('Mixed 🎲', 'مختلط 🎲') }
                      ].map((op) => (
                        <button
                          key={op.id}
                          type="button"
                          onClick={() => setExamType(op.id as any)}
                          className={`py-2 px-2 rounded-xl border text-xs font-black cursor-pointer ${
                            examType === op.id
                              ? 'bg-neutral-900 text-amber-300 border-neutral-900'
                              : 'bg-white text-neutral-800 border-neutral-300'
                          }`}
                        >
                          {op.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Exact Arena-Style Digits & Numbers Settings */}
                  {(examType === 'add-sub' || examType === 'mixed') && (
                    <div className="p-3 bg-white border-2 border-neutral-900 rounded-2xl space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-black text-neutral-900">
                          {t('Addition & Subtraction Settings (±)', 'إعدادات الجمع والطرح (±)')}
                        </span>
                        {examType === 'mixed' && (
                          <label className="flex items-center gap-1.5 text-[11px] font-black cursor-pointer">
                            <input
                              type="checkbox"
                              checked={mixedIncludeAddSub}
                              onChange={(e) => setMixedIncludeAddSub(e.target.checked)}
                              className="w-4 h-4 rounded border-neutral-900"
                            />
                            <span>{t('Include', 'تضمين')}</span>
                          </label>
                        )}
                      </div>

                      {(examType === 'add-sub' || mixedIncludeAddSub) && (
                        <>
                          <div className="grid grid-cols-2 gap-2.5">
                            <div>
                              <label className="flex items-center gap-1 text-[10px] font-black uppercase text-neutral-700 mb-1">
                                <Layers className="w-3 h-3 text-amber-600" />
                                {t('Rows / Numbers:', 'كم رقم (الصفوف):')}
                              </label>
                              <input
                                type="number"
                                min={2}
                                max={10}
                                value={addSubNumbers}
                                onChange={(e) => setAddSubNumbers(Math.max(2, Math.min(10, parseInt(e.target.value) || 2)))}
                                className="w-full px-3 py-1.5 bg-neutral-50 border-2 border-neutral-900 rounded-xl font-mono font-black text-sm text-neutral-950 placeholder:text-neutral-500"
                              />
                            </div>
                            <div>
                              <label className="flex items-center gap-1 text-[10px] font-black uppercase text-neutral-700 mb-1">
                                <Hash className="w-3 h-3 text-amber-600" />
                                {t('Digits Count:', 'كم ديجيت (الخانات):')}
                              </label>
                              <input
                                type="number"
                                min={1}
                                max={5}
                                value={addSubDigits}
                                onChange={(e) => setAddSubDigits(Math.max(1, Math.min(5, parseInt(e.target.value) || 1)))}
                                className="w-full px-3 py-1.5 bg-neutral-50 border-2 border-neutral-900 rounded-xl font-mono font-black text-sm text-neutral-950 placeholder:text-neutral-500"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-1.5">
                            {[
                              { id: 'simple', label: t('Simple / Direct', 'بسيط / مباشر') },
                              { id: 'friends-5', label: t('Formulas of 5', 'أصدقاء 5') },
                              { id: 'friends-10', label: t('Formulas of 10', 'أصدقاء 10') }
                            ].map((f) => (
                              <button
                                key={f.id}
                                type="button"
                                onClick={() => setAddSubFormulaMode(f.id as any)}
                                className={`py-1.5 px-1.5 rounded-xl border text-[10px] font-black cursor-pointer ${
                                  addSubFormulaMode === f.id
                                    ? 'bg-neutral-900 text-amber-300 border-neutral-900'
                                    : 'bg-neutral-50 text-neutral-800 border-neutral-300'
                                }`}
                              >
                                {f.label}
                              </button>
                            ))}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-neutral-200">
                            <label className="flex items-center gap-1.5 text-[11px] font-black cursor-pointer">
                              <input
                                type="checkbox"
                                checked={addSubDecimals}
                                onChange={(e) => setAddSubDecimals(e.target.checked)}
                                className="w-4 h-4 rounded"
                              />
                              <span>{t('Decimals (.)', 'أرقام عشرية (.)')}</span>
                            </label>
                            {addSubDecimals && (
                              <div className="flex gap-1">
                                {[1, 2, 3].map((dp) => (
                                  <button
                                    key={dp}
                                    type="button"
                                    onClick={() => setAddSubDecimalPlaces(dp)}
                                    className={`px-2 py-0.5 rounded-lg border text-[10px] font-mono font-black cursor-pointer ${
                                      addSubDecimalPlaces === dp
                                        ? 'bg-neutral-900 text-amber-300 border-neutral-900'
                                        : 'bg-neutral-100 border-neutral-300'
                                    }`}
                                  >
                                    {dp}D
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {(examType === 'multiplication' || examType === 'mixed') && (
                    <div className="p-3 bg-white border-2 border-neutral-900 rounded-2xl space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-black text-neutral-900">
                          {t('Multiplication Digits (×)', 'خانات الضرب (×)')}
                        </span>
                        {examType === 'mixed' && (
                          <label className="flex items-center gap-1.5 text-[11px] font-black cursor-pointer">
                            <input
                              type="checkbox"
                              checked={mixedIncludeMult}
                              onChange={(e) => setMixedIncludeMult(e.target.checked)}
                              className="w-4 h-4 rounded border-neutral-900"
                            />
                            <span>{t('Include', 'تضمين')}</span>
                          </label>
                        )}
                      </div>

                      {(examType === 'multiplication' || mixedIncludeMult) && (
                        <>
                          <div className="grid grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-[10px] font-black uppercase text-neutral-700 mb-1">
                                {t('1st Num Digits:', 'خانات الرقم الأول:')}
                              </label>
                              <input
                                type="number"
                                min={1}
                                max={5}
                                value={multDigits1}
                                onChange={(e) => setMultDigits1(Math.max(1, Math.min(5, parseInt(e.target.value) || 1)))}
                                className="w-full px-3 py-1.5 bg-neutral-50 border-2 border-neutral-900 rounded-xl font-mono font-black text-sm text-neutral-950 placeholder:text-neutral-500"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-black uppercase text-neutral-700 mb-1">
                                {t('2nd Num Digits:', 'خانات الرقم الثاني:')}
                              </label>
                              <input
                                type="number"
                                min={1}
                                max={5}
                                value={multDigits2}
                                onChange={(e) => setMultDigits2(Math.max(1, Math.min(5, parseInt(e.target.value) || 1)))}
                                className="w-full px-3 py-1.5 bg-neutral-50 border-2 border-neutral-900 rounded-xl font-mono font-black text-sm text-neutral-950 placeholder:text-neutral-500"
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-neutral-200">
                            <label className="flex items-center gap-1.5 text-[11px] font-black cursor-pointer">
                              <input
                                type="checkbox"
                                checked={multDecimals}
                                onChange={(e) => setMultDecimals(e.target.checked)}
                                className="w-4 h-4 rounded"
                              />
                              <span>{t('Decimals (.)', 'أرقام عشرية (.)')}</span>
                            </label>
                            {multDecimals && (
                              <div className="flex gap-1">
                                {[1, 2, 3].map((dp) => (
                                  <button
                                    key={dp}
                                    type="button"
                                    onClick={() => setMultDecimalPlaces(dp)}
                                    className={`px-2 py-0.5 rounded-lg border text-[10px] font-mono font-black cursor-pointer ${
                                      multDecimalPlaces === dp
                                        ? 'bg-neutral-900 text-amber-300 border-neutral-900'
                                        : 'bg-neutral-100 border-neutral-300'
                                    }`}
                                  >
                                    {dp}D
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {(examType === 'division' || examType === 'mixed') && (
                    <div className="p-3 bg-white border-2 border-neutral-900 rounded-2xl space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-black text-neutral-900">
                          {t('Division Digits (÷)', 'خانات القسمة (÷)')}
                        </span>
                        {examType === 'mixed' && (
                          <label className="flex items-center gap-1.5 text-[11px] font-black cursor-pointer">
                            <input
                              type="checkbox"
                              checked={mixedIncludeDiv}
                              onChange={(e) => setMixedIncludeDiv(e.target.checked)}
                              className="w-4 h-4 rounded border-neutral-900"
                            />
                            <span>{t('Include', 'تضمين')}</span>
                          </label>
                        )}
                      </div>

                      {(examType === 'division' || mixedIncludeDiv) && (
                        <>
                          <div className="grid grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-[10px] font-black uppercase text-neutral-700 mb-1">
                                {t('Dividend Digits:', 'خانات المقسوم:')}
                              </label>
                              <input
                                type="number"
                                min={2}
                                max={6}
                                value={divDividendDigits}
                                onChange={(e) => {
                                  const next = Math.max(2, Math.min(6, parseInt(e.target.value) || 2));
                                  setDivDividendDigits(next);
                                  if (divDivisorDigits >= next) setDivDivisorDigits(next - 1);
                                }}
                                className="w-full px-3 py-1.5 bg-neutral-50 border-2 border-neutral-900 rounded-xl font-mono font-black text-sm text-neutral-950 placeholder:text-neutral-500"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-black uppercase text-neutral-700 mb-1">
                                {t('Divisor Digits:', 'خانات المقسوم عليه:')}
                              </label>
                              <input
                                type="number"
                                min={1}
                                max={Math.max(1, divDividendDigits - 1)}
                                value={divDivisorDigits}
                                onChange={(e) =>
                                  setDivDivisorDigits(
                                    Math.max(1, Math.min(divDividendDigits - 1, parseInt(e.target.value) || 1))
                                  )
                                }
                                className="w-full px-3 py-1.5 bg-neutral-50 border-2 border-neutral-900 rounded-xl font-mono font-black text-sm text-neutral-950 placeholder:text-neutral-500"
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-neutral-200">
                            <label className="flex items-center gap-1.5 text-[11px] font-black cursor-pointer">
                              <input
                                type="checkbox"
                                checked={divDecimals}
                                onChange={(e) => setDivDecimals(e.target.checked)}
                                className="w-4 h-4 rounded"
                              />
                              <span>{t('Decimals (.)', 'أرقام عشرية (.)')}</span>
                            </label>
                            {divDecimals && (
                              <div className="flex gap-1">
                                {[1, 2, 3].map((dp) => (
                                  <button
                                    key={dp}
                                    type="button"
                                    onClick={() => setDivDecimalPlaces(dp)}
                                    className={`px-2 py-0.5 rounded-lg border text-[10px] font-mono font-black cursor-pointer ${
                                      divDecimalPlaces === dp
                                        ? 'bg-neutral-900 text-amber-300 border-neutral-900'
                                        : 'bg-neutral-100 border-neutral-300'
                                    }`}
                                  >
                                    {dp}D
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  )}

                    <div className="p-3 bg-white border-2 border-neutral-900 rounded-2xl space-y-3">
                      {selectionMode === 'dual-pick' && (
                        <p className="text-[11px] font-bold text-sky-700">
                          {t(
                            'Suggested Questions & Minutes (opponent can confirm or edit before starting):',
                            'الأسئلة والوقت المقترح (المنافس يقدر يأكده أو يعدله قبل البدء):'
                          )}
                        </p>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {/* Open Question Count (min 20) */}
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-black text-neutral-800 block">
                            {t('Questions Count (min 20):', 'عدد المسائل (الحد الأدنى 20):')}
                          </label>
                          <input
                            type="number"
                            min={20}
                            max={500}
                            value={questionCountStr}
                            onChange={(e) => setQuestionCountStr(e.target.value)}
                            onBlur={() => setQuestionCountStr(String(parsedQuestionCount))}
                            className="w-full px-3 py-2 bg-neutral-50 border-2 border-neutral-900 rounded-xl font-mono font-black text-sm text-neutral-950 placeholder:text-neutral-500"
                            placeholder="20"
                          />
                          <div className="flex flex-wrap gap-1">
                            {[20, 30, 50, 75, 100].map((q) => (
                              <button
                                key={q}
                                type="button"
                                onClick={() => setQuestionCountStr(String(q))}
                                className={`px-2 py-1 rounded-lg border text-[11px] font-mono font-black cursor-pointer ${
                                  parsedQuestionCount === q
                                    ? 'bg-neutral-900 text-amber-300 border-neutral-900'
                                    : 'bg-neutral-100 text-neutral-800 border-neutral-300'
                                }`}
                              >
                                {q}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Open Time Limit in Minutes */}
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-black text-neutral-800 flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-rose-600" />
                            <span>{t('Time in Minutes (0 = Open / No Limit):', 'الوقت بالدقائق (0 = وقت مفتوح):')}</span>
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={180}
                            step={0.5}
                            value={timeMinutesStr}
                            onChange={(e) => setTimeMinutesStr(e.target.value)}
                            onBlur={() => setTimeMinutesStr(String(parsedTimeMinutes))}
                            className="w-full px-3 py-2 bg-neutral-50 border-2 border-neutral-900 rounded-xl font-mono font-black text-sm text-neutral-950 placeholder:text-neutral-500"
                            placeholder="2"
                          />
                          <div className="flex flex-wrap gap-1">
                            {[
                              { val: 0, label: t('∞ Open', '∞ مفتوح') },
                              { val: 1, label: t('1m', '1د') },
                              { val: 2, label: t('2m', '2د') },
                              { val: 5, label: t('5m', '5د') },
                              { val: 10, label: t('10m', '10د') }
                            ].map((opt) => (
                              <button
                                key={opt.val}
                                type="button"
                                onClick={() => setTimeMinutesStr(String(opt.val))}
                                className={`px-2 py-1 rounded-lg border text-[11px] font-mono font-black cursor-pointer ${
                                  parsedTimeMinutes === opt.val
                                    ? 'bg-neutral-900 text-amber-300 border-neutral-900'
                                    : 'bg-neutral-100 text-neutral-800 border-neutral-300'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                </div>
              )}

              {/* Send Challenge Button */}
              <button
                type="button"
                onClick={handleSendChallenge}
                disabled={
                  (wagerType === 'coins' && (
                    (user?.coins ?? 0) < Math.min(MAX_DUEL_COINS, Math.max(MIN_DUEL_COINS, wagerCoins)) ||
                    selectedTarget.coins < Math.min(MAX_DUEL_COINS, Math.max(MIN_DUEL_COINS, wagerCoins))
                  )) ||
                  (wagerType === 'character' && (!selectedCardId || selectedTarget.unlockedCharacters.length === 0))
                }
                className="w-full py-3.5 bg-rose-500 hover:bg-rose-600 disabled:bg-neutral-200 disabled:text-neutral-400 text-white border-2 border-neutral-900 rounded-2xl font-black text-sm uppercase shadow-[0_4px_0_0_#171717] cursor-pointer flex items-center justify-center gap-2"
              >
                <Swords className="w-4 h-4" />
                <span>
                  {wagerType === 'coins' && selectedTarget.coins < Math.min(MAX_DUEL_COINS, Math.max(MIN_DUEL_COINS, wagerCoins))
                    ? t(`${selectedTarget.nickname} needs ${Math.min(MAX_DUEL_COINS, Math.max(MIN_DUEL_COINS, wagerCoins)).toLocaleString()} coins`, `${selectedTarget.nickname} لا يملك الكوينز الكافية`)
                    : wagerType === 'character' && selectedTarget.unlockedCharacters.length === 0
                    ? t(`${selectedTarget.nickname} has no player cards`, `${selectedTarget.nickname} لا يملك أي بطاقات`)
                    : t('Send 1v1 Challenge!', 'إرسال التحدي الآن!')}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
