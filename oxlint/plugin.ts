// Local oxlint plugin (JS plugin API, ESLint-compatible): the rules oxlint has no native version of. Loaded from
// `.oxlintrc.json` via `jsPlugins`; rules are used as `rona/<rule>`. Rule data lives in `structure.config.ts`.
import { elementTypes, entryPoint } from "./rules/boundaries.ts"
import { checkParamNames, noJsdocTypes, requireJsdoc, requireParam, requireReturns } from "./rules/jsdoc.ts"

export default {
  meta: { name: "rona" },
  rules: {
    "check-param-names": checkParamNames,
    "element-types": elementTypes,
    "entry-point": entryPoint,
    "no-jsdoc-types": noJsdocTypes,
    "require-jsdoc": requireJsdoc,
    "require-param": requireParam,
    "require-returns": requireReturns
  }
}
