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

interface SquadPitchViewProps {
  squad: UserSquad;
  interactive?: boolean;
  compact?: boolean;
  selectedSlot?: number | 'manager' | null;
  onSelectSlot?: (slot: number | 'manager') => void;
}

export const SquadPitchView: React.FC<SquadPitchViewProps> = ({
  squad,
  interactive = false,
  compact = false,
  selectedSlot = null,
  onSelectSlot
}) => {
  const { t } = useLanguage();
  const formation: FormationId = FORMATION_ROWS[squad.formation] ? squad.formation : '4-3-3';
  const rows = FORMATION_ROWS[formation];
  const manager = squad.managerId ? CHARACTERS.find((c) => c.id === squad.managerId) : null;
  const { avgOvr, filledCount, managerBoost } = computeSquadOvr(squad);

  return (
    <div className="space-y-3">
      {/* Top Pitch Meta Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-neutral-900 text-white px-4 py-2.5 rounded-2xl border-2 border-neutral-900">
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-1 bg-amber-400 text-neutral-950 rounded-xl font-mono font-black text-xs">
            {formation}
          </span>
          <span className="text-xs font-black text-neutral-200">
            {t(`Starting XI: ${filledCount}/11`, `التشكيلة الأساسية: ${filledCount}/11`)}
          </span>
        </div>

        <div className="flex items-center gap-2 font-mono text-xs font-black" dir="ltr">
          {managerBoost > 0 && (
            <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-300 border border-emerald-400/50 rounded-lg text-[10px]">
              +{managerBoost} MGR BOOST
            </span>
          )}
          <span className="px-2.5 py-1 bg-neutral-800 border border-amber-400 text-amber-300 rounded-xl">
            OVR {avgOvr || '--'}
          </span>
        </div>
      </div>

      {/* Football Pitch */}
      <div
        className={`relative rounded-3xl border-3 border-neutral-900 overflow-hidden shadow-[0_8px_0_0_#171717] ${
          compact ? 'p-3 sm:p-4' : 'p-4 sm:p-6'
        }`}
        style={{
          background:
            'repeating-linear-gradient(180deg, #15803d 0px, #15803d 48px, #166534 48px, #166534 96px)'
        }}
      >
        {/* Pitch Markings */}
        <div className="pointer-events-none absolute inset-3 border-2 border-white/25 rounded-2xl" />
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
                const ovr = player
                  ? Math.min(99, Math.round((player.stats.speed + player.stats.power + player.stats.focus) / 3))
                  : null;

                return (
                  <button
                    key={slotMeta.index}
                    type="button"
                    disabled={!interactive}
                    onClick={() => interactive && onSelectSlot?.(slotMeta.index)}
                    className={`group relative flex flex-col items-center transition-all ${
                      interactive ? 'cursor-pointer hover:-translate-y-1' : 'cursor-default'
                    } ${compact ? 'w-14 sm:w-16' : 'w-16 sm:w-22'}`}
                  >
                    <div
                      className={`relative w-full ${
                        compact ? 'h-16 sm:h-20' : 'h-20 sm:h-24'
                      } rounded-2xl border-2 overflow-hidden flex items-center justify-center transition-all ${
                        isSelected
                          ? 'border-amber-300 ring-4 ring-amber-400 scale-105 bg-neutral-900 shadow-xl'
                          : player
                          ? player.hasBallonDor
                            ? 'border-amber-400 bg-neutral-900 shadow-lg'
                            : 'border-white bg-neutral-900 shadow-md'
                          : 'border-dashed border-white/70 bg-black/35 hover:bg-black/50'
                      }`}
                    >
                      {player ? (
                        <>
                          <img
                            src={getPlayerPhotoUrl(player)}
                            alt={player.name}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover object-top"
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = '/images/players/kane-9.jpg';
                            }}
                          />
                          <div className="absolute top-1 left-1 bg-neutral-950/90 border border-amber-400 rounded-md px-1 py-0.2 font-mono text-[9px] font-black text-amber-300 leading-tight">
                            {ovr}
                          </div>
                          {player.hasBallonDor && (
                            <div className="absolute top-1 right-1 bg-amber-400 text-neutral-950 rounded-md p-0.5 border border-neutral-900">
                              <Trophy className="w-2.5 h-2.5 fill-neutral-950" />
                            </div>
                          )}
                          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/80 to-transparent px-1 py-0.5 text-center">
                            <span className="text-[9px] sm:text-[10px] font-black text-white block truncate leading-tight">
                              {player.name.split(' ').slice(-1)[0]}
                            </span>
                          </div>
                        </>
                      ) : (
                        <div className="flex flex-col items-center justify-center text-white/80">
                          <span className="text-base sm:text-lg font-black leading-none">+</span>
                          <span className="text-[8px] sm:text-[9px] font-black uppercase mt-0.5">{slotMeta.label}</span>
                        </div>
                      )}
                    </div>
                    <span
                      className={`mt-1 px-1.5 py-0.2 rounded-md text-[9px] font-mono font-black border ${
                        isSelected
                          ? 'bg-amber-400 text-neutral-950 border-neutral-900'
                          : 'bg-neutral-950/90 text-white border-white/25'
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
        className={`rounded-2xl border-3 p-3.5 flex items-center justify-between gap-3 transition-all ${
          interactive ? 'cursor-pointer' : ''
        } ${
          selectedSlot === 'manager'
            ? 'bg-amber-100 border-neutral-900 ring-4 ring-amber-400 shadow-[0_6px_0_0_#171717]'
            : 'bg-white border-neutral-900 shadow-[0_5px_0_0_#171717]'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-14 h-16 rounded-2xl border-2 border-neutral-900 overflow-hidden bg-neutral-900 shrink-0 flex items-center justify-center">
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
              <span className="px-2 py-0.5 bg-neutral-900 text-amber-300 rounded-md text-[10px] font-black uppercase flex items-center gap-1">
                <UserCheck className="w-3 h-3" />
                {t('Head Coach / Manager Slot', 'خانة المدرب (Manager)')}
              </span>
              {manager && (
                <span className="px-2 py-0.5 bg-emerald-100 text-emerald-900 border border-emerald-400 rounded-md text-[10px] font-mono font-black">
                  +{managerBoost} Squad OVR
                </span>
              )}
            </div>
            <h4 className="font-black text-sm sm:text-base text-neutral-900 truncate mt-1">
              {manager ? manager.name : t('No Manager Assigned Yet', 'لم يتم تعيين مدرب بعد')}
            </h4>
            <p className="text-[11px] font-bold text-neutral-500 truncate">
              {manager
                ? manager.title
                : interactive
                ? t('Click here to assign one of your 5 owned Managers!', 'اضغط هنا لوضع أحد المدربين الـ 5 الذين اشتريتهم!')
                : t('No manager on the touchline', 'لا يوجد مدرب حالياً')}
            </p>
          </div>
        </div>

        {interactive && (
          <span className="px-3 py-1.5 bg-neutral-900 text-amber-300 rounded-xl text-[11px] font-black shrink-0 flex items-center gap-1">
            <Shield className="w-3.5 h-3.5" />
            <span>{manager ? t('Change', 'تغيير') : t('Pick', 'اختيار')}</span>
          </span>
        )}
      </div>
    </div>
  );
};
