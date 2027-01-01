// Every secret comes from one master key, LANDING_KEY: 32 bytes in base64, never in the repository.
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

export const derive = (master, purpose, id = "") =>
  Buffer.from(hkdfSync("sha256", master, Buffer.from("landing"), `${purpose}|${id}`, 32));

export function masterKey() {
  const key = Buffer.from(process.env.LANDING_KEY ?? "", "base64");
  if (key.length !== 32) throw new Error("LANDING_KEY must be 32 bytes in base64");
  return key;
}

// nonce (12) | ciphertext | tag (16), which is also what WebCrypto and Python's AESGCM expect.
export function seal(key, bytes) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  return Buffer.concat([nonce, cipher.update(bytes), cipher.final(), cipher.getAuthTag()]);
}

export function open(key, sealed) {
  const plain = createDecipheriv("aes-256-gcm", key, sealed.subarray(0, 12));
  plain.setAuthTag(sealed.subarray(-16));
  return Buffer.concat([plain.update(sealed.subarray(12, -16)), plain.final()]);
}

export const stream = (key, length) =>
  createCipheriv("aes-256-ctr", key, Buffer.alloc(16)).update(Buffer.alloc(length));
