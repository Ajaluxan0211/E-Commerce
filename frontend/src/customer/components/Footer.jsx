import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { MapPin, Phone, Mail, Clock, X } from 'lucide-react';
import { useStore } from '../../shared/contexts/StoreContext';

const POLICY_DOCS = {
  shipping: {
    title: 'Shipping & Delivery Policy',
    body: 'Orders are verified within 2–4 business hours and dispatched via insured express couriers (FedEx / UPS). Orders above our free-shipping threshold ship free nationwide within 3–5 business days.',
  },
  returns: {
    title: '30-Day Easy Return & Refund Policy',
    body: 'Every purchase across all departments includes a 30-day return window. Return unused or auditioned items in original packaging for a rapid full refund to your original payment method.',
  },
  warranty: {
    title: 'Official Product Protection & Warranty',
    body: 'All Aurexa electronics, photography gear, and lifestyle accessories are 100% authentic and backed by up to 24 months of manufacturer warranty protection.',
  },
  privacy: {
    title: 'Privacy Policy & Terms of Service',
    body: 'We encrypt all personal and payment data using industry-standard TLS/SSL. Customer information is strictly used to fulfill orders, manage warranties, and deliver requested updates.',
  },
};

export default function Footer() {
  const [activePolicy, setActivePolicy] = useState(null);
  const { categories, siteSettings } = useStore();
  const storeName = siteSettings?.store_name || 'AUREXA';
  const supportEmail = siteSettings?.support_email || 'concierge@aurexa.com';
  const supportPhone = siteSettings?.support_phone || '+1 (800) 555-0199';
  const storeAddress =
    siteSettings?.store_address || '742 Evergreen Audio Blvd, San Francisco, CA';

  return (
    <footer className="bg-[#030711] border-t border-white/10 pt-16 pb-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 pb-12 border-b border-white/10">
          {/* Brand & Social Media */}
          <div className="lg:col-span-4 space-y-4">
            <Link to="/" className="font-display text-2xl font-bold tracking-wider text-white">
              {storeName}
            </Link>
            <p className="text-sm text-slate-400 leading-relaxed max-w-sm">
              Everything you love, all in one place. Discover curated electronics, fashion, beauty,
              sports, photography, accessories, and modern home living.
            </p>

            <div className="pt-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2.5">
                Follow Us
              </p>
              <div className="flex items-center gap-2.5">
                {[
                  { label: 'Instagram', href: 'https://instagram.com', abbr: 'IG' },
                  { label: 'X / Twitter', href: 'https://x.com', abbr: 'X' },
                  { label: 'YouTube', href: 'https://youtube.com', abbr: 'YT' },
                  { label: 'LinkedIn', href: 'https://linkedin.com', abbr: 'IN' },
                ].map((soc) => (
                  <a
                    key={soc.label}
                    href={soc.href}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={soc.label}
                    className="w-9 h-9 rounded-xl bg-white/[0.05] hover:bg-[#b4f02e] text-slate-300 hover:text-[#04101d] border border-white/10 flex items-center justify-center text-xs font-bold transition-all"
                  >
                    {soc.abbr}
                  </a>
                ))}
              </div>
            </div>
          </div>

          {/* Categories Quick Links */}
          <div className="lg:col-span-2 space-y-2.5 text-sm">
            <p className="font-semibold text-white mb-3">Categories</p>
            {(categories || [])
              .filter((c) => c.active !== false)
              .slice(0, 8)
              .map((cat) => (
                <Link
                  key={cat.id || cat.name}
                  to={`/shop?category=${encodeURIComponent(cat.name)}`}
                  className="block text-slate-400 hover:text-[#b4f02e] transition-colors"
                >
                  {cat.name}
                </Link>
              ))}
          </div>

          {/* Customer Account & Policies */}
          <div className="lg:col-span-3 space-y-2.5 text-sm">
            <p className="font-semibold text-white mb-3">Customer Care & Policies</p>
            <Link
              to="/shop"
              className="block text-slate-400 hover:text-[#b4f02e] transition-colors"
            >
              Browse All Products
            </Link>
            <Link
              to="/track-order"
              className="block text-slate-400 hover:text-[#b4f02e] transition-colors"
            >
              Track Your Order
            </Link>
            <Link
              to="/profile"
              className="block text-slate-400 hover:text-[#b4f02e] transition-colors"
            >
              My Account & Profile
            </Link>
            <button
              onClick={() => setActivePolicy(POLICY_DOCS.shipping)}
              className="block text-left text-slate-400 hover:text-[#b4f02e] transition-colors cursor-pointer"
            >
              Shipping & Delivery Policy
            </button>
            <button
              onClick={() => setActivePolicy(POLICY_DOCS.returns)}
              className="block text-left text-slate-400 hover:text-[#b4f02e] transition-colors cursor-pointer"
            >
              Easy Returns & Refunds
            </button>
            <button
              onClick={() => setActivePolicy(POLICY_DOCS.privacy)}
              className="block text-left text-slate-400 hover:text-[#b4f02e] transition-colors cursor-pointer"
            >
              Privacy Policy & Terms
            </button>
          </div>

          {/* Contact Information */}
          <div className="lg:col-span-3 space-y-3 text-sm">
            <p className="font-semibold text-white mb-3">Contact Us</p>
            <div className="flex items-start gap-2.5 text-slate-400 text-xs leading-relaxed">
              <MapPin className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
              <span>{storeAddress}</span>
            </div>
            <div className="flex items-center gap-2.5 text-slate-400 text-xs">
              <Phone className="w-4 h-4 text-sky-400 shrink-0" />
              <span>{supportPhone}</span>
            </div>
            <div className="flex items-center gap-2.5 text-slate-400 text-xs">
              <Mail className="w-4 h-4 text-sky-400 shrink-0" />
              <span>{supportEmail}</span>
            </div>
            <div className="flex items-center gap-2.5 text-slate-400 text-xs">
              <Clock className="w-4 h-4 text-[#b4f02e] shrink-0" />
              <span>Mon–Sun: 8:00 AM – 10:00 PM PST</span>
            </div>
          </div>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <p>© {new Date().getFullYear()} AUREXA Commerce Inc. All rights reserved.</p>
          <div className="flex items-center gap-3">
            <span className="px-2.5 py-1 rounded bg-white/5 border border-white/10">VISA</span>
            <span className="px-2.5 py-1 rounded bg-white/5 border border-white/10">
              Mastercard
            </span>
            <span className="px-2.5 py-1 rounded bg-white/5 border border-white/10">PayPal</span>
            <span className="px-2.5 py-1 rounded bg-white/5 border border-white/10">
              Apple Pay
            </span>
          </div>
        </div>
      </div>

      <AnimatePresence>
        {activePolicy && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setActivePolicy(null)}
              className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative z-10 w-full max-w-lg bg-[#0b1426] border border-white/15 rounded-3xl p-6 sm:p-8 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-white">{activePolicy.title}</h3>
                <button
                  onClick={() => setActivePolicy(null)}
                  className="p-1.5 rounded-full hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-sm text-slate-300 leading-relaxed">{activePolicy.body}</p>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </footer>
  );
}
