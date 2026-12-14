import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { CharacterItem } from '../types';
import { getPlayerPhotoUrl } from '../data/characters';
import { useLanguage } from '../context/LanguageContext';
import { sounds } from '../utils/audio';
import { ChevronLeft, ChevronRight, Trophy, Check, Lock, Zap, Search, Coins } from 'lucide-react';

interface PlayerCoverFlowCarouselProps {
  characters: CharacterItem[];
  selectedId: string;
  onSelect: (char: CharacterItem) => void;
  onEquipOrBuy: (char: CharacterItem) => void;
  onSellCharacter?: (char: CharacterItem) => void;
  userCoins: number;
  unlockedIds: string[];
  characterCounts?: Record<string, number>;
  equippedId: string;
  isGoldTheme?: boolean;
}

export const PlayerCoverFlowCarousel: React.FC<PlayerCoverFlowCarouselProps> = ({
  characters,
  selectedId,
  onSelect,
  onEquipOrBuy,
  onSellCharacter,
  userCoins,
  unlockedIds,
  characterCounts = {},
  equippedId
}) => {
  const { t } = useLanguage();
  const [confirmSellId, setConfirmSellId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCategory, setFilterCategory] = useState<'all' | 'managers' | 'ballondor' | 'mythic' | 'legendary' | 'epic'>('all');
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)');
    const onChange = () => setIsMobile(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const filteredCharacters = useMemo(() => {
    const q = searchTerm.toLowerCase();
    const list = characters.filter((c) => {
      const matchesSearch =
        !q || c.name.toLowerCase().includes(q) || c.title.toLowerCase().includes(q);
      if (!matchesSearch) return false;
      if (filterCategory === 'managers') return c.category === 'manager';
      if (filterCategory === 'ballondor') return c.hasBallonDor;
      if (filterCategory === 'mythic') return c.tier === 'Mythic' && c.category !== 'manager';
      if (filterCategory === 'legendary') return c.tier === 'Legendary' && c.category !== 'manager';
      if (filterCategory === 'epic') return c.tier === 'Epic' && c.category !== 'manager';
      return true;
    });
    if (filterCategory === 'managers') {
      return [...list].sort((a, b) => b.price - a.price);
    }
    return list;
  }, [characters, searchTerm, filterCategory]);

  // Keep track of current index in the filtered list
  const activeIndex = Math.max(
    0,
    filteredCharacters.findIndex((c) => c.id === selectedId)
  );

  const activeChar = filteredCharacters[activeIndex] || filteredCharacters[0] || characters[0];

  const handleNavigate = useCallback(
    (direction: 'prev' | 'next') => {
      if (filteredCharacters.length <= 1) return;
      sounds.playKeyClick();
      let newIndex = direction === 'next' ? activeIndex + 1 : activeIndex - 1;
      if (newIndex < 0) newIndex = filteredCharacters.length - 1;
      if (newIndex >= filteredCharacters.length) newIndex = 0;

      const nextChar = filteredCharacters[newIndex];
      if (nextChar) {
        onSelect(nextChar);
      }
    },
    [filteredCharacters, activeIndex, onSelect]
  );

  const navigateRef = useRef(handleNavigate);
  navigateRef.current = handleNavigate;

  // Keyboard navigation (ArrowLeft & ArrowRight) bound once
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowLeft') {
        navigateRef.current('prev');
      } else if (e.key === 'ArrowRight') {
        navigateRef.current('next');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Touch & Mouse Drag Swipe Handling
  const touchStartXRef = useRef<number | null>(null);
  const mouseStartXRef = useRef<number | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null) return;
    const deltaX = e.changedTouches[0].clientX - touchStartXRef.current;
    if (Math.abs(deltaX) > 40) {
      if (deltaX > 0) {
        handleNavigate('prev');
      } else {
        handleNavigate('next');
      }
    }
    touchStartXRef.current = null;
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    mouseStartXRef.current = e.clientX;
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    if (mouseStartXRef.current === null) return;
    const deltaX = e.clientX - mouseStartXRef.current;
    if (Math.abs(deltaX) > 40) {
      if (deltaX > 0) {
        handleNavigate('prev');
      } else {
        handleNavigate('next');
      }
    }
    mouseStartXRef.current = null;
  };

  const ownedCount = characterCounts[activeChar.id] ?? (unlockedIds.includes(activeChar.id) ? 1 : 0);
  const isUnlocked = ownedCount > 0;
  const isEquipped = equippedId === activeChar.id;
  const canAfford = userCoins >= activeChar.price;
  const coinsNeeded = Math.max(0, activeChar.price - userCoins);
  const halfSellPrice = Math.floor(activeChar.price / 2);

  useEffect(() => {
    setConfirmSellId(null);
  }, [activeChar.id]);

  const overallRating = Math.min(
    99,
    Math.round((activeChar.stats.speed + activeChar.stats.power + activeChar.stats.focus) / 3)
  );

  return (
    <div className="space-y-6 select-none animate-in fade-in duration-300">
      {/* 1. Filter Pills & Fast Search Bar */}
      <div className="flex flex-col md:flex-row items-center justify-between gap-3 bg-white border-2 sm:border-3 border-neutral-900 rounded-3xl p-3 sm:p-4 shadow-[0_6px_0_0_#171717]">
        {/* Search Input */}
        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={t('Search star player...', 'ابحث عن لاعب...')}
            className="w-full bg-neutral-100 border-2 border-neutral-900 rounded-2xl pl-9 pr-3 py-1.5 text-xs font-bold text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-amber-400"
          />
        </div>

        {/* Filter Badges */}
        <div className="flex flex-wrap items-center gap-1.5 w-full md:w-auto justify-start md:justify-end">
          {[
            { id: 'all', label: t(`All (${characters.length})`, `الكل (${characters.length})`) },
            { id: 'managers', label: t('👔 Managers (5)', '👔 المدربون (5)') },
            { id: 'ballondor', label: t("🏆 Ballon d'Or Legends", '🏆 أساطير الكرة الذهبية') },
            { id: 'mythic', label: t('⭐ Mythic', '⭐ ميثيك') },
            { id: 'legendary', label: t('👑 Legendary', '👑 أسطوري') },
            { id: 'epic', label: t('⚡ Epic', '⚡ ملحمي') }
          ].map((cat) => (
            <button
              key={cat.id}
              onClick={() => {
                sounds.playKeyClick();
                setFilterCategory(cat.id as any);
              }}
              className={`px-3 py-1 rounded-xl text-xs font-black transition-all cursor-pointer ${
                filterCategory === cat.id
                  ? 'bg-neutral-900 text-amber-300 shadow-xs'
                  : 'text-neutral-700 bg-neutral-100 hover:bg-neutral-200 border border-neutral-300'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* 2. 3D COVER FLOW STAGE */}
      <div
        className="relative w-full h-[460px] sm:h-[540px] flex items-center justify-center overflow-hidden rounded-3xl bg-neutral-950 border-3 sm:border-4 border-neutral-900 shadow-[0_16px_36px_rgba(0,0,0,0.6)] cursor-grab active:cursor-grabbing"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onMouseDown={handleMouseDown}
        onMouseUp={handleMouseUp}
        style={{ perspective: '1100px' }}
      >
        {/* Stadium Floodlights & Ambient Background (Zero-blur radial gradients) */}
        <div
          className="absolute inset-0 pointer-events-none overflow-hidden"
          style={{
            backgroundImage:
              'radial-gradient(circle at 28% 0%, rgba(245, 158, 11, 0.16) 0%, transparent 48%), radial-gradient(circle at 72% 0%, rgba(14, 165, 233, 0.12) 0%, transparent 48%)'
          }}
        >
          <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-emerald-950/80 via-emerald-950/30 to-transparent" />
          {/* Turf Pitch Lines */}
          <div className="absolute inset-x-12 bottom-6 h-0.5 bg-white/10" />
          <div className="absolute bottom-6 left-1/2 -translate-x-1/2 w-48 h-24 border-t-2 border-x-2 border-white/10 rounded-t-full" />
        </div>

        {/* Carousel Prev / Next Arrow Controls */}
        <button
          onClick={() => handleNavigate('prev')}
          className="absolute left-2 sm:left-6 z-40 p-2 sm:p-3.5 bg-white/95 hover:bg-white text-neutral-950 border-2 sm:border-3 border-neutral-900 rounded-2xl sm:rounded-3xl shadow-[0_4px_0_0_#171717] active:translate-y-0.5 cursor-pointer transition-transform hover:scale-105"
          title="Previous Player (ArrowLeft)"
        >
          <ChevronLeft className="w-5 h-5 sm:w-7 sm:h-7 stroke-[3]" />
        </button>

        <button
          onClick={() => handleNavigate('next')}
          className="absolute right-2 sm:right-6 z-40 p-2 sm:p-3.5 bg-white/95 hover:bg-white text-neutral-950 border-2 sm:border-3 border-neutral-900 rounded-2xl sm:rounded-3xl shadow-[0_4px_0_0_#171717] active:translate-y-0.5 cursor-pointer transition-transform hover:scale-105"
          title="Next Player (ArrowRight)"
        >
          <ChevronRight className="w-5 h-5 sm:w-7 sm:h-7 stroke-[3]" />
        </button>

        {/* 3D CARDS DISPLAY CONTAINER */}
        <div className="relative w-full max-w-5xl h-full flex items-center justify-center">
          {filteredCharacters.map((char, index) => {
            const offset = index - activeIndex;

            // Only render cards within a visible range of +/- 2 for smooth performance
            if (Math.abs(offset) > 2) return null;

            const isCenter = offset === 0;
            const isLeft = offset < 0;
            const absOffset = Math.abs(offset);

            // Compute 3D translation & rotation
            const rotateY = isCenter ? 0 : isLeft ? 30 : -30;
            const translateX = offset * (isMobile ? 110 : 200);
            const translateZ = -absOffset * 130;
            const scale = isCenter ? 1.0 : Math.max(0.74, 1 - absOffset * 0.16);
            const opacity = isCenter ? 1 : Math.max(0.4, 1 - absOffset * 0.3);
            const zIndex = 30 - absOffset * 5;

            const charPhoto = getPlayerPhotoUrl(char);
            const charOvr = Math.min(
              99,
              Math.round((char.stats.speed + char.stats.power + char.stats.focus) / 3)
            );

            return (
              <div
                key={char.id}
                onClick={() => {
                  sounds.playKeyClick();
                  onSelect(char);
                }}
                style={{
                  transform: `translate3d(${translateX}px, 0, ${translateZ}px) rotateY(${rotateY}deg) scale(${scale})`,
                  zIndex,
                  opacity,
                  transition: 'transform 0.3s cubic-bezier(0.25, 1, 0.5, 1), opacity 0.3s ease',
                  willChange: 'transform, opacity'
                }}
                className={`absolute w-[230px] sm:w-[290px] h-[340px] sm:h-[440px] rounded-3xl overflow-hidden cursor-pointer border-3 sm:border-4 ${
                  isCenter
                    ? char.hasBallonDor
                      ? 'border-amber-400 ring-4 ring-amber-400/60 shadow-[0_0_32px_rgba(251,191,36,0.5)]'
                      : 'border-white ring-4 ring-amber-400/40 shadow-[0_14px_28px_rgba(0,0,0,0.75)]'
                    : 'border-neutral-700 shadow-lg opacity-85'
                }`}
              >
                {/* Background Card Atmosphere */}
                <div className="absolute inset-0 bg-gradient-to-b from-neutral-900 via-neutral-950 to-neutral-950">
                  <div
                    className="absolute inset-0 opacity-30"
                    style={{
                      backgroundImage: `radial-gradient(circle at 50% 30%, ${char.accentColor || '#fbbf24'} 0%, transparent 70%)`
                    }}
                  />
                  <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-emerald-950/70 to-transparent" />
                </div>

                {/* Real Player Authentic Photo */}
                <div className="absolute inset-0 p-3 flex items-center justify-center">
                  <img
                    src={charPhoto}
                    alt={char.name}
                    className="w-full h-full object-cover object-top rounded-2xl shadow-lg"
                    loading={isCenter ? 'eager' : 'lazy'}
                    decoding="async"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = '/images/players/kane-9.jpg';
                    }}
                  />
                </div>

                {/* Golden Ballon d'Or Trophy Badge (When applicable) */}
                {char.hasBallonDor && (
                  <>
                    <div className="absolute top-3 right-3 z-20 flex flex-col items-end gap-1">
                      <div className="flex items-center gap-1.5 px-2.5 py-1 bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 text-neutral-950 border border-neutral-900 rounded-xl font-black text-[11px] shadow-sm">
                        <Trophy className="w-3.5 h-3.5 fill-neutral-950" />
                        <span>Ballon d'Or 🏆</span>
                      </div>
                      {char.ballonDorPower && (
                        <span className="px-1.5 py-0.2 bg-neutral-900/90 text-amber-300 border border-amber-400/80 rounded text-[8px] font-black">
                          {char.ballonDorPower.badge}
                        </span>
                      )}
                    </div>

                    {/* Realistic Ballon d'Or Golden Trophy Watermark */}
                    <div className="absolute right-3 bottom-14 z-10 opacity-35 pointer-events-none drop-shadow-md">
                      <Trophy className="w-14 h-14 text-amber-400 fill-amber-400" />
                    </div>
                  </>
                )}

                {/* Top Left OVR Shield */}
                <div className="absolute top-3 left-3 z-20 flex flex-col items-center bg-neutral-900/95 border-2 border-amber-400 rounded-xl px-2 py-1 shadow-md">
                  <span className="font-mono text-base sm:text-xl font-black text-amber-400 leading-none">
                    {charOvr}
                  </span>
                  <span className="text-[8px] font-black uppercase text-white">OVR</span>
                  <div className="w-full h-0.5 bg-amber-400/40 my-0.5" />
                  <span className="font-mono text-[10px] font-black text-neutral-300">
                    #{char.jerseyNumber || '★'}
                  </span>
                </div>

                {/* Bottom Broadcast Overlay Banner */}
                <div className="absolute inset-x-0 bottom-0 z-20 p-2.5 sm:p-3 bg-gradient-to-t from-neutral-950 via-neutral-950/95 to-transparent">
                  <div className="bg-neutral-900/95 border border-neutral-700 rounded-xl p-2">
                    <div className="flex items-center justify-between">
                      <div className="overflow-hidden">
                        <span className="px-1.5 py-0.2 bg-amber-400 text-neutral-950 text-[8px] font-black uppercase rounded">
                          {char.tier}
                        </span>
                        <h4 className="font-black text-xs sm:text-sm text-white tracking-tight truncate mt-0.5">
                          {char.name}
                        </h4>
                      </div>
                      <span className="font-mono text-[10px] font-black text-amber-400 shrink-0">
                        {unlockedIds.includes(char.id)
                          ? `${t('OWNED', 'مملوك')}${(characterCounts[char.id] || 1) > 1 ? ` ×${characterCounts[char.id]}` : ''}`
                          : `🪙 ${char.price.toLocaleString()}`}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. ACTIVE PLAYER DETAILS & INSTANT ACTION PANEL */}
      <div className="bg-white border-2 sm:border-3 border-neutral-900 rounded-3xl p-5 sm:p-7 shadow-[0_8px_0_0_#171717] space-y-5">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b-2 border-neutral-200 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-14 h-14 rounded-2xl border-2 border-neutral-900 overflow-hidden shrink-0 bg-neutral-900 shadow-xs">
              <img
                src={getPlayerPhotoUrl(activeChar)}
                alt={activeChar.name}
                className="w-full h-full object-cover object-top"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = '/images/players/kane-9.jpg';
                }}
              />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 bg-neutral-900 text-white font-black text-[10px] uppercase rounded-md">
                  {activeChar.category === 'manager' ? t('👔 Head Coach', '👔 مدرب') : `${activeChar.tier} Tier`}
                </span>
                <span className="font-mono text-xs font-black text-amber-600 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-md">
                  OVR {overallRating}
                </span>
                {activeChar.hasBallonDor && (
                  <span className="px-2 py-0.5 bg-amber-400 text-neutral-950 font-black text-[10px] uppercase rounded-md flex items-center gap-1 border border-neutral-900">
                    <Trophy className="w-3 h-3 fill-neutral-950" />
                    Ballon d'Or
                  </span>
                )}
              </div>
              <h2 className="text-2xl sm:text-3xl font-black text-neutral-900 tracking-tight mt-0.5">
                {activeChar.name}
              </h2>
              <p className="text-xs font-bold text-neutral-500">
                {activeChar.title}
              </p>
            </div>
          </div>

          {/* Quick Counter Indicator */}
          <div className="flex flex-wrap items-center gap-2 self-end sm:self-auto font-mono text-xs font-black text-neutral-600 bg-neutral-100 px-3 py-1.5 rounded-xl border border-neutral-300">
            <span className="text-amber-700">
              {filterCategory === 'managers' ? t('🪙 High → Low', '🪙 من الأغلى للأرخص') : t('🪙 Low → High', '🪙 من الأقل للأعلى')}
            </span>
            <span className="text-neutral-300">•</span>
            <span>{t(`Card ${activeIndex + 1} of ${filteredCharacters.length}`, `بطاقة ${activeIndex + 1} من ${filteredCharacters.length}`)}</span>
          </div>
        </div>

        {/* Superpower Highlight (If Ballon d'Or) */}
        {activeChar.ballonDorPower && (
          <div className="p-3.5 bg-gradient-to-r from-amber-50 to-yellow-50 border-2 border-amber-400 rounded-2xl flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-400 border border-neutral-900 flex items-center justify-center shrink-0">
              <Trophy className="w-5 h-5 fill-neutral-950" />
            </div>
            <div>
              <span className="text-[10px] font-black uppercase text-amber-800 block">
                {t("Ballon d'Or Superpower:", 'القدرة الخارقة للكرة الذهبية:')}
              </span>
              <span className="text-xs sm:text-sm font-black text-neutral-900">
                {activeChar.ballonDorPower.name} — {activeChar.ballonDorPower.description}
              </span>
            </div>
          </div>
        )}

        {/* Real Attributes Progress Meters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-neutral-50 border border-neutral-300 rounded-2xl p-3">
            <div className="flex justify-between text-xs font-black mb-1">
              <span className="text-neutral-700">{t('Sprint Speed', 'السرعة')}</span>
              <span className="font-mono text-amber-600">{activeChar.stats.speed} / 100</span>
            </div>
            <div className="w-full bg-neutral-200 h-2 rounded-full overflow-hidden">
              <div
                className="bg-amber-400 h-full rounded-full transition-all duration-300"
                style={{ width: `${activeChar.stats.speed}%` }}
              />
            </div>
          </div>

          <div className="bg-neutral-50 border border-neutral-300 rounded-2xl p-3">
            <div className="flex justify-between text-xs font-black mb-1">
              <span className="text-neutral-700">{t('Shot & Stamina', 'التسديد والقوة')}</span>
              <span className="font-mono text-rose-600">{activeChar.stats.power} / 100</span>
            </div>
            <div className="w-full bg-neutral-200 h-2 rounded-full overflow-hidden">
              <div
                className="bg-rose-500 h-full rounded-full transition-all duration-300"
                style={{ width: `${activeChar.stats.power}%` }}
              />
            </div>
          </div>

          <div className="bg-neutral-50 border border-neutral-300 rounded-2xl p-3">
            <div className="flex justify-between text-xs font-black mb-1">
              <span className="text-neutral-700">{t('Math IQ & Focus', 'ذكاء الحساب والتركيز')}</span>
              <span className="font-mono text-emerald-600">{activeChar.stats.focus} / 100</span>
            </div>
            <div className="w-full bg-neutral-200 h-2 rounded-full overflow-hidden">
              <div
                className="bg-emerald-500 h-full rounded-full transition-all duration-300"
                style={{ width: `${activeChar.stats.focus}%` }}
              />
            </div>
          </div>
        </div>

        {/* Action Button (Equip / Unlock + Sell at 50%) */}
        <div className="pt-2 space-y-2.5">
          {isUnlocked ? (
            <>
              <button
                onClick={() => onEquipOrBuy(activeChar)}
                className={`w-full py-4 rounded-2xl font-black text-sm uppercase tracking-wider cursor-pointer border-3 border-neutral-900 shadow-[0_5px_0_0_#171717] active:translate-y-0.5 transition-all flex items-center justify-center gap-2 ${
                  isEquipped
                    ? 'bg-neutral-900 text-white'
                    : 'bg-emerald-400 hover:bg-emerald-500 text-neutral-900'
                }`}
              >
                {isEquipped ? (
                  <>
                    <Check className="w-5 h-5 stroke-[3]" />
                    <span>
                      {t('Currently Equipped', 'مُجهز حالياً')}
                      {ownedCount > 1 ? ` (×${ownedCount})` : ''}
                    </span>
                  </>
                ) : (
                  <>
                    <Zap className="w-5 h-5 fill-neutral-900" />
                    <span>
                      {t(`Equip ${activeChar.name} as Active Player`, `اختيار ${activeChar.name} كلاعبك الأساسي`)}
                      {ownedCount > 1 ? ` (×${ownedCount})` : ''}
                    </span>
                  </>
                )}
              </button>

              {onSellCharacter && (
                <button
                  type="button"
                  onClick={() => {
                    sounds.playKeyClick();
                    if (confirmSellId === activeChar.id) {
                      onSellCharacter(activeChar);
                      setConfirmSellId(null);
                    } else {
                      setConfirmSellId(activeChar.id);
                    }
                  }}
                  className={`w-full py-3 rounded-2xl font-black text-xs uppercase tracking-wider cursor-pointer border-2 border-neutral-900 transition-all flex items-center justify-center gap-2 ${
                    confirmSellId === activeChar.id
                      ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-[0_3px_0_0_#171717]'
                      : 'bg-rose-50 hover:bg-rose-100 text-rose-800'
                  }`}
                >
                  <Coins className="w-4 h-4" />
                  <span dir="ltr">
                    {confirmSellId === activeChar.id
                      ? `${t('Confirm Sell 1 Copy for', 'تأكيد البيع مقابل')} +🪙 ${halfSellPrice.toLocaleString()}?`
                      : `${t('Sell 1 Copy (50% Price)', 'بيع نسخة (نصف السعر الأصلي)')}: +🪙 ${halfSellPrice.toLocaleString()}`}
                  </span>
                </button>
              )}
            </>
          ) : (
            <button
              onClick={() => onEquipOrBuy(activeChar)}
              disabled={!canAfford}
              className={`w-full py-4 rounded-2xl font-black text-sm uppercase tracking-wider cursor-pointer border-3 border-neutral-900 shadow-[0_5px_0_0_#171717] active:translate-y-0.5 transition-all flex items-center justify-center gap-2 ${
                canAfford
                  ? 'bg-amber-400 hover:bg-amber-500 text-neutral-900'
                  : 'bg-neutral-200 text-neutral-400 border-neutral-400 cursor-not-allowed shadow-none'
              }`}
            >
              <Lock className="w-5 h-5" />
              <span>
                {canAfford
                  ? t(`Unlock for 🪙 ${activeChar.price.toLocaleString()} Coins`, `فتح اللاعب مقابل 🪙 ${activeChar.price.toLocaleString()} عملة`)
                  : t(`Locked (Need 🪙 ${coinsNeeded.toLocaleString()} More Coins)`, `مغلق (تحتاج 🪙 ${coinsNeeded.toLocaleString()} عملة إضافية)`)}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* 4. FAST SCROLL THUMBNAIL STRIP (Quick Jump to Any Player) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs font-black text-neutral-600 px-1">
          <span>{t('Quick Star Selector', 'اختيار سريع للنجوم')}</span>
          <span>{t('Click any star to bring to center', 'اضغط على أي نجم لعرضه')}</span>
        </div>
        <div className="flex items-center gap-2.5 overflow-x-auto pb-2 scrollbar-thin">
          {filteredCharacters.map((c) => {
            const isSelected = c.id === activeChar.id;
            return (
              <button
                key={c.id}
                onClick={() => {
                  sounds.playKeyClick();
                  onSelect(c);
                }}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-2xl border-2 transition-all shrink-0 cursor-pointer ${
                  isSelected
                    ? 'bg-neutral-900 text-amber-300 border-neutral-900 shadow-[0_3px_0_0_#171717] scale-105'
                    : 'bg-white hover:bg-neutral-100 text-neutral-800 border-neutral-300'
                }`}
              >
                <div className="w-6 h-6 rounded-lg overflow-hidden border border-neutral-400 bg-neutral-900 shrink-0">
                  <img
                    src={getPlayerPhotoUrl(c)}
                    alt={c.name}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover object-top"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = '/images/players/kane-9.jpg';
                    }}
                  />
                </div>
                <span className="text-xs font-black whitespace-nowrap">{c.name}</span>
                {c.hasBallonDor && <span>🏆</span>}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
