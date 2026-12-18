/** Asks before something that cannot be undone. Resolves true when the person goes ahead. */
export function confirm(title: string, message: string, _action: string): Promise<boolean> {
  return Promise.resolve(window.confirm(`${title}\n\n${message}`));
}
