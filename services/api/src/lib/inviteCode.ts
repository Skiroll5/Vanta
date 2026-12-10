import { randomInt } from 'node:crypto'

// 31 characters, no look-alikes (no 0/O, 1/I/L).
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const LENGTH = 8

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

// Stored as KQ7M2QX9P-style text, shown as KQ7M-2QX9.
export function formatInviteCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`
}
