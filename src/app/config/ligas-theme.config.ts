import { environment } from '../../environments/environment';

export interface PosterTheme {
  background: string;
  shadow: string;
  text: string;
  title: string;
  fecha: string;
  border: string;
  cellBorder: string;
  headBg: string;
  headBorder: string;
  headText: string;
  rowBg: string;
  rowAltBg: string;
  dots: string;
}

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
  poster: PosterTheme;
}

const POSTER_DEFAULT: PosterTheme = {
  background:
    'radial-gradient(circle at 18% 8%, rgba(255, 255, 255, 0.95) 0%, rgba(255, 255, 255, 0) 38%), ' +
    'radial-gradient(circle at 82% 14%, rgba(255, 255, 255, 0.7) 0%, rgba(255, 255, 255, 0) 34%), ' +
    'linear-gradient(135deg, #eef4fa 0%, #d4dfeb 42%, #b3c4d8 100%)',
  shadow: 'rgba(28, 43, 94, 0.18)',
  text: '#1c2b5e',
  title: '#4a4a4a',
  fecha: '#17306b',
  border: '#f39223',
  cellBorder: '#e9b365',
  headBg: '#f39223',
  headBorder: '#d9821a',
  headText: '#17306b',
  rowBg: '#f8f2da',
  rowAltBg: '#f2e9c7',
  dots: 'rgba(126, 152, 184, 0.55)'
};

const POSTER_ED: PosterTheme = {
  background:
    'radial-gradient(circle at 18% 8%, rgba(255, 255, 255, 0.95) 0%, rgba(255, 255, 255, 0) 38%), ' +
    'radial-gradient(circle at 82% 14%, rgba(219, 234, 254, 0.7) 0%, rgba(219, 234, 254, 0) 34%), ' +
    'linear-gradient(135deg, #eff6ff 0%, #dbeafe 42%, #93c5fd 100%)',
  shadow: 'rgba(12, 74, 110, 0.20)',
  text: '#0c4a6e',
  title: '#1e3a8a',
  fecha: '#1d4ed8',
  border: '#2563eb',
  cellBorder: '#93c5fd',
  headBg: '#2563eb',
  headBorder: '#1d4ed8',
  headText: '#ffffff',
  rowBg: '#f8fbff',
  rowAltBg: '#e8f1ff',
  dots: 'rgba(59, 130, 246, 0.45)'
};

const POSTER_AGUIGOL: PosterTheme = {
  background:
    'radial-gradient(circle at 18% 8%, rgba(255, 255, 255, 0.95) 0%, rgba(255, 255, 255, 0) 38%), ' +
    'radial-gradient(circle at 82% 14%, rgba(254, 240, 138, 0.7) 0%, rgba(254, 240, 138, 0) 34%), ' +
    'linear-gradient(135deg, #fefce8 0%, #fef08a 42%, #bef264 100%)',
  shadow: 'rgba(63, 98, 18, 0.18)',
  text: '#3f6212',
  title: '#365314',
  fecha: '#854d0e',
  border: '#eab308',
  cellBorder: '#fde047',
  headBg: '#eab308',
  headBorder: '#a16207',
  headText: '#422006',
  rowBg: '#fefce8',
  rowAltBg: '#fef9c3',
  dots: 'rgba(132, 204, 22, 0.55)'
};

const POSTER_PRO: PosterTheme = {
  background:
    'radial-gradient(circle at 18% 8%, rgba(148, 163, 184, 0.15) 0%, rgba(148, 163, 184, 0) 38%), ' +
    'radial-gradient(circle at 82% 14%, rgba(51, 65, 85, 0.35) 0%, rgba(51, 65, 85, 0) 34%), ' +
    'linear-gradient(135deg, #1e293b 0%, #0f172a 42%, #020617 100%)',
  shadow: 'rgba(2, 6, 23, 0.35)',
  text: '#e2e8f0',
  title: '#f8fafc',
  fecha: '#93c5fd',
  border: '#475569',
  cellBorder: '#334155',
  headBg: '#334155',
  headBorder: '#1e293b',
  headText: '#f8fafc',
  rowBg: '#1e293b',
  rowAltBg: '#172033',
  dots: 'rgba(148, 163, 184, 0.35)'
};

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
  chipBorder: '#e2e8f0',
  poster: POSTER_DEFAULT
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
    chipBorder: '#fde68a',
    poster: POSTER_AGUIGOL
  },
  ED: {
    logo: 'ligaED.png',
    headerBg: '#e0f2fe',
    headerText: '#0c4a6e',
    headerSubtext: '#0369a1',
    tableHeadBg: '#bae6fd',
    tableHeadText: '#0c4a6e',
    rowAltBg: '#f0f9ff',
    rowHoverBg: '#e0f2fe',
    accent: '#38bdf8',
    chipBg: '#f8fcff',
    chipBorder: '#bae6fd',
    poster: POSTER_ED
  },
  PRO: {
    logo: 'ligaPRO.png',
    headerBg: '#1e293b',
    headerText: '#f8fafc',
    headerSubtext: '#cbd5e1',
    tableHeadBg: '#0f172a',
    tableHeadText: '#e2e8f0',
    rowAltBg: '#f1f5f9',
    rowHoverBg: '#e2e8f0',
    accent: '#334155',
    chipBg: '#334155',
    chipBorder: '#475569',
    poster: POSTER_PRO
  }
};

export function getTemaLiga(liga?: string): LigaTheme {
  if (!liga) return LIGA_THEME_DEFAULT;
  const key = liga.trim().toUpperCase();
  return LIGAS_THEME[key] ?? LIGA_THEME_DEFAULT;
}

export function getTemaPoster(liga?: string): PosterTheme {
  return getTemaLiga(liga).poster;
}

export function getLogoLigaUrl(liga?: string): string | null {
  const logo = getTemaLiga(liga).logo;
  if (!logo) return null;
  if (logo.startsWith('http://') || logo.startsWith('https://')) return logo;
  return `${environment.baseUrlPublic}/teams/${logo}`;
}
