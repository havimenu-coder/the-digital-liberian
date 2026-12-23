import React, { useState, useEffect } from 'react';
import { Star, ChevronLeft, ChevronRight, Quote } from 'lucide-react';
import { dataStore } from '../../lib/storage';
import { Testimonial } from '../../types';

export const TestimonialsSection: React.FC = () => {
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    dataStore.getTestimonials().then(setTestimonials);
    const handleUpdate = () => dataStore.getTestimonials().then(setTestimonials);
    window.addEventListener('thedl_storage_update', handleUpdate);
    return () => window.removeEventListener('thedl_storage_update', handleUpdate);
  }, []);

  const handlePrev = () => {
    if (testimonials.length === 0) return;
    setCurrentIndex((prev) => (prev - 1 + testimonials.length) % testimonials.length);
  };

  const handleNext = () => {
    if (testimonials.length === 0) return;
    setCurrentIndex((prev) => (prev + 1) % testimonials.length);
  };

  const current = testimonials[currentIndex % (testimonials.length || 1)];

  return (
    <section className="py-16 sm:py-20 bg-slate-50 border-t border-slate-200 overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-12 gap-6">
          <div>
            <span className="text-xs uppercase tracking-widest text-brand-blue font-bold">
              WHAT PEOPLE SAY
            </span>
            <h2 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-normal text-brand-dark tracking-tight leading-tight mt-1.5">
              Testimonials
            </h2>
            <p className="mt-2 text-base text-slate-600 font-normal">
              Real reflections from our global learning network and institutional partners.
            </p>
          </div>
        </div>

        {/* Testimonials carousel (entries managed in Admin → Testimonials) */}
        {testimonials.length > 0 && current && (
          <div className="relative bg-brand-dark text-white rounded-3xl p-8 sm:p-14 shadow-2xl border border-blue-900/60">
            {/* Ambient Background Glow */}
            <div className="absolute top-0 right-1/4 w-80 h-80 bg-brand-blue/15 rounded-full blur-[120px] pointer-events-none" />

            {/* Giant Watermark Quote */}
            <div className="absolute top-6 left-8 text-brand-blue/20">
              <Quote className="w-16 h-16 rotate-180" />
            </div>

            <div className="relative z-10 max-w-4xl mx-auto text-center space-y-6 pt-4">
              
              {/* Star Rating Reel */}
              <div className="flex justify-center text-amber-400 gap-1">
                {[...Array(current.rating || 5)].map((_, i) => (
                  <Star key={i} className="w-5 h-5 fill-current" />
                ))}
              </div>

              {/* Quote */}
              <blockquote className="font-serif text-xl sm:text-2xl md:text-3xl font-normal text-slate-100 italic leading-relaxed">
                "{current.quote}"
              </blockquote>

              {/* Author Info */}
              <div className="pt-4">
                <div className="font-sans font-bold text-white text-lg">
                  {current.name}
                </div>
                <div className="text-sm text-brand-blue font-medium mt-0.5">
                  {current.role} · {current.organization}
                </div>
                {current.location_context && (
                  <div className="text-xs text-slate-400 mt-1 uppercase tracking-wider">
                    {current.location_context}
                  </div>
                )}
              </div>

              {/* Prev / Next Reel Carousel Controls */}
              <div className="flex items-center justify-center gap-6 pt-8 border-t border-blue-900/50">
                <button
                  onClick={handlePrev}
                  className="w-10 h-10 rounded-full bg-blue-950/80 border border-blue-800 hover:bg-brand-blue hover:text-white flex items-center justify-center text-slate-300 transition-all active:scale-90"
                  aria-label="Previous Review"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>

                <div className="flex gap-2">
                  {testimonials.map((_, i) => (
                    <button
                      key={i}
                      onClick={() => setCurrentIndex(i)}
                      className={`h-2 rounded-full transition-all duration-300 ${
                        i === currentIndex % testimonials.length
                          ? 'w-8 bg-brand-blue'
                          : 'w-2 bg-blue-900'
                      }`}
                      aria-label={`Go to review ${i + 1}`}
                    />
                  ))}
                </div>

                <button
                  onClick={handleNext}
                  className="w-10 h-10 rounded-full bg-blue-950/80 border border-blue-800 hover:bg-brand-blue hover:text-white flex items-center justify-center text-slate-300 transition-all active:scale-90"
                  aria-label="Next Review"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>

            </div>
          </div>
        )}

      </div>
    </section>
  );
};
