import type {
  DetectionMatch,
  EntityCategory,
  MaskOptions,
  MaskResult,
  RawDetectionCandidate,
  TokenVault,
} from '../../types/airlock.ts';
import { resolveOverlaps } from './overlapResolver.ts';
import { detectPatternCandidates } from './patterns.ts';
import { ALL_ENTITY_CATEGORIES, getPresetConfig } from './presets.ts';

export const CATEGORY_TOKEN_PREFIX: Record<EntityCategory, string> = {
  API_KEY: 'API_KEY',
  DB_URL: 'DB_URL',
  PRIVATE_KEY: 'PRIVATE_KEY',
  JWT: 'JWT',
  HIGH_ENTROPY: 'HIGH_ENTROPY',
  NIK_ID: 'NIK',
  NPWP_ID: 'NPWP',
  CREDIT_CARD: 'CREDIT_CARD',
  PHONE_ID: 'PHONE',
  EMAIL: 'EMAIL',
  IP_ADDRESS: 'IP_ADDRESS',
  BANK_ACCOUNT: 'BANK_ACCOUNT',
  CUSTOM: 'CUSTOM',
};

export function createEmptyVault(): TokenVault {
  return {
    tokenToOriginal: {},
    originalToToken: {},
    categoryCounters: {},
  };
}

function cloneVault(vault?: TokenVault): TokenVault {
  if (!vault) {
    return createEmptyVault();
  }
  return {
    tokenToOriginal: { ...vault.tokenToOriginal },
    originalToToken: { ...vault.originalToToken },
    categoryCounters: { ...vault.categoryCounters },
  };
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function collectCustomWordCandidates(
  input: string,
  customWords: readonly string[],
): RawDetectionCandidate[] {
  const candidates: RawDetectionCandidate[] = [];
  const seenWords = new Set<string>();

  for (const rawWord of customWords) {
    const trimmed = rawWord.trim();
    if (!trimmed) {
      continue;
    }
    const lower = trimmed.toLowerCase();
    if (seenWords.has(lower)) {
      continue;
    }
    seenWords.add(lower);

    const escaped = escapeRegExp(trimmed);
    const leadingBoundary = /^\w/.test(trimmed) ? '\\b' : '';
    const trailingBoundary = /\w$/.test(trimmed) ? '\\b' : '';
    const regex = new RegExp(`${leadingBoundary}${escaped}${trailingBoundary}`, 'gi');

    for (const match of input.matchAll(regex)) {
      const value = match[0];
      const startIndex = match.index ?? -1;
      if (startIndex >= 0 && value.length > 0) {
        candidates.push({
          category: 'CUSTOM',
          originalValue: value,
          startIndex,
          endIndex: startIndex + value.length,
          confidence: 1.0,
          source: 'REGEX',
        });
      }
    }
  }

  return candidates;
}

function allocateToken(vault: TokenVault, category: EntityCategory, originalValue: string): string {
  const existing = vault.originalToToken[originalValue];
  if (existing) {
    return existing;
  }

  let counter = (vault.categoryCounters[category] ?? 0) + 1;
  vault.categoryCounters[category] = counter;

  const prefix = CATEGORY_TOKEN_PREFIX[category];
  let token = `[${prefix}_${counter}]`;
  while (vault.tokenToOriginal[token] !== undefined) {
    counter += 1;
    vault.categoryCounters[category] = counter;
    token = `[${prefix}_${counter}]`;
  }

  vault.originalToToken[originalValue] = token;
  vault.tokenToOriginal[token] = originalValue;
  return token;
}

/**
 * Scans `input`, resolves overlapping detections, maps identical entities to
 * deterministic session tokens in `TokenVault`, and substitutes right-to-left.
 */
export function maskText(input: string, options: MaskOptions = {}): MaskResult {
  const vault = cloneVault(options.existingVault);

  if (!input) {
    return {
      maskedText: '',
      matches: [],
      vault,
      activeCount: 0,
      totalCount: 0,
    };
  }

  const presetConfig = options.preset ? getPresetConfig(options.preset) : undefined;
  const enabledCategoriesList =
    options.enabledCategories ?? presetConfig?.enabledCategories ?? ALL_ENTITY_CATEGORIES;
  const enabledCategories = new Set<EntityCategory>(enabledCategoriesList);
  const entropyThreshold = options.entropyThreshold ?? presetConfig?.entropyThreshold ?? 4.2;
  const aggressiveEntropy = options.aggressiveEntropy ?? presetConfig?.aggressiveEntropy ?? false;

  const candidates: RawDetectionCandidate[] = detectPatternCandidates(input, {
    enabledCategories,
    entropyThreshold,
    aggressiveEntropy,
  });

  if (options.customWords && options.customWords.length > 0 && enabledCategories.has('CUSTOM')) {
    candidates.push(...collectCustomWordCandidates(input, options.customWords));
  }

  if (options.manualSelections && options.manualSelections.length > 0) {
    for (const sel of options.manualSelections) {
      const startIndex = Math.max(0, Math.min(sel.startIndex, input.length));
      const endIndex = Math.max(startIndex, Math.min(sel.endIndex, input.length));
      if (endIndex > startIndex) {
        candidates.push({
          category: sel.category ?? 'CUSTOM',
          originalValue: input.slice(startIndex, endIndex),
          startIndex,
          endIndex,
          confidence: 1.0,
          source: 'MANUAL',
        });
      }
    }
  }

  const allowlistNormalized = new Set(
    (options.allowlist ?? [])
      .map((item) => item.trim().toLowerCase())
      .filter((item) => item.length > 0),
  );

  const filteredCandidates = candidates.filter((candidate) => {
    if (candidate.source === 'MANUAL') {
      return true;
    }
    return !allowlistNormalized.has(candidate.originalValue.trim().toLowerCase());
  });

  const resolved = resolveOverlaps(filteredCandidates);
  const disabledIds = new Set(options.disabledMatchIds ?? []);

  const matches: DetectionMatch[] = resolved.map((candidate) => {
    const id = `${candidate.category}:${candidate.startIndex}:${candidate.endIndex}`;
    const isActive = !disabledIds.has(id);
    const token = isActive
      ? allocateToken(vault, candidate.category, candidate.originalValue)
      : (vault.originalToToken[candidate.originalValue] ?? '');

    return {
      id,
      category: candidate.category,
      originalValue: candidate.originalValue,
      token,
      startIndex: candidate.startIndex,
      endIndex: candidate.endIndex,
      confidence: candidate.confidence,
      source: candidate.source,
      isActive,
    };
  });

  // Right-to-left substitution guarantees earlier indices remain invariant.
  let maskedText = input;
  for (let i = matches.length - 1; i >= 0; i -= 1) {
    const match = matches[i];
    if (!match.isActive) {
      continue;
    }
    maskedText =
      maskedText.slice(0, match.startIndex) + match.token + maskedText.slice(match.endIndex);
  }

  const activeCount = matches.reduce((count, m) => (m.isActive ? count + 1 : count), 0);

  return {
    maskedText,
    matches,
    vault,
    activeCount,
    totalCount: matches.length,
  };
}
