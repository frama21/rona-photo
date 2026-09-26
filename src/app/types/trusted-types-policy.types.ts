export interface PolicyFactory {
  createPolicy: (
    name: string,
    rules: {
      createHTML?: (input: string, type?: string, sink?: string) => string | null
      createScript?: (input: string, type?: string, sink?: string) => string | null
      createScriptURL?: (input: string, type?: string, sink?: string) => string | null
    }
  ) => unknown
}
