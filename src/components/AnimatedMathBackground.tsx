import React from 'react';

export const AnimatedMathBackground: React.FC = React.memo(() => {
  return (
    <div
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden select-none"
      style={{ contain: 'strict' }}
    >
      {/* Daylight subtle stadium warm glow */}
      <div
        className="absolute inset-0 dark:hidden"
        style={{
          backgroundImage:
            'radial-gradient(circle at 14% 8%, rgba(245, 158, 11, 0.14) 0%, transparent 42%), radial-gradient(circle at 86% 88%, rgba(16, 185, 129, 0.10) 0%, transparent 44%)'
        }}
      />
      {/* Night Stadium floodlight aura */}
      <div
        className="hidden dark:block absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(circle at 18% 0%, rgba(16, 185, 129, 0.18) 0%, transparent 46%), radial-gradient(circle at 82% 6%, rgba(245, 158, 11, 0.14) 0%, transparent 42%), radial-gradient(circle at 50% 95%, rgba(14, 165, 233, 0.10) 0%, transparent 50%)'
        }}
      />

      {/* Lightweight static mathematical glyphs */}
      <div className="absolute top-[12%] left-[7%] text-3xl font-black text-amber-500/15 dark:text-amber-400/15 font-mono">+</div>
      <div className="absolute top-[22%] right-[11%] text-4xl font-black text-rose-500/15 dark:text-rose-400/15 font-mono">×</div>
      <div className="absolute top-[52%] left-[5%] text-4xl font-black text-sky-500/15 dark:text-sky-400/15 font-mono">÷</div>
      <div className="absolute top-[70%] right-[8%] text-4xl font-black text-emerald-500/15 dark:text-emerald-400/15 font-mono">−</div>
    </div>
  );
});
