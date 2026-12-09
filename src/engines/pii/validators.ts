/**
 * Official 2-digit Indonesian province codes (Kemendagri), including the 4 newer
 * Papua provinces (93-96).
 */
export const OFFICIAL_PROVINCE_CODES: ReadonlySet<string> = new Set([
  '11', '12', '13', '14', '15', '16', '17', '18', '19',
  '21',
  '31', '32', '33', '34', '35', '36',
  '51', '52', '53',
  '61', '62', '63', '64', '65',
  '71', '72', '73', '74', '75', '76',
  '81', '82',
  '91', '92', '93', '94', '95', '96',
]);

const MAX_DAYS_BY_MONTH: readonly number[] = [
  0,  // 1-indexed pad
  31, // Jan
  29, // Feb (allow leap day 29)
  31, // Mar
  30, // Apr
  31, // May
  30, // Jun
  31, // Jul
  31, // Aug
  30, // Sep
  31, // Oct
  30, // Nov
  31, // Dec
];

/**
 * Validates a payment card number using the ISO/IEC 7812 Luhn mod-10 algorithm.
 */
export function isValidLuhn(cardNumber: string): boolean {
  const cleaned = cardNumber.replace(/[\s-]/g, '');
  if (!/^\d{13,19}$/.test(cleaned)) {
    return false;
  }
  if (/^(\d)\1+$/.test(cleaned)) {
    return false;
  }

  let sum = 0;
  let shouldDouble = false;

  for (let i = cleaned.length - 1; i >= 0; i -= 1) {
    let digit = cleaned.charCodeAt(i) - 48;
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) {
        digit -= 9;
      }
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }

  return sum % 10 === 0;
}

/**
 * Validates a 16-digit Indonesian NIK (Nomor Induk Kependudukan):
 * - Digits 1-2: Official Kemendagri province code (11-96)
 * - Digits 3-4: Regency/City code (non-00)
 * - Digits 5-6: District code (non-00)
 * - Digits 7-8: Day of birth (01-31 male, 41-71 female)
 * - Digits 9-10: Month of birth (01-12, calendar day limit checked)
 * - Digits 13-16: Serial number (non-0000)
 */
export function isValidIndonesianNIK(nik: string): boolean {
  if (!/^\d{16}$/.test(nik)) {
    return false;
  }

  const provinceCode = nik.slice(0, 2);
  if (!OFFICIAL_PROVINCE_CODES.has(provinceCode)) {
    return false;
  }

  const regencyCode = nik.slice(2, 4);
  const districtCode = nik.slice(4, 6);
  if (regencyCode === '00' || districtCode === '00') {
    return false;
  }

  const rawDay = Number(nik.slice(6, 8));
  const month = Number(nik.slice(8, 10));

  let day: number;
  if (rawDay >= 1 && rawDay <= 31) {
    day = rawDay;
  } else if (rawDay >= 41 && rawDay <= 71) {
    day = rawDay - 40;
  } else {
    return false;
  }

  if (month < 1 || month > 12) {
    return false;
  }

  const maxDay = MAX_DAYS_BY_MONTH[month] ?? 31;
  if (day > maxDay) {
    return false;
  }

  const serial = nik.slice(12, 16);
  if (serial === '0000') {
    return false;
  }

  return true;
}

/**
 * Calculates Shannon Entropy H(X) = -sum(P(x_i) * log2(P(x_i))) in bits per character.
 */
export function calculateShannonEntropy(str: string): number {
  const len = str.length;
  if (len === 0) {
    return 0;
  }

  const freq = new Map<string, number>();
  for (let i = 0; i < len; i += 1) {
    const ch = str.charAt(i);
    freq.set(ch, (freq.get(ch) ?? 0) + 1);
  }

  let entropy = 0;
  for (const count of freq.values()) {
    const p = count / len;
    entropy -= p * Math.log2(p);
  }

  return entropy === 0 ? 0 : entropy;
}

const IPV4_SEGMENT_RE =
  /^(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;

/**
 * Validates standard and compressed (::) IPv6 addresses while rejecting
 * clock timestamps such as 12:34:56.
 */
export function isValidIPv6(value: string): boolean {
  if (!value.includes(':')) {
    return false;
  }

  const doubleColonParts = value.split('::');
  if (doubleColonParts.length > 2) {
    return false;
  }

  const hasCompression = doubleColonParts.length === 2;
  const leftGroups = doubleColonParts[0] === '' ? [] : doubleColonParts[0].split(':');
  const rightRaw = hasCompression && doubleColonParts[1] !== '' ? doubleColonParts[1].split(':') : [];

  // Handle IPv4-mapped IPv6 suffix (e.g., ::ffff:192.0.2.1)
  let ipv4EmbeddedGroups = 0;
  const rightGroups = [...rightRaw];
  if (rightGroups.length > 0) {
    const last = rightGroups[rightGroups.length - 1];
    if (last.includes('.')) {
      if (!IPV4_SEGMENT_RE.test(last)) {
        return false;
      }
      rightGroups.pop();
      ipv4EmbeddedGroups = 2;
    }
  }

  const allGroups = [...leftGroups, ...rightGroups];
  if (allGroups.length === 0 && ipv4EmbeddedGroups === 0) {
    // Reject bare "::"
    return false;
  }

  for (const group of allGroups) {
    if (!/^[0-9a-fA-F]{1,4}$/.test(group)) {
      return false;
    }
  }

  const totalGroups = allGroups.length + ipv4EmbeddedGroups;
  if (hasCompression) {
    return totalGroups < 8 && totalGroups >= 1;
  }

  return totalGroups === 8;
}

/**
 * Validates an IBAN string using ISO 13616 mod-97 checksum.
 */
export function isValidIBAN(iban: string): boolean {
  const normalized = iban.replace(/[\s-]/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(normalized)) {
    return false;
  }

  const rearranged = normalized.slice(4) + normalized.slice(0, 4);
  let remainder = 0;

  for (let i = 0; i < rearranged.length; i += 1) {
    const code = rearranged.charCodeAt(i);
    if (code >= 48 && code <= 57) {
      remainder = (remainder * 10 + (code - 48)) % 97;
    } else if (code >= 65 && code <= 90) {
      const value = code - 55; // A=10 .. Z=35
      remainder = (remainder * 100 + value) % 97;
    } else {
      return false;
    }
  }

  return remainder === 1;
}
