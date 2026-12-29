/**
 * Sigma reads constants from this class as soon as it is loaded. Without WebGL 2 that would fail, and the list of papers
 * with it. With this stand-in only the drawing fails.
 */
globalThis.WebGL2RenderingContext ??= class {} as typeof WebGL2RenderingContext;
