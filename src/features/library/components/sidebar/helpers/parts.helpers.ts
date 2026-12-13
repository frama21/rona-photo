/**
 * Callback ref that focuses inline-edit inputs when they appear.
 * @param el - The input, or null on unmount.
 */
export function focusOnMount(el: HTMLInputElement | null): void {
  el?.focus()
}
