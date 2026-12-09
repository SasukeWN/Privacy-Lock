import { describe, expect, it } from 'vitest';
import {
  DEV_MODE,
  LEGAL_MODE,
  PARANOID_MODE,
  calculateShannonEntropy,
  createEmptyVault,
  detectPatternCandidates,
  isValidIndonesianNIK,
  isValidIPv6,
  isValidLuhn,
  maskText,
  rehydrateText,
  resolveOverlaps,
} from '../../src/engines/pii/index.ts';
import type { OverlapCandidate } from '../../src/engines/pii/index.ts';

describe('Validators (validators.ts)', () => {
  describe('isValidLuhn', () => {
    it('accepts valid Visa, Mastercard, and Amex numbers (plain and formatted)', () => {
      expect(isValidLuhn('4111111111111111')).toBe(true);
      expect(isValidLuhn('4532-0151-1283-0366')).toBe(true);
      expect(isValidLuhn('5500 0000 0000 0004')).toBe(true);
      expect(isValidLuhn('3782 822463 10005')).toBe(true);
    });

    it('rejects invalid checksums, wrong lengths, non-digits, and all-same digits', () => {
      expect(isValidLuhn('4111111111111112')).toBe(false);
      expect(isValidLuhn('123456789012')).toBe(false); // 12 digits
      expect(isValidLuhn('12345678901234567890')).toBe(false); // 20 digits
      expect(isValidLuhn('0000000000000000')).toBe(false);
      expect(isValidLuhn('4111-1111-1111-abcd')).toBe(false);
    });
  });

  describe('isValidIndonesianNIK', () => {
    it('accepts valid male and female (+40) NIKs including new Papua provinces (93-96)', () => {
      expect(isValidIndonesianNIK('3603120508050001')).toBe(true); // Male, Banten
      expect(isValidIndonesianNIK('3174054809950002')).toBe(true); // Female (48 -> day 8), DKI Jakarta
      expect(isValidIndonesianNIK('9401017112900009')).toBe(true); // Female (71 -> day 31 Dec), Papua Tengah
      expect(isValidIndonesianNIK('9602032902960001')).toBe(true); // 29 Feb, Papua Barat Daya
    });

    it('rejects invalid province codes, zero region codes, invalid dates, serial 0000, and wrong length', () => {
      expect(isValidIndonesianNIK('9903120508050001')).toBe(false); // Invalid province 99
      expect(isValidIndonesianNIK('0003120508050001')).toBe(false); // Invalid province 00
      expect(isValidIndonesianNIK('3600120508050001')).toBe(false); // Regency 00
      expect(isValidIndonesianNIK('3603000508050001')).toBe(false); // District 00
      expect(isValidIndonesianNIK('3603123208050001')).toBe(false); // Day 32 invalid
      expect(isValidIndonesianNIK('3603123508050001')).toBe(false); // Day 35 (between 31 and 41)
      expect(isValidIndonesianNIK('3603127208050001')).toBe(false); // Female day 72 -> 32
      expect(isValidIndonesianNIK('3603123002050001')).toBe(false); // Feb 30 invalid
      expect(isValidIndonesianNIK('3603120513050001')).toBe(false); // Month 13 invalid
      expect(isValidIndonesianNIK('3603120508050000')).toBe(false); // Serial 0000 invalid
      expect(isValidIndonesianNIK('360312050805001')).toBe(false); // 15 digits
      expect(isValidIndonesianNIK('360312050805000a')).toBe(false); // Non-digit
    });
  });

  describe('calculateShannonEntropy', () => {
    it('computes exact Shannon entropy without returning -0', () => {
      expect(Object.is(calculateShannonEntropy(''), 0)).toBe(true);
      expect(Object.is(calculateShannonEntropy('aaaaaaaaaa'), 0)).toBe(true);
      expect(calculateShannonEntropy('ab')).toBeCloseTo(1.0, 5);
      expect(calculateShannonEntropy('0123456789abcdef')).toBeCloseTo(4.0, 5);
    });

    it('distinguishes high-entropy random secrets from ordinary words', () => {
      const secret = 'x9K2mP7qR4vW8nZ1bC6yT3jL5hF0dS';
      const ordinary = 'hello_world_configuration_file';
      expect(calculateShannonEntropy(secret)).toBeGreaterThanOrEqual(4.2);
      expect(calculateShannonEntropy(ordinary)).toBeLessThan(4.2);
    });
  });

  describe('isValidIPv6', () => {
    it('accepts full and compressed IPv6 while rejecting clock timestamps', () => {
      expect(isValidIPv6('2001:0db8:85a3:0000:0000:8a2e:0370:7334')).toBe(true);
      expect(isValidIPv6('2001:db8::1')).toBe(true);
      expect(isValidIPv6('::ffff:192.0.2.1')).toBe(true);
      expect(isValidIPv6('12:34:56')).toBe(false);
      expect(isValidIPv6('::')).toBe(false);
    });
  });
});

