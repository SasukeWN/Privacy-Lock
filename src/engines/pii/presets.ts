import type { DetectionPresetId, EntityCategory, PresetConfig } from '../../types/airlock.ts';

export const ALL_ENTITY_CATEGORIES: readonly EntityCategory[] = [
  'PRIVATE_KEY',
  'DB_URL',
  'JWT',
  'API_KEY',
  'NIK_ID',
  'NPWP_ID',
  'CREDIT_CARD',
  'BANK_ACCOUNT',
  'PHONE_ID',
  'EMAIL',
  'IP_ADDRESS',
  'HIGH_ENTROPY',
  'CUSTOM',
];

export const DEV_MODE: PresetConfig = {
  id: 'DEV_MODE',
  name: 'Developer / Code Mode',
  description: 'Fokus pada API key, DB URL, JWT, private key, env secret, IP, dan email.',
  enabledCategories: [
    'PRIVATE_KEY',
    'DB_URL',
    'JWT',
    'API_KEY',
    'HIGH_ENTROPY',
    'EMAIL',
    'IP_ADDRESS',
    'CUSTOM',
  ],
  entropyThreshold: 4.2,
  aggressiveEntropy: false,
};

export const LEGAL_MODE: PresetConfig = {
  id: 'LEGAL_MODE',
  name: 'Legal & Document Mode',
  description: 'Fokus pada NIK, NPWP, nomor telepon, email, kartu kredit, rekening bank, dan entitas kustom.',
  enabledCategories: [
    'NIK_ID',
    'NPWP_ID',
    'CREDIT_CARD',
    'PHONE_ID',
    'EMAIL',
    'BANK_ACCOUNT',
    'CUSTOM',
  ],
  entropyThreshold: 4.2,
  aggressiveEntropy: false,
};

export const PARANOID_MODE: PresetConfig = {
  id: 'PARANOID_MODE',
  name: 'Paranoid / All-In Mode',
  description: 'Aktifkan seluruh detektor rahasia teknis, PII Indonesia, dan high-entropy agresif.',
  enabledCategories: ALL_ENTITY_CATEGORIES,
  entropyThreshold: 4.2,
  aggressiveEntropy: true,
};

export const DETECTION_PRESETS: Record<DetectionPresetId, PresetConfig> = {
  DEV_MODE,
  LEGAL_MODE,
  PARANOID_MODE,
};

export function getPresetConfig(id: DetectionPresetId): PresetConfig {
  return DETECTION_PRESETS[id];
}
