import { Platform } from 'react-native';

/** Palette de marque Sultan Tea — bordeaux profond, or, crème. */
export const colors = {
  burgundy: '#690811',
  burgundyDark: '#4B060C',
  burgundyDeep: '#2C0407',
  wine: '#8C1B26',
  rose: '#B84A55',
  gold: '#C8A038',
  goldLight: '#E7C873',
  goldPale: '#F4E6C2',
  goldDeep: '#9A7A28',
  cream: '#FAF4E8',
  creamDark: '#F1E7D3',
  sand: '#E9DDC7',
  paper: '#FFFDF8',
  white: '#FFFFFF',
  ink: '#2B1B17',
  inkSoft: '#5F4D45',
  muted: '#8E7F76',
  line: '#E7DBC8',
  lineSoft: '#F0E8DA',
  success: '#1F7A4D',
  successBg: '#E2F2E9',
  warn: '#A96500',
  warnBg: '#FCEFD7',
  danger: '#B3261E',
  dangerBg: '#FBE5E2',
  info: '#2B5F8A',
  infoBg: '#E6F0F8',
  purple: '#5B3E8C',
  purpleBg: '#EEE8F8',
  overlay: 'rgba(24, 7, 8, 0.55)',
};

export const fonts = {
  display: 'PlayfairDisplay_700Bold',
  displaySemi: 'PlayfairDisplay_600SemiBold',
  displayRegular: 'PlayfairDisplay_400Regular',
  body: 'DMSans_400Regular',
  medium: 'DMSans_500Medium',
  semibold: 'DMSans_600SemiBold',
  bold: 'DMSans_700Bold',
  extraBold: 'DMSans_800ExtraBold',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
};

export const radius = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 999,
};

export const shadow = {
  card: Platform.select({
    ios: {
      shadowColor: '#3A2415',
      shadowOpacity: 0.08,
      shadowRadius: 14,
      shadowOffset: { width: 0, height: 6 },
    },
    android: { elevation: 3 },
    default: { boxShadow: '0 8px 24px rgba(58, 36, 21, 0.08)' },
  }),
  soft: Platform.select({
    ios: {
      shadowColor: '#3A2415',
      shadowOpacity: 0.05,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 3 },
    },
    android: { elevation: 1 },
    default: { boxShadow: '0 3px 12px rgba(58, 36, 21, 0.06)' },
  }),
  float: Platform.select({
    ios: {
      shadowColor: '#3A0A0E',
      shadowOpacity: 0.22,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 8 },
    },
    android: { elevation: 8 },
    default: { boxShadow: '0 10px 28px rgba(58, 10, 14, 0.22)' },
  }),
};

export const MAX_CONTENT = 680;

/** Dégradés bordeaux premium. */
export const gradients = {
  burgundy: ['#7C1220', '#5A0911', '#3A050A'],
  burgundySoft: ['#8A1826', '#690811'],
  gold: ['#E2BF68', '#C8A038'],
  hero: ['#7A1220', '#5A0911', '#2E0408'],
  cream: ['#FFFDF8', '#F8F1E4'],
};
