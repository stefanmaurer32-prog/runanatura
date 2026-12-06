export const compassAlignments = {
  left: 'Linksbündig',
  center: 'Zentriert',
  right: 'Rechtsbündig',
} as const;

export type CompassAlignment = keyof typeof compassAlignments;

export function readCompassAlignment(value: unknown): CompassAlignment | undefined {
  return typeof value === 'string' && Object.hasOwn(compassAlignments, value)
    ? value as CompassAlignment : undefined;
}

export function isCompassLink(value: string | null | undefined) {
  return /^\/natur-kompass(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)?$/.test(value?.trim() ?? '');
}
