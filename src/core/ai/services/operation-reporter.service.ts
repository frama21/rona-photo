import type { OperationReporter } from "@/core/ai/types/operation-reporter.types"

const noop: OperationReporter = { startOperation() {}, completeOperation() {}, failOperation() {} }

let current: OperationReporter = noop

/** Live reporter; forwards to whatever `setOperationReporter` installed (a const, so importers never see a stale binding). */
export const reporter: OperationReporter = {
  startOperation: (...a) => current.startOperation(...a),
  completeOperation: (...a) => current.completeOperation(...a),
  failOperation: (...a) => current.failOperation(...a)
}

/**
 * Routes model-load progress to the app (ADR-0020: core reports, app decides where it shows).
 * @param r - The reporter.
 */
export function setOperationReporter(r: OperationReporter): void {
  current = r
}
