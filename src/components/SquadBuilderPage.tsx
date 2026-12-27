import React, { useMemo, useState } from 'react';
import { useAuth, createEmptySquad } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { CHARACTERS, MANAGERS, PLAYERS, getPlayerPhotoUrl } from '../data/characters';
import { CharacterItem, FormationId, SavedSquadPreset, UserSquad } from '../types';
import { SquadPitchView, FORMATION_ROWS, computeSquadDetailedStats } from './SquadPitchView';
import { sounds } from '../utils/audio';
import {
  ArrowLeftRight,
  Sparkles,
  Trash2,
  Wand2,
  Shield,
  Trophy,
  Search,
  UserCheck,
  Bookmark,
  Save,
  AlertTriangle,
  GripVertical,
  Check,
  X,
  BarChart3
} from 'lucide-react';

interface SquadBuilderPageProps {
  onGoToLocker?: () => void;
  onGoToPacks?: () => void;
}

const FORMATIONS: FormationId[] = ['4-3-3', '4-4-2', '3-5-2', '4-2-3-1'];

const savedSquadsStorageKey = (email: string) => `kids_center_saved_squads_${email.toLowerCase()}`;

function readInitialSavedSquads(email?: string, statsPresets?: SavedSquadPreset[]): SavedSquadPreset[] {
  if (Array.isArray(statsPresets) && statsPresets.length > 0) return statsPresets;
  if (!email) return [];
  try {
    const raw = localStorage.getItem(savedSquadsStorageKey(email));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const TeamStatsRadarChart: React.FC<{
  stats: { label: string; value: number }[];
}> = ({ stats }) => {
  const size = 210;
  const center = size / 2;
  const maxR = 74;
  const levels = [0.25, 0.5, 0.75, 1];
  const angleStep = (Math.PI * 2) / stats.length;

  const getPoint = (idx: number, ratio: number) => {
    const angle = -Math.PI / 2 + idx * angleStep;
    return {
      x: center + Math.cos(angle) * maxR * ratio,
      y: center + Math.sin(angle) * maxR * ratio
    };
  };

  const polygonPoints = stats
    .map((s, idx) => {
      const p = getPoint(idx, Math.max(0.06, Math.min(1, s.value / 100)));
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="w-full max-w-[215px] mx-auto select-none">
      {/* Concentric webs */}
      {levels.map((lvl) => (
        <polygon
          key={lvl}
          points={stats
            .map((_, idx) => {
              const p = getPoint(idx, lvl);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(' ')}
          fill="none"
          stroke="currentColor"
          className="text-slate-200 dark:text-slate-700/80"
          strokeWidth="1"
        />
      ))}

      {/* Axis spokes */}
      {stats.map((_, idx) => {
        const p = getPoint(idx, 1);
        return (
          <line
            key={idx}
            x1={center}
            y1={center}
            x2={p.x}
            y2={p.y}
            stroke="currentColor"
            className="text-slate-200 dark:text-slate-700/70"
            strokeWidth="1"
          />
        );
      })}

      {/* Data polygon */}
      <polygon
        points={polygonPoints}
        fill="rgba(16, 185, 129, 0.24)"
        stroke="#10b981"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />

      {/* Vertices & labels */}
      {stats.map((s, idx) => {
        const dp = getPoint(idx, Math.max(0.06, Math.min(1, s.value / 100)));
        const lp = getPoint(idx, 1.24);
        return (
          <g key={s.label}>
            <circle cx={dp.x} cy={dp.y} r="3.5" fill="#f59e0b" stroke="#0f172a" strokeWidth="1" />
            <text
              x={lp.x}
              y={lp.y - 3}
              textAnchor="middle"
              dominantBaseline="middle"
              className="fill-slate-600 dark:fill-slate-300 text-[9px] font-bold"
            >
              {s.label}
            </text>
            <text
              x={lp.x}
              y={lp.y + 8}
              textAnchor="middle"
              dominantBaseline="middle"
              className="fill-emerald-600 dark:fill-emerald-400 text-[10px] font-mono font-bold"
            >
              {s.value}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

export const SquadBuilderPage: React.FC<SquadBuilderPageProps> = ({ onGoToLocker, onGoToPacks }) => {
  const { user, updateSquad, saveSavedSquads } = useAuth();
  const { t } = useLanguage();

  const currentSquad: UserSquad = user?.squad || createEmptySquad();
  const [selectedSlot, setSelectedSlot] = useState<number | 'manager' | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [inspectedChar, setInspectedChar] = useState<CharacterItem | null>(null);

  const savedSquads = useMemo(
    () => readInitialSavedSquads(user?.email, user?.stats?.savedSquads),
    [user?.email, user?.stats?.savedSquads]
  );

  const [newPresetName, setNewPresetName] = useState('');
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [confirmModal, setConfirmModal] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => void;
  } | null>(null);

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

  const detailedStats = useMemo(() => computeSquadDetailedStats(currentSquad), [currentSquad]);

  const showToast = (msg: string) => {
    setSaveNotice(msg);
    window.setTimeout(() => setSaveNotice((prev) => (prev === msg ? null : prev)), 2500);
  };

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
      const mgr = currentSquad.managerId ? CHARACTERS.find((c) => c.id === currentSquad.managerId) : null;
      if (mgr) setInspectedChar(mgr);
      setSelectedSlot((prev) => (prev === 'manager' ? null : 'manager'));
      return;
    }

    const slotCharId = currentSquad.slots[slot];
    if (slotCharId) {
      const ch = CHARACTERS.find((c) => c.id === slotCharId);
      if (ch) setInspectedChar(ch);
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

  const handleDropOnPitchSlot = (targetSlot: number, payload: { fromSlot?: number; playerId?: string }) => {
    const nextSlots = [...currentSquad.slots];
    if (typeof payload.fromSlot === 'number' && payload.fromSlot !== targetSlot) {
      const temp = nextSlots[payload.fromSlot];
      nextSlots[payload.fromSlot] = nextSlots[targetSlot];
      nextSlots[targetSlot] = temp;
      updateSquad({ ...currentSquad, slots: nextSlots });
      sounds.playCorrect();
      setSelectedSlot(null);
      return;
    }
    if (payload.playerId) {
      const existingIdx = nextSlots.findIndex((id) => id === payload.playerId);
      if (existingIdx !== -1 && existingIdx !== targetSlot) {
        nextSlots[existingIdx] = nextSlots[targetSlot];
      }
      nextSlots[targetSlot] = payload.playerId;
      updateSquad({ ...currentSquad, slots: nextSlots });
      const ch = CHARACTERS.find((c) => c.id === payload.playerId);
      if (ch) setInspectedChar(ch);
      sounds.playCorrect();
      setSelectedSlot(null);
    }
  };

  const handleAssignPlayerToSlot = (playerId: string) => {
    sounds.playCorrect();
    const ch = CHARACTERS.find((c) => c.id === playerId);
    if (ch) setInspectedChar(ch);

    const nextSlots = [...currentSquad.slots];
    const existingIdx = nextSlots.findIndex((id) => id === playerId);

    if (typeof selectedSlot === 'number') {
      if (existingIdx !== -1 && existingIdx !== selectedSlot) {
        nextSlots[existingIdx] = nextSlots[selectedSlot];
      }
      nextSlots[selectedSlot] = playerId;
      updateSquad({ ...currentSquad, slots: nextSlots });
      setSelectedSlot(null);
      return;
    }

    if (existingIdx !== -1) {
      setSelectedSlot(existingIdx);
      return;
    }
    const emptyIdx = nextSlots.findIndex((id) => !id);
    if (emptyIdx !== -1) {
      nextSlots[emptyIdx] = playerId;
      updateSquad({ ...currentSquad, slots: nextSlots });
    } else {
      setSelectedSlot(9);
    }
  };

  const handleAssignManager = (managerId: string | null) => {
    sounds.playCorrect();
    updateSquad({
      ...currentSquad,
      managerId
    });
    if (managerId) {
      const mgr = CHARACTERS.find((c) => c.id === managerId);
      if (mgr) setInspectedChar(mgr);
    }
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
    showToast(t('Auto-filled your strongest XI!', 'تم اختيار أقوى 11 لاعباً!'));
  };

  const handleRequestClearAll = () => {
    if (detailedStats.filledCount === 0 && !currentSquad.managerId) return;
    setConfirmModal({
      title: t('Clear Current Lineup?', 'تفريغ التشكيلة الحالية؟'),
      message: t(
        'All players and the manager will be removed from the pitch. Your saved squads stay safe.',
        'سيتم إزالة جميع اللاعبين والمدرب من الملعب. تشكيلاتك المحفوظة ستبقى بأمان.'
      ),
      confirmLabel: t('Clear Pitch', 'تفريغ الملعب'),
      onConfirm: () => {
        sounds.playKeyClick();
        updateSquad(createEmptySquad(currentSquad.formation));
        setSelectedSlot(null);
        setConfirmModal(null);
      }
    });
  };

  const handleSavePreset = () => {
    const cleanName = newPresetName.trim() || `${currentSquad.formation} Squad`;
    const existing = savedSquads.find((p) => p.name.toLowerCase() === cleanName.toLowerCase());

    const commitSave = () => {
      const nextPreset: SavedSquadPreset = {
        id: existing ? existing.id : `sq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: cleanName,
        squad: {
          formation: currentSquad.formation,
          slots: [...currentSquad.slots],
          managerId: currentSquad.managerId
        },
        updatedAt: new Date().toISOString()
      };
      const nextList = existing
        ? savedSquads.map((p) => (p.id === existing.id ? nextPreset : p))
        : [nextPreset, ...savedSquads].slice(0, 8);
      saveSavedSquads(nextList);
      setNewPresetName('');
      sounds.playUnlock();
      showToast(t(`Saved "${cleanName}"!`, `تم حفظ "${cleanName}"!`));
    };

    if (existing) {
      setConfirmModal({
        title: t('Replace Saved Formation?', 'استبدال التشكيلة المحفوظة؟'),
        message: t(
          `A saved squad named "${existing.name}" already exists. Do you want to overwrite it with your current pitch lineup?`,
          `توجد تشكيلة محفوظة باسم "${existing.name}". هل تريد استبدالها بتشكيلتك الحالية؟`
        ),
        confirmLabel: t('Overwrite', 'استبدال'),
        onConfirm: () => {
          commitSave();
          setConfirmModal(null);
        }
      });
      return;
    }

    commitSave();
  };

  const handleLoadPreset = (preset: SavedSquadPreset) => {
    const apply = () => {
      sounds.playCorrect();
      updateSquad({
        formation: preset.squad.formation,
        slots: [...preset.squad.slots],
        managerId: preset.squad.managerId
      });
      setSelectedSlot(null);
      showToast(t(`Loaded "${preset.name}"`, `تم تحميل "${preset.name}"`));
    };
    if (detailedStats.filledCount > 0) {
      setConfirmModal({
        title: t(`Switch to "${preset.name}"?`, `التبديل إلى "${preset.name}"؟`),
        message: t(
          'Your active pitch lineup will be replaced with this saved formation.',
          'سيتم استبدال التشكيلة الحالية على الملعب بهذه التشكيلة المحفوظة.'
        ),
        confirmLabel: t('Load Squad', 'تحميل التشكيلة'),
        onConfirm: () => {
          apply();
          setConfirmModal(null);
        }
      });
      return;
    }
    apply();
  };

  const handleDeletePreset = (preset: SavedSquadPreset) => {
    setConfirmModal({
      title: t('Delete Saved Squad?', 'حذف التشكيلة المحفوظة؟'),
      message: t(`Remove "${preset.name}" permanently from your saved formations?`, `حذف "${preset.name}" نهائياً من تشكيلاتك المحفوظة؟`),
      confirmLabel: t('Delete', 'حذف'),
      onConfirm: () => {
        saveSavedSquads(savedSquads.filter((p) => p.id !== preset.id));
        sounds.playKeyClick();
        setConfirmModal(null);
      }
    });
  };

  const selectedSlotPlayerId = typeof selectedSlot === 'number' ? currentSquad.slots[selectedSlot] : null;
  const selectedSlotChar = selectedSlotPlayerId ? CHARACTERS.find((c) => c.id === selectedSlotPlayerId) : null;
  const activeInspectorChar = inspectedChar || selectedSlotChar || ownedPlayers[0] || null;

  const radarData = [
    { label: t('ATT', 'هجوم'), value: detailedStats.att },
    { label: t('SPD', 'سرعة'), value: detailedStats.speed },
    { label: t('PWR', 'قوة'), value: detailedStats.power },
    { label: t('DEF', 'دفاع'), value: detailedStats.def },
    { label: t('FOC', 'تركيز'), value: detailedStats.focus },
    { label: t('MID', 'وسط'), value: detailedStats.mid }
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header Banner */}
      <div className="relative overflow-hidden bg-slate-950 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl text-white flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
        <div
          className="pointer-events-none absolute inset-0 opacity-25"
          style={{
            backgroundImage: 'radial-gradient(circle at 80% 20%, rgba(16,185,129,0.55), transparent 55%)'
          }}
        />
        <div className="relative z-10 space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 text-emerald-300 text-xs font-semibold uppercase tracking-wide">
            <Shield className="w-3.5 h-3.5" />
            <span>{t('MY TEAM — TACTICAL LINEUP', 'فريقي — المركز التكتيكي')}</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight [text-wrap:balance]">
            {t('Tactical Lineup Center', 'تشكيلة فريقي التكتيكية')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-xl">
            {t(
              'Drag and drop players directly onto the pitch, swap positions effortlessly, save multiple custom formations, and analyze your real team strengths before kick-off.',
              'اسحب وأفلت اللاعبين مباشرة داخل الملعب، بدّل المراكز بسهولة، احفظ عدة خطط وتشكيلات مخصصة، وحلّل قوة فريقك قبل خوض المباريات.'
            )}
          </p>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-3 shrink-0">
          <div className="bg-slate-900/90 border border-amber-400/50 px-4 py-2 rounded-xl text-center">
            <span className="text-[10px] font-semibold text-amber-300 block">{t('Squad OVR', 'تقييم الفريق')}</span>
            <span className="font-mono tabular-nums text-xl font-bold text-white" dir="ltr">
              {detailedStats.avgOvr || '--'}
            </span>
          </div>
          <div className="bg-slate-900/90 border border-slate-700 px-4 py-2 rounded-xl text-center">
            <span className="text-[10px] font-semibold text-slate-400 block">{t('Players', 'اللاعبون')}</span>
            <span className="font-mono tabular-nums text-xl font-bold text-emerald-400" dir="ltr">
              {detailedStats.filledCount}/11
            </span>
          </div>
        </div>
      </div>

      {saveNotice && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-400/60 text-emerald-900 dark:text-emerald-200 text-xs font-semibold flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-500 shrink-0" />
          <span>{saveNotice}</span>
        </div>
      )}

      {/* Formation & Quick Actions */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 mr-1">
            {t('Formation:', 'الخطة:')}
          </span>
          {FORMATIONS.map((fmt) => (
            <button
              key={fmt}
              type="button"
              onClick={() => handleFormationChange(fmt)}
              className={`px-3.5 py-2 rounded-xl border font-mono tabular-nums text-xs font-bold cursor-pointer transition-colors ${
                currentSquad.formation === fmt
                  ? 'bg-slate-900 dark:bg-emerald-500 text-amber-300 dark:text-slate-950 border-slate-900 dark:border-emerald-400'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-slate-400'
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
            className="px-4 py-2 bg-amber-400 hover:bg-amber-300 disabled:bg-slate-200 disabled:text-slate-400 text-slate-950 rounded-xl font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span>{t('Auto-Fill Best XI', 'أقوى 11 تلقائياً')}</span>
          </button>

          <button
            type="button"
            onClick={handleRequestClearAll}
            className="px-3.5 py-2 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/40 rounded-xl font-semibold text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t('Clear Pitch', 'تفريغ الملعب')}</span>
          </button>
        </div>
      </div>

      {/* Main Tactical Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Pitch + Saved Squads + Team Analytics */}
        <div className="lg:col-span-7 space-y-5">
          {selectedSlot !== null && (
            <div className="bg-amber-50 dark:bg-amber-950/35 border border-amber-400/60 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-950 dark:text-amber-200">
                <ArrowLeftRight className="w-4 h-4 text-amber-500 shrink-0" />
                <span>
                  {selectedSlot === 'manager'
                    ? t('Pick a Manager from the list on the right.', 'اختر مدرباً من القائمة لتعيينه.')
                    : t(
                        `Selected [${slotLabelMap[selectedSlot] || 'POS'}]${selectedSlotChar ? ` (${selectedSlotChar.name})` : ''} — click another spot to swap or drop a player.`,
                        `المختار [${slotLabelMap[selectedSlot] || 'مركز'}]${selectedSlotChar ? ` (${selectedSlotChar.name})` : ''} — اضغط مركزاً آخر للتبديل أو اسحب لاعباً.`
                      )}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {((selectedSlot === 'manager' && currentSquad.managerId) ||
                  (typeof selectedSlot === 'number' && currentSquad.slots[selectedSlot])) && (
                  <button
                    type="button"
                    onClick={handleClearSelectedSlot}
                    className="px-2.5 py-1 bg-rose-600 text-white rounded-lg text-[11px] font-semibold cursor-pointer"
                  >
                    {t('Remove', 'إزالة')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedSlot(null)}
                  className="px-2.5 py-1 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg text-[11px] font-semibold cursor-pointer"
                >
                  {t('Done', 'تم')}
                </button>
              </div>
            </div>
          )}

          <SquadPitchView
            squad={currentSquad}
            interactive
            selectedSlot={selectedSlot}
            onSelectSlot={handleSelectPitchSlot}
            onDropSlot={handleDropOnPitchSlot}
          />

          {/* Team Analytics & Saved Formations */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Team Stats Radar */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-emerald-500" />
                  <span>{t('Team Strength Profile', 'تحليل قوة الفريق')}</span>
                </h3>
                <span className="font-mono tabular-nums text-xs font-bold text-amber-600 dark:text-amber-400">
                  OVR {detailedStats.avgOvr || '--'}
                </span>
              </div>
              <TeamStatsRadarChart stats={radarData} />
              <div className="grid grid-cols-3 gap-2 text-center pt-1">
                {[
                  { label: t('ATT', 'هجوم'), val: detailedStats.att },
                  { label: t('MID', 'وسط'), val: detailedStats.mid },
                  { label: t('DEF', 'دفاع'), val: detailedStats.def }
                ].map((m) => (
                  <div key={m.label} className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70">
                    <span className="font-mono tabular-nums text-base font-bold text-slate-900 dark:text-white block">{m.val || '--'}</span>
                    <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">{m.label}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Saved Formations Library */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3 flex flex-col">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Bookmark className="w-4 h-4 text-amber-500" />
                  <span>{t('Saved Formations', 'التشكيلات المحفوظة')}</span>
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">{savedSquads.length}/8</span>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={28}
                  value={newPresetName}
                  onChange={(e) => setNewPresetName(e.target.value)}
                  placeholder={t('Squad name (e.g. Fast Attack)', 'اسم التشكيلة (مثل: هجوم سريع)')}
                  className="flex-1 min-w-0 px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-neutral-950 placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <button
                  type="button"
                  onClick={handleSavePreset}
                  className="px-3 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-xl font-bold text-xs flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{t('Save', 'حفظ')}</span>
                </button>
              </div>

              {savedSquads.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center py-6 text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl">
                  {t('Save your favorite lineups here to switch instantly before matches.', 'احفظ تشكيلاتك المفضلة هنا للتبديل بينها سريعاً قبل المباريات.')}
                </div>
              ) : (
                <div className="space-y-2 max-h-[210px] overflow-y-auto pr-1">
                  {savedSquads.map((preset) => {
                    const st = computeSquadDetailedStats(preset.squad);
                    return (
                      <div
                        key={preset.id}
                        className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-slate-900 dark:text-white block truncate">{preset.name}</span>
                          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {preset.squad.formation} · OVR {st.avgOvr || '--'} · {st.filledCount}/11
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleLoadPreset(preset)}
                            className="px-2.5 py-1 bg-slate-900 dark:bg-emerald-500 text-white dark:text-slate-950 rounded-lg text-[11px] font-semibold cursor-pointer"
                          >
                            {t('Load', 'تحميل')}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeletePreset(preset)}
                            className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg cursor-pointer"
                            aria-label="Delete squad"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Owned Roster Picker + Attribute Inspector */}
        <div className="lg:col-span-5 space-y-5">
          {/* Character Inspector */}
          {activeInspectorChar && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex items-center gap-4">
              <img
                src={getPlayerPhotoUrl(activeInspectorChar)}
                alt={activeInspectorChar.name}
                className="w-16 h-20 rounded-xl object-cover object-top border border-slate-300 dark:border-slate-700 shrink-0 bg-slate-900"
              />
              <div className="flex-1 min-w-0 space-y-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white truncate">{activeInspectorChar.name}</h4>
                    {activeInspectorChar.hasBallonDor && <Trophy className="w-3.5 h-3.5 text-amber-500 fill-amber-400 shrink-0" />}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {activeInspectorChar.tier} · {activeInspectorChar.title}
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-2 font-mono tabular-nums text-[11px]">
                  {[
                    { k: t('SPD', 'سرعة'), v: activeInspectorChar.stats.speed },
                    { k: t('PWR', 'قوة'), v: activeInspectorChar.stats.power },
                    { k: t('FOC', 'تركيز'), v: activeInspectorChar.stats.focus }
                  ].map((s) => (
                    <div key={s.k} className="bg-slate-50 dark:bg-slate-800/80 rounded-lg px-2 py-1 text-center border border-slate-200 dark:border-slate-700">
                      <span className="text-slate-500 dark:text-slate-400 text-[9px] block">{s.k}</span>
                      <span className="font-bold text-slate-900 dark:text-emerald-400">{s.v}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Owned Players & Managers List */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  sounds.playKeyClick();
                  if (selectedSlot === 'manager') setSelectedSlot(null);
                }}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  selectedSlot !== 'manager'
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-amber-300 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t(`My Players (${ownedPlayers.length})`, `لاعبي (${ownedPlayers.length})`)}
              </button>
              <button
                type="button"
                onClick={() => {
                  sounds.playKeyClick();
                  setSelectedSlot('manager');
                }}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  selectedSlot === 'manager'
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-emerald-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t(`Managers (${ownedManagers.length}/5)`, `المدربون (${ownedManagers.length}/5)`)}
              </button>
            </div>

            {selectedSlot === 'manager' ? (
              <div className="space-y-3">
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-500/30 rounded-xl text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
                  <UserCheck className="w-4 h-4 shrink-0 text-emerald-500" />
                  <span>
                    {t(
                      'Assign one of your owned Managers for a +1 to +3 Squad OVR boost.',
                      'عيّن أحد مدربيك المملوكين لرفع تقييم الفريق من +1 إلى +3.'
                    )}
                  </span>
                </div>

                {ownedManagers.length === 0 ? (
                  <div className="py-8 text-center space-y-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-4">
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                      {t('No Managers Owned Yet', 'لا تملك أي مدرب بعد')}
                    </h4>
                    <div className="flex gap-2 justify-center pt-1">
                      {onGoToLocker && (
                        <button
                          type="button"
                          onClick={onGoToLocker}
                          className="px-3 py-2 bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 rounded-lg text-xs font-bold cursor-pointer"
                        >
                          {t('Managers Store', 'متجر المدربين')}
                        </button>
                      )}
                      {onGoToPacks && (
                        <button
                          type="button"
                          onClick={onGoToPacks}
                          className="px-3 py-2 bg-emerald-500 text-slate-950 rounded-lg text-xs font-bold cursor-pointer"
                        >
                          {t('Managers Pack', 'باكة المدربين')}
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                    {ownedManagers.map((mgr) => {
                      const isEquippedMgr = currentSquad.managerId === mgr.id;
                      const ovr = Math.min(99, Math.round((mgr.stats.speed + mgr.stats.power + mgr.stats.focus) / 3));
                      return (
                        <button
                          key={mgr.id}
                          type="button"
                          onMouseEnter={() => setInspectedChar(mgr)}
                          onClick={() => handleAssignManager(isEquippedMgr ? null : mgr.id)}
                          className={`w-full flex items-center justify-between gap-3 p-2.5 rounded-xl border text-left cursor-pointer transition-colors ${
                            isEquippedMgr
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500'
                              : 'bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={getPlayerPhotoUrl(mgr)}
                              alt={mgr.name}
                              className="w-11 h-14 rounded-lg object-cover object-top shrink-0"
                            />
                            <div className="min-w-0">
                              <h4 className="font-bold text-sm text-slate-900 dark:text-white truncate">{mgr.name}</h4>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{mgr.title}</p>
                              <span className="font-mono tabular-nums text-[10px] font-bold text-amber-600 dark:text-amber-400">
                                OVR {ovr} · {mgr.price.toLocaleString()}
                              </span>
                            </div>
                          </div>
                          <span
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold shrink-0 ${
                              isEquippedMgr
                                ? 'bg-emerald-500 text-slate-950'
                                : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700'
                            }`}
                          >
                            {isEquippedMgr ? t('Active', 'نشط') : t('Assign', 'تعيين')}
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
                  <Search className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder={t('Filter players or drag onto pitch...', 'ابحث أو اسحب اللاعب للملعب...')}
                    className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-neutral-950 placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                {ownedPlayers.length === 0 ? (
                  <div className="py-8 text-center space-y-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-4">
                    <Sparkles className="w-8 h-8 text-amber-500 mx-auto" />
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                      {t('Your Locker is Empty', 'خزنتك فارغة حالياً')}
                    </h4>
                    <div className="flex gap-2 justify-center">
                      {onGoToLocker && (
                        <button
                          type="button"
                          onClick={onGoToLocker}
                          className="px-3 py-2 bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 rounded-lg text-xs font-bold cursor-pointer"
                        >
                          {t('Go to Store', 'متجر اللاعبين')}
                        </button>
                      )}
                      {onGoToPacks && (
                        <button
                          type="button"
                          onClick={onGoToPacks}
                          className="px-3 py-2 bg-emerald-500 text-slate-950 rounded-lg text-xs font-bold cursor-pointer"
                        >
                          {t('Open Packs', 'فتح الباكات')}
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                    {filteredPlayers.map((player) => {
                      const assignedIdx = currentSquad.slots.findIndex((id) => id === player.id);
                      const isInSquad = assignedIdx !== -1;
                      const ovr = Math.min(99, Math.round((player.stats.speed + player.stats.power + player.stats.focus) / 3));

                      return (
                        <button
                          key={player.id}
                          type="button"
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData('application/json', JSON.stringify({ playerId: player.id }));
                            e.dataTransfer.effectAllowed = 'move';
                            setInspectedChar(player);
                          }}
                          onMouseEnter={() => setInspectedChar(player)}
                          onClick={() => handleAssignPlayerToSlot(player.id)}
                          className={`w-full flex items-center justify-between gap-2.5 p-2 rounded-xl border text-left cursor-grab active:cursor-grabbing transition-colors ${
                            isInSquad
                              ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-400/70'
                              : 'bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <GripVertical className="w-3.5 h-3.5 text-slate-400 shrink-0 hidden sm:block" />
                            <img
                              src={getPlayerPhotoUrl(player)}
                              alt={player.name}
                              loading="lazy"
                              decoding="async"
                              draggable={false}
                              className="w-10 h-11 rounded-lg object-cover object-top shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1">
                                <span className="font-bold text-xs text-slate-900 dark:text-white truncate">{player.name}</span>
                                {player.hasBallonDor && <Trophy className="w-3 h-3 text-amber-500 fill-amber-400 shrink-0" />}
                              </div>
                              <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                OVR {ovr} · {(player.price / 1000).toFixed(1).replace('.0', '')}K
                              </span>
                            </div>
                          </div>

                          <span
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold shrink-0 ${
                              isInSquad
                                ? 'bg-slate-900 dark:bg-amber-400 text-amber-300 dark:text-slate-950'
                                : typeof selectedSlot === 'number'
                                ? 'bg-emerald-500 text-slate-950'
                                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {isInSquad
                              ? `${slotLabelMap[assignedIdx] || 'XI'}`
                              : typeof selectedSlot === 'number'
                              ? t(`Put ${slotLabelMap[selectedSlot] || ''}`, `ضع ${slotLabelMap[selectedSlot] || ''}`)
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

      {/* In-Page Confirmation Modal */}
      {confirmModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/50 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">{confirmModal.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{confirmModal.message}</p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold cursor-pointer"
              >
                {t('Cancel', 'إلغاء')}
              </button>
              <button
                type="button"
                onClick={confirmModal.onConfirm}
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer"
              >
                {confirmModal.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
