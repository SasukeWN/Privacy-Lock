import type { EntityCategory, RawDetectionCandidate } from '../../types/airlock.ts';
import {
  calculateShannonEntropy,
  isValidIBAN,
  isValidIndonesianNIK,
  isValidIPv6,
  isValidLuhn,
} from './validators.ts';

export interface PatternScanOptions {
  enabledCategories: ReadonlySet<EntityCategory>;
  entropyThreshold: number;
  aggressiveEntropy: boolean;
}

const SENSITIVE_CONTEXT_RE =
  /\b(?:secret|token|auth|key|pass(?:word|wd)?|credential|bearer|apikey|api_key|client[_-]?secret|private|salt|hmac|webhook|signing|encrypt|cipher|master)\b/i;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PLACEHOLDER_VALUE_RE =
  /^(?:true|false|null|undefined|none|empty|changeme|placeholder|example|process\.env\.[A-Za-z0-9_]+|import\.meta\.env\.[A-Za-z0-9_]+|your[-_]?(?:api[-_]?key|secret|token|password)(?:[-_]?here)?)$/i;

function isPlaceholderValue(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length < 6) {
    return true;
  }
  if (
    (trimmed.startsWith('${') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('<') && trimmed.endsWith('>')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']'))
  ) {
    return true;
  }
  return PLACEHOLDER_VALUE_RE.test(trimmed);
}

function trimTrailingCodePunctuation(value: string): string {
  return value.replace(/[.,;)\]}]+$/, '');
}

function hasMixedEntropyClasses(token: string): boolean {
  const hasDigit = /\d/.test(token);
  const hasAlpha = /[A-Za-z]/.test(token);
  return hasDigit && hasAlpha;
}

function isInsideHttpUrl(input: string, startIndex: number): boolean {
  const lineStart = Math.max(0, input.lastIndexOf('\n', startIndex - 1) + 1);
  const beforeOnLine = input.slice(lineStart, startIndex);
  // Find last whitespace before token
  const lastSpace = Math.max(
    beforeOnLine.lastIndexOf(' '),
    beforeOnLine.lastIndexOf('\t'),
    beforeOnLine.lastIndexOf('"'),
    beforeOnLine.lastIndexOf("'"),
    beforeOnLine.lastIndexOf('('),
  );
  const segmentStart = lastSpace === -1 ? 0 : lastSpace + 1;
  const prefix = beforeOnLine.slice(segmentStart);
  return /^https?:\/\//i.test(prefix);
}

function pushMatch(
  candidates: RawDetectionCandidate[],
  category: EntityCategory,
  originalValue: string,
  startIndex: number,
  confidence: number,
  source: RawDetectionCandidate['source'],
): void {
  if (originalValue.length === 0) {
    return;
  }
  candidates.push({
    category,
    originalValue,
    startIndex,
    endIndex: startIndex + originalValue.length,
    confidence,
    source,
  });
}

function scanRegex(
  input: string,
  regex: RegExp,
  category: EntityCategory,
  confidence: number,
  candidates: RawDetectionCandidate[],
  transform?: (raw: string) => string | null,
): void {
  for (const match of input.matchAll(regex)) {
    const raw = match[0];
    const startIndex = match.index ?? -1;
    if (startIndex < 0) {
      continue;
    }
    const value = transform ? transform(raw) : raw;
    if (value && value.length > 0) {
      pushMatch(candidates, category, value, startIndex, confidence, 'REGEX');
    }
  }
}

