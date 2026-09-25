import type { OperationReporter } from "@/core/ai/types/operation-reporter.types"

export let reporter: OperationReporter = { startOperation() {}, completeOperation() {}, failOperation() {} }

/**
 * Routes model-load progress to the app (ADR-0020: core reports, app decides where it shows).
 * @param r - The reporter.
 */
export function setOperationReporter(r: OperationReporter): void {
  reporter = r
}
