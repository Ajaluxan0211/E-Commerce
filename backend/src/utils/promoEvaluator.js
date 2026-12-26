export function formatPromoRow(row) {
  if (!row) return null;
  const discountType = row.discount_type === 'fixed' ? 'fixed' : 'percentage';
  const discountValue =
    row.discount_value !== null && row.discount_value !== undefined
      ? Number(row.discount_value)
      : Number(row.discount_percent || 0);
  const maxDiscount =
    row.max_discount !== null && row.max_discount !== undefined && Number(row.max_discount) > 0
      ? Number(row.max_discount)
      : null;
  const usageLimit =
    row.usage_limit !== null && row.usage_limit !== undefined && Number(row.usage_limit) > 0
      ? Number(row.usage_limit)
      : null;

  return {
    id: row.id,
    code: row.code,
    description: row.description || '',
    discountType,
    discountValue,
    discountPercent: discountType === 'percentage' ? discountValue : 0,
    minOrder: Number(row.min_order || 0),
    maxDiscount,
    startsAt: row.starts_at || null,
    expiresAt: row.expires_at || null,
    usageLimit,
    usageCount: Number(row.usage_count || 0),
    active: Boolean(row.active),
    createdAt: row.created_at,
  };
}

export function evaluatePromoRow(row, rawSubtotal = 0, now = new Date(), currencySymbol = '$') {
  if (!row || !row.active) {
    return { valid: false, status: 400, error: 'Coupon code is invalid or inactive' };
  }

  const formatted = formatPromoRow(row);
  const subtotal = Math.max(0, Number(rawSubtotal) || 0);
  const sym = String(currencySymbol || '$');

  if (formatted.startsAt) {
    const startMs = new Date(formatted.startsAt).getTime();
    if (!Number.isNaN(startMs) && now.getTime() < startMs) {
      return {
        valid: false,
        status: 400,
        error: `Coupon ${formatted.code} is not active until ${formatted.startsAt.slice(0, 10)}`,
      };
    }
  }

  if (formatted.expiresAt) {
    // Support YYYY-MM-DD end-of-day as well as full ISO timestamps
    const expStr =
      formatted.expiresAt.length === 10
        ? `${formatted.expiresAt}T23:59:59.999Z`
        : formatted.expiresAt;
    const expMs = new Date(expStr).getTime();
    if (!Number.isNaN(expMs) && now.getTime() > expMs) {
      return {
        valid: false,
        status: 400,
        error: `Coupon ${formatted.code} has expired`,
      };
    }
  }

  if (formatted.usageLimit !== null && formatted.usageCount >= formatted.usageLimit) {
    return {
      valid: false,
      status: 400,
      error: `Coupon ${formatted.code} has reached its maximum usage limit`,
    };
  }

  if (subtotal < formatted.minOrder) {
    return {
      valid: false,
      status: 400,
      error: `Minimum order of ${sym}${formatted.minOrder.toFixed(0)} required for coupon ${formatted.code}`,
    };
  }

  let discountAmount = 0;
  if (formatted.discountType === 'fixed') {
    discountAmount = Math.min(subtotal, formatted.discountValue);
  } else {
    discountAmount = (subtotal * formatted.discountValue) / 100;
    if (formatted.maxDiscount !== null && discountAmount > formatted.maxDiscount) {
      discountAmount = formatted.maxDiscount;
    }
    discountAmount = Math.min(subtotal, discountAmount);
  }
  discountAmount = Math.round(discountAmount * 100) / 100;

  return {
    valid: true,
    promo: formatted,
    discountAmount,
    clientPayload: {
      code: formatted.code,
      discountType: formatted.discountType,
      discountValue: formatted.discountValue,
      discountPercent: formatted.discountPercent,
      discountRate: formatted.discountType === 'percentage' ? formatted.discountValue / 100 : 0,
      minOrder: formatted.minOrder,
      maxDiscount: formatted.maxDiscount,
      expiresAt: formatted.expiresAt,
      discountAmount,
    },
  };
}
