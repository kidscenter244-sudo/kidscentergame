import React from 'react';
import { CHARACTERS, getPlayerPhotoUrl } from '../data/characters';
import { FormationId, UserSquad } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { Shield, Trophy, UserCheck } from 'lucide-react';

export interface FormationSlotMeta {
  index: number;
  label: string;
}

export const FORMATION_ROWS: Record<FormationId, FormationSlotMeta[][]> = {
  '4-3-3': [
    [
      { index: 8, label: 'LW' },
      { index: 9, label: 'ST' },
      { index: 10, label: 'RW' }
    ],
    [
      { index: 5, label: 'CM' },
      { index: 6, label: 'CDM' },
      { index: 7, label: 'CM' }
    ],
    [
      { index: 1, label: 'LB' },
      { index: 2, label: 'CB' },
      { index: 3, label: 'CB' },
      { index: 4, label: 'RB' }
    ],
    [{ index: 0, label: 'GK' }]
  ],
  '4-4-2': [
    [
      { index: 9, label: 'ST' },
      { index: 10, label: 'ST' }
    ],
    [
      { index: 5, label: 'LM' },
      { index: 6, label: 'CM' },
      { index: 7, label: 'CM' },
      { index: 8, label: 'RM' }
    ],
    [
      { index: 1, label: 'LB' },
      { index: 2, label: 'CB' },
      { index: 3, label: 'CB' },
      { index: 4, label: 'RB' }
    ],
    [{ index: 0, label: 'GK' }]
  ],
  '3-5-2': [
    [
      { index: 9, label: 'ST' },
      { index: 10, label: 'ST' }
    ],
    [
      { index: 4, label: 'LM' },
      { index: 5, label: 'CM' },
      { index: 6, label: 'CAM' },
      { index: 7, label: 'CM' },
      { index: 8, label: 'RM' }
    ],
    [
      { index: 1, label: 'CB' },
      { index: 2, label: 'CB' },
      { index: 3, label: 'CB' }
    ],
    [{ index: 0, label: 'GK' }]
  ],
  '4-2-3-1': [
    [{ index: 10, label: 'ST' }],
    [
      { index: 7, label: 'LAM' },
      { index: 8, label: 'CAM' },
      { index: 9, label: 'RAM' }
    ],
    [
      { index: 5, label: 'CDM' },
      { index: 6, label: 'CDM' }
    ],
    [
      { index: 1, label: 'LB' },
      { index: 2, label: 'CB' },
      { index: 3, label: 'CB' },
      { index: 4, label: 'RB' }
    ],
    [{ index: 0, label: 'GK' }]
  ]
};

export function computeSquadOvr(squad: UserSquad): { avgOvr: number; filledCount: number; managerBoost: number } {
  let sum = 0;
  let count = 0;
  for (const cid of squad.slots || []) {
    if (!cid) continue;
    const ch = CHARACTERS.find((c) => c.id === cid);
    if (ch) {
      const ovr = Math.min(99, Math.round((ch.stats.speed + ch.stats.power + ch.stats.focus) / 3));
      sum += ovr;
      count += 1;
    }
  }
  const manager = squad.managerId ? CHARACTERS.find((c) => c.id === squad.managerId) : null;
  const managerBoost = manager ? (manager.price >= 15000 ? 3 : manager.price >= 10000 ? 2 : 1) : 0;
  const base = count > 0 ? Math.round(sum / count) : 0;
  return {
    avgOvr: count > 0 ? Math.min(99, base + managerBoost) : 0,
    filledCount: count,
    managerBoost
  };
}

export interface SquadDetailedStats {
  avgOvr: number;
  filledCount: number;
  managerBoost: number;
  att: number;
  mid: number;
  def: number;
  speed: number;
  power: number;
  focus: number;
}

