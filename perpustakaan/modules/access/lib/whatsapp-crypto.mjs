import { createFieldEncryption } from "../../../lib/field-encryption.mjs";

export const {
  isEncrypted: isEncryptedWhatsApp,
  encrypt: encryptWhatsApp,
  decrypt: decryptWhatsApp,
} = createFieldEncryption("public.siswa.nomor_whatsapp", "wa:v1:");
