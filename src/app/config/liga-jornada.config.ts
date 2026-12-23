// TEMP FRONT: configuración local por liga para cálculo de jornada/semana de juego.
// Mantener junto a ligas-theme.config.ts y mover/unificar en backend cuando exista
// un endpoint de configuración de ligas (evitar hardcode en front).
export interface LigaJornadaConfig {
  /** Días de juego permitidos (0=Domingo ... 6=Sábado). Informativo/validación. */
  diasJuego: number[];
  /** Día de inicio de la "semana de jornada" para agrupar partidos (1=Lunes). */
  inicioSemana: number;
  /** Fecha por defecto al crear un partido nuevo en addpartido. */
  diaFechaDefault: 'hoy' | 'sabado';
}

export const LIGA_JORNADA_DEFAULT: LigaJornadaConfig = {
  diasJuego: [0, 1, 2, 3, 4, 5, 6],
  inicioSemana: 1,
  diaFechaDefault: 'hoy'
};

// Sin excepciones por categoría por el momento (regla por liga).
export const LIGA_JORNADA_CONFIG: Record<string, LigaJornadaConfig> = {
  // AGUIGOL: juegos de lunes a viernes, misma semana calendario = misma jornada.
  AGUIGOL: { diasJuego: [1, 2, 3, 4, 5], inicioSemana: 1, diaFechaDefault: 'hoy' },
  // PRO: semanal, igual que AGUIGOL.
  PRO: { diasJuego: [1, 2, 3, 4, 5], inicioSemana: 1, diaFechaDefault: 'hoy' },
  // ED: juegos sábado y domingo, misma semana calendario = misma jornada.
  ED: { diasJuego: [0, 6], inicioSemana: 1, diaFechaDefault: 'sabado' }
};

export function getConfigJornadaLiga(liga?: string): LigaJornadaConfig {
  if (!liga) return LIGA_JORNADA_DEFAULT;
  const key = liga.trim().toUpperCase();
  return LIGA_JORNADA_CONFIG[key] ?? LIGA_JORNADA_DEFAULT;
}
