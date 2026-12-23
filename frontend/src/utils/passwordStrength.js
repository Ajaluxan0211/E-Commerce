export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PHONE_CHARS_REGEX = /^[0-9+\-\s()]{7,25}$/;

export function evaluatePasswordStrength(password = '') {
  const str = String(password);
  const checks = {
    minLength: str.length >= 8,
    hasLetters: /[A-Za-z]/.test(str),
    hasMixedCase: /[a-z]/.test(str) && /[A-Z]/.test(str),
    hasNumber: /[0-9]/.test(str),
    hasSpecial: /[^A-Za-z0-9]/.test(str),
  };

  let score = 0;
  if (checks.minLength) score += 1;
  if (checks.hasLetters && checks.hasNumber) score += 1;
  if (checks.hasMixedCase) score += 1;
  if (checks.hasSpecial || str.length >= 12) score += 1;

  if (!str) {
    return {
      score: 0,
      label: 'Enter a password',
      colorClass: 'bg-white/10',
      textClass: 'text-slate-400',
      checks,
      isValidMinimum: false,
    };
  }

  const isValidMinimum = checks.minLength && checks.hasLetters && checks.hasNumber;

  if (score <= 1 || !isValidMinimum) {
    return {
      score: 1,
      label: 'Weak',
      colorClass: 'bg-rose-500',
      textClass: 'text-rose-400',
      checks,
      isValidMinimum,
    };
  }
  if (score === 2) {
    return {
      score: 2,
      label: 'Fair',
      colorClass: 'bg-amber-400',
      textClass: 'text-amber-300',
      checks,
      isValidMinimum,
    };
  }
  if (score === 3) {
    return {
      score: 3,
      label: 'Good',
      colorClass: 'bg-sky-400',
      textClass: 'text-sky-300',
      checks,
      isValidMinimum,
    };
  }
  return {
    score: 4,
    label: 'Strong',
    colorClass: 'bg-[#b4f02e]',
    textClass: 'text-[#b4f02e]',
    checks,
    isValidMinimum,
  };
}

export function sanitizeCustomerRedirect(target, fallback = '/') {
  if (!target || typeof target !== 'string') return fallback;
  if (!target.startsWith('/') || target.startsWith('//')) return fallback;
  if (target.startsWith('/admin') || target.startsWith('/login') || target.startsWith('/register')) {
    return fallback;
  }
  return target;
}
