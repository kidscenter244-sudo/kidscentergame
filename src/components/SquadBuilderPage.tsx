import React, { useMemo, useState } from 'react';
import { useAuth, createEmptySquad } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { CHARACTERS, MANAGERS, PLAYERS, getPlayerPhotoUrl } from '../data/characters';
import { FormationId, UserSquad } from '../types';
import { SquadPitchView, FORMATION_ROWS, computeSquadOvr } from './SquadPitchView';
import { sounds } from '../utils/audio';
import { ArrowLeftRight, Sparkles, Trash2, Wand2, Shield, Trophy, Search, UserCheck } from 'lucide-react';

interface SquadBuilderPageProps {
  onGoToLocker?: () => void;
  onGoToPacks?: () => void;
}

const FORMATIONS: FormationId[] = ['4-3-3', '4-4-2', '3-5-2', '4-2-3-1'];

export const SquadBuilderPage: React.FC<SquadBuilderPageProps> = ({ onGoToLocker, onGoToPacks }) => {
  const { user, updateSquad } = useAuth();
  const { t } = useLanguage();

  const currentSquad: UserSquad = user?.squad || createEmptySquad();
  const [selectedSlot, setSelectedSlot] = useState<number | 'manager' | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  const ownedPlayers = useMemo(() => {
    const counts = user?.characterCounts || {};
    return PLAYERS.filter(
      (p) => (counts[p.id] || (user?.unlockedCharacters.includes(p.id) ? 1 : 0)) > 0
    ).sort((a, b) => b.price - a.price);
  }, [user?.characterCounts, user?.unlockedCharacters]);

  const ownedManagers = useMemo(() => {
    const counts = user?.characterCounts || {};
    return MANAGERS.filter(
      (m) => (counts[m.id] || (user?.unlockedCharacters.includes(m.id) ? 1 : 0)) > 0
    ).sort((a, b) => b.price - a.price);
  }, [user?.characterCounts, user?.unlockedCharacters]);

  const filteredPlayers = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    if (!q) return ownedPlayers;
    return ownedPlayers.filter(
      (p) => p.name.toLowerCase().includes(q) || p.title.toLowerCase().includes(q)
    );
  }, [ownedPlayers, searchTerm]);

  const slotLabelMap = useMemo(() => {
    const map: Record<number, string> = {};
    const rows = FORMATION_ROWS[currentSquad.formation] || FORMATION_ROWS['4-3-3'];
    for (const row of rows) {
      for (const s of row) {
        map[s.index] = s.label;
      }
    }
    return map;
  }, [currentSquad.formation]);

  const { avgOvr, filledCount } = computeSquadOvr(currentSquad);

  const handleFormationChange = (formation: FormationId) => {
    sounds.playKeyClick();
    updateSquad({
      ...currentSquad,
      formation
    });
  };

  const handleSelectPitchSlot = (slot: number | 'manager') => {
    sounds.playKeyClick();
    if (slot === 'manager') {
      setSelectedSlot((prev) => (prev === 'manager' ? null : 'manager'));
      return;
    }

    // If a pitch slot was already selected and user clicks a DIFFERENT pitch slot -> SWAP them!
    if (typeof selectedSlot === 'number' && selectedSlot !== slot) {
      const nextSlots = [...currentSquad.slots];
      const temp = nextSlots[selectedSlot];
      nextSlots[selectedSlot] = nextSlots[slot];
      nextSlots[slot] = temp;
      updateSquad({
        ...currentSquad,
        slots: nextSlots
      });
      sounds.playCorrect();
      setSelectedSlot(null);
      return;
    }

    setSelectedSlot((prev) => (prev === slot ? null : slot));
  };

  const handleAssignPlayerToSlot = (playerId: string) => {
    sounds.playCorrect();
    const nextSlots = [...currentSquad.slots];
    const existingIdx = nextSlots.findIndex((id) => id === playerId);

    if (typeof selectedSlot === 'number') {
      // If player is already on the pitch in another position, swap positions cleanly
      if (existingIdx !== -1 && existingIdx !== selectedSlot) {
        nextSlots[existingIdx] = nextSlots[selectedSlot];
      }
      nextSlots[selectedSlot] = playerId;
      updateSquad({ ...currentSquad, slots: nextSlots });
      setSelectedSlot(null);
      return;
    }

    // No slot selected: place into first empty slot (or replace last if full)
    if (existingIdx !== -1) {
      // Already in squad -> select their slot so user can swap them
      setSelectedSlot(existingIdx);
      return;
    }
    const emptyIdx = nextSlots.findIndex((id) => !id);
    if (emptyIdx !== -1) {
      nextSlots[emptyIdx] = playerId;
      updateSquad({ ...currentSquad, slots: nextSlots });
    } else {
      // Squad is full -> prompt by selecting slot 10 or replace? Let's select slot 9 so user picks where to swap
      setSelectedSlot(9);
    }
  };

  const handleAssignManager = (managerId: string | null) => {
    sounds.playCorrect();
    updateSquad({
      ...currentSquad,
      managerId
    });
    setSelectedSlot(null);
  };

  const handleClearSelectedSlot = () => {
    sounds.playKeyClick();
    if (selectedSlot === 'manager') {
      updateSquad({ ...currentSquad, managerId: null });
    } else if (typeof selectedSlot === 'number') {
      const nextSlots = [...currentSquad.slots];
      nextSlots[selectedSlot] = null;
      updateSquad({ ...currentSquad, slots: nextSlots });
    }
    setSelectedSlot(null);
  };

  const handleAutoFillBestXI = () => {
    sounds.playUnlock();
    const sortedByOvr = [...ownedPlayers].sort((a, b) => {
      const ovrA = a.stats.speed + a.stats.power + a.stats.focus;
      const ovrB = b.stats.speed + b.stats.power + b.stats.focus;
      return ovrB - ovrA || b.price - a.price;
    });
    const nextSlots: (string | null)[] = Array.from({ length: 11 }, (_, idx) => sortedByOvr[idx]?.id || null);
    const bestManager = ownedManagers[0]?.id || null;
    updateSquad({
      ...currentSquad,
      slots: nextSlots,
      managerId: bestManager
    });
    setSelectedSlot(null);
  };

  const handleClearAll = () => {
    sounds.playKeyClick();
    updateSquad(createEmptySquad(currentSquad.formation));
    setSelectedSlot(null);
  };

  const selectedSlotPlayerId =
    typeof selectedSlot === 'number' ? currentSquad.slots[selectedSlot] : null;
  const selectedSlotChar = selectedSlotPlayerId
    ? CHARACTERS.find((c) => c.id === selectedSlotPlayerId)
    : null;

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-emerald-900 via-neutral-900 to-emerald-950 border-3 border-neutral-900 rounded-3xl p-6 sm:p-8 shadow-[0_8px_0_0_#171717] text-white flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-400 text-neutral-950 rounded-xl text-xs font-black uppercase">
            <Shield className="w-3.5 h-3.5" />
            <span>{t('11-Player Starting XI + Head Coach', 'تشكيلة الـ 11 لاعب + المدرب')}</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-black tracking-tight">
            {t('My Dream Squad ⚽📋', 'تشكيلة فريقي ⚽📋')}
          </h1>
          <p className="text-xs sm:text-sm font-semibold text-neutral-300 max-w-xl">
            {t(
              'Build your 11-player lineup + Manager! Click any two positions on the pitch to swap players freely, change formations anytime, and show off your squad on your public profile!',
              'كوّن تشكيلتك من 11 لاعباً + مدرب! اضغط على أي مركزين في الملعب للتبديل بينهما بحرية، غيّر الخطة في أي وقت، وستظهر تشكيلتك لكل اللاعبين في بروفايلك!'
            )}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="bg-neutral-800 border-2 border-amber-400 px-4 py-2.5 rounded-2xl text-center">
            <span className="text-[10px] font-black uppercase text-amber-300 block">{t('Squad OVR', 'تقييم الفريق')}</span>
            <span className="font-mono text-2xl font-black text-white" dir="ltr">
              {avgOvr || '--'}
            </span>
          </div>
          <div className="bg-neutral-800 border-2 border-neutral-700 px-4 py-2.5 rounded-2xl text-center">
            <span className="text-[10px] font-black uppercase text-neutral-400 block">{t('Players', 'اللاعبون')}</span>
            <span className="font-mono text-2xl font-black text-emerald-400" dir="ltr">
              {filledCount}/11
            </span>
          </div>
        </div>
      </div>

      {/* Formation & Quick Action Bar */}
      <div className="bg-white border-3 border-neutral-900 rounded-3xl p-4 shadow-[0_6px_0_0_#171717] flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-black uppercase text-neutral-700 mr-1">
            {t('Formation:', 'الخطة:')}
          </span>
          {FORMATIONS.map((fmt) => (
            <button
              key={fmt}
              type="button"
              onClick={() => handleFormationChange(fmt)}
              className={`px-3.5 py-2 rounded-xl border-2 border-neutral-900 font-mono text-xs font-black cursor-pointer transition-all ${
                currentSquad.formation === fmt
                  ? 'bg-neutral-900 text-amber-300 shadow-[0_3px_0_0_#171717]'
                  : 'bg-neutral-100 text-neutral-800 hover:bg-neutral-200'
              }`}
            >
              {fmt}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleAutoFillBestXI}
            disabled={ownedPlayers.length === 0 && ownedManagers.length === 0}
            className="px-4 py-2 bg-amber-400 hover:bg-amber-500 disabled:bg-neutral-200 disabled:text-neutral-400 text-neutral-950 border-2 border-neutral-900 rounded-xl font-black text-xs flex items-center gap-1.5 cursor-pointer shadow-[0_3px_0_0_#171717] active:translate-y-0.5"
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span>{t('Auto-Fill Best XI', 'تعبئة تلقائية لأقوى 11')}</span>
          </button>

          <button
            type="button"
            onClick={handleClearAll}
            className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border-2 border-neutral-900 rounded-xl font-black text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t('Clear All', 'تفريغ')}</span>
          </button>
        </div>
      </div>

      {/* Main Split: Left Pitch + Manager, Right Roster Picker */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Interactive 11-Player Pitch + Manager */}
        <div className="lg:col-span-7 space-y-3">
          {selectedSlot !== null && (
            <div className="bg-amber-100 border-2 border-neutral-900 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 shadow-[0_4px_0_0_#171717]">
              <div className="flex items-center gap-2 text-xs font-black text-neutral-900">
                <ArrowLeftRight className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  {selectedSlot === 'manager'
                    ? t('Pick a Manager from the list on the right!', 'اختر مدرباً من القائمة لوضعه في خانة المدرب!')
                    : t(
                        `Selected [${slotLabelMap[selectedSlot] || 'POS'}]${selectedSlotChar ? ` (${selectedSlotChar.name})` : ''} — Click another pitch spot to SWAP, or choose a player on the right!`,
                        `المختار [${slotLabelMap[selectedSlot] || 'مركز'}]${selectedSlotChar ? ` (${selectedSlotChar.name})` : ''} — اضغط مركزاً آخر في الملعب للتبديل، أو اختر لاعباً من القائمة!`
                      )}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {((selectedSlot === 'manager' && currentSquad.managerId) ||
                  (typeof selectedSlot === 'number' && currentSquad.slots[selectedSlot])) && (
                  <button
                    type="button"
                    onClick={handleClearSelectedSlot}
                    className="px-2.5 py-1 bg-rose-500 text-white border border-neutral-900 rounded-lg text-[10px] font-black cursor-pointer"
                  >
                    {t('Remove', 'إزالة')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedSlot(null)}
                  className="px-2.5 py-1 bg-white text-neutral-900 border border-neutral-900 rounded-lg text-[10px] font-black cursor-pointer"
                >
                  {t('Cancel', 'إلغاء')}
                </button>
              </div>
            </div>
          )}

          <SquadPitchView
            squad={currentSquad}
            interactive
            selectedSlot={selectedSlot}
            onSelectSlot={handleSelectPitchSlot}
          />
        </div>

        {/* Right: Owned Players & Managers Picker */}
        <div className="lg:col-span-5 bg-white border-3 border-neutral-900 rounded-3xl p-4 sm:p-5 shadow-[0_8px_0_0_#171717] space-y-4">
          {/* Switch between Players & Managers */}
          <div className="flex items-center gap-2 bg-neutral-100 p-1 rounded-2xl border-2 border-neutral-900">
            <button
              type="button"
              onClick={() => {
                sounds.playKeyClick();
                if (selectedSlot === 'manager') setSelectedSlot(null);
              }}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-black cursor-pointer transition-all ${
                selectedSlot !== 'manager' ? 'bg-neutral-900 text-amber-300' : 'text-neutral-700'
              }`}
            >
              ⚽ {t(`My Players (${ownedPlayers.length})`, `لاعبي (${ownedPlayers.length})`)}
            </button>
            <button
              type="button"
              onClick={() => {
                sounds.playKeyClick();
                setSelectedSlot('manager');
              }}
              className={`flex-1 py-2 px-3 rounded-xl text-xs font-black cursor-pointer transition-all ${
                selectedSlot === 'manager' ? 'bg-neutral-900 text-emerald-300' : 'text-neutral-700'
              }`}
            >
              👔 {t(`Managers (${ownedManagers.length}/5)`, `المدربون (${ownedManagers.length}/5)`)}
            </button>
          </div>

          {selectedSlot === 'manager' ? (
            <div className="space-y-3">
              <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-2xl text-xs font-bold text-emerald-950 flex items-center gap-2">
                <UserCheck className="w-4 h-4 shrink-0 text-emerald-700" />
                <span>
                  {t(
                    'Assign one of your owned Managers to lead the squad (+1 to +3 Squad OVR boost)!',
                    'اختر أحد المدربين المملوكين لقيادة التشكيلة (+1 إلى +3 لتقييم الفريق)!'
                  )}
                </span>
              </div>

              {ownedManagers.length === 0 ? (
                <div className="py-8 text-center space-y-3 bg-neutral-50 rounded-2xl border-2 border-dashed border-neutral-300 p-4">
                  <span className="text-4xl block">👔</span>
                  <h4 className="font-black text-sm text-neutral-900">
                    {t('No Managers Owned Yet', 'لا تملك أي مدرب بعد')}
                  </h4>
                  <p className="text-xs font-bold text-neutral-500">
                    {t(
                      'Buy any of the 5 Managers in the Stars Store or open the dedicated Managers Pack!',
                      'اشترِ أياً من الـ 5 مدربين من متجر اللاعبين أو افتح باكة المدربين الخاصة!'
                    )}
                  </p>
                  <div className="flex gap-2 justify-center pt-1">
                    {onGoToLocker && (
                      <button
                        type="button"
                        onClick={onGoToLocker}
                        className="px-3 py-2 bg-neutral-900 text-amber-300 rounded-xl text-xs font-black cursor-pointer"
                      >
                        {t('Managers Store', 'متجر المدربين')}
                      </button>
                    )}
                    {onGoToPacks && (
                      <button
                        type="button"
                        onClick={onGoToPacks}
                        className="px-3 py-2 bg-emerald-400 text-neutral-950 border border-neutral-900 rounded-xl text-xs font-black cursor-pointer"
                      >
                        {t('Managers Pack', 'باكة المدربين')}
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[440px] overflow-y-auto pr-1">
                  {ownedManagers.map((mgr) => {
                    const isEquippedMgr = currentSquad.managerId === mgr.id;
                    const ovr = Math.min(99, Math.round((mgr.stats.speed + mgr.stats.power + mgr.stats.focus) / 3));
                    return (
                      <button
                        key={mgr.id}
                        type="button"
                        onClick={() => handleAssignManager(isEquippedMgr ? null : mgr.id)}
                        className={`w-full flex items-center justify-between gap-3 p-2.5 rounded-2xl border-2 text-left cursor-pointer transition-all ${
                          isEquippedMgr
                            ? 'bg-emerald-100 border-neutral-900 shadow-[0_3px_0_0_#171717]'
                            : 'bg-neutral-50 hover:bg-neutral-100 border-neutral-300'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={getPlayerPhotoUrl(mgr)}
                            alt={mgr.name}
                            className="w-12 h-14 rounded-xl object-cover object-top border border-neutral-900 shrink-0"
                          />
                          <div className="min-w-0">
                            <h4 className="font-black text-sm text-neutral-900 truncate">{mgr.name}</h4>
                            <p className="text-[10px] font-bold text-neutral-500 truncate">{mgr.title}</p>
                            <span className="inline-block mt-1 px-2 py-0.2 bg-neutral-900 text-amber-300 rounded text-[10px] font-mono font-black">
                              OVR {ovr} · 🪙 {mgr.price.toLocaleString()}
                            </span>
                          </div>
                        </div>
                        <span
                          className={`px-2.5 py-1.5 rounded-xl text-[10px] font-black shrink-0 border ${
                            isEquippedMgr
                              ? 'bg-emerald-500 text-white border-neutral-900'
                              : 'bg-white text-neutral-900 border-neutral-900'
                          }`}
                        >
                          {isEquippedMgr ? t('Active ✓', 'نشط ✓') : t('Assign', 'تعيين')}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={t('Filter your owned players...', 'ابحث في لاعبيك المملوكين...')}
                  className="w-full pl-9 pr-3 py-2 bg-neutral-50 border-2 border-neutral-900 rounded-xl text-xs font-bold text-neutral-950 placeholder:text-neutral-500"
                />
              </div>

              {ownedPlayers.length === 0 ? (
                <div className="py-8 text-center space-y-3 bg-neutral-50 rounded-2xl border-2 border-dashed border-neutral-300 p-4">
                  <Sparkles className="w-8 h-8 text-amber-500 mx-auto" />
                  <h4 className="font-black text-sm text-neutral-900">
                    {t('Your Locker is Empty!', 'خزنتك فارغة حالياً!')}
                  </h4>
                  <p className="text-xs font-bold text-neutral-500">
                    {t(
                      'Solve math challenges to earn coins, then unlock players or open Packs to build your 11-player team!',
                      'احصل على العملات من حل المسائل، ثم اشترِ اللاعبين أو افتح الباكات لتكوين فريق الـ 11 لاعباً!'
                    )}
                  </p>
                  <div className="flex gap-2 justify-center">
                    {onGoToLocker && (
                      <button
                        type="button"
                        onClick={onGoToLocker}
                        className="px-3 py-2 bg-neutral-900 text-amber-300 rounded-xl text-xs font-black cursor-pointer"
                      >
                        {t('Go to Store', 'متجر اللاعبين')}
                      </button>
                    )}
                    {onGoToPacks && (
                      <button
                        type="button"
                        onClick={onGoToPacks}
                        className="px-3 py-2 bg-amber-400 text-neutral-950 border border-neutral-900 rounded-xl text-xs font-black cursor-pointer"
                      >
                        {t('Open Packs', 'فتح الباكات')}
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
                  {filteredPlayers.map((player) => {
                    const assignedIdx = currentSquad.slots.findIndex((id) => id === player.id);
                    const isInSquad = assignedIdx !== -1;
                    const ovr = Math.min(
                      99,
                      Math.round((player.stats.speed + player.stats.power + player.stats.focus) / 3)
                    );

                    return (
                      <button
                        key={player.id}
                        type="button"
                        onClick={() => handleAssignPlayerToSlot(player.id)}
                        className={`w-full flex items-center justify-between gap-2.5 p-2 rounded-2xl border-2 text-left cursor-pointer transition-all ${
                          isInSquad
                            ? 'bg-amber-50 border-amber-500'
                            : 'bg-neutral-50 hover:bg-neutral-100 border-neutral-300'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={getPlayerPhotoUrl(player)}
                            alt={player.name}
                            loading="lazy"
                            decoding="async"
                            className="w-10 h-11 rounded-xl object-cover object-top border border-neutral-900 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1">
                              <span className="font-black text-xs text-neutral-900 truncate">{player.name}</span>
                              {player.hasBallonDor && <Trophy className="w-3 h-3 text-amber-500 fill-amber-400 shrink-0" />}
                            </div>
                            <span className="text-[10px] font-mono font-bold text-neutral-500">
                              OVR {ovr} · 🪙 {(player.price / 1000).toFixed(1).replace('.0', '')}K
                            </span>
                          </div>
                        </div>

                        <span
                          className={`px-2.5 py-1 rounded-xl text-[10px] font-black shrink-0 border ${
                            isInSquad
                              ? 'bg-neutral-900 text-amber-300 border-neutral-900'
                              : typeof selectedSlot === 'number'
                              ? 'bg-emerald-400 text-neutral-950 border-neutral-900'
                              : 'bg-white text-neutral-800 border-neutral-300'
                          }`}
                        >
                          {isInSquad
                            ? `${slotLabelMap[assignedIdx] || 'XI'} ✓`
                            : typeof selectedSlot === 'number'
                            ? t(`Put ${slotLabelMap[selectedSlot] || ''}`, `ضع في ${slotLabelMap[selectedSlot] || ''}`)
                            : t('+ Add', '+ إضافة')}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
