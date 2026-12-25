/** Every error the site recovers from ends up here. The place to call an error tracking service. */
export function reportError(where: string, error: unknown) {
  console.error(`[velvet-crema] ${where}`, error)
}
