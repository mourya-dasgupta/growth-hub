// A light tap on each toggle. Android has navigator.vibrate; iPhone (iOS 18+)
// gives a haptic when a switch-style checkbox toggles, so we toggle a hidden one.
// Anything unsupported does nothing.

let coarse: boolean | null = null;

export function haptic(): void {
  try {
    if (coarse === null) coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    if (!coarse) return;
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(8);
      return;
    }
    const label = document.createElement('label');
    label.setAttribute('aria-hidden', 'true');
    label.style.display = 'none';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    label.appendChild(input);
    document.head.appendChild(label);
    label.click();
    label.remove();
  } catch {
    // No haptics here.
  }
}
