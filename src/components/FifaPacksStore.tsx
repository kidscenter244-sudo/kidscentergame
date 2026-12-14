import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { CHARACTERS, getPlayerPhotoUrl } from '../data/characters';
import { CharacterItem } from '../types';
import { sounds } from '../utils/audio';
import { PackageOpen, Sparkles, Eye, Trophy, Check, Coins, X } from 'lucide-react';
import confetti from 'canvas-confetti';

interface PackTierConfig {
  id: string;
  nameEn: string;
  nameAr: string;
  subtitleEn: string;
  subtitleAr: string;
  price: number;
  minPrice: number;
  maxPrice: number;
  gradient: string;
  borderAccent: string;
  badgeColor: string;
  emoji: string;
  isManagerPack?: boolean;
}

const PACK_TIERS: PackTierConfig[] = [
  {
    id: 'managers-elite',
    nameEn: 'Head Coaches & Managers Pack',
    nameAr: 'باكة المدربين الأسطورية',
    subtitleEn: 'ONLY the 5 Top Football Managers! Equip one in the Manager slot of your 11-Player Squad!',
    subtitleAr: 'الـ 5 مدربين فقط (من الأغلى للأرخص)! ضع مدربك في خانة المدرب بتشكيلة الـ 11 لاعب!',
    price: 27000,
    minPrice: 18000,
    maxPrice: 45000,
    gradient: 'from-emerald-800 via-teal-900 to-neutral-950',
    borderAccent: 'border-emerald-400',
    badgeColor: 'bg-emerald-400 text-neutral-950',
    emoji: '👔',
    isManagerPack: true
  },
  {
    id: 'bronze-starter',
    nameEn: 'Bronze Starter Pack',
    nameAr: 'باكة البداية البرونزية',
    subtitleEn: 'Affordable pack packed with Rising Stars & early Epic talent',
    subtitleAr: 'باكة اقتصادية تضم النجوم الصاعدين وبدايات الفئة الملحمية',
    price: 6500,
    minPrice: 8000,
    maxPrice: 22000,
    gradient: 'from-amber-800 via-orange-900 to-neutral-900',
    borderAccent: 'border-amber-600',
    badgeColor: 'bg-amber-600 text-white',
    emoji: '🥉'
  },
  {
    id: 'silver-pro',
    nameEn: 'Silver Pro Pack',
    nameAr: 'باكة المحترفين الفضية',
    subtitleEn: 'High-value Epic superstars with a chance at 44K Wonderkids',
    subtitleAr: 'نجوم ملحميون أقوياء مع فرصة لسحب لاعبين حتى 44 ألف',
    price: 14000,
    minPrice: 12000,
    maxPrice: 44000,
    gradient: 'from-slate-600 via-slate-800 to-neutral-950',
    borderAccent: 'border-slate-300',
    badgeColor: 'bg-slate-200 text-neutral-900',
    emoji: '🥈'
  },
  {
    id: 'gold-elite',
    nameEn: 'Gold Elite Pack',
    nameAr: 'باكة النخبة الذهبية',
    subtitleEn: 'Guaranteed 18K+ star, heavy Legendary odds & Mythic surprise',
    subtitleAr: 'نجم مضمون فوق 18 ألف وفرص كبيرة للأساطير والميثيك',
    price: 26000,
    minPrice: 18000,
    maxPrice: 80000,
    gradient: 'from-yellow-500 via-amber-600 to-neutral-900',
    borderAccent: 'border-yellow-300',
    badgeColor: 'bg-yellow-300 text-neutral-950',
    emoji: '🥇'
  },
  {
    id: 'champions-icon',
    nameEn: 'Champions Walkout Pack',
    nameAr: 'باكة الأبطال الأيقونية',
    subtitleEn: 'Guaranteed 30K+ Icon or Ballon d’Or contender every open!',
    subtitleAr: 'لاعب أيقوني فوق 30 ألف مضمون في كل فتحة مع فرص الكرة الذهبية!',
    price: 52000,
    minPrice: 30000,
    maxPrice: 115000,
    gradient: 'from-sky-500 via-indigo-700 to-neutral-950',
    borderAccent: 'border-sky-300',
    badgeColor: 'bg-sky-300 text-neutral-950',
    emoji: '💎'
  },
  {
    id: 'goat-ultimate',
    nameEn: "Ballon d'Or GOAT Pack",
    nameAr: 'باكة الكرة الذهبية القصوى',
    subtitleEn: 'ONLY All-Time Legends & Ballon d’Or Kings (48K – 175K)!',
    subtitleAr: 'أساطير التاريخ والكرة الذهبية فقط (من 48 ألف حتى 175 ألف)!',
    price: 95000,
    minPrice: 48000,
    maxPrice: 175000,
    gradient: 'from-amber-400 via-rose-600 to-neutral-950',
    borderAccent: 'border-amber-300',
    badgeColor: 'bg-amber-400 text-neutral-950',
    emoji: '👑'
  }
];

