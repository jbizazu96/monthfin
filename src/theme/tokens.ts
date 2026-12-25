// Design tokens from the MonthFin mockups. Every color, size and font in the app comes from here.

export const colors = {
  evergreen: '#1F5F4A', // brand, primary buttons, on-track
  evergreenDark: '#174A39',
  evergreenGlass: 'rgba(31, 95, 74, 0.86)', // primary button floating over a page (Screen floatFooter)
  harvestGlass: 'rgba(242, 181, 68, 0.88)', // celebration button floating over a page
  linenFrost: 'rgba(247, 245, 240, 0.94)', // frosted bar over a page (Coach's title and question box)
  amberGlass: 'rgba(255, 243, 214, 0.86)', // amber note floating over a page (Coach's free questions used)
  cardGlass: 'rgba(255, 255, 255, 0.82)', // text buttons: a see-through white pill (glass)
  glassEdge: 'rgba(28, 36, 33, 0.08)', // thin edge of a glass text button, seen on white too
  onGreenGlass: 'rgba(255, 255, 255, 0.14)', // text button on a green page
  onGreenGlassEdge: 'rgba(255, 255, 255, 0.3)',
  tabBarGlass: 'rgba(255, 255, 255, 0.92)', // Android's floating tab bar: the page shows faintly under it
  evergreen700: '#2A6E57', // chips on green backgrounds
  harvest: '#F2B544', // progress, highlights, celebration CTA
  amberInk: '#A35F00', // over-budget TEXT (passes contrast)
  amberBar: '#C9861A', // over-budget bar fill
  amberWash: '#FFF3D6', // warning backgrounds
  // Over budget (Josue's choice: red for anything over its plan). overInk is 6.5:1 on white.
  overInk: '#B3261E', // over-budget TEXT
  overBar: '#D93025', // over-budget bar fill
  overWash: '#FDE7E5', // over-budget icon backgrounds
  ink: '#1C2421', // main text
  inkMuted: '#4A5651', // secondary text
  placeholder: '#677170', // example text in empty inputs: lighter than inkMuted, still 4.5:1
  linen: '#F7F5F0', // app background
  card: '#FFFFFF',
  border: '#E6E1D6',
  divider: '#EFEBE3',
  track: '#ECE8DF', // empty progress tracks, segmented control bg
  mintWash: '#E4EFE9', // savings, selected states, info boxes
  onGreenMuted: '#CFE3DA',
  white: '#FFFFFF',
  black: '#000000',
  transparent: 'transparent',
  scrim: 'rgba(28, 36, 33, 0.4)',
  tourDim: 'rgba(28, 36, 33, 0.68)', // the first-open tour dims the screen around what it shows
  // Light red for "spending is more than income" on the green card (All set screen).
  // On evergreen it is 3.3:1, fine for large text only (the 32pt total).
  overRed: '#FF8A80',
} as const;

/**
 * One soft color per category, so entries are easy to tell apart at a glance.
 * `fg` (the icon) on `bg` (the box) is at least 4.5:1 for every pair.
 */
export const categoryColors = {
  green: { bg: '#E4EFE9', fg: '#1F5F4A' },
  amber: { bg: '#FFF3D6', fg: '#A35F00' },
  blue: { bg: '#E3EEFA', fg: '#2D5F99' },
  pink: { bg: '#F7E4EE', fg: '#9A3B6B' },
  purple: { bg: '#ECE8F7', fg: '#5B4A99' },
  teal: { bg: '#DFF1F1', fg: '#1E6B6B' },
  clay: { bg: '#FBE7DF', fg: '#A2482A' },
  olive: { bg: '#ECEFDC', fg: '#5A6820' },
} as const;

/**
 * Chart slices (Activity's donut, Coach's pies): one clearly different hue for each category
 * color, so no two slices look alike (the icon colors are too close for big shapes: green,
 * teal and olive). The legend carries the words, so these are for telling slices apart.
 */
export const chartColors = {
  green: '#2E9D6B',
  amber: '#E9B620',
  blue: '#2D6FB7',
  pink: '#D64F7A',
  purple: '#7B5CC4',
  teal: '#22A6C8',
  clay: '#E0702E',
  olive: '#8C6A4F',
  /** "Other": the smallest categories together. */
  other: '#A7AFAB',
} as const;

/** Third-party brand colors, only for their official sign-in marks. */
export const brandColors = {
  googleBlue: '#4285F4',
  googleGreen: '#34A853',
  googleYellow: '#FBBC05',
  googleRed: '#EA4335',
} as const;

export const radius = { sm: 10, md: 14, lg: 16, xl: 20, xxl: 24, button: 18, pill: 999 } as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 } as const;

/** Side padding for every screen (mockups use 20-24). */
export const screenPadding = space.xl;

export const fonts = {
  displaySemiBold: 'SpaceGrotesk_600SemiBold',
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semiBold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

export const type = {
  display: { fontFamily: fonts.displaySemiBold, fontSize: 44, letterSpacing: -1 }, // hero money
  h1: { fontFamily: fonts.displaySemiBold, fontSize: 30, letterSpacing: -0.5 },
  money: { fontFamily: fonts.displaySemiBold, fontSize: 20, letterSpacing: -0.3 },
  h2: { fontFamily: fonts.bold, fontSize: 16 },
  body: { fontFamily: fonts.regular, fontSize: 15 },
  bodyStrong: { fontFamily: fonts.semiBold, fontSize: 15 },
  caption: { fontFamily: fonts.regular, fontSize: 13 },
  label: { fontFamily: fonts.semiBold, fontSize: 13 },
  small: { fontFamily: fonts.medium, fontSize: 11 },
} as const;

export const sizes = {
  buttonHeight: 56,
  touchTarget: 44,
  fab: 60,
  fabRadius: 30, // round (half of fab), Josue's choice
  tabBarHeight: 64,
  inputHeight: 52,
  /** Border of a field that is missing or wrong (red, colors.overBar). */
  errorBorder: 2,
  iconStroke: 2,
  icon: 22,
  iconSmall: 18,
  amountKeyHeight: 52,
} as const;

/** Fixed money amounts line up better with tabular figures. */
export const tabularNums = { fontVariant: ['tabular-nums' as const] };
