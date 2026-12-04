import 'server-only';

import { createHash, randomBytes } from 'node:crypto';

const invitationCode = /^[A-Za-z0-9_-]{32}$/;

function hashInvitation(code: string) {
  return createHash('sha256').update(code).digest('hex');
}

export function createInvitationCode() {
  const code = randomBytes(24).toString('base64url');
  return { code, hash: hashInvitation(code) };
}

export function readInvitationHash(value: FormDataEntryValue | null) {
  const code = typeof value === 'string' ? value.trim() : '';
  return invitationCode.test(code) ? hashInvitation(code) : null;
}
