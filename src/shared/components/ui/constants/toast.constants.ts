import type { LucideIcon } from "lucide-react"
import { CheckCircle2, XCircle, Info, AlertTriangle } from "lucide-react"
import type { ToastType } from "@/shared/components/ui/types/toast.types"

/** Each toast type's icon and its status colour. */
export const toastIcons: Record<ToastType, { Icon: LucideIcon; tone: string }> = {
  success: { Icon: CheckCircle2, tone: "text-status-success" },
  error: { Icon: XCircle, tone: "text-status-error" },
  info: { Icon: Info, tone: "text-status-info" },
  warning: { Icon: AlertTriangle, tone: "text-status-warning" }
}
