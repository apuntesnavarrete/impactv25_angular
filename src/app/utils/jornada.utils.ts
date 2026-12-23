import { getConfigJornadaLiga } from '../config/liga-jornada.config';

export interface MatchLike {
  matchday?: number | string | null;
  date?: string | null;
}

function parseFechaLocalISO(valor: unknown): Date | null {
  if (typeof valor !== 'string') return null;
  const texto = valor.trim();
  if (!texto) return null;
  // Acepta "YYYY-MM-DD" o ISO "YYYY-MM-DDTHH:mm..."
  const m = texto.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const anio = Number(m[1]);
  const mes = Number(m[2]);
  const dia = Number(m[3]);
  const fecha = new Date(anio, mes - 1, dia);
  if (
    fecha.getFullYear() !== anio ||
    fecha.getMonth() !== mes - 1 ||
    fecha.getDate() !== dia
  ) {
    return null;
  }
  return fecha;
}

export function normalizarFechaISO(valor: unknown): string | null {
  const fecha = parseFechaLocalISO(valor);
  if (!fecha) return null;
  const y = fecha.getFullYear();
  const m = String(fecha.getMonth() + 1).padStart(2, '0');
  const d = String(fecha.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function fechaHoyISO(base: Date = new Date()): string {
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Devuelve el inicio de la semana (bucket) como YYYY-MM-DD. inicioSemana: 0=Dom..6=Sab (default 1=Lunes). */
export function inicioSemanaISO(fecha: string | Date, inicioSemana = 1): string | null {
  const base = fecha instanceof Date ? new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate()) : parseFechaLocalISO(fecha);
  if (!base) return null;
  const inicio = ((inicioSemana % 7) + 7) % 7;
  const diff = (base.getDay() - inicio + 7) % 7;
  const inicioFecha = new Date(base.getFullYear(), base.getMonth(), base.getDate() - diff);
  return fechaHoyISO(inicioFecha);
}

/** Fecha por defecto para crear partido según la liga (AGUIGOL/PRO=hoy, ED=sábado más reciente). */
export function fechaDefaultParaLiga(liga?: string, base: Date = new Date()): string {
  const cfg = getConfigJornadaLiga(liga);
  if (cfg.diaFechaDefault === 'sabado') {
    // Sábado más reciente (anterior o hoy si ya es sábado), no el siguiente.
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate());
    const diff = (d.getDay() - 6 + 7) % 7; // 0 si hoy es sábado; si no, días desde el sábado pasado
    const sabado = new Date(d.getFullYear(), d.getMonth(), d.getDate() - diff);
    return fechaHoyISO(sabado);
  }
  return fechaHoyISO(base);
}

function matchdayNumero(valor: unknown): number | null {
  const n = Number(valor);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n <= 0) return null; // ignora 0/práctica y negativos
  return n;
}

/**
 * Sugiere la jornada (matchday) para una fecha objetivo según los partidos existentes.
 * Regla: la jornada se agrupa por semana calendario (lun-dom por defecto).
 * - Si ya hay partidos en la MISMA semana => misma jornada (max matchday de esa semana).
 * - Si es una semana nueva => jornada del bucket semanal más reciente anterior + 1.
 * - Fallback (sin fechas útiles): max(matchday) + 1, o 1.
 */
export function sugerirJornada(matches: MatchLike[] | null | undefined, fechaObjetivo: unknown, liga?: string): number {
  const lista = Array.isArray(matches) ? matches : [];
  const cfg = getConfigJornadaLiga(liga);
  const fechaObj = normalizarFechaISO(fechaObjetivo);
  const targetKey = fechaObj ? inicioSemanaISO(fechaObj, cfg.inicioSemana) : null;

  const porSemana = new Map<string, number>();
  let maxGlobal = 0;

  for (const m of lista) {
    const md = matchdayNumero(m?.matchday);
    if (md == null) continue;
    if (md > maxGlobal) maxGlobal = md;
    const f = normalizarFechaISO(m?.date);
    if (!f) continue;
    const key = inicioSemanaISO(f, cfg.inicioSemana);
    if (!key) continue;
    const prev = porSemana.get(key);
    if (prev == null || md > prev) porSemana.set(key, md);
  }

  if (targetKey) {
    const mismaSemana = porSemana.get(targetKey);
    if (mismaSemana != null) return mismaSemana;

    // Semana nueva: buscar el bucket semanal anterior más cercano.
    let anteriorKey: string | null = null;
    let anteriorJornada = 0;
    for (const [key, md] of porSemana.entries()) {
      if (key < targetKey && (anteriorKey == null || key > anteriorKey)) {
        anteriorKey = key;
        anteriorJornada = md;
      }
    }
    if (anteriorKey != null) return anteriorJornada + 1;

    // Hay semana objetivo pero no hay buckets previos con fecha (o ninguno anterior):
    // si hay jornadas existentes, la siguiente; si no, 1.
    return maxGlobal > 0 ? maxGlobal + 1 : 1;
  }

  // Sin fecha objetivo válida: conservar comportamiento seguro anterior.
  return maxGlobal > 0 ? maxGlobal + 1 : 1;
}
