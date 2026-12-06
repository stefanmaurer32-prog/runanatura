import 'server-only';
import { createHash, randomBytes } from 'node:crypto';

export const downloadTokenPattern = /^[A-Za-z0-9_-]{43}$/;
export const downloadCodePattern = /^[A-Za-z0-9_-]{16}$/;

export function newPrivacyDownloadSecrets() {
  return { token: randomBytes(32).toString('base64url'), code: randomBytes(12).toString('base64url') };
}

export function hashPrivacyDownloadSecret(value: string) {
  return createHash('sha256').update(value).digest('hex');
}
