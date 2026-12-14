import { Clock, Check, AlertTriangle } from "lucide-react"

/** The status icons; "working" is the suite Spinner (SyncStatusBadge), so it has no entry here. */
export const ICONS = { pending: Clock, done: Check, failed: AlertTriangle } as const
