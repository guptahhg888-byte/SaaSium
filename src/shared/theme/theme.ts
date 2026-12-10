import { createTheme } from '@mui/material/styles'

export const colors = {
  primary: '#174D3F', primaryLight: '#E6EEE8', background: '#F8F8F3', surface: '#FFFFFF',
  textPrimary: '#193E32', textSecondary: '#64776E', border: '#E1E5E0', accent: '#A8C4AC',
  success: '#23834E', error: '#D14343',
}

export const theme = createTheme({
  palette: {
    primary: { main: colors.primary, light: colors.primaryLight, dark: '#10382E' },
    background: { default: colors.background, paper: colors.surface },
    text: { primary: colors.textPrimary, secondary: colors.textSecondary },
    success: { main: colors.success }, error: { main: colors.error },
  },
  typography: {
    fontFamily: 'var(--font-body)',
    fontSize: 16,
    h1: { fontFamily: 'var(--font-display)', fontSize: 'clamp(2.5rem, 5vw, 4.5rem)', lineHeight: 1.04, fontWeight: 750, letterSpacing: '-.055em' },
    h2: { fontFamily: 'var(--font-display)', fontSize: 'clamp(1.75rem, 3vw, 2.5rem)', lineHeight: 1.12, fontWeight: 700, letterSpacing: '-.04em' },
    h3: { fontFamily: 'var(--font-display)', fontSize: '1.375rem', lineHeight: 1.25, fontWeight: 700, letterSpacing: '-.025em' },
    body1: { fontSize: '1rem', lineHeight: 1.65 },
    body2: { fontSize: '.875rem', lineHeight: 1.6 },
    button: { fontWeight: 600, textTransform: 'none' },
  },
  shape: { borderRadius: 16 },
  components: {
    MuiButton: { styleOverrides: { root: { borderRadius: 12, textTransform: 'none', fontWeight: 600, boxShadow: 'none' } } },
    MuiCard: { styleOverrides: { root: { border: `1px solid ${colors.border}`, boxShadow: '0 10px 36px rgba(25,62,50,.045)' } } },
  },
})
