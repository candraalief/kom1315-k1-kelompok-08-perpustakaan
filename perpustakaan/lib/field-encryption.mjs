import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

const versionSalt = Buffer.from("perpustakaan:field-encryption:v1");
const nonceLength = 12;
const tagLength = 16;

export class FieldEncryptionConfigurationError extends Error {}

export function validateDataEncryptionKey() {
  const value = process.env.DATA_ENCRYPTION_KEY?.trim();
  if (!value || !/^[a-f0-9]{64}$/i.test(value)) {
    throw new FieldEncryptionConfigurationError("DATA_ENCRYPTION_KEY harus berisi 32 byte dalam format hex.");
  }
  return value;
}

/**
 * @param {string} field Fully qualified column name, such as public.siswa.nomor_whatsapp.
 * @param {string} [prefix]
 */
export function createFieldEncryption(field, prefix = "enc:v1:") {
  const context = Buffer.from(field, "utf8");

  function fieldKey() {
    return Buffer.from(hkdfSync("sha256", Buffer.from(validateDataEncryptionKey(), "hex"), versionSalt, context, 32));
  }

  /** @param {string} value */
  function isEncrypted(value) {
    return value.startsWith(prefix);
  }

  /** @param {string} value */
  function encrypt(value) {
    const nonce = randomBytes(nonceLength);
    const cipher = createCipheriv("aes-256-gcm", fieldKey(), nonce);
    cipher.setAAD(context);
    const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
    return prefix + Buffer.concat([nonce, cipher.getAuthTag(), ciphertext]).toString("base64url");
  }

  /** @param {string | null} value */
  function decrypt(value) {
    // Plaintext remains readable while existing records are converted.
    if (value === null || !isEncrypted(value)) return value;

    const encoded = value.slice(prefix.length);
    const payload = Buffer.from(encoded, "base64url");
    const dataOffset = nonceLength + tagLength;
    if (payload.length < dataOffset || payload.toString("base64url") !== encoded) {
      throw new Error("Format ciphertext tidak valid.");
    }

    const nonce = payload.subarray(0, nonceLength);
    const decipher = createDecipheriv("aes-256-gcm", fieldKey(), nonce);
    decipher.setAAD(context);
    decipher.setAuthTag(payload.subarray(nonceLength, dataOffset));
    return Buffer.concat([decipher.update(payload.subarray(dataOffset)), decipher.final()]).toString("utf8");
  }

  return { isEncrypted, encrypt, decrypt };
}