function getPackPoolWithWeights(pack: PackTierConfig): { char: CharacterItem; weight: number; chancePct: number }[] {
  const pool = CHARACTERS.filter((c) => {
    if (pack.isManagerPack) return c.category === 'manager';
    return c.category !== 'manager' && c.price >= pack.minPrice && c.price <= pack.maxPrice;
  });
  const span = Math.max(1, pack.maxPrice - pack.minPrice);
  const raw = pool.map((char) => {
    // Lower-priced players in the pack are more common; top-end jackpots are rarer
    const normalized = (char.price - pack.minPrice) / span; // 0..1
    const weight = Math.max(4, Math.round(100 * Math.pow(1 - normalized * 0.85, 2.2)));
    return { char, weight };
  });
  const totalWeight = raw.reduce((sum, item) => sum + item.weight, 0);
  return raw
    .map((item) => ({
      ...item,
      chancePct: Number(((item.weight / Math.max(1, totalWeight)) * 100).toFixed(1))
    }))
    .sort((a, b) => b.char.price - a.char.price);
}

function rollFromPack(pack: PackTierConfig): CharacterItem {
  const weighted = getPackPoolWithWeights(pack);
  const total = weighted.reduce((s, item) => s + item.weight, 0);
  let r = Math.random() * total;
  for (const item of weighted) {
    r -= item.weight;
    if (r <= 0) return item.char;
  }
  return weighted[0].char;
}

