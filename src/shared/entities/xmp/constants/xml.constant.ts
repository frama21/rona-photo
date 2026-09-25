// The rdf container tags a legitimate unmodeled Lightroom value nests (ToneCurve,
// PointColor are rdf:Seq/Bag/Alt of rdf:li). Deliberately EXCLUDES rdf:Description
// and the packet tags — those are what a breakout payload needs.
export const SAFE_STRUCTURED_TAG = /^\/?(rdf:(?:Seq|Bag|Alt|li)|crs:[A-Za-z0-9_]+)(\s[^<>]*?)?\/?$/
