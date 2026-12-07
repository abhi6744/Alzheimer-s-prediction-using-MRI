export type HapticPattern = 'tap' | 'select' | 'success' | 'warning';

const PATTERNS: Record<HapticPattern, number | number[]> = {
  tap: 8,
  select: 12,
  success: [10, 30, 15],
  warning: [20, 40, 20],
};

/**
 * Triggers subtle tactile feedback via the Web Vibration API on supported devices.
 * Safely no-ops on desktop browsers or when reduced motion is preferred.
 */
export function triggerHaptic(pattern: HapticPattern = 'tap'): void {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(PATTERNS[pattern]);
    }
  } catch {
    // Ignore unsupported or blocked vibration calls
  }
}
