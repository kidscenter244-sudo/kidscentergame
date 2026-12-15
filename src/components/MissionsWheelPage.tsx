import React, { useEffect, useMemo, useState } from 'react';
import confetti from 'canvas-confetti';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { CHARACTERS, getPlayerPhotoUrl } from '../data/characters';
import { sounds } from '../utils/audio';
import { Award, CheckCircle2, Clock, Crown, Flame, Gift, Shield, Sparkles, Swords, Trophy } from 'lucide-react';
import trophyHeroImg from '../assets/images/golden_trophy_vault_1797256496554.jpg';

interface MissionsWheelPageProps {
  onNavigateTab: (tab: 'training' | 'duel' | 'squad' | 'matchday' | 'packs') => void;
}

interface MissionDef {
  id: string;
  titleEn: string;
  titleAr: string;
  descEn: string;
  descAr: string;
  target: number;
  current: number;
  rewardCoins: number;
  actionTab: 'training' | 'duel' | 'squad' | 'matchday' | 'packs';
  actionLabelEn: string;
  actionLabelAr: string;
}

interface WheelSegment {
  labelEn: string;
  labelAr: string;
  coins: number;
  isMysteryCard?: boolean;
  color: string;
  textColor: string;
}

const WHEEL_SEGMENTS: WheelSegment[] = [
  { labelEn: '+150', labelAr: '+150', coins: 150, color: '#0f172a', textColor: '#f8fafc' },
  { labelEn: '+500', labelAr: '+500', coins: 500, color: '#f59e0b', textColor: '#0f172a' },
  { labelEn: '+250', labelAr: '+250', coins: 250, color: '#059669', textColor: '#ffffff' },
  { labelEn: '+1,200', labelAr: '+1,200', coins: 1200, color: '#e11d48', textColor: '#ffffff' },
  { labelEn: '+200', labelAr: '+200', coins: 200, color: '#1e293b', textColor: '#f8fafc' },
  { labelEn: 'STAR!', labelAr: 'لاعب!', coins: 150, isMysteryCard: true, color: '#8b5cf6', textColor: '#ffffff' },
  { labelEn: '+350', labelAr: '+350', coins: 350, color: '#0284c7', textColor: '#ffffff' },
  { labelEn: '+750', labelAr: '+750', coins: 750, color: '#eab308', textColor: '#0f172a' }
];

const WHEEL_COOLDOWN_MS = 6 * 60 * 60 * 1000; // 6 hours

