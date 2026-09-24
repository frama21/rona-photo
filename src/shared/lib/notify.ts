/**
 * Local system notifications (PRD FR-SYS-001, the in-code half of "push"). No
 * server, no subscription — just the Notification API, used to tell the user a
 * long background export/enhance finished while the tab was hidden. Opt-in via
 * Settings; nothing here prompts without an explicit user action.
 */

/**
 * Whether this browser has the Notification API.
 * @returns True when the Notification API exists.
 */
export function notificationsSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window
}

/**
 * Requests permission (only when still undecided). Returns whether it's granted.
 * @returns True when notifications are allowed.
 */
export async function requestNotifyPermission(): Promise<boolean> {
  if (!notificationsSupported()) return false
  if (Notification.permission === "granted") return true
  if (Notification.permission === "denied") return false
  try {
    return (await Notification.requestPermission()) === "granted"
  } catch {
    return false
  }
}

/**
 * Shows a notification only when the tab is hidden (a focused tab already shows
 * an in-app toast) and permission is granted. Best-effort — never throws.
 * @param title - The notification title.
 * @param body - The notification text.
 */
export function notifyIfHidden(title: string, body: string): void {
  if (!notificationsSupported()) return
  if (Notification.permission !== "granted") return
  if (typeof document !== "undefined" && !document.hidden) return
  try {
    new Notification(title, { body, icon: "/icon-192.png", tag: "lumen-export" })
  } catch {
    // ignore — a notification failure must never affect the operation
  }
}
