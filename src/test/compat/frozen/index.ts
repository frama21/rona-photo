/**
 * FROZEN v1.3.0 copy (SRS-DAT-005, ADR-0008). DO NOT EDIT OR REFACTOR.
 * These files are verbatim copies of entities/{adjustment,mask}/model at commit 89f949a,
 * self-contained on purpose: compat tests compare the live hydrate against them, so a
 * change here would hide exactly the regression they exist to catch.
 */
export { hydrateEditSettings } from "./adjustment-hydrate"
export { hydrateMasks } from "./mask-hydrate"
export { createDefaultEditSettings } from "./adjustment-defaults"
