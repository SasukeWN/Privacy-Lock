import type { DetectionMatch, EntityCategory } from '../../types/airlock.ts';

export const CATEGORY_PRIORITY: Record<EntityCategory, number> = {
  PRIVATE_KEY: 130,
  DB_URL: 120,
  JWT: 110,
  API_KEY: 100,
  NIK_ID: 90,
  NPWP_ID: 85,
  CREDIT_CARD: 80,
  BANK_ACCOUNT: 75,
  PHONE_ID: 70,
  EMAIL: 60,
  IP_ADDRESS: 50,
  HIGH_ENTROPY: 40,
  CUSTOM: 30,
};

export interface OverlapCandidate {
  category: EntityCategory;
  startIndex: number;
  endIndex: number;
  source: DetectionMatch['source'];
}

function overlaps(a: OverlapCandidate, b: OverlapCandidate): boolean {
  return a.startIndex < b.endIndex && b.startIndex < a.endIndex;
}

/**
 * Resolves overlapping character spans deterministically:
 * 1. `source === 'MANUAL'` has highest priority
 * 2. Higher category priority (`PRIVATE_KEY > DB_URL > JWT > API_KEY > NIK_ID > ...`)
 * 3. Longer span length (`endIndex - startIndex`)
 * 4. Smaller `startIndex`
 *
 * Returns non-overlapping candidates sorted ascending by `startIndex`.
 */
export function resolveOverlaps<T extends OverlapCandidate>(candidates: readonly T[]): T[] {
  const valid = candidates.filter((c) => c.startIndex >= 0 && c.endIndex > c.startIndex);

  const prioritized = [...valid].sort((a, b) => {
    const aManual = a.source === 'MANUAL' ? 1 : 0;
    const bManual = b.source === 'MANUAL' ? 1 : 0;
    if (aManual !== bManual) {
      return bManual - aManual;
    }

    const aPriority = CATEGORY_PRIORITY[a.category];
    const bPriority = CATEGORY_PRIORITY[b.category];
    if (aPriority !== bPriority) {
      return bPriority - aPriority;
    }

    const aLen = a.endIndex - a.startIndex;
    const bLen = b.endIndex - b.startIndex;
    if (aLen !== bLen) {
      return bLen - aLen;
    }

    return a.startIndex - b.startIndex;
  });

  const accepted: T[] = [];
  for (const candidate of prioritized) {
    let hasConflict = false;
    for (const existing of accepted) {
      if (overlaps(candidate, existing)) {
        hasConflict = true;
        break;
      }
    }
    if (!hasConflict) {
      accepted.push(candidate);
    }
  }

  return accepted.sort((a, b) => a.startIndex - b.startIndex);
}
