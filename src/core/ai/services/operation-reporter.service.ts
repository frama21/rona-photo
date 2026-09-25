/**
 * Model-load progress sink, kept dependency-free so `app/init` can wire it without pulling ONNX Runtime or the model
 * manifest into the initial bundle (the session manager itself stays lazy).
 */

/** Where model-load progress goes (the status bar); core cannot reach the store, so `app/init` injects it. */
export interface OperationReporter {
  startOperation: (id: string, label: string) => void
  completeOperation: (id: string) => void
  failOperation: (id: string, error: unknown) => void
}

export let reporter: OperationReporter = { startOperation() {}, completeOperation() {}, failOperation() {} }

/**
 * Routes model-load progress to the app (ADR-0020: core reports, app decides where it shows).
 * @param r - The reporter.
 */
export function setOperationReporter(r: OperationReporter): void {
  reporter = r
}
