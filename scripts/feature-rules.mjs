/**
 * ESLint overrides for migrated features, generated from features.graph.json (ADR-0001).
 * @returns One ESLint config object per migrated feature.
 */
export default function featureRules({ migrated, graph }) {
  return migrated.map(name => {
    const allowed = new Set([name, ...graph[name]])
    const forbidden = Object.keys(graph).filter(f => !allowed.has(f))
    return {
      files: [`src/features/${name}/**/*.{ts,tsx}`],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            patterns: [
              {
                group: ["@features/*/*", "@/features/*/*"],
                message:
                  "Import another feature only through its public API (@/features/<name>); use relative paths inside the feature."
              },
              ...forbidden.map(f => ({
                group: [`@features/${f}`, `@/features/${f}`],
                message: `Feature "${name}" may not depend on "${f}" (features.graph.json).`
              }))
            ]
          }
        ]
      }
    }
  })
}
