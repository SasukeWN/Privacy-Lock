import { create } from 'zustand';
import { FIREWALL_DEMO_AI_RESPONSE, FIREWALL_DEMO_TEXT } from '../demos/firewallDemo.ts';
import { createEmptyVault, maskText, rehydrateText } from '../engines/pii/index.ts';
import type {
  DetectionMatch,
  DetectionPresetId,
  ManualSelection,
  RehydrateAudit,
  TokenVault,
} from '../types/airlock.ts';

const EMPTY_AUDIT: RehydrateAudit = {
  restoredCount: 0,
  exactMatchCount: 0,
  fuzzyMatchCount: 0,
  unknownTokens: [],
  restoredSpans: [],
};

const SCAN_DEBOUNCE_MS = 150;
let scanDebounceTimer: ReturnType<typeof setTimeout> | null = null;

function clearPendingDebounce(): void {
  if (scanDebounceTimer !== null) {
    clearTimeout(scanDebounceTimer);
    scanDebounceTimer = null;
  }
}

export interface FirewallState {
  rawInput: string;
  preset: DetectionPresetId;
  customWords: string[];
  allowlist: string[];
  manualSelections: ManualSelection[];
  disabledMatchIds: string[];
  matches: DetectionMatch[];
  sanitizedOutput: string;
  vault: TokenVault;
  activeCount: number;
  aiResponseInput: string;
  smartMatch: boolean;
  restoredOutput: string;
  rehydrateAudit: RehydrateAudit;
  isScanning: boolean;
  lastWipedAt: number | null;

  setRawInput: (text: string) => void;
  setPreset: (preset: DetectionPresetId) => void;
  addCustomWord: (word: string) => void;
  removeCustomWord: (word: string) => void;
  addAllowlist: (word: string) => void;
  removeAllowlist: (word: string) => void;
  addManualSelection: (selection: ManualSelection) => void;
  toggleMatchActive: (matchId: string) => void;
  setAiResponseInput: (text: string) => void;
  setSmartMatch: (smartMatch: boolean) => void;
  loadDemo: () => void;
  loadDemoAiResponse: () => void;
  wipeSession: () => void;
}

function runMaskAndRehydrate(
  state: Pick<
    FirewallState,
    | 'rawInput'
    | 'preset'
    | 'customWords'
    | 'allowlist'
    | 'manualSelections'
    | 'disabledMatchIds'
    | 'aiResponseInput'
    | 'smartMatch'
  >,
): Pick<
  FirewallState,
  'matches' | 'sanitizedOutput' | 'vault' | 'activeCount' | 'restoredOutput' | 'rehydrateAudit' | 'isScanning'
> {
  const maskResult = maskText(state.rawInput, {
    preset: state.preset,
    customWords: state.customWords,
    allowlist: state.allowlist,
    manualSelections: state.manualSelections,
    disabledMatchIds: state.disabledMatchIds,
  });

  const rehydrateResult = rehydrateText(state.aiResponseInput, maskResult.vault, {
    smartMatch: state.smartMatch,
  });

  return {
    matches: maskResult.matches,
    sanitizedOutput: maskResult.maskedText,
    vault: maskResult.vault,
    activeCount: maskResult.activeCount,
    restoredOutput: rehydrateResult.restoredText,
    rehydrateAudit: rehydrateResult.audit,
    isScanning: false,
  };
}

