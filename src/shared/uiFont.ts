// shared/uiFont.ts — THE APP'S TYPEFACE, one stack for the main window's theme, the overlays and the
// world map's labels.
//
// Windows draws it in Segoe UI (or Inter where a player installed it), as it always has. Linux and
// Mac have neither, and their stand-in (DejaVu Sans on Ubuntu) is about 12% wider, which pushed
// tables into a sideways scroll and wrapped headers and buttons (the first Linux CI run, 2026-12-22:
// eleven e2e specs red on that alone). So the app bundles SELAWIK, Microsoft's open-source (OFL)
// font made with Segoe UI's metrics, and lists it right after Segoe UI: on Windows Segoe UI is always
// there and Selawik is never used; elsewhere text takes the room it takes on Windows. The faces are
// installed by renderer/src/lib/uiFontFaces.ts.

/** The family name the bundled faces are declared under. */
export const UI_FONT_FALLBACK = 'Selawik'

/** The CSS font-family for the app's text. */
export const UI_FONT_STACK = `Inter, "Segoe UI", ${UI_FONT_FALLBACK}, Roboto, system-ui, sans-serif`
