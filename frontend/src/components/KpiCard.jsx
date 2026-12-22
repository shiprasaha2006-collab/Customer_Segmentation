import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';

export default function KpiCard({ label, value, prefix = '', suffix = '', decimals = 0, icon: Icon, accent = 'sky', sub }) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const target = Number(value) || 0;
    const duration = 650;
    const startTime = performance.now();
    let raf;
    const step = (now) => {
      const progress = Math.min((now - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(target * eased);
      if (progress < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  const accentMap = {
    sky: 'from-sky-500/20 to-sky-500/5 text-sky-400 border-sky-500/20',
    violet: 'from-violet-500/20 to-violet-500/5 text-violet-400 border-violet-500/20',
    emerald: 'from-emerald-500/20 to-emerald-500/5 text-emerald-400 border-emerald-500/20',
    amber: 'from-amber-500/20 to-amber-500/5 text-amber-400 border-amber-500/20',
    pink: 'from-pink-500/20 to-pink-500/5 text-pink-400 border-pink-500/20',
  };

  const formatted = decimals > 0
    ? display.toFixed(decimals)
    : Math.round(display).toLocaleString();

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-card p-4 hover:border-slate-700/80 transition"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">{label}</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-white">
            {prefix}{formatted}{suffix}
          </div>
          {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
        </div>
        {Icon && (
          <div className={`flex h-9 w-9 items-center justify-center rounded-xl border bg-gradient-to-br ${accentMap[accent] || accentMap.sky}`}>
            <Icon className="h-4 w-4" />
          </div>
        )}
      </div>
    </motion.div>
  );
}
