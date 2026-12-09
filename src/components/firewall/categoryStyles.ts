import type { EntityCategory } from '../../types/airlock.ts';

export interface CategoryStyle {
  label: string;
  badgeClass: string;
  highlightClass: string;
  dotClass: string;
}

const SECRET_STYLE: CategoryStyle = {
  label: 'Secret / Key',
  badgeClass: 'border-red-200 bg-red-50 text-red-800',
  highlightClass: 'bg-red-100 text-red-900 border-b-2 border-red-400 hover:bg-red-200',
  dotClass: 'bg-red-500',
};

const IDENTITY_STYLE: CategoryStyle = {
  label: 'Identitas / Finansial',
  badgeClass: 'border-amber-200 bg-amber-50 text-amber-900',
  highlightClass: 'bg-amber-100 text-amber-900 border-b-2 border-amber-400 hover:bg-amber-200',
  dotClass: 'bg-amber-500',
};

const NETWORK_STYLE: CategoryStyle = {
  label: 'Kontak / Network',
  badgeClass: 'border-sky-200 bg-sky-50 text-sky-900',
  highlightClass: 'bg-sky-100 text-sky-900 border-b-2 border-sky-400 hover:bg-sky-200',
  dotClass: 'bg-sky-500',
};

const MANUAL_STYLE: CategoryStyle = {
  label: 'Manual / Kustom',
  badgeClass: 'border-purple-200 bg-purple-50 text-purple-900',
  highlightClass: 'bg-purple-100 text-purple-900 border-b-2 border-purple-400 hover:bg-purple-200',
  dotClass: 'bg-purple-500',
};

export const CATEGORY_STYLES: Record<EntityCategory, CategoryStyle> = {
  API_KEY: { ...SECRET_STYLE, label: 'API Key / Secret' },
  DB_URL: { ...SECRET_STYLE, label: 'DB URL' },
  PRIVATE_KEY: { ...SECRET_STYLE, label: 'Private Key' },
  JWT: { ...SECRET_STYLE, label: 'JWT Token' },
  HIGH_ENTROPY: { ...SECRET_STYLE, label: 'High Entropy' },
  NIK_ID: { ...IDENTITY_STYLE, label: 'NIK Indonesia' },
  NPWP_ID: { ...IDENTITY_STYLE, label: 'NPWP' },
  CREDIT_CARD: { ...IDENTITY_STYLE, label: 'Kartu Kredit' },
  BANK_ACCOUNT: { ...IDENTITY_STYLE, label: 'Rekening Bank' },
  PHONE_ID: { ...NETWORK_STYLE, label: 'No. Telepon' },
  EMAIL: { ...NETWORK_STYLE, label: 'Email' },
  IP_ADDRESS: { ...NETWORK_STYLE, label: 'IP Address' },
  CUSTOM: { ...MANUAL_STYLE, label: 'Kustom / Manual' },
};

export function getCategoryStyle(category: EntityCategory): CategoryStyle {
  return CATEGORY_STYLES[category];
}
