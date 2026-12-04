import 'server-only';

import { createCipheriv, createDecipheriv, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { cookies } from 'next/headers';
import { compassSlugValid } from './compass-definition';
import { readCompassSnapshot, summarizeCompassResult, type CompassSnapshot } from './compass-result';
import { getPublishedCompass } from './runa-compass';

export const compassTransferPath='/mitglieder/kompass-uebernehmen';
export const compassTransferLogin='/mitglieder/anmelden?weiter=kompass';
const cookieName='runa-compass-transfer';
const cookieLifetime=24*60*60;
const maxCookieLength=2048;
const cookieScope={httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax' as const,path:'/mitglieder'};
const audience=Buffer.from('runa-natura/compass-transfer/v1');

type PendingResult={id:string;slug:string;revision:number;expires:number;snapshot:CompassSnapshot};

const serverSecret=()=>process.env.RUNA_COMPASS_TRANSFER_SECRET || process.env.SUPABASE_SECRET_KEY;
export const compassTransferAvailable=()=>Boolean(serverSecret());
const transferKey=(secret:string)=>createHmac('sha256',secret).update(audience).digest();

export async function holdCompassResult(slug:string,revision:number,snapshot:CompassSnapshot) {
  const secret=serverSecret();
  if (!secret) return false;
  const value:PendingResult={id:randomUUID(),slug,revision,expires:Math.floor(Date.now()/1000)+cookieLifetime,snapshot};
  const iv=randomBytes(12);
  const cipher=createCipheriv('aes-256-gcm',transferKey(secret),iv);
  cipher.setAAD(audience);
  const encrypted=Buffer.concat([cipher.update(JSON.stringify(value),'utf8'),cipher.final()]);
  const token=Buffer.concat([iv,cipher.getAuthTag(),encrypted]).toString('base64url');
  if (token.length>maxCookieLength) return false;
  (await cookies()).set(cookieName,token,{...cookieScope,maxAge:cookieLifetime});
  return true;
}

export async function readCompassTransfer(): Promise<PendingResult|null> {
  const secret=serverSecret();
  const token=(await cookies()).get(cookieName)?.value;
  if (!secret||!token||token.length>maxCookieLength||!/^[A-Za-z0-9_-]+$/.test(token)) return null;
  try {
    const bytes=Buffer.from(token,'base64url');
    if (bytes.length<=28) return null;
    const decipher=createDecipheriv('aes-256-gcm',transferKey(secret),bytes.subarray(0,12));
    decipher.setAAD(audience);
    decipher.setAuthTag(bytes.subarray(12,28));
    const json=Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]).toString('utf8');
    const value=JSON.parse(json) as PendingResult;
    const snapshot=readCompassSnapshot(value.snapshot);
    if (!snapshot||typeof value.id!=='string'||!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value.id)
      || !compassSlugValid(value.slug)||!Number.isSafeInteger(value.revision)||value.revision<1
      || !Number.isSafeInteger(value.expires)||value.expires<=Math.floor(Date.now()/1000)) return null;
    return {...value,snapshot};
  } catch {
    return null;
  }
}

export async function removeCompassTransfer() {
  (await cookies()).set(cookieName,'',{...cookieScope,maxAge:0});
}

export async function currentTransferSummary(value:PendingResult) {
  const compass=await getPublishedCompass(value.slug);
  if (!compass||compass.audience!=='public'||compass.source_revision!==value.revision) return null;
  return summarizeCompassResult(compass.definition,value.snapshot);
}
