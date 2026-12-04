/**
 * Semantic design tokens for the mobile app.
 *
 * These tokens mirror the naming conventions used in web artifacts (index.css)
 * so that multi-artifact projects share a cohesive visual identity.
 *
 * Replace the placeholder values below with values that match the project's
 * brand. If a sibling web artifact exists, read its index.css and convert the
 * HSL values to hex so both artifacts use the same palette.
 *
 * To add dark mode, add a `dark` key with the same token names.
 * The useColors() hook will automatically pick it up.
 */

const colors = {
  light: {
    // Legacy aliases (kept for backward compatibility)
    text: '#24312e',
    tint: '#637d70',

    // Core surfaces
    background: '#f4f1e9',
    foreground: '#24312e',

    // Cards / elevated surfaces
    card: '#fbfaf6',
    cardForeground: '#24312e',

    // Primary action color (buttons, links, active states)
    primary: '#425a50',
    primaryForeground: '#fbfaf6',

    // Secondary / less-emphasis interactive surfaces
    secondary: '#e5ebe3',
    secondaryForeground: '#24312e',

    // Muted / subdued elements (dividers, timestamps, placeholders)
    muted: '#e5ebe3',
    mutedForeground: '#777f78',

    // Accent highlights (badges, selected items, focus rings)
    accent: '#c1745a',
    accentForeground: '#fbfaf6',

    // Destructive actions (delete, error states)
    destructive: '#a4483e',
    destructiveForeground: '#fbfaf6',

    // Borders and input outlines
    border: '#dfe2d8',
    input: '#dfe2d8',

    // Portrait surfaces and contrast over photography
    onImage: '#ffffff',
    onImageMuted: 'rgba(255,255,255,0.9)',
    onImageSubtle: 'rgba(255,255,255,0.88)',
    imageOverlay: 'rgba(20,32,27,0.62)',
    imageBadge: 'rgba(31,45,38,0.65)',
    portraitVioletBase: '#e8ddd4',
    portraitVioletMid: '#cbb3a4',
    portraitVioletDeep: '#9a8174',
    portraitTealBase: '#dce5df',
    portraitTealMid: '#a9c0b4',
    portraitTealDeep: '#78958a',
  },

  // Profile surfaces use the same soft 20px radius as the web discovery screen.
  radius: 20,
};

export default colors;
