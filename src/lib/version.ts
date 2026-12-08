// Every build shows its version (CLAUDE.md rule 7): short commit SHA and build time in IST.

declare const __BUILD_SHA__: string;
declare const __BUILD_TIME__: number;

export const BUILD_SHA: string = typeof __BUILD_SHA__ === 'string' ? __BUILD_SHA__ : 'dev';
export const BUILD_TIME: number = typeof __BUILD_TIME__ === 'number' ? __BUILD_TIME__ : 0;

/** '08 Dec 2026, 18:05 IST' */
export function formatIST(ms: number): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(ms));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return `${get('day')} ${get('month')} ${get('year')}, ${hour}:${get('minute')} IST`;
}

/** 'Version abc1234 · built 08 Dec 2026, 18:05 IST' */
export function versionLine(sha: string = BUILD_SHA, time: number = BUILD_TIME): string {
  return `Version ${sha} · built ${time ? formatIST(time) : 'locally'}`;
}
