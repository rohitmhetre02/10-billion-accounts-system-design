/**
 * Validation utilities for AccountCheck signup and login forms.
 */

const USERNAME_REGEX = /^[A-Za-z0-9_]{3,30}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeUsername(value = '') {
  return value.trim().toLowerCase();
}

export function normalizeEmail(value = '') {
  return value.trim().toLowerCase();
}

export function validateUsername(value = '') {
  const trimmed = value.trim();
  if (!trimmed) {
    return { valid: false, empty: true, message: 'Choose a unique username.' };
  }
  if (!USERNAME_REGEX.test(trimmed)) {
    return {
      valid: false,
      empty: false,
      message:
        'Username must contain 3–30 characters and only letters, numbers or underscores.',
    };
  }
  return { valid: true, empty: false, message: '' };
}

export function validateEmail(value = '') {
  const trimmed = value.trim();
  if (!trimmed) {
    return { valid: false, empty: true, message: 'Enter a valid email.' };
  }
  if (trimmed.length > 254) {
    return { valid: false, empty: false, message: 'Email must be no more than 254 characters long.' };
  }
  if (!EMAIL_REGEX.test(trimmed)) {
    return {
      valid: false,
      empty: false,
      message:
        'Please enter a valid email address with a domain (e.g., name@domain.com).',
    };
  }
  return { valid: true, empty: false, message: '' };
}

export function validateFullName(value = '') {
  const trimmed = value.trim();
  if (!trimmed) {
    return { valid: false, message: 'Please enter your full name.' };
  }
  if (trimmed.length < 2) {
    return { valid: false, message: 'Full name must be at least 2 characters.' };
  }
  if (trimmed.length > 100) {
    return { valid: false, message: 'Full name must be no more than 100 characters.' };
  }
  return { valid: true, message: '' };
}

export function utf8ByteLength(value = '') {
  return new TextEncoder().encode(value).length;
}

export function validatePassword(value = '') {
  if (value.length < 8) {
    return { valid: false, message: 'Password must be at least 8 characters long.' };
  }
  if (utf8ByteLength(value) > 72) {
    return { valid: false, message: 'Password must be no more than 72 UTF-8 bytes.' };
  }
  return { valid: true, message: '' };
}

export function evaluatePasswordStrength(password = '') {
  const passwordValidation = validatePassword(password);
  const requirements = [
    {
      id: 'length',
      label: 'At least 8 characters',
      met: password.length >= 8,
    },
    {
      id: 'uppercase',
      label: 'One uppercase letter (A–Z)',
      met: /[A-Z]/.test(password),
    },
    {
      id: 'lowercase',
      label: 'One lowercase letter (a–z)',
      met: /[a-z]/.test(password),
    },
    {
      id: 'number',
      label: 'One number (0–9)',
      met: /\d/.test(password),
    },
    {
      id: 'special',
      label: 'One special character (!@#$%^&*)',
      met: /[^A-Za-z0-9]/.test(password),
    },
  ];

  const metCount = requirements.filter((req) => req.met).length;

  let score = 0;
  let label = 'Too weak';
  let color = 'bg-slate-200';
  let textColor = 'text-slate-500';

  if (password.length > 0) {
    if (metCount <= 2) {
      score = 1;
      label = 'Weak';
      color = 'bg-red-500';
      textColor = 'text-red-600';
    } else if (metCount === 3) {
      score = 2;
      label = 'Fair';
      color = 'bg-orange-500';
      textColor = 'text-orange-600';
    } else if (metCount === 4) {
      score = 3;
      label = 'Good';
      color = 'bg-indigo-500';
      textColor = 'text-indigo-600';
    } else {
      score = 4;
      label = 'Strong';
      color = 'bg-emerald-500';
      textColor = 'text-emerald-600';
    }
  }

  return {
    requirements,
    metCount,
    score,
    label,
    color,
    textColor,
    isValid: passwordValidation.valid,
    validationMessage: passwordValidation.message,
  };
}
