import { randomBytes } from 'crypto';

/** 32 characters, so `byte % 32` is unbiased. 0/O and 1/I are left out so codes read aloud clearly. */
export const JOIN_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const JOIN_CODE_PATTERN = /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/;

/**
 * A hard-to-guess join code such as "K7QM-R2XD": 8 characters (40 bits) from
 * the cryptographic random generator. Server-only (uses Node's crypto).
 */
export function generateJoinCode(): string {
  const bytes = randomBytes(8);
  let code = '';
  for (const byte of bytes) code += JOIN_CODE_ALPHABET[byte % JOIN_CODE_ALPHABET.length];
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}
