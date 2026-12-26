const COLOR_LABELS = {
  '#17191f': 'Obsidian Black',
  '#18181b': 'Matte Carbon',
  '#1e293b': 'Midnight Slate',
  '#0f172a': 'Deep Navy',
  '#334155': 'Graphite Alloy',
  '#475569': 'Titanium Gray',
  '#64748b': 'Brushed Silver',
  '#94a3b8': ' brushed Aluminum',
  '#e2e8f0': 'Arctic Pearl',
  '#f8fafc': 'Ceramic White',
  '#d6d3d1': 'Warm Stone',
  '#dc2626': 'Crimson Red',
  '#eab308': 'Solar Gold',
  '#f59e0b': 'Amber Glow',
  '#d97706': 'Botanical Amber',
  '#10b981': ' Botanical Mint',
  '#059669': 'Emerald Glass',
  '#0284c7': 'Sapphire Blue',
  '#38bdf8': 'Ice Cyan',
  '#b4f02e': 'Neon Lime',
};

export function buildVariantKey(productId, color, variations = {}) {
  const size = variations?.size || '';
  const model = variations?.model || '';
  const storage = variations?.storage || '';
  return `${productId}::${color || ''}::${size}::${model}::${storage}`;
}

export function getColorName(hex) {
  if (!hex) return 'Default';
  const key = String(hex).trim().toLowerCase();
  return (COLOR_LABELS[key] || hex).trim();
}

export function slugifyProduct(name = '') {
  return String(name)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function getProductUrl(product) {
  if (!product) return '/shop';
  const slug = slugifyProduct(product.name);
  return slug ? `/product/${product.id}-${slug}` : `/product/${product.id}`;
}

export function formatPromoBadge(promo, currencySymbol = '$') {
  if (!promo) return '';
  const sym = currencySymbol || '$';
  if (promo.discountType === 'fixed') {
    const val = Number(promo.discountValue || 0);
    const formatted = Number.isInteger(val) ? String(val) : val.toFixed(2);
    return `${sym}${formatted} OFF`;
  }
  const pct = Number(promo.discountValue ?? promo.discountPercent ?? 0);
  return `${pct}% OFF`;
}

/**
 * Derives relevant variation options (Color, Size, Model, Storage) based on product metadata
 * so variations only render when appropriate for that item/category.
 */
export function getRelevantVariations(product) {
  if (!product) return {};
  const name = (product.name || '').toLowerCase();
  const category = (product.category || '').toLowerCase();

  const variations = {};

  if (Array.isArray(product.colors) && product.colors.length > 0) {
    variations.colors = product.colors.map((hex) => ({
      hex,
      label: getColorName(hex),
    }));
  }

  const explicit = product.variations && typeof product.variations === 'object' ? product.variations : {};

  // Size variations (prefer explicit admin-configured sizes, else category heuristic)
  if (Array.isArray(explicit.sizes) && explicit.sizes.length > 0) {
    variations.sizes = explicit.sizes;
  } else if (name.includes('sneaker') || name.includes('shoe') || name.includes('runner')) {
    variations.sizes = ['US 8', 'US 9', 'US 10', 'US 11', 'US 12'];
  } else if (name.includes('yoga mat')) {
    variations.sizes = ['Standard (180cm)', 'Extended XL (200cm)'];
  } else if (category === 'fashion' || name.includes('backpack')) {
    variations.sizes = ['22L Everyday', '28L Travel Pro'];
  } else if (category === 'beauty') {
    variations.sizes = ['Standard Size', 'Value Duo Pack'];
  } else if (name.includes('aviator') || name.includes('sunglass')) {
    variations.sizes = ['52mm Medium', '55mm Regular'];
  }

  // Model variations (prefer explicit admin-configured models, else category heuristic)
  if (Array.isArray(explicit.models) && explicit.models.length > 0) {
    variations.models = explicit.models;
  } else if (name.includes('mirrorless') || name.includes('professional camera')) {
    variations.models = ['Body + Dual Prime Kit', 'Body + 24-70mm Zoom', 'Camera Body Only'];
  } else if (name.includes('gimbal')) {
    variations.models = ['Standard Edition', 'Creator Combo Kit'];
  } else if (name.includes('headphone') || name.includes('earbud') || name.includes('soundbar')) {
    variations.models = ['Standard Wireless', 'Pro Hi-Res Edition'];
  } else if (name.includes('smart watch')) {
    variations.models = ['GPS (42mm)', 'GPS + Cellular (46mm)'];
  } else if (category === 'home & living') {
    variations.models = ['Touch Edition', 'Smart Wi-Fi + App Sync'];
  }

  // Storage capacity variations (prefer explicit admin-configured storage, else category heuristic)
  if (Array.isArray(explicit.storage) && explicit.storage.length > 0) {
    variations.storage = explicit.storage;
  } else if (category === 'photography' || name.includes('camera')) {
    variations.storage = ['128GB UHS-II Card', '256GB Pro CFexpress', '512GB Studio Bundle'];
  } else if (name.includes('smart watch')) {
    variations.storage = ['32GB', '64GB'];
  }

  return variations;
}

/**
 * Builds multi-angle gallery slides for any product using its real product artwork.
 * Products with distinct colorway assets (like Aurexa Pro LED Headphones) include all real variant shots;
 * single-shot items include crisp studio detail perspectives without inventing unrelated imagery.
 */
export function getProductGallerySlides(product) {
  if (!product) return [];

  if (Number(product.id) === 7 || (product.name || '').toLowerCase().includes('aurexa pro led')) {
    return [
      {
        id: 'obsidian',
        url: '/images/hero-obsidian.jpg',
        label: 'Obsidian Amber Finish',
        colorMatch: '#17191f',
        viewStyle: 'object-contain scale-100',
      },
      {
        id: 'crimson',
        url: '/images/hero-crimson.jpg',
        label: 'Crimson Pulse Finish',
        colorMatch: '#dc2626',
        viewStyle: 'object-contain scale-100',
      },
      {
        id: 'arctic',
        url: '/images/hero-white.svg',
        label: 'Arctic Pearl Finish',
        colorMatch: '#e2e8f0',
        viewStyle: 'object-contain scale-100',
      },
      {
        id: 'titanium',
        url: '/images/hero-silver.svg',
        label: 'Titanium Studio Finish',
        colorMatch: '#64748b',
        viewStyle: 'object-contain scale-100',
      },
    ];
  }

  if (Array.isArray(product.images) && product.images.length > 1) {
    return product.images.map((url, idx) => ({
      id: `img-${idx}`,
      url,
      label: `View ${idx + 1}`,
      viewStyle: 'object-contain scale-100',
    }));
  }

  const base = product.image || '/images/hero-obsidian.jpg';
  return [
    {
      id: 'studio-main',
      url: base,
      label: 'Studio Hero View',
      viewStyle: 'object-contain scale-100',
    },
    {
      id: 'detail-macro',
      url: base,
      label: 'Close-Up Craftsmanship',
      viewStyle: 'object-cover scale-125 object-center',
    },
    {
      id: 'upper-profile',
      url: base,
      label: 'Upper Detail Angle',
      viewStyle: 'object-cover scale-115 object-top',
    },
    {
      id: 'lower-profile',
      url: base,
      label: 'Base & Finish Detail',
      viewStyle: 'object-cover scale-115 object-bottom',
    },
  ];
}