export function computeSquadDetailedStats(squad: UserSquad): SquadDetailedStats {
  const { avgOvr, filledCount, managerBoost } = computeSquadOvr(squad);
  if (filledCount === 0) {
    return { avgOvr: 0, filledCount: 0, managerBoost, att: 0, mid: 0, def: 0, speed: 0, power: 0, focus: 0 };
  }
  const rows = FORMATION_ROWS[squad.formation] || FORMATION_ROWS['4-3-3'];
  const getAvgForIndices = (indices: number[]) => {
    const vals: number[] = [];
    for (const idx of indices) {
      const cid = squad.slots?.[idx];
      if (!cid) continue;
      const ch = CHARACTERS.find((c) => c.id === cid);
      if (ch) vals.push(Math.min(99, Math.round((ch.stats.speed + ch.stats.power + ch.stats.focus) / 3)));
    }
    if (vals.length === 0) return avgOvr;
    return Math.min(99, Math.round(vals.reduce((a, b) => a + b, 0) / vals.length + managerBoost));
  };

  const attIdx = rows[0].map((s) => s.index);
  const defIdx = rows.slice(-2).flat().map((s) => s.index);
  const midIdx = rows.length > 2 ? rows.slice(1, -2).flat().map((s) => s.index) : rows[0].map((s) => s.index);

  let sumSpd = 0;
  let sumPwr = 0;
  let sumFoc = 0;
  let statCount = 0;
  for (const cid of squad.slots || []) {
    if (!cid) continue;
    const ch = CHARACTERS.find((c) => c.id === cid);
    if (ch) {
      sumSpd += ch.stats.speed;
      sumPwr += ch.stats.power;
      sumFoc += ch.stats.focus;
      statCount += 1;
    }
  }
  const spd = statCount > 0 ? Math.min(99, Math.round(sumSpd / statCount + managerBoost)) : 0;
  const pwr = statCount > 0 ? Math.min(99, Math.round(sumPwr / statCount + managerBoost)) : 0;
  const foc = statCount > 0 ? Math.min(99, Math.round(sumFoc / statCount + managerBoost)) : 0;

  return {
    avgOvr,
    filledCount,
    managerBoost,
    att: getAvgForIndices(attIdx),
    mid: getAvgForIndices(midIdx.length ? midIdx : attIdx),
    def: getAvgForIndices(defIdx),
    speed: spd,
    power: pwr,
    focus: foc
  };
}

interface SquadPitchViewProps {
  squad: UserSquad;
  interactive?: boolean;
  compact?: boolean;
  selectedSlot?: number | 'manager' | null;
  onSelectSlot?: (slot: number | 'manager') => void;
  onDropSlot?: (targetSlot: number, payload: { fromSlot?: number; playerId?: string }) => void;
}

