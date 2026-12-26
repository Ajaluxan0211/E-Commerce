import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Mail, Sparkles, CheckCircle2, ArrowRight } from 'lucide-react';
import { subscribeNewsletter } from '../../shared/api/api';
import { useStore } from '../../shared/contexts/StoreContext';

export default function NewsletterSection() {
  const { notify } = useStore();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [subscribed, setSubscribed] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    try {
      await subscribeNewsletter(email.trim());
      setSubscribed(true);
      setEmail('');
      notify('Subscribed! Use promo code AUREXA10 for 10% OFF.');
    } catch (err) {
      notify(err.message || 'Could not subscribe right now', 'info');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="newsletter" className="py-20 bg-[#040a16] border-t border-white/5">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          className="relative overflow-hidden rounded-3xl p-8 sm:p-12 bg-gradient-to-r from-[#072038] via-[#0a2f52] to-[#071c30] border border-sky-400/25"
        >
          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#b4f02e]">
                <Sparkles className="w-3.5 h-3.5" /> Aurexa Insider Club
              </span>
              <h2 className="font-serif-editorial text-3xl sm:text-4xl font-bold text-white">
                Subscribe & Unlock 10% Off Your Next Order
              </h2>
              <p className="text-sm sm:text-base text-slate-300 max-w-xl">
                Get early access to new arrivals across electronics, fashion, beauty, photography,
                and home living — plus member-only flash discounts.
              </p>
            </div>

            <div className="lg:col-span-5">
              {subscribed ? (
                <div className="p-5 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 flex items-center gap-3 text-emerald-200">
                  <CheckCircle2 className="w-6 h-6 text-[#b4f02e] shrink-0" />
                  <div className="text-xs sm:text-sm">
                    <p className="font-bold text-white">Welcome to the Aurexa Club!</p>
                    <p>Apply code AUREXA10 at checkout for an instant 10% discount.</p>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      placeholder="Enter your email address"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full bg-[#061224]/90 border border-white/15 rounded-2xl pl-11 pr-4 py-3.5 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-[#b4f02e]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] font-bold text-sm shrink-0 transition-all cursor-pointer"
                  >
                    <span>{submitting ? 'Joining...' : 'Subscribe'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
