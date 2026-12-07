import { Injectable } from '@angular/core';

export type LadoDraftPapeleta = 'local' | 'visitante';

export interface DraftJugadorPapeleta {
  id: number;
  asistio: boolean;
  goles: number;
}

export interface DraftPartidoPapeleta {
  version: 1;
  matchId: number;
  actualizadoEn: number;
  local: DraftJugadorPapeleta[];
  visitante: DraftJugadorPapeleta[];
  localGuardado?: boolean;
  visitanteGuardado?: boolean;
  discrepancias?: string[];
}

@Injectable({
  providedIn: 'root'
})
export class PapeletasDraftService {
  private readonly prefijo = 'impactv25.papeletas.draft.v1.';
  private readonly vigenciaMs = 30 * 24 * 60 * 60 * 1000;

  guardarPartido(draft: DraftPartidoPapeleta): void {
    const matchId = Number(draft?.matchId);
    if (!Number.isInteger(matchId) || matchId <= 0) return;

    const existente = this.obtenerPartido(matchId);
    const localGuardado = Boolean(existente?.localGuardado || draft.localGuardado);
    const visitanteGuardado = Boolean(
      existente?.visitanteGuardado || draft.visitanteGuardado
    );
    if (localGuardado && visitanteGuardado) {
      this.eliminarPartido(matchId);
      return;
    }

    const local = localGuardado ? [] : this.normalizarJugadores(draft.local);
    const visitante = visitanteGuardado
      ? []
      : this.normalizarJugadores(draft.visitante);

    if (local.length === 0 && visitante.length === 0) return;

    const payload: DraftPartidoPapeleta = {
      version: 1,
      matchId,
      actualizadoEn: Date.now(),
      local,
      visitante,
      localGuardado,
      visitanteGuardado,
      discrepancias: Array.isArray(draft.discrepancias) ? [...draft.discrepancias] : []
    };

    try {
      localStorage.setItem(this.clave(matchId), JSON.stringify(payload));
    } catch (error) {
      console.error('No se pudo guardar el borrador de papeletas.', error);
    }
  }

  obtenerPartido(matchId: number): DraftPartidoPapeleta | null {
    const id = Number(matchId);
    if (!Number.isInteger(id) || id <= 0) return null;

    const raw = localStorage.getItem(this.clave(id));
    if (!raw) return null;

    try {
      const draft = JSON.parse(raw) as DraftPartidoPapeleta;
      if (Number(draft?.matchId) !== id) return null;

      const actualizado = Number(draft?.actualizadoEn);
      const vencido = !Number.isFinite(actualizado) || Date.now() - actualizado > this.vigenciaMs;
      if (vencido) {
        this.eliminarPartido(id);
        return null;
      }

      return {
        ...draft,
        version: 1,
        matchId: id,
        actualizadoEn: actualizado,
        local: this.normalizarJugadores(draft.local),
        visitante: this.normalizarJugadores(draft.visitante),
        discrepancias: Array.isArray(draft.discrepancias) ? [...draft.discrepancias] : []
      };
    } catch (error) {
      console.error('No se pudo leer el borrador de papeletas.', error);
      this.eliminarPartido(id);
      return null;
    }
  }

  marcarLadoGuardado(matchId: number, lado: LadoDraftPapeleta): void {
    const draft = this.obtenerPartido(matchId);
    if (!draft) return;

    if (lado === 'local') {
      draft.local = [];
      draft.localGuardado = true;
    } else {
      draft.visitante = [];
      draft.visitanteGuardado = true;
    }

    const localPendiente = !draft.localGuardado && draft.local.length > 0;
    const visitantePendiente = !draft.visitanteGuardado && draft.visitante.length > 0;

    if (!localPendiente && !visitantePendiente) {
      this.eliminarPartido(matchId);
      return;
    }

    draft.actualizadoEn = Date.now();
    this.guardarPartido(draft);
  }

  eliminarPartido(matchId: number): void {
    const id = Number(matchId);
    if (!Number.isInteger(id) || id <= 0) return;
    localStorage.removeItem(this.clave(id));
  }

  private clave(matchId: number): string {
    return `${this.prefijo}${matchId}`;
  }

  private normalizarJugadores(
    lista: DraftJugadorPapeleta[] | undefined
  ): DraftJugadorPapeleta[] {
    return (Array.isArray(lista) ? lista : [])
      .map((jugador) => ({
        id: Number(jugador?.id),
        asistio: Boolean(jugador?.asistio),
        goles: Number(jugador?.goles) || 0
      }))
      .filter((jugador) => Number.isInteger(jugador.id) && jugador.id > 0);
  }
}