// RAM-only Zustand store: intentionally NO persist middleware and NO web storage.
export const useFirewallStore = create<FirewallState>((set, get) => ({
  rawInput: '',
  preset: 'PARANOID_MODE',
  customWords: [],
  allowlist: [],
  manualSelections: [],
  disabledMatchIds: [],
  matches: [],
  sanitizedOutput: '',
  vault: createEmptyVault(),
  activeCount: 0,
  aiResponseInput: '',
  smartMatch: true,
  restoredOutput: '',
  rehydrateAudit: EMPTY_AUDIT,
  isScanning: false,
  lastWipedAt: null,

  setRawInput: (text: string) => {
    clearPendingDebounce();

    const validSelections = get().manualSelections.filter(
      (sel) => sel.startIndex >= 0 && sel.endIndex <= text.length && sel.endIndex > sel.startIndex,
    );

    if (!text) {
      set({
        rawInput: '',
        manualSelections: [],
        disabledMatchIds: [],
        matches: [],
        sanitizedOutput: '',
        vault: createEmptyVault(),
        activeCount: 0,
        restoredOutput: get().aiResponseInput,
        rehydrateAudit: EMPTY_AUDIT,
        isScanning: false,
      });
      return;
    }

    set({
      rawInput: text,
      manualSelections: validSelections,
      isScanning: true,
    });

    scanDebounceTimer = setTimeout(() => {
      scanDebounceTimer = null;
      const latest = get();
      set(runMaskAndRehydrate(latest));
    }, SCAN_DEBOUNCE_MS);
  },

  setPreset: (preset: DetectionPresetId) => {
    clearPendingDebounce();
    const next = { ...get(), preset };
    set({ preset, ...runMaskAndRehydrate(next) });
  },

  addCustomWord: (word: string) => {
    const trimmed = word.trim();
    if (!trimmed) {
      return;
    }
    const current = get();
    if (current.customWords.some((w) => w.toLowerCase() === trimmed.toLowerCase())) {
      return;
    }
    clearPendingDebounce();
    const customWords = [...current.customWords, trimmed];
    set({ customWords, ...runMaskAndRehydrate({ ...current, customWords }) });
  },

  removeCustomWord: (word: string) => {
    clearPendingDebounce();
    const current = get();
    const customWords = current.customWords.filter(
      (w) => w.toLowerCase() !== word.trim().toLowerCase(),
    );
    set({ customWords, ...runMaskAndRehydrate({ ...current, customWords }) });
  },

  addAllowlist: (word: string) => {
    const trimmed = word.trim();
    if (!trimmed) {
      return;
    }
    const current = get();
    if (current.allowlist.some((w) => w.toLowerCase() === trimmed.toLowerCase())) {
      return;
    }
    clearPendingDebounce();
    const allowlist = [...current.allowlist, trimmed];
    set({ allowlist, ...runMaskAndRehydrate({ ...current, allowlist }) });
  },

  removeAllowlist: (word: string) => {
    clearPendingDebounce();
    const current = get();
    const allowlist = current.allowlist.filter(
      (w) => w.toLowerCase() !== word.trim().toLowerCase(),
    );
    set({ allowlist, ...runMaskAndRehydrate({ ...current, allowlist }) });
  },

  addManualSelection: (selection: ManualSelection) => {
    const current = get();
    const startIndex = Math.max(0, Math.min(selection.startIndex, current.rawInput.length));
    const endIndex = Math.max(startIndex, Math.min(selection.endIndex, current.rawInput.length));
    if (endIndex <= startIndex) {
      return;
    }

    const alreadyExists = current.manualSelections.some(
      (s) => s.startIndex === startIndex && s.endIndex === endIndex,
    );
    if (alreadyExists) {
      return;
    }

    clearPendingDebounce();
    const manualSelections: ManualSelection[] = [
      ...current.manualSelections,
      { startIndex, endIndex, category: selection.category ?? 'CUSTOM' },
    ];
    set({
      manualSelections,
      ...runMaskAndRehydrate({ ...current, manualSelections }),
    });
  },

  toggleMatchActive: (matchId: string) => {
    clearPendingDebounce();
    const current = get();
    const exists = current.disabledMatchIds.includes(matchId);
    const disabledMatchIds = exists
      ? current.disabledMatchIds.filter((id) => id !== matchId)
      : [...current.disabledMatchIds, matchId];

    set({
      disabledMatchIds,
      ...runMaskAndRehydrate({ ...current, disabledMatchIds }),
    });
  },

  setAiResponseInput: (text: string) => {
    const current = get();
    const result = rehydrateText(text, current.vault, { smartMatch: current.smartMatch });
    set({
      aiResponseInput: text,
      restoredOutput: result.restoredText,
      rehydrateAudit: result.audit,
    });
  },

  setSmartMatch: (smartMatch: boolean) => {
    const current = get();
    const result = rehydrateText(current.aiResponseInput, current.vault, { smartMatch });
    set({
      smartMatch,
      restoredOutput: result.restoredText,
      rehydrateAudit: result.audit,
    });
  },

  loadDemo: () => {
    clearPendingDebounce();
    const current = get();
    const nextState = {
      ...current,
      rawInput: FIREWALL_DEMO_TEXT,
      preset: 'PARANOID_MODE' as DetectionPresetId,
      manualSelections: [],
      disabledMatchIds: [],
    };
    set({
      rawInput: FIREWALL_DEMO_TEXT,
      preset: 'PARANOID_MODE',
      manualSelections: [],
      disabledMatchIds: [],
      ...runMaskAndRehydrate(nextState),
    });
  },

  loadDemoAiResponse: () => {
    const current = get();
    const result = rehydrateText(FIREWALL_DEMO_AI_RESPONSE, current.vault, {
      smartMatch: current.smartMatch,
    });
    set({
      aiResponseInput: FIREWALL_DEMO_AI_RESPONSE,
      restoredOutput: result.restoredText,
      rehydrateAudit: result.audit,
    });
  },

  wipeSession: () => {
    clearPendingDebounce();
    set({
      rawInput: '',
      preset: 'PARANOID_MODE',
      customWords: [],
      allowlist: [],
      manualSelections: [],
      disabledMatchIds: [],
      matches: [],
      sanitizedOutput: '',
      vault: createEmptyVault(),
      activeCount: 0,
      aiResponseInput: '',
      smartMatch: true,
      restoredOutput: '',
      rehydrateAudit: EMPTY_AUDIT,
      isScanning: false,
      lastWipedAt: Date.now(),
    });
  },
}));
