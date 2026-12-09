import type {
  RehydrateOptions,
  RehydrateResult,
  RestoredSpan,
  TokenVault,
} from '../../types/airlock.ts';
import { CATEGORY_TOKEN_PREFIX } from './masker.ts';
import { ALL_ENTITY_CATEGORIES } from './presets.ts';

interface VaultLookupEntry {
  canonicalToken: string;
  originalValue: string;
}

interface PendingReplacement {
  startIndex: number;
  endIndex: number;
  matchedText: string;
  canonicalToken: string;
  originalValue: string;
  matchType: 'EXACT' | 'FUZZY';
}

function normalizeTokenKey(raw: string): string {
  return raw
    .replace(/^\\?\[/, '')
    .replace(/\\?\]$/, '')
    .replace(/\\/g, '')
    .trim()
    .replace(/[\s-]+/g, '_')
    .toUpperCase();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildPrefixPattern(prefixes: readonly string[]): string {
  const unique = Array.from(new Set(prefixes)).sort((a, b) => b.length - a.length);
  return unique
    .map((prefix) =>
      prefix
        .split('_')
        .map((part) => escapeRegExp(part))
        .join('(?:\\\\?[_ -])'),
    )
    .join('|');
}

function collectPrefixes(vault: TokenVault): string[] {
  const prefixes = new Set<string>([
    ...Object.values(CATEGORY_TOKEN_PREFIX),
    ...ALL_ENTITY_CATEGORIES,
  ]);

  for (const token of Object.keys(vault.tokenToOriginal)) {
    const normalized = normalizeTokenKey(token);
    const match = /^([A-Z][A-Z0-9_]*)_\d+$/.exec(normalized);
    if (match && match[1]) {
      prefixes.add(match[1]);
    }
  }

  return Array.from(prefixes);
}

/**
 * Restores masked tokens inside an LLM response back to their original values
 * using a single-pass scan (preventing chain/double replacement) and optional
 * Fuzzy Token Recovery for LLM markdown escapes, casing, and missing brackets.
 */
export function rehydrateText(
  aiResponse: string,
  vault: TokenVault,
  options: RehydrateOptions = {},
): RehydrateResult {
  const smartMatch = options.smartMatch ?? true;

  if (!aiResponse) {
    return {
      restoredText: '',
      audit: {
        restoredCount: 0,
        exactMatchCount: 0,
        fuzzyMatchCount: 0,
        unknownTokens: [],
        restoredSpans: [],
      },
    };
  }

  const normalizedMap = new Map<string, VaultLookupEntry>();
  for (const [canonicalToken, originalValue] of Object.entries(vault.tokenToOriginal)) {
    normalizedMap.set(normalizeTokenKey(canonicalToken), {
      canonicalToken,
      originalValue,
    });
  }

  const prefixes = collectPrefixes(vault);
  const prefixAlternation = buildPrefixPattern(prefixes);
  const knownPrefixSet = new Set(prefixes.map((p) => p.toUpperCase()));

  const replacements: PendingReplacement[] = [];
  const unknownTokenSet = new Set<string>();
  const unknownTokens: string[] = [];

  const recordUnknown = (token: string): void => {
    if (!unknownTokenSet.has(token)) {
      unknownTokenSet.add(token);
      unknownTokens.push(token);
    }
  };

  if (!smartMatch) {
    const exactBracketRe = /\[([A-Za-z0-9_]+)\]/g;
    for (const match of aiResponse.matchAll(exactBracketRe)) {
      const fullMatch = match[0];
      const startIndex = match.index ?? -1;
      const inner = match[1];
      if (startIndex < 0 || !inner) {
        continue;
      }

      const exactOriginal = vault.tokenToOriginal[fullMatch];
      if (exactOriginal !== undefined) {
        replacements.push({
          startIndex,
          endIndex: startIndex + fullMatch.length,
          matchedText: fullMatch,
          canonicalToken: fullMatch,
          originalValue: exactOriginal,
          matchType: 'EXACT',
        });
      } else {
        const prefixMatch = /^([A-Z0-9_]+)_\d+$/.exec(inner);
        if (prefixMatch && prefixMatch[1] && knownPrefixSet.has(prefixMatch[1])) {
          recordUnknown(fullMatch);
        }
      }
    }
  } else {
    const fuzzyRe = new RegExp(
      `(\\\\?\\[\\s*[A-Za-z0-9_\\\\ -]+?(?:\\\\?[_ -])\\d+\\s*\\\\?\\]|(?<![A-Za-z0-9_\\\\])(?:${prefixAlternation})(?:\\\\?[_ -])\\d+(?![A-Za-z0-9_]))`,
      'gi',
    );

    for (const match of aiResponse.matchAll(fuzzyRe)) {
      const fullMatch = match[0];
      const startIndex = match.index ?? -1;
      if (startIndex < 0 || !fullMatch) {
        continue;
      }

      const normalizedKey = normalizeTokenKey(fullMatch);
      const entry = normalizedMap.get(normalizedKey);
      if (entry) {
        replacements.push({
          startIndex,
          endIndex: startIndex + fullMatch.length,
          matchedText: fullMatch,
          canonicalToken: entry.canonicalToken,
          originalValue: entry.originalValue,
          matchType: fullMatch === entry.canonicalToken ? 'EXACT' : 'FUZZY',
        });
      } else if (fullMatch.includes('[')) {
        const prefixMatch = /^([A-Z0-9_]+)_\d+$/.exec(normalizedKey);
        if (prefixMatch && prefixMatch[1] && knownPrefixSet.has(prefixMatch[1])) {
          recordUnknown(`[${normalizedKey}]`);
        }
      }
    }
  }

  // Build restored text in a single left-to-right pass so restored values are never re-scanned.
  let restoredText = '';
  let cursor = 0;
  let exactMatchCount = 0;
  let fuzzyMatchCount = 0;
  const restoredSpans: RestoredSpan[] = [];

  for (const item of replacements) {
    if (item.startIndex < cursor) {
      continue;
    }
    restoredText += aiResponse.slice(cursor, item.startIndex);
    const outStart = restoredText.length;
    restoredText += item.originalValue;
    const outEnd = restoredText.length;

    if (item.matchType === 'EXACT') {
      exactMatchCount += 1;
    } else {
      fuzzyMatchCount += 1;
    }

    restoredSpans.push({
      matchedText: item.matchedText,
      canonicalToken: item.canonicalToken,
      originalValue: item.originalValue,
      startIndex: outStart,
      endIndex: outEnd,
      matchType: item.matchType,
    });

    cursor = item.endIndex;
  }

  restoredText += aiResponse.slice(cursor);

  return {
    restoredText,
    audit: {
      restoredCount: restoredSpans.length,
      exactMatchCount,
      fuzzyMatchCount,
      unknownTokens,
      restoredSpans,
    },
  };
}
