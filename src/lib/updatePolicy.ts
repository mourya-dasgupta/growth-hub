/** A new version is applied on its own only in the first seconds after opening, before any tap. */
export const COLD_START_MS = 8_000;

/** Whether applying an update now could interrupt the owner. */
export function canApplySilently(now: number, loaded: number, interacted: boolean, editing: boolean): boolean {
  return now - loaded < COLD_START_MS && !interacted && !editing;
}
