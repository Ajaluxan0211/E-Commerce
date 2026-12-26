import React, { useMemo } from 'react';
import { useStore } from '../../shared/contexts/StoreContext';
import Hero from '../components/Hero';
import CategoryGridSection from '../components/CategoryGridSection';
import ProductShowcaseSection from '../components/ProductShowcaseSection';
import SpecialOffersSection from '../components/SpecialOffersSection';
import WhyChooseUsSection from '../components/WhyChooseUsSection';
import ReviewsSection from '../components/ReviewsSection';
import NewsletterSection from '../components/NewsletterSection';

export default function Home() {
  const { products } = useStore();

  // Diverse multi-category curations (avoiding single-category dominance)
  const trendingProducts = useMemo(() => {
    const preferredNames = [
      'Professional Camera',
      'Premium Smart Watch',
      'Organic Skincare Set',
      'Aero Runner Sneakers',
    ];
    const picked = preferredNames
      .map((name) => products.find((p) => p.name === name))
      .filter(Boolean);
    if (picked.length >= 4) return picked;
    return [...products]
      .sort((a, b) => (b.featuredScore || 0) - (a.featuredScore || 0))
      .slice(0, 4);
  }, [products]);

  const bestSellers = useMemo(() => {
    return [...products]
      .sort((a, b) => (b.reviews || 0) - (a.reviews || 0))
      .filter((p, idx, arr) => arr.findIndex((x) => x.category === p.category) === idx || idx < 6)
      .slice(0, 4);
  }, [products]);

  const newArrivals = useMemo(() => {
    const newTagged = products.filter(
      (p) => p.badge === 'New' || p.category === 'Photography' || p.category === 'Accessories'
    );
    const list = newTagged.length >= 4 ? newTagged : [...products].reverse();
    return list.slice(0, 4);
  }, [products]);

  const recommendedProducts = useMemo(() => {
    const preferredCategories = [
      'Accessories',
      'Fashion',
      'Home & Living',
      'Beauty',
      'Sports',
      'Photography',
      'Electronics',
    ];
    const ordered = [...products].sort(
      (a, b) =>
        preferredCategories.indexOf(a.category) - preferredCategories.indexOf(b.category)
    );
    return ordered;
  }, [products]);

  return (
    <>
      {/* 1. Hero Section */}
      <Hero />

      {/* 2. Shop by Category */}
      <CategoryGridSection />

      {/* 3. Trending Products */}
      <ProductShowcaseSection
        id="trending"
        eyebrow="Hot Right Now"
        eyebrowColor="text-[#b4f02e]"
        title="Trending Products"
        subtitle="Most-wanted picks trending across photography, smart electronics, beauty, and activewear."
        products={trendingProducts}
        bgClass="bg-[#050b16]"
      />

      {/* 4. Best Sellers */}
      <ProductShowcaseSection
        id="best-sellers"
        eyebrow="Top Rated Favorites"
        eyebrowColor="text-sky-400"
        title="Best Sellers"
        subtitle="Highest-reviewed essentials loved by thousands of Aurexa shoppers."
        products={bestSellers}
        bgClass="bg-[#040a15]"
      />

      {/* 5. New Arrivals */}
      <ProductShowcaseSection
        id="new-arrivals"
        eyebrow="Just Dropped"
        eyebrowColor="text-cyan-300"
        title="New Arrivals"
        subtitle="Freshly landed releases across creator photography, titanium accessories, and home living."
        products={newArrivals}
        bgClass="bg-[#050c18]"
      />

      {/* 6. Special Offers and Discounts */}
      <SpecialOffersSection />

      {/* 7. Recommended Products */}
      <ProductShowcaseSection
        id="recommended"
        eyebrow="Curated For You"
        eyebrowColor="text-[#b4f02e]"
        title="Recommended Products"
        subtitle="Handpicked everyday upgrades tailored across fashion, accessories, home, and wellness."
        products={recommendedProducts}
        bgClass="bg-[#050b16]"
        enableTabs
      />

      {/* 8. Why Shop With Us */}
      <WhyChooseUsSection />

      {/* 9. Customer Testimonials */}
      <ReviewsSection />

      {/* 10. Newsletter Subscription (followed immediately by 11. Footer in CustomerLayout) */}
      <NewsletterSection />
    </>
  );
}
