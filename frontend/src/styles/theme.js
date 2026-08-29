/* Palette for components that read `useTheme().colors`.
 *
 * The key names are unchanged from the previous theme on purpose — every page
 * in the app destructures these, so keeping the shape means the whole UI picks
 * up the new palette without 74 files needing edits. New work should prefer the
 * CSS custom properties in tokens.css.
 */

export const darkColors = {
  bg: '#131417',
  surface: '#1A1C21',
  surface2: 'rgba(255, 255, 255, 0.025)',

  // Signal amber — a VU needle, not a neon glow.
  accent: '#E39B4C',
  accentDim: 'rgba(227, 155, 76, 0.16)',
  accentSofter: 'rgba(227, 155, 76, 0.07)',
  accentGrad: 'linear-gradient(135deg, #E39B4C, #B9762F)',
  accentGlow: 'rgba(227, 155, 76, 0.22)',

  // Secondary, for the rare case two hues are genuinely needed.
  warm: '#CF6250',
  warmDim: 'rgba(207, 98, 80, 0.16)',

  text: '#E9E6E1',
  textDim: 'rgba(233, 230, 225, 0.62)',
  textFaint: 'rgba(233, 230, 225, 0.34)',
  textMuted: '#676D75',

  divider: 'rgba(255, 255, 255, 0.07)',
  borderStrong: 'rgba(255, 255, 255, 0.17)',
  glassBorder: 'rgba(255, 255, 255, 0.07)',
  borderLight: 'rgba(255, 255, 255, 0.11)',

  success: '#6BB39B',
  error: '#CF6250',

  field: '#16181C',
  elevated: '#212429',
};

/* Job states, so a status chip is never styled ad hoc. `running` borrows the
 * accent because a job in flight is the product's signature state. */
export const jobStates = {
  queued: { label: 'Queued', fg: '#9AA0A8', bg: 'rgba(154, 160, 168, 0.12)' },
  running: { label: 'Running', fg: '#E39B4C', bg: 'rgba(227, 155, 76, 0.14)' },
  complete: { label: 'Complete', fg: '#6BB39B', bg: 'rgba(107, 179, 155, 0.14)' },
  failed: { label: 'Failed', fg: '#CF6250', bg: 'rgba(207, 98, 80, 0.14)' },
};

export const spacing = {
  xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48,
};

export const radius = {
  sm: 5, md: 8, lg: 12, xl: 18, pill: 9999,
};

export const typography = {
  display: "'Archivo', system-ui, sans-serif",
  sans: "'IBM Plex Sans', system-ui, sans-serif",
  mono: "'IBM Plex Mono', ui-monospace, monospace",
  // Kept so older components referencing `serif` don't fall back to Times.
  serif: "'Archivo', system-ui, sans-serif",
};

export const breakpoints = {
  sm: 640, md: 900, lg: 1200, xl: 1440,
};