describe('Patterns & Presets (patterns.ts & presets.ts)', () => {
  it('detects all Developer Secrets categories accurately', () => {
    const sample = [
      'const openai = "sk-proj-AbCdEf1234567890AbCdEf123456";',
      'const aws = "AKIAIOSFODNN7EXAMPLE";',
      'const gh = "ghp_1234567890abcdefghijklmnopqrstuv";',
      'const google = "AIzaSyDaGmWKa4JsXZ-HjGw7ISLn_3namBGt2E";',
      `const slack = "${['xoxb', '123456789012', '1234567890123', 'AbCdEfGhIjKlMnOpQrStUvWx'].join('-')}";`,
      'const stripe = "sk_live_51H7abcDEF1234567890";',
      'const db = "postgres://admin:S3cr3tPass@db.internal:5432/prod";',
      'const jwt = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U";',
      'DB_PASSWORD="my-very-secret-password"',
      '-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAKCAQEAtokenbody\n-----END RSA PRIVATE KEY-----',
    ].join('\n');

    const candidates = detectPatternCandidates(sample, {
      enabledCategories: new Set(DEV_MODE.enabledCategories),
      entropyThreshold: DEV_MODE.entropyThreshold,
      aggressiveEntropy: DEV_MODE.aggressiveEntropy,
    });

    const categories = new Set(candidates.map((c) => c.category));
    expect(categories.has('API_KEY')).toBe(true);
    expect(categories.has('DB_URL')).toBe(true);
    expect(categories.has('JWT')).toBe(true);
    expect(categories.has('PRIVATE_KEY')).toBe(true);

    // Ensure .env assignment masks ONLY the value, leaving key name untouched
    const envMatch = candidates.find((c) => c.originalValue === 'my-very-secret-password');
    expect(envMatch).toBeDefined();
    expect(envMatch?.category).toBe('API_KEY');
  });

  it('ignores non-secret placeholder assignments in .env / code', () => {
    const sample = [
      'API_KEY=process.env.MY_KEY',
      'SECRET_TOKEN=<YOUR_TOKEN>',
      'PASSWORD=changeme',
      'AUTH_ENABLED=true',
    ].join('\n');

    const res = maskText(sample, { preset: 'DEV_MODE' });
    expect(res.activeCount).toBe(0);
    expect(res.maskedText).toBe(sample);
  });

  it('detects Indonesian & General PII categories accurately', () => {
    const sample = [
      'NIK: 3603120508050001',
      'NPWP: 01.234.567.8-012.000',
      'HP: +62 812-3456-7890 dan 081398765432',
      'Email: dandy@example.co.id',
      'IP: 192.168.10.25 dan 2001:db8::1 (bukan v1.2.3.4 atau jam 12:34:56)',
      'Card: 4532-0151-1283-0366',
      'Transfer BCA 1234567890 atau IBAN DE89370400440532013000',
    ].join('\n');

    const res = maskText(sample, { preset: 'PARANOID_MODE' });
    const cats = new Set(res.matches.map((m) => m.category));

    expect(cats.has('NIK_ID')).toBe(true);
    expect(cats.has('NPWP_ID')).toBe(true);
    expect(cats.has('PHONE_ID')).toBe(true);
    expect(cats.has('EMAIL')).toBe(true);
    expect(cats.has('IP_ADDRESS')).toBe(true);
    expect(cats.has('CREDIT_CARD')).toBe(true);
    expect(cats.has('BANK_ACCOUNT')).toBe(true);

    expect(res.maskedText).toContain('v1.2.3.4');
    expect(res.maskedText).toContain('12:34:56');
  });

  it('detects high-entropy strings near sensitive keywords and skips standalone UUIDs', () => {
    const sample = [
      'webhook_secret = "Zq9#mK2pL8vX4nR7wB5cY1tJ6hG3fD0sA"', // wait, strip # if needed: use valid token chars
      'signing_secret = "Zq9mK2pL8vX4nR7wB5cY1tJ6hG3fD0sA"',
      'request_id = "550e8400-e29b-41d4-a716-446655440000"',
    ].join('\n');

    const devRes = maskText(sample, { preset: 'DEV_MODE' });
    expect(devRes.matches.some((m) => m.originalValue === 'Zq9mK2pL8vX4nR7wB5cY1tJ6hG3fD0sA')).toBe(
      true,
    );
    expect(
      devRes.matches.some((m) => m.originalValue === '550e8400-e29b-41d4-a716-446655440000'),
    ).toBe(false);

    // Standalone high-entropy without keyword: skipped in DEV_MODE, caught in PARANOID_MODE
    const orphan = 'const val = "aB3dE7gH9jK2mN5pQ8rS1uV4wX6yZ0cF";';
    expect(maskText(orphan, { preset: 'DEV_MODE' }).activeCount).toBe(0);
    expect(maskText(orphan, { preset: 'PARANOID_MODE' }).matches[0]?.category).toBe('HIGH_ENTROPY');
  });

  it('respects preset separation (DEV_MODE vs LEGAL_MODE vs PARANOID_MODE)', () => {
    const mixed = 'Key: sk-proj-AbCdEf1234567890AbCdEf123456 | NIK: 3603120508050001';

    const devRes = maskText(mixed, { preset: DEV_MODE.id });
    expect(devRes.maskedText).toContain('[API_KEY_1]');
    expect(devRes.maskedText).toContain('3603120508050001');

    const legalRes = maskText(mixed, { preset: LEGAL_MODE.id });
    expect(legalRes.maskedText).toContain('sk-proj-AbCdEf1234567890AbCdEf123456');
    expect(legalRes.maskedText).toContain('[NIK_1]');

    const paranoidRes = maskText(mixed, { preset: PARANOID_MODE.id });
    expect(paranoidRes.maskedText).toContain('[API_KEY_1]');
    expect(paranoidRes.maskedText).toContain('[NIK_1]');
  });
});

