import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Cpu } from 'lucide-react';
import { SPEC_GROUPS } from '../../shared/utils/catalogData';

const TAB_KEYS = Object.keys(SPEC_GROUPS);

export default function SpecificationsSection() {
  const [activeTab, setActiveTab] = useState(TAB_KEYS[0]);

  return (
    <section
      id="specifications"
      className="py-24 bg-gradient-to-b from-[#040c1a] to-[#050e1f] border-t border-white/5"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-12">
          <div className="space-y-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-sky-400">
              <Cpu className="w-3.5 h-3.5" /> Technical Blueprint
            </span>
            <h2 className="font-serif-editorial text-3xl sm:text-5xl font-bold text-white">
              Precision Specifications
            </h2>
          </div>

          {/* Interactive Spec Category Tabs */}
          <div className="inline-flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-white/[0.04] border border-white/10">
            {TAB_KEYS.map((tab) => {
              const active = activeTab === tab;
              return (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`relative px-4 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                    active ? 'text-[#04101d]' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="spec-tab-bg"
                      transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                      className="absolute inset-0 rounded-xl bg-[#b4f02e] -z-10"
                    />
                  )}
                  {tab}
                </button>
              );
            })}
          </div>
        </div>

        {/* Spec Cards Grid */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.25 }}
            className="grid grid-cols-1 md:grid-cols-2 gap-5"
          >
            {SPEC_GROUPS[activeTab].map((item, idx) => (
              <div
                key={item.label}
                className="glass-card rounded-2xl p-6 space-y-4 hover:border-sky-400/30 transition-colors"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-slate-400">{item.label}</p>
                    <h4 className="text-lg font-bold text-white mt-1">{item.value}</h4>
                  </div>
                  <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-sky-500/15 text-sky-300 border border-sky-400/20">
                    {item.level}% Benchmark
                  </span>
                </div>

                {/* Animated Benchmark Bar */}
                <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${item.level}%` }}
                    transition={{ duration: 0.65, delay: idx * 0.08, ease: 'easeOut' }}
                    className="h-full rounded-full bg-gradient-to-r from-sky-500 to-[#b4f02e]"
                  />
                </div>
              </div>
            ))}
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
}
