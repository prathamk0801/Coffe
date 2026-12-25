/**
 * The visitor's "reduce motion" setting, read in render loops and before animations start.
 * With it on, nothing turns, floats, follows the pointer or flies by itself; things that move
 * because the visitor scrolls or presses a button still work.
 */
export const motion = { reduced: false }

if (typeof window !== 'undefined') {
  const query = window.matchMedia('(prefers-reduced-motion: reduce)')
  motion.reduced = query.matches
  query.addEventListener('change', (e) => (motion.reduced = e.matches))
}