describe('Overlap Resolver (overlapResolver.ts)', () => {
  it('enforces MANUAL > Category Priority > Longest Span > Earliest startIndex', () => {
    const candidates: OverlapCandidate[] = [
      { category: 'EMAIL', startIndex: 11, endIndex: 30, source: 'REGEX' },
      { category: 'DB_URL', startIndex: 0, endIndex: 45, source: 'REGEX' },
      { category: 'API_KEY', startIndex: 50, endIndex: 60, source: 'REGEX' },
      { category: 'API_KEY', startIndex: 50, endIndex: 68, source: 'REGEX' }, // longer wins
      { category: 'CUSTOM', startIndex: 52, endIndex: 62, source: 'MANUAL' }, // MANUAL beats API_KEY
    ];

    const resolved = resolveOverlaps(candidates);
    expect(resolved).toHaveLength(2);
    expect(resolved[0]?.category).toBe('DB_URL');
    expect(resolved[1]?.source).toBe('MANUAL');
  });

  it('resolves email inside DB URL cleanly without corrupting tokens', () => {
    const input = 'url=postgres://dandy@example.com:Secret99@db.prod.local:5432/app';
    const res = maskText(input);
    expect(res.maskedText).toBe('url=[DB_URL_1]');
    expect(res.matches).toHaveLength(1);
    expect(res.matches[0]?.category).toBe('DB_URL');
  });

  it('preserves adjacent non-overlapping spans', () => {
    const candidates: OverlapCandidate[] = [
      { category: 'EMAIL', startIndex: 0, endIndex: 10, source: 'REGEX' },
      { category: 'PHONE_ID', startIndex: 10, endIndex: 20, source: 'REGEX' },
    ];
    expect(resolveOverlaps(candidates)).toHaveLength(2);
  });
});

