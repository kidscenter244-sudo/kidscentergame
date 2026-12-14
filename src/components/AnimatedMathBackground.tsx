import React from 'react';

export const AnimatedMathBackground: React.FC = React.memo(() => {
  return (
    <div
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden select-none"
      style={{
        contain: 'strict',
        backgroundImage:
          'radial-gradient(circle at 12% 10%, rgba(251, 191, 36, 0.12) 0%, transparent 40%), radial-gradient(circle at 88% 88%, rgba(244, 63, 94, 0.08) 0%, transparent 40%)'
      }}
    >
      {/* Static lightweight mathematical watermark symbols (zero continuous animation for instant performance) */}
      <div className="absolute top-[12%] left-[8%] text-3xl font-black text-amber-500/15 font-mono">+</div>
      <div className="absolute top-[22%] right-[12%] text-4xl font-black text-rose-500/15 font-mono">×</div>
      <div className="absolute top-[52%] left-[5%] text-4xl font-black text-sky-500/15 font-mono">÷</div>
      <div className="absolute top-[70%] right-[8%] text-4xl font-black text-emerald-500/15 font-mono">−</div>
    </div>
  );
});
