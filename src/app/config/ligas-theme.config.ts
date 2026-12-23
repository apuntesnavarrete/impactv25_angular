export interface LigaTheme {
  logo?: string;
  headerBg: string;
  headerText: string;
  headerSubtext: string;
  tableHeadBg: string;
  tableHeadText: string;
  rowAltBg: string;
  rowHoverBg: string;
  accent: string;
  chipBg: string;
  chipBorder: string;
}

export const LIGA_THEME_DEFAULT: LigaTheme = {
  headerBg: '#f8fafc',
  headerText: '#0f172a',
  headerSubtext: '#64748b',
  tableHeadBg: '#e2e8f0',
  tableHeadText: '#1e293b',
  rowAltBg: '#f8fafc',
  rowHoverBg: '#f1f5f9',
  accent: '#94a3b8',
  chipBg: '#ffffff',
  chipBorder: '#e2e8f0'
};

export const LIGAS_THEME: Record<string, LigaTheme> = {
  AGUIGOL: {
    logo: 'aguigol.png',
    headerBg: '#fef9c3',
    headerText: '#713f12',
    headerSubtext: '#a16207',
    tableHeadBg: '#fde047',
    tableHeadText: '#713f12',
    rowAltBg: '#fffbeb',
    rowHoverBg: '#fef3c7',
    accent: '#eab308',
    chipBg: '#fffdf2',
    chipBorder: '#fde68a'
  },
  ED: {
    headerBg: '#e0f2fe',
    headerText: '#0c4a6e',
    headerSubtext: '#0369a1',
    tableHeadBg: '#bae6fd',
    tableHeadText: '#0c4a6e',
    rowAltBg: '#f0f9ff',
    rowHoverBg: '#e0f2fe',
    accent: '#38bdf8',
    chipBg: '#f8fcff',
    chipBorder: '#bae6fd'
  },
  PRO: {
    headerBg: '#1e293b',
    headerText: '#f8fafc',
    headerSubtext: '#cbd5e1',
    tableHeadBg: '#0f172a',
    tableHeadText: '#e2e8f0',
    rowAltBg: '#f1f5f9',
    rowHoverBg: '#e2e8f0',
    accent: '#334155',
    chipBg: '#334155',
    chipBorder: '#475569'
  }
};

export function getTemaLiga(liga?: string): LigaTheme {
  if (!liga) return LIGA_THEME_DEFAULT;
  const key = liga.trim().toUpperCase();
  return LIGAS_THEME[key] ?? LIGA_THEME_DEFAULT;
}
