import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ZoomIn, ZoomOut, Maximize2, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { resolveAssetUrl } from '../../shared/api/api';

export default function ProductImageGallery({
  slides = [],
  activeIndex = 0,
  onSelectIndex,
  badge,
  badgeColor,
  discountPercent = 0,
  outOfStock = false,
  productName = 'Product',
}) {
  const [zoomEnabled, setZoomEnabled] = useState(false);
  const [zoomPos, setZoomPos] = useState({ x: 50, y: 50 });
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const safeSlides =
    slides.length > 0
      ? slides
      : [
          {
            id: 'fallback',
            url: '/images/hero-obsidian.jpg',
            label: 'Main View',
            viewStyle: 'object-contain scale-100',
          },
        ];

  const currentSlide = safeSlides[activeIndex] || safeSlides[0];

  const handleMouseMove = (e) => {
    if (!zoomEnabled) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.min(100, Math.max(0, ((e.clientY - rect.top) / rect.height) * 100));
    setZoomPos({ x, y });
  };

  const handlePrev = (e) => {
    e?.stopPropagation();
    const next = (activeIndex - 1 + safeSlides.length) % safeSlides.length;
    onSelectIndex?.(next);
  };

  const handleNext = (e) => {
    e?.stopPropagation();
    const next = (activeIndex + 1) % safeSlides.length;
    onSelectIndex?.(next);
  };

  return (
    <div className="space-y-4">
      {/* Main Stage */}
      <div
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setZoomEnabled(false)}
        onClick={() => setZoomEnabled((prev) => !prev)}
        className={`relative glass-card rounded-3xl bg-[#0b1528] border border-white/10 overflow-hidden min-h-[360px] sm:min-h-[440px] flex items-center justify-center select-none ${
          zoomEnabled ? 'cursor-zoom-out' : 'cursor-zoom-in'
        }`}
      >
        {/* Top-Left Badges */}
        <div className="absolute top-4 left-4 z-20 flex items-center gap-2 pointer-events-none">
          {badge && (
            <span className={`text-xs font-bold px-3 py-1 rounded-full shadow ${badgeColor}`}>
              {badge}
            </span>
          )}
          {discountPercent > 0 && (
            <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-[#04101d]/90 text-[#b4f02e] border border-[#b4f02e]/35">
              -{discountPercent}% OFF
            </span>
          )}
          {outOfStock && (
            <span className="text-xs font-bold uppercase px-2.5 py-1 rounded-full bg-rose-600 text-white">
              Out of Stock
            </span>
          )}
        </div>

        {/* Top-Right Zoom & Lightbox Controls */}
        <div className="absolute top-4 right-4 z-20 flex items-center gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setZoomEnabled((prev) => !prev);
            }}
            title={zoomEnabled ? 'Reset zoom' : 'Magnify image'}
            className={`p-2.5 rounded-xl border backdrop-blur transition-colors cursor-pointer ${
              zoomEnabled
                ? 'bg-[#b4f02e] text-[#04101d] border-[#b4f02e]'
                : 'bg-slate-950/70 text-slate-200 border-white/15 hover:text-white'
            }`}
          >
            {zoomEnabled ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setLightboxOpen(true);
            }}
            title="Fullscreen preview"
            className="p-2.5 rounded-xl bg-slate-950/70 hover:bg-slate-900 text-slate-200 hover:text-white border border-white/15 backdrop-blur transition-colors cursor-pointer"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>

        {/* Prev / Next Arrows */}
        {safeSlides.length > 1 && (
          <>
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous image"
              className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-slate-950/70 hover:bg-slate-900 border border-white/15 text-slate-200 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Next image"
              className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-full bg-slate-950/70 hover:bg-slate-900 border border-white/15 text-slate-200 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </>
        )}

        {/* Active Image */}
        <div className="w-full h-[340px] sm:h-[420px] p-6 sm:p-10 flex items-center justify-center overflow-hidden">
          <AnimatePresence mode="wait">
            <motion.img
              key={currentSlide.id}
              src={resolveAssetUrl(currentSlide.url)}
              alt={`${productName} — ${currentSlide.label}`}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.22 }}
              style={
                zoomEnabled
                  ? {
                      transformOrigin: `${zoomPos.x}% ${zoomPos.y}%`,
                      transform: 'scale(2.15)',
                    }
                  : undefined
              }
              className={`w-full h-full rounded-2xl transition-transform duration-200 ${
                outOfStock ? 'opacity-60 grayscale' : ''
              } ${zoomEnabled ? 'object-contain' : currentSlide.viewStyle || 'object-contain'}`}
            />
          </AnimatePresence>
        </div>

        {/* Bottom Caption Pill */}
        <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-full bg-slate-950/75 border border-white/10 text-[11px] text-slate-300 pointer-events-none">
          {currentSlide.label} • {zoomEnabled ? 'Move cursor to pan' : 'Click image to zoom'}
        </div>
      </div>

      {/* Thumbnails Strip */}
      {safeSlides.length > 1 && (
        <div className="grid grid-cols-4 gap-3">
          {safeSlides.map((slide, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={slide.id}
                type="button"
                onClick={() => {
                  setZoomEnabled(false);
                  onSelectIndex?.(idx);
                }}
                className={`group relative h-20 sm:h-24 rounded-2xl overflow-hidden bg-[#0b1426] border-2 transition-all cursor-pointer ${
                  active
                    ? 'border-[#b4f02e] shadow-[0_0_18px_rgba(180,240,46,0.25)]'
                    : 'border-white/10 opacity-70 hover:opacity-100 hover:border-sky-400/50'
                }`}
              >
                <img
                  src={resolveAssetUrl(slide.url)}
                  alt={slide.label}
                  className={`w-full h-full ${slide.viewStyle || 'object-cover'}`}
                />
                <span className="sr-only">{slide.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Fullscreen Lightbox Modal */}
      <AnimatePresence>
        {lightboxOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setLightboxOpen(false)}
              className="fixed inset-0 bg-black/90 backdrop-blur-md"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              className="relative z-10 w-full max-w-4xl max-h-[88vh] flex flex-col items-center gap-4"
            >
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                className="self-end p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="relative w-full h-[68vh] rounded-3xl bg-[#07101f] border border-white/15 flex items-center justify-center p-6 overflow-hidden">
                {safeSlides.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={handlePrev}
                      className="absolute left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleNext}
                      className="absolute right-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </>
                )}

                <img
                  src={resolveAssetUrl(currentSlide.url)}
                  alt={currentSlide.label}
                  className="max-w-full max-h-full object-contain rounded-2xl"
                />
              </div>

              <p className="text-xs text-slate-300 font-medium">
                {productName} — {currentSlide.label} ({activeIndex + 1} / {safeSlides.length})
              </p>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
