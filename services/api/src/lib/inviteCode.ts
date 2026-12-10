import { randomInt } from 'node:crypto'

// 31 characters, no look-alikes (no 0/O, 1/I/L).
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const LENGTH = 8

// Stored as 8 characters (K7M2QX9P); the web app shows it as K7M2-QX9P.
export function generateInviteCode(): string {
  let code = ''
  for (let i = 0; i < LENGTH; i++) {
    code += ALPHABET[randomInt(ALPHABET.length)]
  }
  return code
}

// Accept "k7m2-qx9p", " K7M2 QX9P " and so on: keep only letters and digits.
export function normalizeInviteCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '')
}