export const MissionsWheelPage: React.FC<MissionsWheelPageProps> = ({ onNavigateTab }) => {
  const { user, claimMissionReward, recordWheelSpin } = useAuth();
  const { t } = useLanguage();

  const [spinning, setSpinning] = useState(false);
  const [wheelAngle, setWheelAngle] = useState(0);
  const [wheelPrize, setWheelPrize] = useState<{
    titleEn: string;
    titleAr: string;
    cardId?: string;
  } | null>(null);
  const [nowTs, setNowTs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowTs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const totalSolved = user?.stats?.totalSolved || 0;
  const bestStreak = user?.stats?.bestStreak || 0;
  const dailyStreak = user?.stats?.dailyStreak || 1;
  const duelWins = user?.stats?.duelWins || 0;
  const matchdayWins = user?.stats?.matchdayWins || 0;
  const unlockedCount = user?.unlockedCharacters?.length || 0;
  const filledSquadSlots = (user?.squad?.slots || []).filter(Boolean).length;
  const claimedIds = useMemo(() => new Set(user?.stats?.claimedMissionIds || []), [user?.stats?.claimedMissionIds]);

  const championPowerScore = useMemo(() => {
    return totalSolved * 2 + matchdayWins * 50 + duelWins * 60 + unlockedCount * 25 + dailyStreak * 20;
  }, [totalSolved, matchdayWins, duelWins, unlockedCount, dailyStreak]);

  const rankInfo = useMemo(() => {
    const tiers = [
      { min: 0, nameEn: 'Bronze Recruit', nameAr: 'ناشئ برونزي', nextMin: 150 },
      { min: 150, nameEn: 'Silver Striker', nameAr: 'مهاجم فضي', nextMin: 400 },
      { min: 400, nameEn: 'Gold Captain', nameAr: 'كابتن ذهبي', nextMin: 900 },
      { min: 900, nameEn: 'Elite Maestro', nameAr: 'مايسترو النخبة', nextMin: 1800 },
      { min: 1800, nameEn: 'World Legend', nameAr: 'أسطورة العالم', nextMin: 3500 },
      { min: 3500, nameEn: 'Math GOAT', nameAr: 'الأعظم في التاريخ', nextMin: 3500 }
    ];
    let current = tiers[0];
    for (const tier of tiers) {
      if (championPowerScore >= tier.min) current = tier;
    }
    const span = Math.max(1, current.nextMin - current.min);
    const pct =
      current.min === current.nextMin
        ? 100
        : Math.min(100, Math.round(((championPowerScore - current.min) / span) * 100));
    return { ...current, pct };
  }, [championPowerScore]);

  const missions = useMemo<MissionDef[]>(() => [
    {
      id: 'm_hard_solve_50',
      titleEn: 'Mental Warrior',
      titleAr: 'محارب الحساب الذهني',
      descEn: 'Solve 50 mental math problems in the Arena.',
      descAr: 'احل 50 مسألة حساب ذهني في الساحة.',
      target: 50,
      current: totalSolved,
      rewardCoins: 600,
      actionTab: 'training',
      actionLabelEn: 'Go to Arena',
      actionLabelAr: 'اذهب للساحة'
    },
    {
      id: 'm_hard_streak_12',
      titleEn: 'Unstoppable Precision',
      titleAr: 'دقة لا تُقهر',
      descEn: 'Reach a streak of 12 correct answers in a row without mistakes.',
      descAr: 'حقق 12 إجابة صحيحة متتالية بدون أي خطأ.',
      target: 12,
      current: bestStreak,
      rewardCoins: 1000,
      actionTab: 'training',
      actionLabelEn: 'Train Streak',
      actionLabelAr: 'تدرب الآن'
    },
    {
      id: 'm_hard_cards_10',
      titleEn: 'Pro Squad Scouting',
      titleAr: 'كشّاف المحترفين',
      descEn: 'Unlock 10 different football stars or managers.',
      descAr: 'افتح 10 لاعبين أو مدربين مختلفين في ناديك.',
      target: 10,
      current: unlockedCount,
      rewardCoins: 1400,
      actionTab: 'packs',
      actionLabelEn: 'Open Packs',
      actionLabelAr: 'افتح باكدج'
    },
    {
      id: 'm_hard_squad_full',
      titleEn: 'Full 11 + Manager XI',
      titleAr: 'التشكيلة الكاملة (11 + مدرب)',
      descEn: 'Fill all 11 starting positions AND hire a head coach.',
      descAr: 'املأ الـ 11 مركزاً بالكامل مع مدرب لفتح دوري الأبطال.',
      target: 12,
      current: filledSquadSlots + (user?.squad?.managerId ? 1 : 0),
      rewardCoins: 2500,
      actionTab: 'squad',
      actionLabelEn: 'Build Squad',
      actionLabelAr: 'رتب التشكيلة'
    },
    {
      id: 'm_hard_ucl_2',
      titleEn: 'Champions League Conqueror',
      titleAr: 'بطل دوري الأبطال مرتين',
      descEn: 'Win 2 full 16-team Champions League tournaments.',
      descAr: 'تُوج بلقب دوري الأبطال (16 فريقاً) مرتين.',
      target: 2,
      current: matchdayWins,
      rewardCoins: 4000,
      actionTab: 'matchday',
      actionLabelEn: 'Play UCL',
      actionLabelAr: 'العب دوري الأبطال'
    },
    {
      id: 'm_hard_duel_5',
      titleEn: '1v1 Arena Gladiator',
      titleAr: 'أسطورة المواجهات 1 ضد 1',
      descEn: 'Win 5 live 1v1 Duels against real opponents.',
      descAr: 'انتصر في 5 تحديات 1 ضد 1 مباشرة ضد منافسين.',
      target: 5,
      current: duelWins,
      rewardCoins: 2200,
      actionTab: 'duel',
      actionLabelEn: 'Enter 1v1',
      actionLabelAr: 'تحدي 1 ضد 1'
    },
    {
      id: 'm_hard_solve_250',
      titleEn: 'Grandmaster Calculator',
      titleAr: 'عبقري المئتين وخمسين',
      descEn: 'Solve 250 total math problems across your career.',
      descAr: 'أكمل حل 250 مسألة حساب ذهني إجمالاً.',
      target: 250,
      current: totalSolved,
      rewardCoins: 3000,
      actionTab: 'training',
      actionLabelEn: 'Keep Solving',
      actionLabelAr: 'واصل التدريب'
    },
    {
      id: 'm_hard_cards_25',
      titleEn: 'World Galáctico Club',
      titleAr: 'نادي الأساطير العالمي',
      descEn: 'Collect 25 players or managers in your club locker.',
      descAr: 'اجمع 25 بطاقة لاعب أو مدرب في خزنة ناديك.',
      target: 25,
      current: unlockedCount,
      rewardCoins: 5000,
      actionTab: 'packs',
      actionLabelEn: 'Get More Stars',
      actionLabelAr: 'اجمع النجوم'
    }
  ], [totalSolved, bestStreak, unlockedCount, filledSquadSlots, user?.squad?.managerId, matchdayWins, duelWins]);

  const lastSpinTs = user?.stats?.lastWheelSpinAt ? new Date(user.stats.lastWheelSpinAt).getTime() : 0;
  const remainingMs = Math.max(0, lastSpinTs + WHEEL_COOLDOWN_MS - nowTs);
  const canSpin = !spinning && remainingMs === 0;

  const formatCooldown = (ms: number) => {
    const totalSec = Math.ceil(ms / 1000);
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const handleSpinWheel = () => {
    if (!canSpin) return;
    sounds.playKeyClick();
    setSpinning(true);
    setWheelPrize(null);

    const winIndex = Math.floor(Math.random() * WHEEL_SEGMENTS.length);
    const segAngle = 360 / WHEEL_SEGMENTS.length;
    // Top pointer is at 0deg; align center of winning segment to top
    const targetSegmentCenter = winIndex * segAngle + segAngle / 2;
    const extraTurns = 360 * 6;
    const nextAngle = wheelAngle - (wheelAngle % 360) + extraTurns + (360 - targetSegmentCenter);
    setWheelAngle(nextAngle);

    window.setTimeout(() => {
      const segment = WHEEL_SEGMENTS[winIndex];
      let droppedCardId: string | undefined;
      if (segment.isMysteryCard) {
        const pool = CHARACTERS.filter((c) => c.price <= 6000 && c.category !== 'manager');
        const pick = pool[Math.floor(Math.random() * pool.length)];
        droppedCardId = pick?.id;
      }

      recordWheelSpin(segment.coins, droppedCardId);
      sounds.playUnlock();
      confetti({ particleCount: 80, spread: 70, origin: { y: 0.6 } });

      if (droppedCardId) {
        const card = CHARACTERS.find((c) => c.id === droppedCardId);
        setWheelPrize({
          titleEn: `Mystery Star Unlocked: ${card?.name || droppedCardId} + ${segment.coins} Coins!`,
          titleAr: `مبروك! ربحت بطاقة ${card?.name || droppedCardId} + ${segment.coins} عملة!`,
          cardId: droppedCardId
        });
      } else {
        setWheelPrize({
          titleEn: `Wheel Bonus: +${segment.coins.toLocaleString()} Coins added!`,
          titleAr: `مبروك! ربحت +${segment.coins.toLocaleString()} عملة ذهبية!`
        });
      }
      setSpinning(false);
    }, 3300);
  };

  const handleClaim = (m: MissionDef) => {
    sounds.playCoin();
    const ok = claimMissionReward(m.id, m.rewardCoins);
    if (ok) {
      confetti({ particleCount: 55, spread: 60, origin: { y: 0.7 } });
    }
  };

  const prizeCard = wheelPrize?.cardId ? CHARACTERS.find((c) => c.id === wheelPrize.cardId) : null;

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Trophy Vault Hero Banner */}
      <div className="relative rounded-3xl border-3 border-neutral-900 dark:border-amber-500/40 overflow-hidden shadow-[0_8px_0_0_#171717] dark:shadow-[0_10px_30px_rgba(0,0,0,0.5)] bg-slate-900 text-white">
        <img
          src={trophyHeroImg}
          alt={t('Golden Trophy Vault & Daily Rewards', 'خزنة الكؤوس والمهام اليومية')}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-50"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/95 via-slate-950/80 to-amber-950/65" />

        <div className="relative z-10 p-6 sm:p-8 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-bold text-amber-300 tracking-wide">
              {t('Champion Vault · Spin Wheel & Career Missions', 'مركز الجوائز · عجلة الحظ والمهام البطولية')}
            </p>
            <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-balance">
              {t('Spin for Bonus Coins & Claim Trophy Rewards', 'لف عجلة الحظ واجمع مكافآت المهام والبطولات')}
            </h1>
            <p className="text-xs sm:text-sm text-slate-200 font-medium">
              {t(
                'Level up your Champion Rank by solving problems, winning Matchday Cup ties, and building your Starting XI.',
                'ارفع رتبتك من ناشئ حتى أعظم لاعب في التاريخ عبر التدريب، التحديات، والفوز بكأس التشكيلة.'
              )}
            </p>
          </div>

          {/* Champion Rank Card */}
          <div className="bg-slate-900/90 border-2 border-amber-400/70 rounded-2xl p-4 min-w-[260px] w-full lg:w-auto space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                <Crown className="w-4 h-4" />
                <span>{t('Champion Rank', 'رتبة البطل')}</span>
              </span>
              <span className="font-mono text-xs font-black text-white">{championPowerScore} PTS</span>
            </div>
            <p className="text-lg font-black text-white">{t(rankInfo.nameEn, rankInfo.nameAr)}</p>
            <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden border border-slate-700">
              <div
                className="h-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-300"
                style={{ width: `${rankInfo.pct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Main 2-Column Workspace: Lucky Spin Wheel + Career Missions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT: Lucky Spin Wheel */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border-3 border-neutral-900 dark:border-slate-700 rounded-3xl p-5 sm:p-6 shadow-[0_8px_0_0_#171717] dark:shadow-none space-y-5 flex flex-col items-center">
          <div className="w-full flex items-center justify-between gap-2">
            <h2 className="text-lg sm:text-xl font-black text-neutral-900 dark:text-white flex items-center gap-2">
              <Gift className="w-5 h-5 text-amber-500" />
              <span>{t('Lucky Champion Wheel', 'عجلة الحظ اليومية')}</span>
            </h2>
            <span className="text-xs font-mono font-bold text-neutral-500 dark:text-slate-400">
              {canSpin ? t('READY', 'جاهزة') : formatCooldown(remainingMs)}
            </span>
          </div>

          {/* SVG Wheel with Top Pointer */}
          <div className="relative w-64 h-64 sm:w-72 sm:h-72 flex items-center justify-center my-2">
            {/* Pointer Triangle */}
            <div className="absolute -top-2 left-1/2 -translate-x-1/2 z-20 w-0 h-0 border-l-[12px] border-l-transparent border-r-[12px] border-r-transparent border-t-[22px] border-t-amber-400 drop-shadow-[0_2px_2px_rgba(0,0,0,0.6)]" />

            <div
              className="w-full h-full rounded-full border-4 border-neutral-900 dark:border-amber-400 shadow-xl overflow-hidden"
              style={{
                transform: `rotate(${wheelAngle}deg)`,
                transition: spinning ? 'transform 3.2s cubic-bezier(0.16, 1, 0.3, 1)' : 'none'
              }}
            >
              <svg viewBox="0 0 200 200" className="w-full h-full">
                {WHEEL_SEGMENTS.map((seg, i) => {
                  const total = WHEEL_SEGMENTS.length;
                  const slice = (2 * Math.PI) / total;
                  const startAngle = i * slice - Math.PI / 2;
                  const endAngle = startAngle + slice;
                  const x1 = 100 + 100 * Math.cos(startAngle);
                  const y1 = 100 + 100 * Math.sin(startAngle);
                  const x2 = 100 + 100 * Math.cos(endAngle);
                  const y2 = 100 + 100 * Math.sin(endAngle);
                  const midAngle = startAngle + slice / 2;
                  const tx = 100 + 64 * Math.cos(midAngle);
                  const ty = 100 + 64 * Math.sin(midAngle);
                  const degRot = (midAngle * 180) / Math.PI + 90;

                  return (
                    <g key={i}>
                      <path
                        d={`M100,100 L${x1},${y1} A100,100 0 0,1 ${x2},${y2} Z`}
                        fill={seg.color}
                        stroke="#0f172a"
                        strokeWidth="1.5"
                      />
                      <text
                        x={tx}
                        y={ty}
                        fill={seg.textColor}
                        fontSize="11"
                        fontWeight="900"
                        textAnchor="middle"
                        dominantBaseline="middle"
                        transform={`rotate(${degRot}, ${tx}, ${ty})`}
                      >
                        {t(seg.labelEn, seg.labelAr)}
                      </text>
                    </g>
                  );
                })}
                <circle cx="100" cy="100" r="18" fill="#fbbf24" stroke="#0f172a" strokeWidth="3" />
                <text x="100" y="102" textAnchor="middle" dominantBaseline="middle" fontSize="13">
                  ⚽
                </text>
              </svg>
            </div>
          </div>

          {wheelPrize && (
            <div className="w-full p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border-2 border-emerald-500 text-emerald-950 dark:text-emerald-200 flex items-center gap-3">
              {prizeCard && (
                <img
                  src={getPlayerPhotoUrl(prizeCard)}
                  alt={prizeCard.name}
                  referrerPolicy="no-referrer"
                  className="w-11 h-12 rounded-xl object-cover object-top border border-neutral-900 shrink-0"
                />
              )}
              <span className="text-xs font-black">{t(wheelPrize.titleEn, wheelPrize.titleAr)}</span>
            </div>
          )}

          <button
            type="button"
            disabled={!canSpin}
            onClick={handleSpinWheel}
            className="w-full py-3.5 bg-amber-400 hover:bg-amber-300 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-500 text-neutral-950 border-3 border-neutral-900 dark:border-slate-600 rounded-2xl font-black text-sm flex items-center justify-center gap-2 cursor-pointer shadow-[0_4px_0_0_#171717] active:translate-y-0.5 transition-all"
          >
            {spinning ? (
              <span>{t('Spinning...', 'جاري السحب...')}</span>
            ) : canSpin ? (
              <>
                <Sparkles className="w-4 h-4" />
                <span>{t('Spin Free Wheel Now!', 'لف العجلة المجانية الآن!')}</span>
              </>
            ) : (
              <>
                <Clock className="w-4 h-4" />
                <span>{t(`Next Spin in ${formatCooldown(remainingMs)}`, `اللفة القادمة خلال ${formatCooldown(remainingMs)}`)}</span>
              </>
            )}
          </button>
        </div>

        {/* RIGHT: Missions List */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border-3 border-neutral-900 dark:border-slate-700 rounded-3xl p-5 sm:p-6 shadow-[0_8px_0_0_#171717] dark:shadow-none space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg sm:text-xl font-black text-neutral-900 dark:text-white flex items-center gap-2">
              <Trophy className="w-5 h-5 text-emerald-500" />
              <span>{t('Champion Missions & Bounties', 'مهام وجوائز الأبطال')}</span>
            </h2>
            <span className="text-xs font-mono font-bold text-neutral-500 dark:text-slate-400">
              {claimedIds.size}/{missions.length} {t('Claimed', 'مكتمل')}
            </span>
          </div>

          <div className="space-y-3">
            {missions.map((m) => {
              const completed = m.current >= m.target;
              const claimed = claimedIds.has(m.id);
              const pct = Math.min(100, Math.round((m.current / m.target) * 100));

              return (
                <div
                  key={m.id}
                  className={`p-4 rounded-2xl border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                    claimed
                      ? 'bg-slate-50 dark:bg-slate-800/40 border-neutral-200 dark:border-slate-800 opacity-75'
                      : completed
                      ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-500'
                      : 'bg-slate-50 dark:bg-slate-800/70 border-neutral-200 dark:border-slate-700'
                  }`}
                >
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-black text-sm text-neutral-900 dark:text-white truncate">
                        {t(m.titleEn, m.titleAr)}
                      </h3>
                      <span className="font-mono text-xs font-black text-amber-600 dark:text-amber-400 shrink-0">
                        🪙 +{m.rewardCoins.toLocaleString()}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-neutral-600 dark:text-slate-300">
                      {t(m.descEn, m.descAr)}
                    </p>
                    <div className="flex items-center gap-2 pt-1">
                      <div className="flex-1 h-2 bg-neutral-200 dark:bg-slate-700 rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${
                            completed ? 'bg-emerald-500' : 'bg-amber-400'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="font-mono text-[11px] font-bold text-neutral-700 dark:text-slate-300 shrink-0">
                        {Math.min(m.current, m.target)}/{m.target}
                      </span>
                    </div>
                  </div>

                  <div className="shrink-0">
                    {claimed ? (
                      <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300 text-xs font-black">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{t('Claimed', 'تم الاستلام')}</span>
                      </span>
                    ) : completed ? (
                      <button
                        type="button"
                        onClick={() => handleClaim(m)}
                        className="w-full sm:w-auto px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-neutral-950 border-2 border-neutral-900 rounded-xl font-black text-xs cursor-pointer shadow-[0_3px_0_0_#171717] active:translate-y-0.5 whitespace-nowrap"
                      >
                        {t('Claim Reward', 'استلام الجائزة')}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          sounds.playKeyClick();
                          onNavigateTab(m.actionTab);
                        }}
                        className="w-full sm:w-auto px-3.5 py-2 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-neutral-900 dark:text-slate-100 border-2 border-neutral-900 dark:border-slate-600 rounded-xl font-black text-xs cursor-pointer whitespace-nowrap"
                      >
                        {t(m.actionLabelEn, m.actionLabelAr)}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Trophy Showcase Strip */}
      <div className="bg-white dark:bg-slate-900 border-3 border-neutral-900 dark:border-slate-700 rounded-3xl p-5 sm:p-6 shadow-[0_8px_0_0_#171717] dark:shadow-none">
        <h3 className="text-base font-black text-neutral-900 dark:text-white mb-4 flex items-center gap-2">
          <Award className="w-5 h-5 text-amber-500" />
          <span>{t('Trophy & Milestone Badges', 'خزانة الكؤوس والأوسمة')}</span>
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            {
              icon: Trophy,
              labelEn: 'Cup Winner',
              labelAr: 'بطل الكأس',
              unlocked: matchdayWins >= 1,
              stat: `${matchdayWins} ${t('Wins', 'فوز')}`
            },
            {
              icon: Swords,
              labelEn: '1v1 Champion',
              labelAr: 'بطل المواجهة',
              unlocked: duelWins >= 1,
              stat: `${duelWins} ${t('Wins', 'فوز')}`
            },
            {
              icon: Flame,
              labelEn: 'On Fire Streak',
              labelAr: 'سلسلة مشتعلة',
              unlocked: dailyStreak >= 3,
              stat: `${dailyStreak}d`
            },
            {
              icon: Shield,
              labelEn: 'Full XI Squad',
              labelAr: 'تشكيلة مكتملة',
              unlocked: filledSquadSlots >= 11,
              stat: `${filledSquadSlots}/11`
            }
          ].map((b, idx) => {
            const Icon = b.icon;
            return (
              <div
                key={idx}
                className={`p-4 rounded-2xl border-2 text-center space-y-1.5 ${
                  b.unlocked
                    ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-400 text-neutral-900 dark:text-amber-200'
                    : 'bg-slate-50 dark:bg-slate-800/50 border-neutral-200 dark:border-slate-800 text-neutral-400 dark:text-slate-500'
                }`}
              >
                <Icon className={`w-7 h-7 mx-auto ${b.unlocked ? 'text-amber-500' : 'text-neutral-400 dark:text-slate-600'}`} />
                <p className="font-black text-xs">{t(b.labelEn, b.labelAr)}</p>
                <p className="font-mono text-[11px] font-bold">{b.stat}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