export const FifaPacksStore: React.FC = () => {
  const { user, spendCoins, grantCharacterCopy, equipCharacter, sellCharacter } = useAuth();
  const { t, lang } = useLanguage();

  const [openingPack, setOpeningPack] = useState<PackTierConfig | null>(null);
  const [revealedPull, setRevealedPull] = useState<{
    char: CharacterItem;
    pack: PackTierConfig;
    newCount: number;
    soldAlready?: boolean;
  } | null>(null);
  const [inspectPack, setInspectPack] = useState<PackTierConfig | null>(null);

  const packPools = useMemo(() => {
    const map: Record<string, ReturnType<typeof getPackPoolWithWeights>> = {};
    for (const p of PACK_TIERS) {
      map[p.id] = getPackPoolWithWeights(p);
    }
    return map;
  }, []);

  const handleOpenPack = (pack: PackTierConfig) => {
    if (openingPack || (user?.coins ?? 0) < pack.price) {
      sounds.playWrong();
      return;
    }
    sounds.playKeyClick();
    const ok = spendCoins(pack.price);
    if (!ok) return;

    setOpeningPack(pack);
    setRevealedPull(null);

    const prevCount =
      user?.characterCounts?.[CHARACTERS[0]?.id] !== undefined
        ? user.characterCounts
        : undefined;
    void prevCount;

    const pulled = rollFromPack(pack);
    const existingCount =
      user?.characterCounts?.[pulled.id] ?? (user?.unlockedCharacters.includes(pulled.id) ? 1 : 0);

    window.setTimeout(() => {
      grantCharacterCopy(pulled.id);
      setOpeningPack(null);
      setRevealedPull({
        char: pulled,
        pack,
        newCount: existingCount + 1
      });
      if (pulled.price >= 44000) {
        sounds.playVictoryFanfare();
      } else {
        sounds.playUnlock();
      }
      try {
        confetti({
          particleCount: pulled.price >= 44000 ? 120 : 75,
          spread: 80,
          origin: { y: 0.55 },
          colors: ['#fbbf24', '#f59e0b', '#ffffff', '#10b981', '#e11d48']
        });
      } catch {}
    }, 1000);
  };

  const handleQuickSellPull = () => {
    if (!revealedPull || revealedPull.soldAlready) return;
    const res = sellCharacter(revealedPull.char.id);
    if (res.sold) {
      sounds.playCoin();
      setRevealedPull({
        ...revealedPull,
        newCount: res.remainingCount,
        soldAlready: true
      });
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-neutral-900 via-amber-950 to-neutral-900 border-3 border-neutral-900 rounded-3xl p-6 sm:p-8 shadow-[0_8px_0_0_#171717] text-white flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-400 text-neutral-950 rounded-xl text-xs font-black uppercase">
            <PackageOpen className="w-3.5 h-3.5" />
            <span>{t('FIFA-Style Ultimate Packs', 'نظام الباكات الأسطوري')}</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-black tracking-tight">
            {t('Star Player Packs Store 📦✨', 'متجر باكات النجوم 📦✨')}
          </h1>
          <p className="text-xs sm:text-sm font-semibold text-neutral-300 max-w-xl">
            {t(
              'Open packs from Bronze to Ballon d’Or GOAT! Pack prices match the stars inside. Duplicate pulls stack in your locker (×2, ×3) and can be sold for 50% coins!',
              'افتح باكات من البرونزية حتى باكة الكرة الذهبية! سعر كل باكة على حسب قوة اللاعبين بداخلها. اللاعب المكرر يتجمع في خزنتك (×2) أو تقدر تبيعه بنص سعره!'
            )}
          </p>
        </div>

        <div className="px-4 py-2.5 bg-neutral-800 border-2 border-amber-400 rounded-2xl flex items-center gap-2 font-mono font-black text-amber-400 shrink-0">
          <span className="text-xs text-neutral-300 uppercase">{t('Balance:', 'رصيدك:')}</span>
          <span className="text-lg text-white" dir="ltr">🪙 {(user?.coins ?? 0).toLocaleString()}</span>
        </div>
      </div>

      {/* Pack Tiers Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {PACK_TIERS.map((pack) => {
          const pool = packPools[pack.id] || [];
          const previewStars = pool.slice(0, 4);
          const canAfford = (user?.coins ?? 0) >= pack.price;

          return (
            <div
              key={pack.id}
              className={`relative bg-gradient-to-br ${pack.gradient} border-3 border-neutral-900 rounded-3xl p-5 text-white shadow-[0_8px_0_0_#171717] flex flex-col justify-between gap-4 overflow-hidden`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className={`inline-block px-2.5 py-0.5 rounded-lg text-[10px] font-black uppercase ${pack.badgeColor}`}>
                      {pack.emoji}{' '}
                      {pack.isManagerPack
                        ? t(`${pool.length} Managers Inside`, `${pool.length} مدربين بالداخل`)
                        : t(`${pool.length} Stars Inside`, `${pool.length} نجم بالداخل`)}
                    </span>
                    <h2 className="text-xl font-black mt-1.5 leading-tight">
                      {lang === 'ar' ? pack.nameAr : pack.nameEn}
                    </h2>
                  </div>
                  <div className="bg-black/40 border border-white/20 rounded-xl px-2.5 py-1 text-right font-mono shrink-0" dir="ltr">
                    <span className="text-[9px] text-neutral-300 block uppercase">{t('Value Range', 'القيمة')}</span>
                    <span className="text-xs font-black text-amber-300">
                      {(pack.minPrice / 1000).toFixed(1).replace('.0', '')}K – {(pack.maxPrice / 1000).toFixed(0)}K
                    </span>
                  </div>
                </div>

                <p className="text-xs font-semibold text-neutral-200 leading-relaxed">
                  {lang === 'ar' ? pack.subtitleAr : pack.subtitleEn}
                </p>

                {/* Top Featured Stars Inside Preview */}
                <div className="bg-black/30 border border-white/15 rounded-2xl p-2.5">
                  <span className="text-[10px] font-black uppercase text-amber-300 block mb-2">
                    {pack.isManagerPack
                      ? t('Managers Inside (High → Low):', 'المدربون بالداخل (من الأغلى للأرخص):')
                      : t('Top Featured Stars Inside:', 'أقوى النجوم داخل الباكة:')}
                  </span>
                  <div className="grid grid-cols-4 gap-2">
                    {previewStars.map(({ char }) => (
                      <div key={char.id} className="text-center">
                        <div className="w-full aspect-square rounded-xl overflow-hidden border border-amber-400/60 bg-neutral-900">
                          <img
                            src={getPlayerPhotoUrl(char)}
                            alt={char.name}
                            loading="lazy"
                            className="w-full h-full object-cover object-top"
                          />
                        </div>
                        <span className="text-[9px] font-black text-white block truncate mt-1">{char.name.split(' ')[0]}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <button
                  onClick={() => handleOpenPack(pack)}
                  disabled={!canAfford || !!openingPack}
                  className={`w-full py-3.5 rounded-2xl border-2 border-neutral-900 font-black text-sm uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-all ${
                    canAfford
                      ? 'bg-amber-400 hover:bg-amber-300 text-neutral-950 shadow-[0_4px_0_0_#000000] active:translate-y-0.5'
                      : 'bg-neutral-700 text-neutral-400 cursor-not-allowed'
                  }`}
                >
                  <PackageOpen className="w-4 h-4" />
                  <span dir="ltr">
                    {canAfford
                      ? `${t('Open Pack', 'فتح الباكة')} • 🪙 ${pack.price.toLocaleString()}`
                      : `${t('Need', 'تحتاج')} 🪙 ${(pack.price - (user?.coins ?? 0)).toLocaleString()}`}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    sounds.playKeyClick();
                    setInspectPack(pack);
                  }}
                  className="w-full py-2 bg-white/10 hover:bg-white/20 text-white border border-white/20 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{t('View All Players & Odds', 'عرض كل اللاعبين ونسب الظهور')}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* WALKOUT OPENING ANIMATION OVERLAY */}
      {openingPack && (
        <div className="fixed inset-0 z-50 bg-neutral-950/90 flex items-center justify-center p-4">
          <div className="text-center space-y-5 animate-pulse">
            <div className="w-36 h-48 mx-auto rounded-3xl bg-gradient-to-br from-amber-400 via-yellow-300 to-amber-600 border-4 border-white shadow-[0_0_60px_rgba(251,191,36,0.8)] flex flex-col items-center justify-center animate-bounce">
              <span className="text-6xl">{openingPack.emoji}</span>
              <span className="text-xs font-black text-neutral-950 mt-2 uppercase px-2">
                {lang === 'ar' ? openingPack.nameAr : openingPack.nameEn}
              </span>
            </div>
            <h2 className="text-2xl font-black text-amber-300">
              {t('Opening Pack... Walkout Incoming!', 'جاري فتح الباكة... ترقّب النجم!')}
            </h2>
          </div>
        </div>
      )}

      {/* REVEAL MODAL */}
      {revealedPull && (
        <div className="fixed inset-0 z-50 bg-neutral-950/85 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-md bg-neutral-900 border-4 border-amber-400 rounded-3xl p-6 text-white shadow-[0_0_50px_rgba(251,191,36,0.45)] text-center space-y-5 my-auto animate-in zoom-in-95 duration-200">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-400 text-neutral-950 rounded-xl text-xs font-black uppercase">
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {revealedPull.soldAlready
                  ? t('Sold for 50% Coins!', 'تم البيع بنصف السعر!')
                  : revealedPull.newCount > 1
                  ? t(`DUPLICATE PULLED! Now ×${revealedPull.newCount}`, `لاعب مكرر! أصبح لديك ×${revealedPull.newCount}`)
                  : t('NEW STAR UNLOCKED!', 'تم فتح نجم جديد!')}
              </span>
            </div>

            <div className="relative w-48 h-60 mx-auto rounded-3xl overflow-hidden border-4 border-amber-300 shadow-2xl bg-neutral-950">
              <img
                src={getPlayerPhotoUrl(revealedPull.char)}
                alt={revealedPull.char.name}
                className="w-full h-full object-cover object-top"
              />
              <div className="absolute top-2.5 left-2.5 bg-neutral-950/90 border border-amber-400 px-2 py-1 rounded-xl font-mono text-sm font-black text-amber-300">
                {Math.min(
                  99,
                  Math.round(
                    (revealedPull.char.stats.speed +
                      revealedPull.char.stats.power +
                      revealedPull.char.stats.focus) /
                      3
                  )
                )}{' '}
                OVR
              </div>
              {revealedPull.char.hasBallonDor && (
                <div className="absolute top-2.5 right-2.5 bg-amber-400 text-neutral-950 p-1.5 rounded-xl border border-neutral-900">
                  <Trophy className="w-4 h-4 fill-neutral-950" />
                </div>
              )}
            </div>

            <div>
              <span className="text-xs font-black uppercase text-amber-400">{revealedPull.char.tier} Tier</span>
              <h2 className="text-3xl font-black text-white mt-0.5">{revealedPull.char.name}</h2>
              <p className="text-xs font-bold text-neutral-400 mt-0.5">{revealedPull.char.title}</p>
              <span className="inline-block mt-2 px-3 py-1 bg-neutral-800 border border-neutral-700 rounded-xl font-mono text-xs font-black text-amber-300" dir="ltr">
                {t('Store Value:', 'سعره بالمتجر:')} 🪙 {revealedPull.char.price.toLocaleString()}
              </span>
            </div>

            <div className="space-y-2.5">
              {!revealedPull.soldAlready && (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    onClick={() => {
                      sounds.playCorrect();
                      equipCharacter(revealedPull.char.id);
                      setRevealedPull(null);
                    }}
                    className="py-3 bg-emerald-400 hover:bg-emerald-500 text-neutral-950 border-2 border-neutral-900 rounded-2xl font-black text-xs uppercase flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-4 h-4 stroke-[3]" />
                    <span>{t('Equip Now', 'تجهيز الآن')}</span>
                  </button>

                  <button
                    onClick={handleQuickSellPull}
                    className="py-3 bg-rose-500 hover:bg-rose-600 text-white border-2 border-neutral-900 rounded-2xl font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Coins className="w-4 h-4" />
                    <span dir="ltr">
                      {t('Sell 50%', 'بيع 50%')}: +{Math.floor(revealedPull.char.price / 2).toLocaleString()}
                    </span>
                  </button>
                </div>
              )}

              <button
                onClick={() => {
                  sounds.playKeyClick();
                  setRevealedPull(null);
                }}
                className="w-full py-3 bg-white hover:bg-neutral-200 text-neutral-950 rounded-2xl font-black text-xs uppercase cursor-pointer"
              >
                {t('Keep & Continue', 'حفظ ومتابعة')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* INSPECT PACK ODDS MODAL */}
      {inspectPack && (
        <div className="fixed inset-0 z-50 bg-neutral-900/75 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-lg bg-white border-3 border-neutral-900 rounded-3xl shadow-[0_12px_0_0_#171717] overflow-hidden my-auto">
            <div className="bg-neutral-900 text-white p-4 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-black uppercase text-amber-300 block">
                  {t('Pack Contents & Probabilities', 'محتويات الباكة ونسب الظهور')}
                </span>
                <h3 className="font-black text-lg">{lang === 'ar' ? inspectPack.nameAr : inspectPack.nameEn}</h3>
              </div>
              <button
                onClick={() => setInspectPack(null)}
                className="w-8 h-8 rounded-xl bg-neutral-800 hover:bg-neutral-700 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 max-h-[65vh] overflow-y-auto space-y-2">
              {(packPools[inspectPack.id] || []).map(({ char, chancePct }) => (
                <div
                  key={char.id}
                  className="flex items-center justify-between gap-3 p-2.5 bg-neutral-50 border border-neutral-300 rounded-2xl"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={getPlayerPhotoUrl(char)}
                      alt={char.name}
                      className="w-10 h-10 rounded-xl object-cover object-top border border-neutral-900 shrink-0"
                    />
                    <div className="min-w-0">
                      <span className="font-black text-xs text-neutral-900 block truncate">
                        {char.name} {char.hasBallonDor ? '🏆' : ''}
                      </span>
                      <span className="text-[10px] font-mono font-bold text-neutral-500">
                        {char.tier} · 🪙 {char.price.toLocaleString()}
                      </span>
                    </div>
                  </div>
                  <span className="font-mono text-xs font-black bg-amber-100 text-amber-900 border border-amber-300 px-2.5 py-1 rounded-xl shrink-0" dir="ltr">
                    {chancePct}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
