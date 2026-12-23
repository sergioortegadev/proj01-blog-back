/**
 * backend/src/common/argon2.constants.ts
 * Parámetros argon2id OWASP (CV-03, ADR-007, OQ-f7962195): m=19 MiB, t=2, p=1.
 * Fuente única compartida por login, registro y seed (REQ-SEC-01).
 */
export const ARGON2_PARAMS = {
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;
