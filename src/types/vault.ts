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

/**
 * Page 2: Service password credential entry.
 */
export const PasswordEntrySchema = z.object({
  id: z.string().min(1),
  serviceApp: z.string().min(1),
  keyUsername: z.string().min(1),
  password: z.string().min(1),
  linkedEmail: z.string().optional(),
  dateCreated: z.string().optional(),
  expiryDate: z.string().optional(),
  linkedPhone: z.string().optional(),
  linkedUrl: z.string().optional(),
  remarks: z.string().optional(),
  updatedAt: z.string().min(1),
});

export type PasswordEntry = z.infer<typeof PasswordEntrySchema>;

/**
 * Page 3: Identity / financial number entry.
 */
export const IdEntrySchema = z.object({
  id: z.string().min(1),
  serviceName: z.string().min(1),
  idNumber: z.string().min(1),
  issueDate: z.string().optional(),
  expiryDate: z.string().optional(),
  updatedAt: z.string().min(1),
});

export type IdEntry = z.infer<typeof IdEntrySchema>;

/**
 * Decrypted in-memory vault payload. Never persisted in plaintext.
 */
export const KeyJarVaultSchema = z.object({
  schemaVersion: z.literal(1),
  templates: z.array(TemplateEntrySchema),
  passwords: z.array(PasswordEntrySchema),
  ids: z.array(IdEntrySchema),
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
