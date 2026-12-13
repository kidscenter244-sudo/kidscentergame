import React from 'react';

export const AnimatedMathBackground: React.FC = React.memo(() => {
  return (
    <div
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden select-none"
      style={{
        contain: 'strict',
        backgroundImage:
          'radial-gradient(circle at 12% 10%, rgba(251, 191, 36, 0.14) 0%, transparent 42%), radial-gradient(circle at 88% 88%, rgba(244, 63, 94, 0.1) 0%, transparent 42%), radial-gradient(circle at 80% 35%, rgba(56, 189, 248, 0.1) 0%, transparent 36%)'
      }}
    >
      {/* Subtle GPU-friendly Floating Mathematical Geometric Symbols */}
      <div className="absolute top-[12%] left-[8%] text-3xl font-black text-amber-500/20 font-mono animate-float-slow">
        +
      </div>
      <div
        className="absolute top-[22%] right-[12%] text-4xl font-black text-rose-500/20 font-mono animate-float-fast"
        style={{ animationDelay: '1s' }}
      >
        ×
      </div>
      <div
        className="absolute top-[50%] left-[5%] text-4xl font-black text-sky-500/20 font-mono animate-float-slow"
        style={{ animationDelay: '2.5s' }}
      >
        ÷
      </div>
      <div
        className="absolute top-[68%] right-[8%] text-4xl font-black text-emerald-500/20 font-mono animate-float-fast"
        style={{ animationDelay: '0.8s' }}
      >
        −
      </div>
      <div
        className="absolute top-[82%] left-[22%] text-3xl font-black text-amber-600/15 font-mono animate-float-fast"
        style={{ animationDelay: '1.7s' }}
      >
        %
      </div>
      <div
        className="absolute top-[75%] right-[28%] text-3xl font-black text-sky-600/15 font-mono animate-float-slow"
        style={{ animationDelay: '2s' }}
      >
        π
      </div>

      {/* Subtle Dot Grid */}
      <div
        className="absolute inset-0 opacity-[0.03]"
        style={{
          backgroundImage: 'radial-gradient(#000000 1.5px, transparent 1.5px)',
          backgroundSize: '24px 24px'
        }}
      />
    </div>
  );
});