describe('Masker & TokenVault (masker.ts)', () => {
  it('assigns identical tokens to repeated entities (relational consistency)', () => {
    const input = [
      'Primary email: dandy@example.com',
      'Backup email: dandy@example.com',
      'Secondary email: budi@example.com',
      'Key A: sk-proj-AbCdEf1234567890AbCdEf123456',
      'Key B: sk-proj-AbCdEf1234567890AbCdEf123456',
    ].join('\n');

    const res = maskText(input);
    expect(res.maskedText).toContain('Primary email: [EMAIL_1]');
    expect(res.maskedText).toContain('Backup email: [EMAIL_1]');
    expect(res.maskedText).toContain('Secondary email: [EMAIL_2]');
    expect(res.maskedText).toContain('Key A: [API_KEY_1]');
    expect(res.maskedText).toContain('Key B: [API_KEY_1]');
    expect(res.vault.tokenToOriginal['[EMAIL_1]']).toBe('dandy@example.com');
    expect(res.vault.tokenToOriginal['[EMAIL_2]']).toBe('budi@example.com');
  });

  it('supports customWords, allowlist, manualSelections, and disabledMatchIds (unmask)', () => {
    const input = 'Proyek KawalWarga milik PT Maju Jaya memakai email admin@localhost.dev dan dandy@klien.id';
    const firstPass = maskText(input, {
      customWords: ['KawalWarga'],
      allowlist: ['admin@localhost.dev'],
      manualSelections: [{ startIndex: 24, endIndex: 35, category: 'CUSTOM' }], // "PT Maju Jaya"
    });

    expect(firstPass.maskedText).toContain('[CUSTOM_1]');
    expect(firstPass.maskedText).toContain('admin@localhost.dev'); // allowlisted
    expect(firstPass.maskedText).toContain('[EMAIL_1]'); // dandy@klien.id

    const emailMatch = firstPass.matches.find((m) => m.originalValue === 'dandy@klien.id');
    expect(emailMatch).toBeDefined();

    // Unmask dandy@klien.id using disabledMatchIds
    const unmaskedPass = maskText(input, {
      customWords: ['KawalWarga'],
      allowlist: ['admin@localhost.dev'],
      manualSelections: [{ startIndex: 24, endIndex: 35, category: 'CUSTOM' }],
      disabledMatchIds: emailMatch ? [emailMatch.id] : [],
    });

    expect(unmaskedPass.maskedText).toContain('dandy@klien.id');
    expect(unmaskedPass.matches.find((m) => m.id === emailMatch?.id)?.isActive).toBe(false);
    expect(unmaskedPass.activeCount).toBe(2);
    expect(unmaskedPass.totalCount).toBe(3);
  });

  it('reuses existingVault immutably across subsequent scans', () => {
    const vault = createEmptyVault();
    const step1 = maskText('Email: satu@domain.com', { existingVault: vault });
    expect(vault.tokenToOriginal).toEqual({}); // original vault not mutated

    const step2 = maskText('Email lain: dua@domain.com dan satu@domain.com', {
      existingVault: step1.vault,
    });
    expect(step2.maskedText).toBe('Email lain: [EMAIL_2] dan [EMAIL_1]');
  });

  it('scans ~50 KB of text in under 50 ms (NFR latency budget)', () => {
    const line =
      'const cfg = { key: "sk-proj-AbCdEf1234567890AbCdEf123456", email: "user@corp.id", nik: "3603120508050001" };\n';
    const payload = line.repeat(500); // ~53 KB
    expect(payload.length).toBeGreaterThan(50_000);

    const start = performance.now();
    const res = maskText(payload);
    const elapsedMs = performance.now() - start;

    expect(res.activeCount).toBe(1500);
    expect(elapsedMs).toBeLessThan(50);
  });
});

