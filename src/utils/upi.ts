const PLACEHOLDER_UPI_PATTERNS = [
  'your-upi-id@bank',
  'your-upi@bank',
  'example@',
  'test@upi',
  'demo@',
  'sample@',
  'placeholder',
  'yourname@',
];

const VPA_REGEX = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9.-]{1,63}$/;

export function isValidUpiId(upiId: string): boolean {
  const trimmed = upiId.trim();
  if (!trimmed) return false;

  const lower = trimmed.toLowerCase();
  if (PLACEHOLDER_UPI_PATTERNS.some((pattern) => lower.includes(pattern))) {
    return false;
  }

  return VPA_REGEX.test(trimmed);
}

export interface AmountValidationResult {
  valid: boolean;
  amount: number | null;
  error: string | null;
}

export function validateCustomUpiAmount(rawValue: string): AmountValidationResult {
  const trimmed = rawValue.trim();
  if (!trimmed) {
    return {
      valid: false,
      amount: null,
      error: 'Enter an amount in INR (for example, 100) or pick ₹10, ₹20, or ₹50.',
    };
  }

  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return {
      valid: false,
      amount: null,
      error: 'Please enter a valid number with up to two decimal places.',
    };
  }

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return {
      valid: false,
      amount: null,
      error: 'Minimum voluntary contribution is ₹1.',
    };
  }

  if (parsed > 100000) {
    return {
      valid: false,
      amount: null,
      error: 'Please enter an amount of ₹1,00,000 or less.',
    };
  }

  return {
    valid: true,
    amount: parsed,
    error: null,
  };
}

export interface UpiPaymentParams {
  upiId: string;
  payeeName: string;
  amount: number;
  note?: string;
}

export function buildUpiPaymentHref({
  upiId,
  payeeName,
  amount,
  note = 'Voluntary appreciation for UNHEARD',
}: UpiPaymentParams): string | null {
  if (!isValidUpiId(upiId) || !Number.isFinite(amount) || amount < 1 || amount > 100000) {
    return null;
  }

  const cleanPayee = payeeName.replace(/[\u0000-\u001F\u007F-\u009F]/g, '').trim() || 'UNHEARD';
  const cleanNote =
    note.replace(/[\u0000-\u001F\u007F-\u009F]/g, '').trim() ||
    'Voluntary appreciation for UNHEARD';

  const params = new URLSearchParams({
    pa: upiId.trim(),
    pn: cleanPayee,
    am: amount.toFixed(2).replace(/\.00$/, ''),
    cu: 'INR',
    tn: cleanNote,
  });

  return `upi://pay?${params.toString()}`;
}
