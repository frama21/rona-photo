// Local oxlint plugin (JS plugin API, ESLint-compatible): the rules oxlint has no native version of. Loaded from
// `.oxlintrc.json` via `jsPlugins`; rules are used as `rona/<rule>`. Rule data lives in `structure.config.ts`.
import { coreDoor, elementTypes, entryPoint } from "./rules/boundaries.ts"
import { noBundlerSyntax } from "./rules/bundler.ts"
import { filenameConvention, localesImport, maxLines, noDeepImport, noExportAll } from "./rules/structure.ts"
import { checkParamNames, noJsdocTypes, requireJsdoc, requireParam, requireReturns } from "./rules/jsdoc.ts"

export default {
  meta: { name: "rona" },
  rules: {
    "check-param-names": checkParamNames,
    "core-door": coreDoor,
    "element-types": elementTypes,
    "entry-point": entryPoint,
    "filename-convention": filenameConvention,
    "locales-import": localesImport,
    "max-lines": maxLines,
    "no-bundler-syntax": noBundlerSyntax,
    "no-deep-import": noDeepImport,
    "no-export-all": noExportAll,
    "no-jsdoc-types": noJsdocTypes,
    "require-jsdoc": requireJsdoc,
    "require-param": requireParam,
    "require-returns": requireReturns
  }
}
