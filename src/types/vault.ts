import { z } from 'zod';

/**
 * Page 1: Reusable password template / obfuscation hint.
 * `password` may be blank for pure mnemonic rotation hints (e.g., `monyy_key`).
 */
export const TemplateEntrySchema = z.object({
  id: z.string().min(1),
  pseudoName: z.string().min(1),
  password: z.string(),
  updatedAt: z.string().min(1),
});

export type TemplateEntry = z.infer<typeof TemplateEntrySchema>;

export const PasswordCategorySchema = z.enum([
  'work_career',
  'email_communication',
  'social_professional',
  'ai_technology',
  'device_ecosystem',
  'finance_banking',
  'government_legal',
  'shopping_delivery',
  'travel_entertainment',
  'utilities_others',
]);

export type PasswordCategory = z.infer<typeof PasswordCategorySchema>;

/**
 * Page 2: Service password credential entry.
 */
export const PasswordEntrySchema = z.object({
  id: z.string().min(1),
  // Optional in the schema for backward compatibility; new saves always populate it.
  category: PasswordCategorySchema.optional(),
  serviceApp: z.string().min(1),
  keyUsername: z.string().min(1),
  password: z.string().min(1),
  linkedEmail: z.string().optional(),
  dateCreated: z.string().optional(),
  expiryDate: z.string().optional(),
  linkedPhone: z.string().optional(),
  linkedUrl: z.string().optional(),
  remarks: z.string().optional(),
  details: z.record(z.string(), z.string()).optional(),
  updatedAt: z.string().min(1),
});

export type PasswordEntry = z.infer<typeof PasswordEntrySchema>;

export const IdCategorySchema = z.enum([
  'credit_card',
  'metro_card',
  'aadhaar',
  'pan',
  'passport',
  'driving_licence',
  'vehicle_rc',
  'health_card',
  'others',
]);

export type IdCategory = z.infer<typeof IdCategorySchema>;

/**
 * Page 3: Identity / financial / card entry.
 */
export const IdEntrySchema = z.object({
  id: z.string().min(1),
  category: IdCategorySchema.optional(),
  serviceName: z.string().min(1),
  idNumber: z.string().min(1),
  issueDate: z.string().optional(),
  expiryDate: z.string().optional(),
  details: z.record(z.string(), z.string()).optional(),
  additionalInfo: z.string().optional(),
  updatedAt: z.string().min(1),
});

export type IdEntry = z.infer<typeof IdEntrySchema>;

export const VaultModificationInfoSchema = z.object({
  origin: z.string().min(1),
  deviceLabel: z.string().optional(),
  modifiedAt: z.string().min(1),
});

export type VaultModificationInfo = z.infer<typeof VaultModificationInfoSchema>;

export const VaultSettingsSchema = z.object({
  authGraceSeconds: z.number().int().nonnegative(),
  idleLockSeconds: z.number().int().min(10).max(600),
  revealSeconds: z.union([z.literal(3), z.literal(5), z.literal(10)]),
  overrideDays: z.union([
    z.literal(3),
    z.literal(7),
    z.literal(9),
    z.literal(15),
    z.literal(30),
  ]),
  overrideExpiresAt: z.string().optional(),
});

export type VaultSettings = z.infer<typeof VaultSettingsSchema>;

/**
 * Decrypted in-memory vault payload. Never persisted in plaintext.
 */
export const KeyJarVaultSchema = z.object({
  schemaVersion: z.literal(1),
  templates: z.array(TemplateEntrySchema),
  passwords: z.array(PasswordEntrySchema),
  ids: z.array(IdEntrySchema),
  settings: VaultSettingsSchema.optional(),
  lastModifiedBy: VaultModificationInfoSchema.optional(),
});

export type KeyJarVault = z.infer<typeof KeyJarVaultSchema>;

/**
 * Encrypted outer envelope stored as `KeyJar Vault/vault.keyjar` in Google Drive.
 */
export const VaultEnvelopeSchema = z.object({
  app: z.literal('keyjar'),
  formatVersion: z.literal(1),
  revision: z.number().int().nonnegative(),
  updatedAt: z.string().min(1),
  kdf: z.object({
    type: z.literal('HKDF-SHA256'),
    salt: z.string().min(1),
  }),
  iv: z.string().min(1),
  ciphertext: z.string().min(1),
  hmac: z.string().min(1),
});

export type VaultEnvelope = z.infer<typeof VaultEnvelopeSchema>;
