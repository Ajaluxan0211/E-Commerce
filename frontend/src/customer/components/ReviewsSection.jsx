import React from 'react';
import { motion } from 'framer-motion';
import { Star, BadgeCheck, Quote } from 'lucide-react';
import { REVIEWS } from '../../shared/utils/catalogData';

export default function ReviewsSection() {
  return (
    <section id="reviews" className="py-24 bg-[#040c1a] border-t border-white/5">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
          <div className="space-y-3">
            <span className="inline-block text-xs font-semibold uppercase tracking-widest text-[#b4f02e]">
              Customer Testimonials
            </span>
            <h2 className="font-serif-editorial text-3xl sm:text-5xl font-bold text-white">
              Trusted by Shoppers Everywhere
            </h2>
            <p className="text-sm sm:text-base text-slate-400 max-w-xl">
              Real feedback from verified buyers across photography, beauty, fashion, sports, and
              smart electronics.
            </p>
          </div>

          <div className="glass-card rounded-2xl px-5 py-3 flex items-center gap-4">
            <div>
              <div className="flex items-center gap-1 text-amber-400">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star key={i} className="w-4 h-4 fill-amber-400" />
                ))}
              </div>
              <p className="text-xs text-slate-400 mt-1">4.9 / 5.0 across 2,400+ verified orders</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {REVIEWS.map((review, idx) => (
            <motion.div
              key={review.id}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ delay: idx * 0.1 }}
              whileHover={{ y: -4 }}
              className="glass-card rounded-2xl p-6 flex flex-col justify-between gap-6"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1 text-amber-400">
                    {Array.from({ length: review.rating }).map((_, i) => (
                      <Star key={i} className="w-4 h-4 fill-amber-400" />
                    ))}
                  </div>
                  <Quote className="w-5 h-5 text-sky-500/40" />
                </div>

                <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
                  “{review.quote}”
                </p>
              </div>

              <div className="pt-4 border-t border-white/10 flex items-center justify-between">
                <div>
                  <p className="text-sm font-bold text-white flex items-center gap-1.5">
                    {review.name}
                    {review.verified && <BadgeCheck className="w-4 h-4 text-[#b4f02e]" />}
                  </p>
                  <p className="text-xs text-slate-400">
                    {review.role} • {review.product}
                  </p>
                </div>
                <span className="text-[11px] text-slate-500">{review.date}</span>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