export function detectPatternCandidates(
  input: string,
  options: PatternScanOptions,
): RawDetectionCandidate[] {
  if (!input) {
    return [];
  }

  const candidates: RawDetectionCandidate[] = [];
  const enabled = options.enabledCategories;

  // 1. PRIVATE_KEY
  if (enabled.has('PRIVATE_KEY')) {
    const privateKeyRe =
      /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY-----/g;
    scanRegex(input, privateKeyRe, 'PRIVATE_KEY', 1.0, candidates);
  }

  // 2. DB_URL
  if (enabled.has('DB_URL')) {
    const dbUrlRe =
      /\b(?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|redis|rediss|amqp|amqps|mssql|sqlserver):\/\/[^\s'"`<>]+/gi;
    scanRegex(input, dbUrlRe, 'DB_URL', 0.98, candidates, (raw) =>
      trimTrailingCodePunctuation(raw),
    );
  }

  // 3. JWT
  if (enabled.has('JWT')) {
    const jwtRe = /\beyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\b/g;
    scanRegex(input, jwtRe, 'JWT', 0.99, candidates);
  }

  // 4. API_KEY (vendor prefixes + .env/JSON/YAML assignments + Bearer tokens)
  if (enabled.has('API_KEY')) {
    const vendorPatterns: readonly RegExp[] = [
      /\bsk-(?:proj-|ant-(?:api\d{2}-)?|svcacct-|live-|test-)?[A-Za-z0-9_-]{20,}\b/g,
      /\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{16,}\b/g,
      /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
      /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g,
      /\bgithub_pat_[A-Za-z0-9_]{22,}\b/g,
      /\bAIza[0-9A-Za-z_-]{35}\b/g,
      /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/g,
    ];

    for (const pattern of vendorPatterns) {
      scanRegex(input, pattern, 'API_KEY', 0.98, candidates);
    }

    // .env / JSON / YAML sensitive key assignments (mask ONLY the value)
    const assignmentRe =
      /(?:^|[\s,{])["']?[A-Za-z0-9_.-]*(?:PASSWORD|PASSWD|SECRET|TOKEN|API[_-]?KEY|ACCESS[_-]?KEY|PRIVATE[_-]?KEY|AUTH[_-]?KEY|CLIENT[_-]?SECRET|SIGNING[_-]?KEY)[A-Za-z0-9_.-]*["']?\s*(?:=|:)\s*(?:"([^"\r\n]{6,})"|'([^'\r\n]{6,})'|([^\s,'"`;}{]{6,}))/gim;
    for (const match of input.matchAll(assignmentRe)) {
      const full = match[0];
      const matchIndex = match.index ?? -1;
      const val = match[1] ?? match[2] ?? match[3];
      if (matchIndex < 0 || !val || isPlaceholderValue(val)) {
        continue;
      }
      const sepPos = Math.max(full.indexOf('='), full.indexOf(':'));
      const relStart = full.indexOf(val, sepPos + 1);
      if (relStart >= 0) {
        pushMatch(candidates, 'API_KEY', val, matchIndex + relStart, 0.9, 'REGEX');
      }
    }

    // Authorization: Bearer <token>
    const bearerRe = /\bAuthorization\s*:\s*Bearer\s+([^\s'"`]{8,})/gi;
    for (const match of input.matchAll(bearerRe)) {
      const full = match[0];
      const matchIndex = match.index ?? -1;
      const tokenVal = match[1];
      if (matchIndex < 0 || !tokenVal || isPlaceholderValue(tokenVal)) {
        continue;
      }
      const relStart = full.lastIndexOf(tokenVal);
      if (relStart >= 0) {
        pushMatch(candidates, 'API_KEY', tokenVal, matchIndex + relStart, 0.95, 'REGEX');
      }
    }
  }

  // 5. NIK_ID (16-digit Indonesian National ID validated structurally)
  if (enabled.has('NIK_ID')) {
    const nikRe = /(?<!\d)\d{16}(?!\d)/g;
    for (const match of input.matchAll(nikRe)) {
      const val = match[0];
      const startIndex = match.index ?? -1;
      if (startIndex >= 0 && isValidIndonesianNIK(val)) {
        pushMatch(candidates, 'NIK_ID', val, startIndex, 0.95, 'VALIDATOR');
      }
    }
  }

  // 6. NPWP_ID (15-digit & 16-digit Indonesian tax ID)
  if (enabled.has('NPWP_ID')) {
    const npwp15Re = /\b\d{2}\.\d{3}\.\d{3}\.\d-\d{3}\.\d{3}\b/g;
    const npwp16FormattedRe = /\b(?:\d{4}\.\d{4}\.\d{4}\.\d{4}|\d{2}\.\d{3}\.\d{3}\.\d-\d{3}\.\d{4})\b/g;
    scanRegex(input, npwp15Re, 'NPWP_ID', 0.96, candidates);
    scanRegex(input, npwp16FormattedRe, 'NPWP_ID', 0.92, candidates);

    const npwpContextRe = /\bnpwp\b[^\d\n]{0,20}(\d{15,16})(?!\d)/gi;
    for (const match of input.matchAll(npwpContextRe)) {
      const full = match[0];
      const matchIndex = match.index ?? -1;
      const digits = match[1];
      if (matchIndex < 0 || !digits) {
        continue;
      }
      const relStart = full.indexOf(digits, 4);
      if (relStart >= 0) {
        pushMatch(candidates, 'NPWP_ID', digits, matchIndex + relStart, 0.9, 'REGEX');
      }
    }
  }

  // 7. CREDIT_CARD (Luhn validated)
  if (enabled.has('CREDIT_CARD')) {
    const ccRe = /(?<!\d)(?:\d{4}[ -]\d{4}[ -]\d{4}[ -]\d{1,7}|\d{4}[ -]\d{6}[ -]\d{5}|\d{13,19})(?!\d)/g;
    for (const match of input.matchAll(ccRe)) {
      const val = match[0];
      const startIndex = match.index ?? -1;
      if (startIndex < 0) {
        continue;
      }
      const cleaned = val.replace(/[\s-]/g, '');
      // Avoid matching Indonesian phone numbers (08... or 628...) that happen to pass Luhn
      if (cleaned.startsWith('0') || (cleaned.startsWith('628') && cleaned.length <= 14)) {
        continue;
      }
      if (isValidLuhn(val)) {
        pushMatch(candidates, 'CREDIT_CARD', val, startIndex, 0.92, 'VALIDATOR');
      }
    }
  }

  // 8. BANK_ACCOUNT (contextual Indonesian banks + IBAN)
  if (enabled.has('BANK_ACCOUNT')) {
    const bankContextRe =
      /\b(?:no\.?\s*rek(?:ening)?|rek(?:ening)?|bca|mandiri|bri|bni|bsi|cimb(?:\s*niaga)?|permata|danamon|btn|ocbc|panin|jenius|seabank|jago|bank\s+transfer)\b[^\d\n]{0,25}(\d[\d\s-]{6,17}\d)(?!\d)/gi;
    for (const match of input.matchAll(bankContextRe)) {
      const full = match[0];
      const matchIndex = match.index ?? -1;
      const rawAcc = match[1];
      if (matchIndex < 0 || !rawAcc) {
        continue;
      }
      const digitsOnly = rawAcc.replace(/[\s-]/g, '');
      if (digitsOnly.length < 8 || digitsOnly.length > 16) {
        continue;
      }
      const relStart = full.lastIndexOf(rawAcc);
      if (relStart >= 0) {
        pushMatch(candidates, 'BANK_ACCOUNT', rawAcc, matchIndex + relStart, 0.85, 'REGEX');
      }
    }

    const ibanRe = /\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b/g;
    for (const match of input.matchAll(ibanRe)) {
      const val = match[0];
      const startIndex = match.index ?? -1;
      if (startIndex >= 0 && isValidIBAN(val)) {
        pushMatch(candidates, 'BANK_ACCOUNT', val, startIndex, 0.93, 'VALIDATOR');
      }
    }
  }

  // 9. PHONE_ID (+62, 62, 08xx)
  if (enabled.has('PHONE_ID')) {
    const phoneRe = /(?<!\d)(?:\+62|62|0)[\s-]?8[1-9](?:[\s-]?\d){7,10}(?!\d)/g;
    for (const match of input.matchAll(phoneRe)) {
      const val = match[0];
      const startIndex = match.index ?? -1;
      if (startIndex < 0) {
        continue;
      }
      const stripped = val.replace(/[\s-]/g, '');
      const subscriberDigits = stripped.startsWith('+62')
        ? stripped.slice(3)
        : stripped.startsWith('62')
          ? stripped.slice(2)
          : stripped.slice(1);
      if (subscriberDigits.length >= 9 && subscriberDigits.length <= 12) {
        pushMatch(candidates, 'PHONE_ID', val, startIndex, 0.9, 'REGEX');
      }
    }
  }

  // 10. EMAIL
  if (enabled.has('EMAIL')) {
    const emailRe = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
    scanRegex(input, emailRe, 'EMAIL', 0.97, candidates);
  }

  // 11. IP_ADDRESS (IPv4 & IPv6)
  if (enabled.has('IP_ADDRESS')) {
    const ipv4Re =
      /(?<![\d.vV])(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?![\d.])/g;
    scanRegex(input, ipv4Re, 'IP_ADDRESS', 0.93, candidates);

    const ipv6TokenRe = /(?<![A-Za-z0-9:])[0-9a-fA-F:]{3,39}(?![A-Za-z0-9:])/g;
    for (const match of input.matchAll(ipv6TokenRe)) {
      const val = match[0];
      const startIndex = match.index ?? -1;
      if (startIndex < 0) {
        continue;
      }
      const colonCount = val.match(/:/g)?.length ?? 0;
      if (colonCount >= 2 && isValidIPv6(val)) {
        pushMatch(candidates, 'IP_ADDRESS', val, startIndex, 0.92, 'VALIDATOR');
      }
    }
  }

  // 12. HIGH_ENTROPY (Shannon Entropy >= threshold)
  if (enabled.has('HIGH_ENTROPY')) {
    const tokenRe = /(?<![A-Za-z0-9+/=_-])[A-Za-z0-9+/=_-]{20,128}(?![A-Za-z0-9+/=_-])/g;
    for (const match of input.matchAll(tokenRe)) {
      const token = match[0];
      const startIndex = match.index ?? -1;
      if (startIndex < 0) {
        continue;
      }

      if (isInsideHttpUrl(input, startIndex)) {
        continue;
      }

      const lookbehindStart = Math.max(0, startIndex - 64);
      const contextWindow = input.slice(lookbehindStart, startIndex);
      const hasSensitiveContext = SENSITIVE_CONTEXT_RE.test(contextWindow);
      const isUuid = UUID_RE.test(token);

      if (isUuid && !hasSensitiveContext) {
        continue;
      }

      const entropy = calculateShannonEntropy(token);
      if (entropy < options.entropyThreshold) {
        continue;
      }

      if (hasSensitiveContext) {
        pushMatch(candidates, 'HIGH_ENTROPY', token, startIndex, 0.85, 'ENTROPY');
      } else if (options.aggressiveEntropy && !isUuid && hasMixedEntropyClasses(token)) {
        pushMatch(candidates, 'HIGH_ENTROPY', token, startIndex, 0.72, 'ENTROPY');
      }
    }
  }

  return candidates;
}
