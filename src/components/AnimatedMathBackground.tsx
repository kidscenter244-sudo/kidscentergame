import React from 'react';

export const AnimatedMathBackground: React.FC = React.memo(() => {
  return (
    <div
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden select-none"
      style={{ contain: 'strict' }}
    >
      {/* Daylight subtle architectural wash */}
      <div
        className="absolute inset-0 dark:hidden"
        style={{
          backgroundImage:
            'radial-gradient(ellipse 80% 50% at 15% -5%, rgba(16, 185, 129, 0.08) 0%, transparent 60%), radial-gradient(ellipse 65% 45% at 88% 100%, rgba(245, 158, 11, 0.07) 0%, transparent 60%)'
        }}
      />
      {/* Night Stadium floodlight atmosphere */}
      <div
        className="hidden dark:block absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(ellipse 75% 48% at 20% -6%, rgba(16, 185, 129, 0.14) 0%, transparent 60%), radial-gradient(ellipse 65% 42% at 85% 4%, rgba(245, 158, 11, 0.09) 0%, transparent 55%), radial-gradient(ellipse 70% 50% at 50% 105%, rgba(14, 165, 233, 0.07) 0%, transparent 60%)'
        }}
      />
      {/* Ultra-subtle fine grid */}
      <div
        className="absolute inset-0 opacity-[0.025] dark:opacity-[0.04]"
        style={{
          backgroundImage:
            'linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)',
          backgroundSize: '64px 64px'
        }}
      />
    </div>
  );
});