export const SquadPitchView: React.FC<SquadPitchViewProps> = ({
  squad,
  interactive = false,
  compact = false,
  selectedSlot = null,
  onSelectSlot,
  onDropSlot
}) => {
  const { t } = useLanguage();
  const [dragOverSlot, setDragOverSlot] = React.useState<number | null>(null);
  const formation: FormationId = FORMATION_ROWS[squad.formation] ? squad.formation : '4-3-3';
  const rows = FORMATION_ROWS[formation];
  const manager = squad.managerId ? CHARACTERS.find((c) => c.id === squad.managerId) : null;
  const { avgOvr, filledCount, managerBoost } = computeSquadOvr(squad);

  return (
    <div className="space-y-3">
      {/* Top Pitch Meta Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900 dark:bg-slate-950 text-white px-4 py-2.5 rounded-2xl border border-slate-700/80 shadow-md">
        <div className="flex items-center gap-2.5">
          <span className="px-2.5 py-1 bg-amber-400 text-slate-950 rounded-lg font-mono font-bold text-xs tabular-nums">
            {formation}
          </span>
          <span className="text-xs font-semibold text-slate-200 tabular-nums">
            {t(`Starting XI: ${filledCount}/11`, `التشكيلة الأساسية: ${filledCount}/11`)}
          </span>
        </div>

        <div className="flex items-center gap-2 font-mono text-xs font-bold tabular-nums" dir="ltr">
          {managerBoost > 0 && (
            <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 rounded-lg text-[10px]">
              +{managerBoost} MGR
            </span>
          )}
          <span className="px-2.5 py-1 bg-slate-800 border border-amber-400/70 text-amber-300 rounded-lg">
            OVR {avgOvr || '--'}
          </span>
        </div>
      </div>

      {/* Football Pitch */}
      <div
        className={`relative rounded-2xl border border-emerald-900/80 overflow-hidden shadow-xl ${
          compact ? 'p-3 sm:p-4' : 'p-4 sm:p-6'
        }`}
        style={{
          backgroundImage:
            'linear-gradient(180deg, rgba(6,78,59,0.72), rgba(2,44,34,0.82)), repeating-linear-gradient(180deg, #15803d 0px, #15803d 48px, #166534 48px, #166534 96px)'
        }}
      >
        {/* Pitch Markings */}
        <div className="pointer-events-none absolute inset-3 border-2 border-white/25 rounded-xl" />
        <div className="pointer-events-none absolute left-3 right-3 top-1/2 h-0.5 bg-white/25" />
        <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-24 h-24 rounded-full border-2 border-white/25" />
        <div className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 w-40 h-14 border-b-2 border-x-2 border-white/25 rounded-b-xl" />
        <div className="pointer-events-none absolute left-1/2 bottom-3 -translate-x-1/2 w-40 h-14 border-t-2 border-x-2 border-white/25 rounded-t-xl" />

        {/* Formation Rows */}
        <div className={`relative z-10 flex flex-col ${compact ? 'gap-2.5' : 'gap-4 sm:gap-5'}`}>
          {rows.map((row, rowIdx) => (
            <div key={rowIdx} className="flex items-center justify-around gap-1.5 sm:gap-3">
              {row.map((slotMeta) => {
                const charId = squad.slots?.[slotMeta.index] || null;
                const player = charId ? CHARACTERS.find((c) => c.id === charId) : null;
                const isSelected = selectedSlot === slotMeta.index;
                const isDragOver = dragOverSlot === slotMeta.index;
                const ovr = player
                  ? Math.min(99, Math.round((player.stats.speed + player.stats.power + player.stats.focus) / 3))
                  : null;

                return (
                  <button
                    key={slotMeta.index}
                    type="button"
                    disabled={!interactive}
                    draggable={interactive && Boolean(player)}
                    onDragStart={(e) => {
                      if (!interactive || !player) return;
                      e.dataTransfer.setData('application/json', JSON.stringify({ fromSlot: slotMeta.index, playerId: player.id }));
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    onDragOver={(e) => {
                      if (!interactive || !onDropSlot) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverSlot !== slotMeta.index) setDragOverSlot(slotMeta.index);
                    }}
                    onDragLeave={() => {
                      if (dragOverSlot === slotMeta.index) setDragOverSlot(null);
                    }}
                    onDrop={(e) => {
                      if (!interactive || !onDropSlot) return;
                      e.preventDefault();
                      setDragOverSlot(null);
                      try {
                        const data = JSON.parse(e.dataTransfer.getData('application/json') || '{}');
                        if (typeof data.fromSlot === 'number' || typeof data.playerId === 'string') {
                          onDropSlot(slotMeta.index, data);
                        }
                      } catch {}
                    }}
                    onClick={() => interactive && onSelectSlot?.(slotMeta.index)}
                    className={`group relative flex flex-col items-center transition-all ${
                      interactive ? 'cursor-pointer hover:-translate-y-1' : 'cursor-default'
                    } ${compact ? 'w-14 sm:w-16' : 'w-16 sm:w-[88px]'}`}
                  >
                    <div
                      className={`relative w-full ${
                        compact ? 'h-16 sm:h-20' : 'h-20 sm:h-24'
                      } rounded-xl border-2 overflow-hidden flex items-center justify-center transition-all ${
                        isDragOver
                          ? 'border-emerald-300 ring-4 ring-emerald-400/70 scale-105 bg-emerald-950/80 shadow-xl'
                          : isSelected
                          ? 'border-amber-300 ring-4 ring-amber-400/70 scale-105 bg-slate-900 shadow-xl'
                          : player
                          ? player.hasBallonDor
                            ? 'border-amber-400 bg-slate-900 shadow-lg'
                            : 'border-white/90 bg-slate-900 shadow-md'
                          : 'border-dashed border-white/65 bg-black/35 hover:bg-black/50'
                      }`}
                    >
                      {player ? (
                        <>
                          <img
                            src={getPlayerPhotoUrl(player)}
                            alt={player.name}
                            loading="lazy"
                            decoding="async"
                            draggable={false}
                            className="w-full h-full object-cover object-top"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = '/images/players/kane-9.jpg';
                            }}
                          />
                          <div className="absolute top-1 left-1 bg-slate-950/90 border border-amber-400/80 rounded px-1 font-mono tabular-nums text-[9px] font-bold text-amber-300 leading-tight">
                            {ovr}
                          </div>
                          {player.hasBallonDor && (
                            <div className="absolute top-1 right-1 bg-amber-400 text-slate-950 rounded p-0.5">
                              <Trophy className="w-2.5 h-2.5 fill-slate-950" />
                            </div>
                          )}
                          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/75 to-transparent px-1 py-0.5 text-center">
                            <span className="text-[9px] sm:text-[10px] font-bold text-white block truncate leading-tight">
                              {player.name.split(' ').slice(-1)[0]}
                            </span>
                          </div>
                        </>
                      ) : (
                        <div className="flex flex-col items-center justify-center text-white/85">
                          <span className="text-base sm:text-lg font-bold leading-none">+</span>
                          <span className="text-[8px] sm:text-[9px] font-bold uppercase mt-0.5">{slotMeta.label}</span>
                        </div>
                      )}
                    </div>
                    <span
                      className={`mt-1 px-1.5 py-0.5 rounded text-[9px] font-mono font-bold border ${
                        isSelected
                          ? 'bg-amber-400 text-slate-950 border-slate-900'
                          : 'bg-slate-950/90 text-white border-white/20'
                      }`}
                    >
                      {slotMeta.label}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Manager Dugout Slot */}
      <div
        onClick={() => interactive && onSelectSlot?.('manager')}
        className={`rounded-2xl border p-3.5 flex items-center justify-between gap-3 transition-all shadow-sm ${
          interactive ? 'cursor-pointer hover:border-emerald-500/70' : ''
        } ${
          selectedSlot === 'manager'
            ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-400 ring-2 ring-amber-400/50'
            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-14 h-16 rounded-xl border border-slate-300 dark:border-slate-700 overflow-hidden bg-slate-900 shrink-0 flex items-center justify-center">
            {manager ? (
              <img
                src={getPlayerPhotoUrl(manager)}
                alt={manager.name}
                className="w-full h-full object-cover object-top"
              />
            ) : (
              <span className="text-2xl">👔</span>
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="px-2 py-0.5 bg-slate-900 dark:bg-slate-800 text-amber-300 rounded text-[10px] font-bold uppercase flex items-center gap-1">
                <UserCheck className="w-3 h-3" />
                {t('Head Coach', 'المدرب')}
              </span>
              {manager && (
                <span className="px-2 py-0.5 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 rounded text-[10px] font-mono font-bold tabular-nums">
                  +{managerBoost} OVR
                </span>
              )}
            </div>
            <h4 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white truncate mt-1">
              {manager ? manager.name : t('No Manager Assigned', 'لم يتم تعيين مدرب')}
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {manager
                ? manager.title
                : interactive
                ? t('Click to assign one of your owned managers', 'اضغط لاختيار أحد المدربين المملوكين')
                : t('No manager on the touchline', 'لا يوجد مدرب حالياً')}
            </p>
          </div>
        </div>

        {interactive && (
          <span className="px-3 py-1.5 bg-slate-900 dark:bg-emerald-500 text-white dark:text-slate-950 rounded-lg text-xs font-semibold shrink-0 flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5" />
            <span>{manager ? t('Change', 'تغيير') : t('Pick', 'اختيار')}</span>
          </span>
        )}
      </div>
    </div>
  );
};

