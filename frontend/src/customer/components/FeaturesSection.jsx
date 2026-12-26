import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Disc3, ShieldAlert, BatteryCharging, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { FEATURES } from '../../shared/utils/catalogData';
import { useStore } from '../../shared/contexts/StoreContext';

const ICONS = {
  drivers: Disc3,
  anc: ShieldAlert,
  battery: BatteryCharging,
  led: Sparkles,
};

export default function FeaturesSection() {
  const { activeHeroVariant } = useStore();
  const [ancEnabled, setAncEnabled] = useState(true);
  const [ledSync, setLedSync] = useState(true);

  const barCount = 24;

  return (
    <section id="features" className="relative py-24 bg-[#040c1a] border-t border-white/5">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-14">
          <div className="space-y-3 max-w-2xl">
            <span className="inline-block text-xs font-semibold uppercase tracking-widest text-[#b4f02e]">
              Acoustic Engineering
            </span>
            <h2 className="font-serif-editorial text-3xl sm:text-5xl font-bold text-white">
              Crafted for Immersion
            </h2>
            <p className="text-slate-400 text-base sm:text-lg">
              Precision hardware meets intelligent spatial audio. Test our Adaptive ANC and LED
              pulse visualizer below.
            </p>
          </div>
        </div>

        {/* Interactive ANC & LED Equalizer Lab */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          className="glass-card rounded-3xl p-6 sm:p-8 mb-12 overflow-hidden relative"
        >
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
            <div className="space-y-3 max-w-md">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-300">
                <Volume2 className="w-4 h-4" />
                Interactive Acoustic Simulator
              </div>
              <h3 className="text-xl sm:text-2xl font-bold text-white">
                {ancEnabled ? '48dB Adaptive ANC Active' : 'Transparency / Ambient Mode'}
              </h3>
              <p className="text-sm text-slate-400">
                {ancEnabled
                  ? 'External city rumble is suppressed by 98%, leaving pure harmonic clarity across every frequency.'
                  : 'Hear your surroundings naturally through six studio-grade external pass-through mics.'}
              </p>

              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  onClick={() => setAncEnabled((prev) => !prev)}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition-all cursor-pointer ${
                    ancEnabled
                      ? 'bg-[#b4f02e] text-[#04101d] shadow-[0_0_20px_rgba(180,240,46,0.35)]'
                      : 'bg-white/10 text-white border border-white/15 hover:bg-white/15'
                  }`}
                >
                  {ancEnabled ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  {ancEnabled ? 'ANC: ON (-48dB)' : 'ANC: OFF (Ambient)'}
                </button>

                <button
                  onClick={() => setLedSync((prev) => !prev)}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition-all cursor-pointer ${
                    ledSync
                      ? 'bg-sky-500/20 text-sky-300 border border-sky-400/40'
                      : 'bg-white/5 text-slate-400 border border-white/10'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  LED Pulse: {ledSync ? 'Synced' : 'Stealth'}
                </button>
              </div>
            </div>

            {/* Live Animated Equalizer Bars */}
            <div className="w-full lg:w-[54%] h-36 rounded-2xl bg-[#040b18]/80 border border-white/10 px-4 sm:px-6 flex items-end justify-between gap-1.5 pb-4 pt-6 relative">
              <span className="absolute top-3 left-4 text-[11px] font-mono text-slate-400">
                {ancEnabled ? 'NOISE FLOOR: -48.2 dB' : 'AMBIENT PASS-THROUGH: +12.4 dB'}
              </span>
              {Array.from({ length: barCount }).map((_, idx) => {
                const maxHeight = ancEnabled
                  ? 26 + ((idx * 17) % 68)
                  : 42 + ((idx * 23) % 52);
                const minHeight = ancEnabled ? 12 : 24;
                return (
                  <motion.div
                    key={idx}
                    animate={{
                      height: [`${minHeight}%`, `${maxHeight}%`, `${minHeight + 8}%`],
                    }}
                    transition={{
                      duration: ancEnabled ? 0.9 + (idx % 5) * 0.14 : 0.45 + (idx % 4) * 0.08,
                      repeat: Infinity,
                      repeatType: 'reverse',
                      ease: 'easeInOut',
                      delay: idx * 0.03,
                    }}
                    className="flex-1 rounded-full"
                    style={{
                      background: ledSync
                        ? `linear-gradient(to top, #0284c7, ${activeHeroVariant.accentColor})`
                        : 'linear-gradient(to top, #1e293b, #475569)',
                      opacity: ledSync ? 0.95 : 0.5,
                    }}
                  />
                );
              })}
            </div>
          </div>
        </motion.div>

        {/* 4 Feature Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {FEATURES.map((feat, idx) => {
            const Icon = ICONS[feat.id] || Sparkles;
            return (
              <motion.div
                key={feat.id}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ delay: idx * 0.08 }}
                whileHover={{ y: -6, borderColor: 'rgba(14, 165, 233, 0.45)' }}
                className="glass-card rounded-2xl p-6 flex flex-col justify-between transition-colors group"
              >
                <div>
                  <div className="flex items-center justify-between mb-5">
                    <div className="w-11 h-11 rounded-xl bg-sky-500/10 border border-sky-400/20 flex items-center justify-center text-sky-400 group-hover:bg-[#b4f02e]/15 group-hover:text-[#b4f02e] group-hover:border-[#b4f02e]/30 transition-colors">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white/5 text-slate-300 border border-white/10">
                      {feat.tag}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-white mb-2">{feat.title}</h3>
                  <p className="text-sm text-slate-400 leading-relaxed">{feat.description}</p>
                </div>

                <div className="mt-6 pt-4 border-t border-white/10 flex items-baseline justify-between">
                  <span className="text-xs text-slate-500 uppercase tracking-wider">Spec</span>
                  <span className="font-display text-lg font-bold text-[#b4f02e]">
                    {feat.metric}
                  </span>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