describe('Rehydrator & Fuzzy Token Recovery (rehydrator.ts)', () => {
  it('restores exact tokens and LLM-mutated fuzzy tokens accurately', () => {
    const input =
      'const key = "sk-proj-AbCdEf1234567890AbCdEf123456";\n// NIK: 3603120508050001\n// Email: dandy@example.com';
    const { vault } = maskText(input);

    const llmReply = [
      'Gunakan key [API_KEY_1] atau escaped \\[API\\_KEY\\_1\\] di env.',
      'Lowercase api_key_1 dan spasi [ API-KEY-1 ] juga aman.',
      'Untuk NIK nik_1 dan email [EMAIL_1], pastikan valid.',
      'Jangan sentuh MY_API_KEY_1 atau API_KEY_10, tapi laporkan [API_KEY_99].',
    ].join('\n');

    const result = rehydrateText(llmReply, vault, { smartMatch: true });

    expect(result.restoredText).toContain('sk-proj-AbCdEf1234567890AbCdEf123456');
    expect(result.restoredText).toContain('3603120508050001');
    expect(result.restoredText).toContain('dandy@example.com');
    expect(result.restoredText).toContain('MY_API_KEY_1');
    expect(result.restoredText).toContain('API_KEY_10');
    expect(result.restoredText).not.toContain('[API_KEY_1]');
    expect(result.restoredText).not.toContain('\\[API\\_KEY\\_1\\]');

    expect(result.audit.restoredCount).toBe(6);
    expect(result.audit.exactMatchCount).toBe(2); // [API_KEY_1] and [EMAIL_1]
    expect(result.audit.fuzzyMatchCount).toBe(4);
    expect(result.audit.unknownTokens).toEqual(['[API_KEY_99]']);

    // Verify restoredSpans indices match slices in restoredText
    for (const span of result.audit.restoredSpans) {
      expect(result.restoredText.slice(span.startIndex, span.endIndex)).toBe(span.originalValue);
    }
  });

  it('only restores exact bracketed tokens when smartMatch is disabled', () => {
    const { vault } = maskText('Key: sk-proj-AbCdEf1234567890AbCdEf123456');
    const reply = 'Exact [API_KEY_1], fuzzy api_key_1, unknown [API_KEY_2]';

    const result = rehydrateText(reply, vault, { smartMatch: false });
    expect(result.restoredText).toBe(
      'Exact sk-proj-AbCdEf1234567890AbCdEf123456, fuzzy api_key_1, unknown [API_KEY_2]',
    );
    expect(result.audit.exactMatchCount).toBe(1);
    expect(result.audit.fuzzyMatchCount).toBe(0);
    expect(result.audit.unknownTokens).toEqual(['[API_KEY_2]']);
  });

  it('prevents double/chain replacement if an original value contains another token string', () => {
    const vault = {
      tokenToOriginal: {
        '[CUSTOM_1]': 'literal [EMAIL_1]',
        '[EMAIL_1]': 'real@example.com',
      },
      originalToToken: {
        'literal [EMAIL_1]': '[CUSTOM_1]',
        'real@example.com': '[EMAIL_1]',
      },
      categoryCounters: { CUSTOM: 1, EMAIL: 1 },
    };

    const result = rehydrateText('Value: [CUSTOM_1] and [EMAIL_1]', vault);
    expect(result.restoredText).toBe('Value: literal [EMAIL_1] and real@example.com');
  });

  it('passes PRD Scenario 1 end-to-end round-trip', () => {
    const source = [
      'const primaryKey = "sk-proj-AbCdEf1234567890AbCdEf123456";',
      'const fallbackKey = "sk-proj-AbCdEf1234567890AbCdEf123456";',
      'const nik = "3603120508050001";',
    ].join('\n');

    const masked = maskText(source);
    expect(masked.maskedText).toContain('primaryKey = "[API_KEY_1]"');
    expect(masked.maskedText).toContain('fallbackKey = "[API_KEY_1]"');
    expect(masked.maskedText).toContain('nik = "[NIK_1]"');

    const restored = rehydrateText(masked.maskedText, masked.vault);
    expect(restored.restoredText).toBe(source);
    expect(restored.audit.restoredCount).toBe(3);
    expect(restored.audit.unknownTokens).toEqual([]);
  });
});
