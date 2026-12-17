import React from 'react';
import { motion } from 'framer-motion';

export default function StatsCard({
  title,
  value,
  subtitle,
  icon: Icon,
  accentClass = 'text-[#b4f02e] bg-[#b4f02e]/10 border-[#b4f02e]/20',
  onClick,
}) {
  return (
    <motion.div
      whileHover={{ y: -3 }}
      onClick={onClick}
      className={`glass-card rounded-2xl p-5 space-y-3 border border-white/10 transition-colors ${
        onClick ? 'cursor-pointer hover:border-sky-400/45' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          {title}
        </span>
        {Icon && (
          <div className={`w-9 h-9 rounded-xl border flex items-center justify-center ${accentClass}`}>
            <Icon className="w-4 h-4" />
          </div>
        )}
      </div>
      <p className="text-2xl sm:text-3xl font-bold text-white">{value}</p>
      {subtitle && <p className="text-xs text-slate-400">{subtitle}</p>}
    </motion.div>
  );
}
