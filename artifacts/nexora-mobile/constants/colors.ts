/**
 * NEXORA "after dark" palette: near-black plum surfaces with a single
 * rose-ember accent. The app is intentionally dark regardless of OS setting.
 */
const colors = {
  light: {
    text: '#f6eef3',
    tint: '#f2547f',

    background: '#120d16',
    foreground: '#f6eef3',

    card: '#1a141f',
    cardForeground: '#f6eef3',

    primary: '#f2547f',
    primaryForeground: '#fff7fa',

    secondary: '#241c2a',
    secondaryForeground: '#e8dce4',

    muted: '#211a26',
    mutedForeground: '#a094a2',

    accent: '#ff8fb0',
    accentForeground: '#2a0f1a',

    destructive: '#f0646b',
    destructiveForeground: '#fff7fa',

    border: '#2a2231',
    input: '#372d3e',

    // Photography + glass
    onImage: '#fff7fa',
    onImageMuted: 'rgba(255,247,250,0.76)',
    onImageSubtle: 'rgba(255,247,250,0.58)',
    imageOverlay: 'rgba(12,8,15,0.72)',
    imageBadge: 'rgba(14,10,18,0.5)',
    scrim: '#0f0b13',
    scrimMid: 'rgba(15,11,19,0.62)',
    scrimClear: 'rgba(15,11,19,0)',
    glass: 'rgba(255,255,255,0.05)',
    glassLine: 'rgba(255,255,255,0.08)',
    primarySoft: 'rgba(242,84,127,0.14)',
    primaryLine: 'rgba(242,84,127,0.5)',
    skeleton: '#231b29',
  },
  radius: 16,
};

export default colors;
