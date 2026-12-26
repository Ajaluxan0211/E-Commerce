import React from 'react';
import { motion } from 'framer-motion';
import { Lock, Truck, RotateCcw, Headphones } from 'lucide-react';
import { useStore } from '../../shared/contexts/StoreContext';

export default function WhyChooseUsSection() {
  const { freeShippingThreshold } = useStore();

  const PILLARS = [
    {
      icon: Lock,
      title: 'Secure Payments',
      description:
        '256-bit SSL encrypted checkout supporting Credit & Debit Cards, Digital Wallets, and verified Cash on Delivery.',
      accent: 'text-[#b4f02e] bg-[#b4f02e]/10 border-[#b4f02e]/25',
    },
    {
      icon: Truck,
      title: 'Fast Delivery',
      description: `Rapid nationwide dispatch with free express courier delivery on orders over $${freeShippingThreshold} and live 5-stage tracking.`,
      accent: 'text-sky-400 bg-sky-500/10 border-sky-400/25',
    },
    {
      icon: RotateCcw,
      title: 'Easy Returns',
      description:
        'Shop with total confidence thanks to our 30-day hassle-free return window and rapid full-amount refunds.',
      accent: 'text-emerald-400 bg-emerald-500/10 border-emerald-400/25',
    },
    {
      icon: Headphones,
      title: 'Customer Support',
      description:
        'Dedicated product & order specialists ready 7 days a week to assist with sizing, specs, warranties, and deliveries.',
      accent: 'text-cyan-300 bg-cyan-500/10 border-cyan-400/25',
    },
  ];

  return (
    <section id="why-us" className="py-20 bg-[#040b18] border-t border-white/5">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-14 space-y-3">
          <span className="inline-block text-xs font-semibold uppercase tracking-widest text-sky-400">
            The Aurexa Standard
          </span>
          <h2 className="font-serif-editorial text-3xl sm:text-5xl font-bold text-white">
            Why Shop With Us
          </h2>
          <p className="text-sm sm:text-base text-slate-400">
            Every order across electronics, fashion, beauty, and home is backed by encrypted
            checkout, tracked delivery, and responsive care.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {PILLARS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <motion.div
                key={item.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ delay: idx * 0.08 }}
                whileHover={{ y: -5 }}
                className="glass-card rounded-2xl p-6 space-y-4"
              >
                <div
                  className={`w-12 h-12 rounded-2xl border flex items-center justify-center ${item.accent}`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-bold text-white">{item.title}</h3>
                <p className="text-sm text-slate-400 leading-relaxed">{item.description}</p>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
