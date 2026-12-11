export const ERROR = 'Enter a valid US ZIP code, UK postcode, or Canadian postal code.';

export function legacyValid(value) {
  return typeof value === 'string' && /^\d{5}(?:-\d{4})?$/.test(value);
}

// These are format checks. They do not verify a real address or delivery service.
const UK = /^(?:GIR0AA|(?:[A-PR-UWYZ]\d(?:\d|[A-HJKPSTUW])?|[A-PR-UWYZ][A-HK-Y]\d(?:\d|[ABEHMNPRVWXY])?)\d[ABD-HJLNP-UW-Z]{2})$/;
const CA = /^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z]\d[ABCEGHJ-NPRSTV-Z]\d$/;

export function validatePostcode(value) {
  if (typeof value !== 'string' || value.length > 64) return { valid: false, error: ERROR };
  const clean = value.trim().toUpperCase();
  if (/^\d{5}(?:-\d{4})?$/.test(clean)) return { valid: true, country: 'US', normalized: clean };
  // Accept compact input or whitespace only at the outward/inward boundary.
  // Removing arbitrary whitespace would incorrectly accept e.g. "S W1A 1AA".
  const uk = /^([A-Z0-9]{2,4})\s*([0-9][A-Z]{2})$/.exec(clean);
  if (uk && UK.test(uk[1] + uk[2])) return { valid: true, country: 'GB', normalized: `${uk[1]} ${uk[2]}` };
  const ca = /^([A-Z]\d[A-Z])\s*(\d[A-Z]\d)$/.exec(clean);
  if (ca && CA.test(ca[1] + ca[2])) return { valid: true, country: 'CA', normalized: `${ca[1]} ${ca[2]}` };
  return { valid: false, error: ERROR };
}

export function acceptanceResults() {
  const cases = [['94105', true], ['10001-1234', true], ['SW1A 1AA', true], ['K1A 0B1', true],
    ['  sw1a   1aa  ', true], ['k1a0b1', true], ['not a postcode', false], ['', false]];
  return cases.map(([input, expected]) => ({ input, expected, actual: validatePostcode(input).valid,
    passed: validatePostcode(input).valid === expected }));
}
