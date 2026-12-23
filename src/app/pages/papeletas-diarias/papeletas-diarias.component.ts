import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { GeminiService } from '../../service/gemini/gemini.service';
import { PartidotorneoService } from '../../service/peticiones/partidos/partidotorneo.service';
import { RostersService } from '../../service/peticiones/rosters/rosters.service';
import { PlayersStadisticsService } from '../../service/peticiones/playersStadistics/players-stadistics.service';
import { EquiposApiService } from '../../service/peticiones/teams/teams.service';
import { TournamentsApiService } from '../../service/peticiones/torneos/torneos.service';
import { PapeletasDraftService } from '../../service/papeletas/papeletas-draft.service';
import { sugerirJornada } from '../../utils/jornada.utils';

interface PartidoProgramado {
  key: string;
  categoria: string;
  categoriaId: number;
  cancha: string;
  local: string;
  localId: number;
  visitante: string;
  visitanteId: number;
  horario: string;
  fecha?: string;
  jornada?: number;
}

interface EquipoTorneo {
  id: number;
  nombre: string;
  logo?: string;
  categoria?: string;
}

interface PartidoPendiente {
  partido: any;
  cancha: string;
  categoria: string;
  categoriaId: number | null;
  local: string;
  localId: number | null;
  visitante: string;
  visitanteId: number | null;
  horario: string;
  motivos: string[];
}

interface ImagenSubida {
  id: number;
  file: File;
  nombre: string;
  previewUrl: string;
}

interface JugadorAsistencia {
  id: number;
  nombre: string;
  dorsal: any;
  asistio: boolean;
  goles: number;
  participants: any;
  teams: any;
  prellenado?: boolean;
  yaRegistrado?: boolean;
}

interface ContextoPartidoIA {
  torneoId: number;
  localId: number;
  visitanteId: number;
  localNombre: string;
  visitanteNombre: string;
  desdePartido: boolean;
}

interface DiagnosticoIA {
  torneoId: number;
  localId: number;
  visitanteId: number;
  localNombre: string;
  visitanteNombre: string;
  rosterLocal: number;
  rosterVisitante: number;
  iaLocal: number;
  iaVisitante: number;
  coincidenciasLocal: number;
  coincidenciasVisitante: number;
  imagen: string;
  desdePartido: boolean;
}

interface RevisionPartido extends PartidoProgramado {
  fecha: string;
  matchday: number;
  jornadaDesdeRol: boolean;
  esPractica: boolean;
  golesLocal: number;
  golesVisitante: number;
  ganadorDesempate: 'local' | 'visitante' | null;
  puntosLocal: number;
  puntosVisitan: number;
  estado: 'nuevo' | 'existente';
  matchExistenteId?: number;
  usarExistente: boolean;
  matchCreadoId?: number;
  imagenId: number | null;
  procesado: boolean;
  procesando: boolean;
  error?: string;
  errorJugadores?: string;
  advertenciaJugadores?: string;
  diagnosticoIA?: DiagnosticoIA;
  golesManual: boolean;
  discrepancias: string[];
  asistenciaLocal: JugadorAsistencia[];
  asistenciaVisitante: JugadorAsistencia[];
  guardadoAsistencia: boolean;
}

@Component({
  selector: 'app-papeletas-diarias',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './papeletas-diarias.component.html',
  styleUrl: './papeletas-diarias.component.css'
})
export class PapeletasDiariasComponent implements OnInit {

  liga = '';
  diaSeleccionado = '';
  fechaSeleccionada = '';
  paso: 1 | 2 | 3 = 1;

  diasDisponibles: string[] = [];
  rolCompleto: any = null;
  revision: RevisionPartido[] = [];
  imagenes: ImagenSubida[] = [];
  partidosPendientes: PartidoPendiente[] = [];
  equiposPorCategoria: { [categoriaId: number]: EquipoTorneo[] } = {};
  equiposRegistradosPorCategoria: { [categoriaId: number]: Set<number> } = {};

  matchesExistentesPorCategoria: { [categoriaId: number]: any[] } = {};
  jornadasPorCategoria: { [categoriaId: number]: number } = {};
  private matchesPorTorneo: { [torneoId: number]: any[] } = {};
  private torneosPorCategoria: { [categoria: string]: any[] } = {};
  private aliasCategoriaPorTorneo: { [torneoId: number]: string } = {};
  private aliasCategoriasCargados = false;
  private aliasCategoriasPromesa: Promise<void> | null = null;
  private jugadoresPaso3Listos = new Set<number>();

  cargandoContexto = false;
  procesando = false;
  progresoProcesado = 0;
  totalProcesar = 0;
  autorizando = false;
  guardandoAsistencias = false;
  cargandoJugadoresPaso3 = false;

  private siguienteImagenId = 1;
  private cargaDiaId = 0;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private geminiService: GeminiService,
    private partidoService: PartidotorneoService,
    private rostersService: RostersService,
    private playerStatsService: PlayersStadisticsService,
    private equiposService: EquiposApiService,
    private tournamentService: TournamentsApiService,
    private draftService: PapeletasDraftService
  ) {}

  ngOnInit(): void {
    this.liga = this.route.snapshot.paramMap.get('liga') ?? '';
    this.establecerFechaDeHoy();
    this.cargarRolDesdeStorage();
  }

  // ============================== Contexto ==============================

  private establecerFechaDeHoy(): void {
    const hoy = new Date();
    const anio = hoy.getFullYear();
    const mes = String(hoy.getMonth() + 1).padStart(2, '0');
    const dia = String(hoy.getDate()).padStart(2, '0');
    this.fechaSeleccionada = `${anio}-${mes}-${dia}`;
  }

  private cargarRolDesdeStorage(): void {
    const raw = localStorage.getItem('rol_juegos_aguigol');
    if (!raw) return;

    try {
      this.rolCompleto = JSON.parse(raw);
      this.diasDisponibles = Object.keys(this.rolCompleto || {}).filter(
        (clave) => !clave.startsWith('_')
      );

      const fechaBase = this.rolCompleto?._meta?.fechaBase;
      if (typeof fechaBase === 'string' && fechaBase) {
        this.fechaSeleccionada = fechaBase;
      }

      if (this.diasDisponibles.length > 0) {
        this.diaSeleccionado = this.diasDisponibles[0];
        void this.cargarPartidosDelDia();
      }
    } catch (error) {
      console.error('No se pudo leer el rol de juegos del localStorage', error);
    }
  }

  onDiaChange(dia: string): void {
    this.diaSeleccionado = dia;
    void this.cargarPartidosDelDia();
  }

  private async cargarPartidosDelDia(): Promise<void> {
    const cargaId = ++this.cargaDiaId;
    this.cargandoContexto = true;
    this.imagenes = [];
    this.revision = [];
    this.partidosPendientes = [];
    this.equiposPorCategoria = {};
    this.equiposRegistradosPorCategoria = {};
    this.matchesPorTorneo = {};
    this.torneosPorCategoria = {};
    this.paso = 1;

    const canchas = this.rolCompleto?.[this.diaSeleccionado] ?? {};
    const entradas: { cancha: string; partido: any }[] = [];

    Object.keys(canchas).forEach((cancha) => {
      const lista = canchas[cancha] || [];
      lista.forEach((p: any) => {
        if (p && typeof p === 'object') {
          entradas.push({ cancha, partido: p });
        }
      });
    });

    const categorias = Array.from(
      new Set(
        entradas
          .map(({ partido }) => Number(partido.categoria_id))
          .filter((id) => Number.isInteger(id) && id > 0)
      )
    );

    await Promise.all(categorias.map((categoriaId) => this.cargarEquiposDelTorneo(categoriaId)));

    if (cargaId !== this.cargaDiaId) return;

    const partidos: PartidoProgramado[] = [];

    entradas.forEach(({ cancha, partido: p }) => {
      const categoriaId = Number(p.categoria_id);
      const localId = Number(p.localId);
      const visitanteId = Number(p.visitanteId);

      const categoriaValida = Number.isInteger(categoriaId) && categoriaId > 0;
      const localValido = Number.isInteger(localId) && localId > 0;
      const visitanteValido = Number.isInteger(visitanteId) && visitanteId > 0;

      const motivos: string[] = [];
      if (!categoriaValida) motivos.push('Falta ID categoría');
      if (!localValido) motivos.push('Falta ID local');
      if (!visitanteValido) motivos.push('Falta ID visitante');

      const registrados = categoriaValida
        ? this.equiposRegistradosPorCategoria[categoriaId]
        : undefined;

      if (registrados) {
        if (localValido && !registrados.has(localId)) {
          motivos.push(`ID local ${localId} no registrado en el torneo`);
        }
        if (visitanteValido && !registrados.has(visitanteId)) {
          motivos.push(`ID visitante ${visitanteId} no registrado en el torneo`);
        }
      }

      if (motivos.length > 0) {
        const equiposCategoria = categoriaValida
          ? this.equiposPorCategoria[categoriaId] || []
          : [];
        const localRegistrado = equiposCategoria.find((equipo) => equipo.id === localId);
        const visitanteRegistrado = equiposCategoria.find(
          (equipo) => equipo.id === visitanteId
        );

        this.partidosPendientes.push({
          partido: p,
          cancha,
          categoria:
            p.categoria ||
            localRegistrado?.categoria ||
            visitanteRegistrado?.categoria ||
            '',
          categoriaId: categoriaValida ? categoriaId : null,
          local: p.local || localRegistrado?.nombre || '',
          localId: localValido ? localId : null,
          visitante: p.visitante || visitanteRegistrado?.nombre || '',
          visitanteId: visitanteValido ? visitanteId : null,
          horario: p.horario || '',
          motivos
        });
        return;
      }

      const jornadaValor = p?.jornada;
      const tieneJornada =
        jornadaValor !== null &&
        jornadaValor !== undefined &&
        jornadaValor !== '' &&
        Number.isInteger(Number(jornadaValor)) &&
        Number(jornadaValor) >= 0;
      const fecha =
        typeof p?.fecha === 'string' && p.fecha.trim() ? p.fecha.trim() : undefined;

      partidos.push({
        key: `${categoriaId}|${localId}|${visitanteId}|${cancha}|${p.horario}`,
        categoria: p.categoria,
        categoriaId,
        cancha,
        local: p.local,
        localId,
        visitante: p.visitante,
        visitanteId,
        horario: p.horario,
        fecha,
        jornada: tieneJornada ? Number(jornadaValor) : undefined
      });
    });

    const fechaDelDia = partidos.find((p) => p.fecha)?.fecha;
    if (fechaDelDia) this.fechaSeleccionada = fechaDelDia;

    this.revision = partidos.map((p) => this.crearRevision(p));
    await this.prepararContexto(cargaId);
  }

  private async cargarEquiposDelTorneo(categoriaId: number): Promise<void> {
    if (!Number.isInteger(categoriaId) || categoriaId <= 0) return;

    try {
      const respuesta = await firstValueFrom(
        this.equiposService.getTeamsByTournaments(String(categoriaId))
      );
      const lista = Array.isArray(respuesta) ? respuesta : [];
      const equipos = lista
        .map((item: any) => ({
          id: Number(item?.teams?.id ?? item?.teamsId ?? item?.id_team),
          nombre: item?.teams?.name ?? item?.name ?? 'Sin nombre',
          logo: item?.teams?.logo ?? '',
          categoria: item?.tournaments?.idName ?? item?.tournaments?.name ?? ''
        }))
        .filter((equipo) => Number.isInteger(equipo.id) && equipo.id > 0);

      this.equiposPorCategoria[categoriaId] = equipos;
      this.equiposRegistradosPorCategoria[categoriaId] = new Set(
        equipos.map((equipo) => equipo.id)
      );
    } catch (error) {
      console.error(`No se pudieron cargar los equipos del torneo ${categoriaId}`, error);
      this.equiposPorCategoria[categoriaId] = [];
    }
  }

  private crearRevision(p: PartidoProgramado): RevisionPartido {
    const jornada = p.jornada;
    const tieneJornada =
      jornada !== null &&
      jornada !== undefined &&
      Number.isInteger(Number(jornada)) &&
      Number(jornada) >= 0;

    return {
      ...p,
      fecha: p.fecha || this.fechaSeleccionada,
      matchday: tieneJornada ? Number(jornada) : 1,
      jornadaDesdeRol: tieneJornada,
      esPractica: tieneJornada && Number(jornada) === 0,
      golesLocal: 0,
      golesVisitante: 0,
      golesManual: false,
      ganadorDesempate: null,
      puntosLocal: 0,
      puntosVisitan: 0,
      estado: 'nuevo',
      usarExistente: false,
      imagenId: null,
      procesado: false,
      procesando: false,
      discrepancias: [],
      asistenciaLocal: [],
      asistenciaVisitante: [],
      guardadoAsistencia: false
    };
  }

  private async prepararContexto(cargaId: number): Promise<void> {
    if (cargaId !== this.cargaDiaId) return;
    this.cargandoContexto = true;
    try {
      const categorias = Array.from(new Set(this.revision.map((r) => r.categoriaId)));

      for (const categoriaId of categorias) {
        let matches: any[] = [];
        try {
          const respuesta = await firstValueFrom(
            this.partidoService.getMatchesByTorneoId(categoriaId)
          );
          if (cargaId !== this.cargaDiaId) return;
          matches = Array.isArray(respuesta) ? respuesta : [];
        } catch (error) {
          console.error(`No se pudieron obtener los partidos del torneo ${categoriaId}`, error);
          matches = [];
        }
        if (cargaId !== this.cargaDiaId) return;
        this.matchesExistentesPorCategoria[categoriaId] = matches;
        this.matchesPorTorneo[categoriaId] = matches;
        const maxJornada = matches.reduce((max, m) => Math.max(max, Number(m?.matchday) || 0), 0);
        this.jornadasPorCategoria[categoriaId] = maxJornada + 1;
      }

      if (cargaId !== this.cargaDiaId) return;

      this.revision.forEach((r) => {
        if (!r.jornadaDesdeRol) {
          const matches = this.matchesExistentesPorCategoria[r.categoriaId] || [];
          // Agrupa por semana calendario de la liga: misma semana => misma jornada.
          r.matchday = sugerirJornada(matches, r.fecha || this.fechaSeleccionada, this.liga);
          r.esPractica = Number(r.matchday) === 0;
        }
        this.detectarExistente(r);
      });
    } finally {
      if (cargaId === this.cargaDiaId) {
        this.cargandoContexto = false;
      }
    }
  }

  private async recargarDiaConservandoEstado(): Promise<void> {
    const imagenesPrevias = this.imagenes;
    const revisionPrevia = new Map(this.revision.map((r) => [r.key, r]));

    await this.cargarPartidosDelDia();

    this.imagenes = imagenesPrevias;
    this.revision.forEach((r) => {
      const prev = revisionPrevia.get(r.key);
      if (!prev) return;

      r.imagenId = prev.imagenId;
      r.procesado = prev.procesado;
      r.procesando = false;
      r.error = prev.error;
      r.errorJugadores = prev.errorJugadores;
      r.advertenciaJugadores = prev.advertenciaJugadores;
      r.diagnosticoIA = prev.diagnosticoIA;
      r.golesManual = prev.golesManual;
      r.golesLocal = prev.golesLocal;
      r.golesVisitante = prev.golesVisitante;
      r.ganadorDesempate = prev.ganadorDesempate;
      r.puntosLocal = prev.puntosLocal;
      r.puntosVisitan = prev.puntosVisitan;
      r.discrepancias = prev.discrepancias;
      r.asistenciaLocal = prev.asistenciaLocal;
      r.asistenciaVisitante = prev.asistenciaVisitante;
      r.guardadoAsistencia = prev.guardadoAsistencia;
      r.usarExistente = prev.usarExistente;
      r.estado = prev.estado;
      r.matchExistenteId = prev.matchExistenteId;
      r.matchCreadoId = prev.matchCreadoId;
    });
  }

  async recargarEquiposYPendientes(): Promise<void> {
    if (this.cargandoContexto || this.procesando || this.autorizando || this.guardandoAsistencias) {
      return;
    }
    await this.recargarDiaConservandoEstado();
  }

  async guardarIdsPendientes(): Promise<void> {
    if (this.cargandoContexto || this.partidosPendientes.length === 0) return;

    const errores: string[] = [];

    for (const pend of this.partidosPendientes) {
      const nombre = `${pend.local || 'Equipo local'} vs ${pend.visitante || 'Equipo visitante'}`;
      const categoriaId = Number(pend.categoriaId);
      const localId = Number(pend.localId);
      const visitanteId = Number(pend.visitanteId);

      if (!Number.isInteger(categoriaId) || categoriaId <= 0) {
        errores.push(`${nombre}: ID de categoría inválido.`);
      }
      if (!Number.isInteger(localId) || localId <= 0) {
        errores.push(`${nombre}: ID local inválido.`);
      }
      if (!Number.isInteger(visitanteId) || visitanteId <= 0) {
        errores.push(`${nombre}: ID visitante inválido.`);
      }
    }

    if (errores.length > 0) {
      alert(`Corrige los siguientes IDs antes de guardar:\n\n${errores.join('\n')}`);
      return;
    }

    const noRegistrados: string[] = [];
    for (const pend of this.partidosPendientes) {
      const categoriaId = Number(pend.categoriaId);
      const registrados = this.equiposRegistradosPorCategoria[categoriaId];
      if (!registrados) continue;

      const localId = Number(pend.localId);
      const visitanteId = Number(pend.visitanteId);
      if (!registrados.has(localId)) {
        noRegistrados.push(
          `${pend.local || 'Equipo local'}: el ID local ${localId} no está registrado en el torneo.`
        );
      }
      if (!registrados.has(visitanteId)) {
        noRegistrados.push(
          `${pend.visitante || 'Equipo visitante'}: el ID visitante ${visitanteId} no está registrado en el torneo.`
        );
      }
    }

    if (noRegistrados.length > 0) {
      const continuar = confirm(
        `Estos equipos no aparecen registrados en el torneo:\n\n${noRegistrados.join(
          '\n'
        )}\n\nSi guardas así, el backend podría rechazar el partido. ¿Guardar igualmente?`
      );
      if (!continuar) return;
    }

    for (const pend of this.partidosPendientes) {
      const original = pend.partido;
      if (!original) continue;

      const categoriaId = Number(pend.categoriaId);
      const localId = Number(pend.localId);
      const visitanteId = Number(pend.visitanteId);
      const categoriaAnterior = Number(original.categoria_id);

      if (
        Number.isInteger(categoriaAnterior) &&
        categoriaAnterior > 0 &&
        categoriaAnterior !== categoriaId &&
        !original.jornadaManual
      ) {
        original.jornada = null;
      }

      original.categoria_id = categoriaId;
      if (!Number.isInteger(categoriaAnterior) || categoriaAnterior !== categoriaId) {
        original.categoriaManual = true;
      }

      original.localId = localId;
      original.localIdManual = true;
      original.visitanteId = visitanteId;
      original.visitanteIdManual = true;

      const equipos = this.equiposPorCategoria[categoriaId] || [];
      const local = equipos.find((equipo) => equipo.id === localId);
      const visitante = equipos.find((equipo) => equipo.id === visitanteId);

      if (local) {
        original.local = local.nombre;
        original.localLogo = local.logo || original.localLogo || '';
      }
      if (visitante) {
        original.visitante = visitante.nombre;
        original.visitanteLogo = visitante.logo || original.visitanteLogo || '';
      }

      const nombreCategoria = local?.categoria || visitante?.categoria;
      if (nombreCategoria && (categoriaAnterior !== categoriaId || !original.categoria)) {
        original.categoria = nombreCategoria;
      }
    }

    localStorage.setItem('rol_juegos_aguigol', JSON.stringify(this.rolCompleto));
    await this.recargarDiaConservandoEstado();

    const restantes = this.partidosPendientes.length;
    alert(
      restantes > 0
        ? `IDs guardados. Quedan ${restantes} partido(s) pendientes de corregir.`
        : 'IDs guardados. Todos los partidos están listos para procesarse.'
    );
  }

  async irAEquiposDelTorneo(pend: PartidoPendiente): Promise<void> {
    if (!this.liga) return;
    const categoria = await this.resolverAliasCategoria(pend);
    if (!categoria) return;
    await this.router.navigate(['/', this.liga, categoria, 'addequipos']);
  }

  aplicarFechaATodos(): void {
    this.revision.forEach((r) => {
      r.fecha = this.fechaSeleccionada;
      if (!r.jornadaDesdeRol && !r.procesado && r.matchCreadoId == null) {
        const matches = this.matchesExistentesPorCategoria[r.categoriaId] || [];
        r.matchday = sugerirJornada(matches, r.fecha, this.liga);
        r.esPractica = Number(r.matchday) === 0;
        this.detectarExistente(r);
      }
    });
  }

  onMatchdayChange(p: RevisionPartido): void {
    p.esPractica = Number(p.matchday) === 0;
    this.detectarExistente(p);
  }

  private detectarExistente(p: RevisionPartido): void {
    if (Number(p.matchday) === 0) {
      p.estado = 'nuevo';
      p.matchExistenteId = undefined;
      p.usarExistente = false;
      p.esPractica = true;
      return;
    }

    p.esPractica = false;

    const matches = this.matchesExistentesPorCategoria[p.categoriaId] || [];
    const existente = matches.find(
      (m: any) =>
        Number(m?.teamHome?.id) === p.localId &&
        Number(m?.teamAway?.id) === p.visitanteId &&
        Number(m?.matchday) === Number(p.matchday)
    );

    if (existente) {
      p.estado = 'existente';
      p.matchExistenteId = Number(existente.id);
      p.usarExistente = true;
      if (!p.procesado) {
        p.golesLocal = Number(existente.localgoals) || 0;
        p.golesVisitante = Number(existente.visitangoals) || 0;
        p.ganadorDesempate = existente.ganadorDesempate ?? null;
        this.recalcularPuntos(p);
      }
    } else {
      p.estado = 'nuevo';
      p.matchExistenteId = undefined;
      p.usarExistente = false;
    }
  }

  // ============================== Paso 1: papeletas ==============================

  get hayPapeletas(): boolean {
    return this.revision.some((r) => r.imagenId != null);
  }

  imagenPorId(id: number | null): ImagenSubida | undefined {
    if (id == null) return undefined;
    return this.imagenes.find((i) => i.id === id);
  }

  onArchivosSeleccionados(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = input.files ? Array.from(input.files) : [];
    if (files.length === 0) return;

    const idsNuevos: number[] = [];
    files.forEach((file) => {
      const id = this.siguienteImagenId++;
      this.imagenes.push({
        id,
        file,
        nombre: file.name,
        previewUrl: URL.createObjectURL(file)
      });
      idsNuevos.push(id);
    });

    // Asignación por orden a las filas que aún no tienen papeleta
    const filasVacias = this.revision.filter((r) => r.imagenId == null);
    idsNuevos.forEach((id, index) => {
      const fila = filasVacias[index];
      if (fila) {
        fila.imagenId = id;
        fila.procesado = false;
        fila.error = undefined;
        fila.errorJugadores = undefined;
        fila.advertenciaJugadores = undefined;
        fila.diagnosticoIA = undefined;
      }
    });

    input.value = '';
  }

  asignarImagen(p: RevisionPartido, imagenId: number | null): void {
    p.imagenId = imagenId;
    p.procesado = false;
    p.error = undefined;
    p.errorJugadores = undefined;
    p.advertenciaJugadores = undefined;
    p.diagnosticoIA = undefined;
  }

  async procesarPapeletas(): Promise<void> {
    const pendientes = this.revision.filter((r) => r.imagenId != null && !r.procesado);
    if (pendientes.length === 0) {
      alert('No hay papeletas pendientes por procesar.');
      return;
    }

    this.procesando = true;
    this.progresoProcesado = 0;
    this.totalProcesar = pendientes.length;

    for (const p of pendientes) {
      p.procesando = true;
      try {
        const imagen = this.imagenPorId(p.imagenId);
        if (!imagen) throw new Error('No se encontró la imagen asignada.');
        await this.procesarPapeleta(p, imagen.file);
      } catch (error: any) {
        p.errorJugadores = error?.message || 'Error al procesar los jugadores de la papeleta.';
      } finally {
        p.procesando = false;
        this.progresoProcesado++;
      }
    }

    this.procesando = false;

    if (this.revision.some((r) => r.procesado)) {
      this.paso = 2;
    }
  }

  private async procesarPapeleta(
    p: RevisionPartido,
    archivo: File,
    contextoForzado?: ContextoPartidoIA
  ): Promise<void> {
    p.error = undefined;
    p.errorJugadores = undefined;
    p.advertenciaJugadores = undefined;
    p.diagnosticoIA = undefined;
    p.discrepancias = [];

    const contexto = contextoForzado ?? this.resolverContextoPartido(p);
    const { local, visitante, advertencias } = await this.cargarRostersDePartido(
      contexto
    );

    const advertenciasFinales = [...advertencias];

    if (local.length === 0 && visitante.length === 0) {
      const contextoAlterno = await this.intentarContextoDePartido(p, contexto);
      if (contextoAlterno) {
        return this.procesarPapeleta(p, archivo, contextoAlterno);
      }

      advertenciasFinales.push(
        'No hay jugadores de roster para procesar; el resultado se puede guardar manualmente.'
      );
      p.asistenciaLocal = [];
      p.asistenciaVisitante = [];
      p.advertenciaJugadores = advertenciasFinales.join(' ');
      p.diagnosticoIA = this.crearDiagnostico(
        contexto,
        local,
        visitante,
        [],
        [],
        0,
        0,
        archivo.name
      );
      p.procesado = true;
      this.recalcularPuntos(p);
      return;
    }

    const datosControl = {
      nombreLocal: contexto.localNombre,
      nombreVisitante: contexto.visitanteNombre,
      rosterLocal: local.map((j) => ({ id: j.id, nombre: j.nombre, dorsal: j.dorsal })),
      rosterVisitante: visitante.map((j) => ({ id: j.id, nombre: j.nombre, dorsal: j.dorsal }))
    };

    const resultado = await this.geminiService.procesarCedulaConImagen(archivo, datosControl);
    if (!resultado || typeof resultado !== 'object') {
      throw new Error('La IA no devolvió datos válidos.');
    }

    const aplicadoLocal = this.aplicarResultado(local, resultado.jugadoresLocal);
    const aplicadoVisitante = this.aplicarResultado(visitante, resultado.jugadoresVisitante);
    if (aplicadoLocal.coincidencias + aplicadoVisitante.coincidencias === 0) {
      const contextoAlterno = await this.intentarContextoDePartido(p, contexto);
      if (contextoAlterno) {
        return this.procesarPapeleta(p, archivo, contextoAlterno);
      }
    }

    p.asistenciaLocal = aplicadoLocal.lista;
    p.asistenciaVisitante = aplicadoVisitante.lista;

    if (!p.golesManual && p.matchCreadoId == null) {
      if (local.length > 0) p.golesLocal = this.sumarGoles(p.asistenciaLocal);
      if (visitante.length > 0) p.golesVisitante = this.sumarGoles(p.asistenciaVisitante);
    }

    const discrepanciasLocal = Array.isArray(resultado.discrepanciasLocal)
      ? resultado.discrepanciasLocal
      : [];
    const discrepanciasVisitante = Array.isArray(resultado.discrepanciasVisitante)
      ? resultado.discrepanciasVisitante
      : [];
    const discrepanciasGenerales = Array.isArray(resultado.discrepanciasGenerales)
      ? resultado.discrepanciasGenerales
      : [];

    p.discrepancias = [
      ...discrepanciasLocal.map((d: string) => `${contexto.localNombre}: ${d}`),
      ...discrepanciasVisitante.map((d: string) => `${contexto.visitanteNombre}: ${d}`),
      ...discrepanciasGenerales
    ];

    const asistentesDetectados =
      this.contarAsistentes(p.asistenciaLocal) +
      this.contarAsistentes(p.asistenciaVisitante);
    if (asistentesDetectados === 0) {
      advertenciasFinales.push(
        'La IA no detectó jugadores presentes; revisa la papeleta o usa el editor completo.'
      );
    }

    p.advertenciaJugadores =
      advertenciasFinales.length > 0 ? advertenciasFinales.join(' ') : undefined;
    p.diagnosticoIA = this.crearDiagnostico(
      contexto,
      local,
      visitante,
      resultado.jugadoresLocal,
      resultado.jugadoresVisitante,
      aplicadoLocal.coincidencias,
      aplicadoVisitante.coincidencias,
      archivo.name
    );
    p.procesado = true;
    this.recalcularPuntos(p);
    this.guardarDraftDePartido(p);
  }

  private resolverContextoPartido(p: RevisionPartido): ContextoPartidoIA {
    const partido = this.obtenerPartidoExistente(p);
    if (partido) {
      return this.contextoDesdePartido(partido, p);
    }

    return {
      torneoId: p.categoriaId,
      localId: p.localId,
      visitanteId: p.visitanteId,
      localNombre: p.local,
      visitanteNombre: p.visitante,
      desdePartido: false
    };
  }

  private obtenerPartidoExistente(p: RevisionPartido): any | undefined {
    if (p.matchExistenteId == null) return undefined;
    const matches = this.matchesExistentesPorCategoria[p.categoriaId] || [];
    return matches.find((m: any) => Number(m?.id) === Number(p.matchExistenteId));
  }

  private contextoDesdePartido(
    partido: any,
    p: RevisionPartido,
    torneoForzado?: number
  ): ContextoPartidoIA {
    const match = Array.isArray(partido) ? partido[0] : partido;
    const torneoDetectado =
      torneoForzado ?? this.extraerTorneoDePartido(match) ?? p.categoriaId;
    const torneoId =
      Number.isInteger(torneoDetectado) && torneoDetectado > 0
        ? torneoDetectado
        : p.categoriaId;
    const localId = Number(p.localId) || Number(match?.teamHome?.id);
    const visitanteId = Number(p.visitanteId) || Number(match?.teamAway?.id);

    return {
      torneoId,
      localId: Number.isInteger(localId) && localId > 0 ? localId : p.localId,
      visitanteId:
        Number.isInteger(visitanteId) && visitanteId > 0 ? visitanteId : p.visitanteId,
      localNombre: p.local || match?.teamHome?.name,
      visitanteNombre: p.visitante || match?.teamAway?.name,
      desdePartido: true
    };
  }

  private extraerTorneoDePartido(partido: any): number | undefined {
    const match = Array.isArray(partido) ? partido[0] : partido;
    const torneo = Array.isArray(match?.tournaments)
      ? match.tournaments[0]
      : match?.tournaments ?? match?.tournament ?? match?.torneo;
    const id = Number(
      torneo?.id ??
        torneo?.tournamentsId ??
        torneo?.idTorneo ??
        match?.tournamentsId ??
        match?.idtorneo ??
        torneo
    );
    return Number.isInteger(id) && id > 0 ? id : undefined;
  }

  private async intentarContextoDePartido(
    p: RevisionPartido,
    contextoActual: ContextoPartidoIA
  ): Promise<ContextoPartidoIA | undefined> {
    if (contextoActual.desdePartido) return undefined;

    const partido = await this.buscarPartidoEntreTorneos(p);
    if (!partido) return undefined;

    const contexto = this.contextoDesdePartido(partido, p);
    const mismoContexto =
      contexto.torneoId === contextoActual.torneoId &&
      contexto.localId === contextoActual.localId &&
      contexto.visitanteId === contextoActual.visitanteId;
    return mismoContexto ? undefined : contexto;
  }

  private async buscarPartidoEntreTorneos(p: RevisionPartido): Promise<any | undefined> {
    if (!this.liga) return undefined;

    const categoriaOficial = this.equiposPorCategoria[p.categoriaId]?.[0]?.categoria;
    const categorias = Array.from(
      new Set(
        [categoriaOficial, p.categoria].filter(
          (categoria): categoria is string =>
            typeof categoria === 'string' && categoria.trim().length > 0
        )
      )
    );

    for (const categoria of categorias) {
      let torneos = this.torneosPorCategoria[categoria];
      if (!torneos) {
        try {
          const respuesta = await firstValueFrom(
            this.tournamentService.getTournamentsByLeagueAndCategory(this.liga, categoria)
          );
          torneos = Array.isArray(respuesta) ? respuesta : [];
        } catch (error) {
          console.warn('No se pudieron cargar los torneos de la categoría', categoria, error);
          torneos = [];
        }
        this.torneosPorCategoria[categoria] = torneos;
      }

      const ordenados = [...(torneos || [])].sort((a, b) =>
        String(b?.idName ?? '').localeCompare(String(a?.idName ?? ''))
      );
      const candidatos = ordenados.slice(0, 1);
      const torneoActual = ordenados.find((torneo) => Number(torneo?.id) === p.categoriaId);
      if (torneoActual && !candidatos.includes(torneoActual)) {
        candidatos.push(torneoActual);
      }

      for (const torneo of candidatos) {
        const torneoId = Number(torneo?.id);
        if (!Number.isInteger(torneoId) || torneoId <= 0) continue;

        let matches = this.matchesPorTorneo[torneoId];
        if (!matches) {
          try {
            const respuesta = await firstValueFrom(
              this.partidoService.getMatchesByTorneoId(torneoId)
            );
            matches = Array.isArray(respuesta) ? respuesta : [];
          } catch (error) {
            console.warn('No se pudieron cargar los partidos del torneo', torneoId, error);
            matches = [];
          }
          this.matchesPorTorneo[torneoId] = matches;
        }

        const encontrado = (matches || []).find((m: any) => {
          const home = Number(m?.teamHome?.id);
          const away = Number(m?.teamAway?.id);
          const mismoEnfrentamiento =
            (home === p.localId && away === p.visitanteId) ||
            (home === p.visitanteId && away === p.localId);
          return mismoEnfrentamiento && Number(m?.matchday) === Number(p.matchday);
        });

        if (encontrado) {
          this.matchesExistentesPorCategoria[torneoId] = matches;
          p.matchExistenteId = Number(encontrado.id);
          p.estado = 'existente';
          p.usarExistente = true;
          return encontrado;
        }
      }
    }

    return undefined;
  }

  private async resolverTorneoPorCategoria(categoria: string): Promise<number | undefined> {
    if (!this.liga || !categoria) return undefined;

    try {
      const torneos = await firstValueFrom(
        this.tournamentService.getTournamentsByLeagueAndCategory(this.liga, categoria)
      );
      const lista = Array.isArray(torneos) ? torneos : [];
      if (lista.length === 0) return undefined;

      const reciente = [...lista].sort((a, b) =>
        String(b?.idName ?? '').localeCompare(String(a?.idName ?? ''))
      )[0];
      const id = Number(reciente?.id);
      return Number.isInteger(id) && id > 0 ? id : undefined;
    } catch (error) {
      console.warn('No se pudo resolver el torneo de la categoría', categoria, error);
      return undefined;
    }
  }

  private crearDiagnostico(
    contexto: ContextoPartidoIA,
    local: JugadorAsistencia[],
    visitante: JugadorAsistencia[],
    jugadoresLocalIA: any,
    jugadoresVisitanteIA: any,
    coincidenciasLocal: number,
    coincidenciasVisitante: number,
    imagen: string
  ): DiagnosticoIA {
    return {
      torneoId: contexto.torneoId,
      localId: contexto.localId,
      visitanteId: contexto.visitanteId,
      localNombre: contexto.localNombre,
      visitanteNombre: contexto.visitanteNombre,
      rosterLocal: local.length,
      rosterVisitante: visitante.length,
      iaLocal: Array.isArray(jugadoresLocalIA) ? jugadoresLocalIA.length : 0,
      iaVisitante: Array.isArray(jugadoresVisitanteIA) ? jugadoresVisitanteIA.length : 0,
      coincidenciasLocal,
      coincidenciasVisitante,
      imagen,
      desdePartido: contexto.desdePartido
    };
  }

  private async cargarRostersDePartido(contexto: ContextoPartidoIA): Promise<{
    local: JugadorAsistencia[];
    visitante: JugadorAsistencia[];
    advertencias: string[];
  }> {
    const [localRes, visitanteRes] = await Promise.allSettled([
      firstValueFrom(
        this.rostersService.getRostersByTournamentAndTeam(contexto.torneoId, contexto.localId)
      ),
      firstValueFrom(
        this.rostersService.getRostersByTournamentAndTeam(
          contexto.torneoId,
          contexto.visitanteId
        )
      )
    ]);

    const advertencias: string[] = [];
    let local: JugadorAsistencia[] = [];
    let visitante: JugadorAsistencia[] = [];

    if (localRes.status === 'fulfilled') {
      local = this.mapRoster(localRes.value);
      if (local.length === 0) {
        advertencias.push(`${contexto.localNombre} no tiene jugadores registrados.`);
      }
    } else {
      advertencias.push(`No se pudo cargar la plantilla de ${contexto.localNombre}.`);
    }

    if (visitanteRes.status === 'fulfilled') {
      visitante = this.mapRoster(visitanteRes.value);
      if (visitante.length === 0) {
        advertencias.push(`${contexto.visitanteNombre} no tiene jugadores registrados.`);
      }
    } else {
      advertencias.push(`No se pudo cargar la plantilla de ${contexto.visitanteNombre}.`);
    }

    return { local, visitante, advertencias };
  }

  private entrarPaso3(): void {
    this.paso = 3;
    void this.prepararJugadoresPaso3();
  }

  private async prepararJugadoresPaso3(): Promise<void> {
    const pendientes = this.partidosConMatch.filter(
      (p) => !this.jugadoresPaso3Listos.has(Number(p.matchCreadoId))
    );
    if (pendientes.length === 0) return;

    this.cargandoJugadoresPaso3 = true;
    try {
      for (const p of pendientes) {
        p.procesando = true;
        p.errorJugadores = undefined;
        try {
          await this.cargarJugadoresDePartido(p);
          this.jugadoresPaso3Listos.add(Number(p.matchCreadoId));
        } catch (error: any) {
          p.errorJugadores =
            error?.message || 'No se pudieron cargar los jugadores del partido.';
        } finally {
          p.procesando = false;
        }
      }
    } finally {
      this.cargandoJugadoresPaso3 = false;
    }
  }

  private async cargarJugadoresDePartido(p: RevisionPartido): Promise<void> {
    const matchId = Number(p.matchCreadoId);
    if (!Number.isInteger(matchId) || matchId <= 0) return;

    let match: any | undefined;
    try {
      const respuesta = await firstValueFrom(this.partidoService.getMatch(matchId));
      match = Array.isArray(respuesta) ? respuesta[0] : respuesta;
    } catch (error) {
      console.warn('No se pudo cargar el partido para el paso 3', matchId, error);
    }

    const contexto = match
      ? this.contextoDesdePartido(match, p)
      : {
          torneoId: p.categoriaId,
          localId: p.localId,
          visitanteId: p.visitanteId,
          localNombre: p.local,
          visitanteNombre: p.visitante,
          desdePartido: true
        };

    if (p.asistenciaLocal.length === 0 || p.asistenciaVisitante.length === 0) {
      const { local, visitante, advertencias } = await this.cargarRostersDePartido(contexto);
      p.asistenciaLocal = local;
      p.asistenciaVisitante = visitante;
      if (advertencias.length > 0) {
        p.advertenciaJugadores = p.advertenciaJugadores ?? advertencias.join(' ');
      }
    }

    const stats = await this.obtenerStatsPorParticipante(matchId);
    this.aplicarStatsBackend(p.asistenciaLocal, stats);
    this.aplicarStatsBackend(p.asistenciaVisitante, stats);

    const draft = this.draftService.obtenerPartido(matchId);
    this.aplicarDraftPaso3(p.asistenciaLocal, draft?.local);
    this.aplicarDraftPaso3(p.asistenciaVisitante, draft?.visitante);
  }

  private async obtenerStatsPorParticipante(
    matchId: number
  ): Promise<Map<number, { asistio: boolean; goles: number }>> {
    const mapa = new Map<number, { asistio: boolean; goles: number }>();
    try {
      const stats = await firstValueFrom(
        this.playerStatsService.getPlayerStatsByMatchId(matchId)
      );
      (stats || []).forEach((stat: any) => {
        const id = this.obtenerParticipanteId(stat?.participants);
        if (id > 0) {
          mapa.set(id, {
            asistio: stat?.attendance !== false,
            goles: Number(stat?.annotations) || 0
          });
        }
      });
    } catch (error) {
      console.warn('No se pudieron consultar las asistencias guardadas.', error);
    }
    return mapa;
  }

  private aplicarStatsBackend(
    lista: JugadorAsistencia[],
    stats: Map<number, { asistio: boolean; goles: number }>
  ): void {
    lista.forEach((jugador) => {
      const stat = stats.get(Number(jugador.id));
      if (!stat) return;
      jugador.asistio = stat.asistio;
      jugador.goles = stat.goles;
      jugador.yaRegistrado = true;
      jugador.prellenado = false;
    });
  }

  private aplicarDraftPaso3(
    lista: JugadorAsistencia[],
    datos?: { id: number; asistio: boolean; goles: number }[]
  ): void {
    if (!Array.isArray(datos) || datos.length === 0) return;

    const porId = new Map<number, { asistio: boolean; goles: number }>();
    datos.forEach((dato) => {
      const id = Number(dato?.id);
      if (Number.isInteger(id) && id > 0) {
        porId.set(id, {
          asistio: Boolean(dato?.asistio),
          goles: Number(dato?.goles) || 0
        });
      }
    });

    lista.forEach((jugador) => {
      if (jugador.yaRegistrado) return;
      const dato = porId.get(Number(jugador.id));
      if (!dato) return;
      jugador.asistio = dato.asistio;
      jugador.goles = dato.goles;
      jugador.prellenado = true;
    });
  }

  private mapRoster(data: any): JugadorAsistencia[] {
    const lista = Array.isArray(data) ? data : [];
    return lista.map((j: any) => ({
      id: Number(j?.participants?.id ?? j?.participants ?? j?.id),
      nombre: j?.participants?.name ?? j?.name ?? 'Sin nombre',
      dorsal: j?.participants?.dorsal ?? j?.dorsal ?? '',
      asistio: false,
      goles: 0,
      participants: j?.participants ?? j?.participantsId ?? null,
      teams: j?.teams ?? null,
      prellenado: false,
      yaRegistrado: false
    }));
  }

  private aplicarResultado(
    roster: JugadorAsistencia[],
    jugadoresIA: any[]
  ): { lista: JugadorAsistencia[]; coincidencias: number } {
    const listaIA = Array.isArray(jugadoresIA) ? jugadoresIA : [];
    const usados = new Set<any>();
    let coincidencias = 0;

    const lista = roster.map((j) => {
      const encontrado = this.buscarJugadorIA(j, listaIA, usados);
      if (encontrado) {
        usados.add(encontrado);
        coincidencias++;
      }
      return {
        ...j,
        asistio: encontrado ? Boolean(encontrado.asistio) : false,
        goles: encontrado ? Number(encontrado.goles) || 0 : 0,
        prellenado: true
      };
    });

    return { lista, coincidencias };
  }

  private buscarJugadorIA(
    jugador: JugadorAsistencia,
    listaIA: any[],
    usados: Set<any>
  ): any | undefined {
    const porId = listaIA.find(
      (x: any) => !usados.has(x) && Number(x?.id) === Number(jugador.id)
    );
    if (porId) return porId;

    const dorsal = this.normalizarDorsal(jugador.dorsal);
    if (dorsal) {
      const porDorsal = listaIA.find(
        (x: any) => !usados.has(x) && this.normalizarDorsal(x?.dorsal) === dorsal
      );
      if (porDorsal) return porDorsal;
    }

    const nombre = this.normalizarNombre(jugador.nombre);
    if (nombre) {
      const porNombre = listaIA.find(
        (x: any) => !usados.has(x) && this.normalizarNombre(x?.nombre) === nombre
      );
      if (porNombre) return porNombre;
    }

    return undefined;
  }

  private normalizarDorsal(valor: any): string {
    const texto = String(valor ?? '').trim();
    if (!texto) return '';
    const numero = Number(texto);
    return Number.isFinite(numero) ? String(numero) : texto.toLowerCase();
  }

  private normalizarNombre(valor: any): string {
    return String(valor ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  sumarGoles(lista: JugadorAsistencia[]): number {
    return (lista || []).reduce((total, j) => total + (Number(j.goles) || 0), 0);
  }

  contarAsistentes(lista: JugadorAsistencia[]): number {
    return (lista || []).filter((j) => j.asistio).length;
  }

  private guardarDraftDePartido(p: RevisionPartido): void {
    const matchId = Number(p.matchCreadoId);
    if (!Number.isInteger(matchId) || matchId <= 0) return;

    this.draftService.guardarPartido({
      version: 1,
      matchId,
      actualizadoEn: Date.now(),
      local: (p.asistenciaLocal || []).map((j) => ({
        id: j.id,
        asistio: Boolean(j.asistio),
        goles: Number(j.goles) || 0
      })),
      visitante: (p.asistenciaVisitante || []).map((j) => ({
        id: j.id,
        asistio: Boolean(j.asistio),
        goles: Number(j.goles) || 0
      })),
      discrepancias: [...(p.discrepancias || [])]
    });
  }

  // ============================== Paso 2: resultados ==============================

  continuarAResultados(): void {
    if (this.revision.length === 0) {
      alert('No hay partidos válidos para mostrar.');
      return;
    }
    this.paso = 2;
  }

  onGolesManualChange(p: RevisionPartido): void {
    p.golesManual = true;
    this.recalcularPuntos(p);
  }

  recalcularPuntos(p: RevisionPartido): void {
    const local = Number(p.golesLocal) || 0;
    const visitante = Number(p.golesVisitante) || 0;

    if (local > visitante) {
      p.puntosLocal = 3;
      p.puntosVisitan = 0;
      p.ganadorDesempate = null;
    } else if (visitante > local) {
      p.puntosLocal = 0;
      p.puntosVisitan = 3;
      p.ganadorDesempate = null;
    } else if (p.ganadorDesempate === 'local') {
      p.puntosLocal = 2;
      p.puntosVisitan = 1;
    } else if (p.ganadorDesempate === 'visitante') {
      p.puntosLocal = 1;
      p.puntosVisitan = 2;
    } else {
      p.puntosLocal = 0;
      p.puntosVisitan = 0;
    }
  }

  async autorizarResultados(): Promise<void> {
    const partidos = this.revision;
    if (partidos.length === 0) {
      alert('No hay partidos válidos para autorizar.');
      return;
    }

    const empatesSinGanador = partidos.filter(
      (p) =>
        p.matchCreadoId == null &&
        !p.esPractica &&
        Number(p.matchday) !== 0 &&
        p.estado === 'nuevo' &&
        Number(p.golesLocal) === Number(p.golesVisitante) &&
        !p.ganadorDesempate
    );
    if (empatesSinGanador.length > 0) {
      alert('Hay empates sin ganador de desempate. Selecciona el ganador antes de autorizar.');
      return;
    }

    this.autorizando = true;
    let creados = 0;
    let errores = 0;
    let practicasOmitidas = 0;

    for (const p of partidos) {
      p.error = undefined;
      let creacionEnviada = false;
      try {
        if (p.esPractica || Number(p.matchday) === 0) {
          p.matchCreadoId = undefined;
          p.error = undefined;
          practicasOmitidas++;
          continue;
        }

        if (p.estado === 'existente') {
          p.matchCreadoId = p.usarExistente ? p.matchExistenteId : undefined;
          if (p.matchCreadoId != null) {
            this.guardarDraftDePartido(p);
          }
          continue;
        }

        // Si ya se creó en un intento previo, no duplicar al reintentar
        if (p.matchCreadoId != null) {
          this.guardarDraftDePartido(p);
          continue;
        }

        this.recalcularPuntos(p);
        const payload = {
          teamHome: Number(p.localId),
          teamAway: Number(p.visitanteId),
          date: p.fecha,
          matchday: Number(p.matchday),
          localgoals: Number(p.golesLocal),
          visitangoals: Number(p.golesVisitante),
          ganadorDesempate: p.ganadorDesempate,
          tournaments: Number(p.categoriaId),
          pointsLocal: Number(p.puntosLocal),
          pointsVisitan: Number(p.puntosVisitan)
        };

        const respuesta = await firstValueFrom(this.partidoService.createMatch(payload));
        creacionEnviada = true;
        creados++;

        p.matchCreadoId = await this.resolverMatchId(p, respuesta);
        if (p.matchCreadoId == null) {
          p.error = `Partido creado, pero no se pudo obtener su ID. Revisa el torneo ${p.categoria}.`;
          errores++;
          continue;
        }
        this.guardarDraftDePartido(p);
      } catch (error) {
        console.error('Error autorizando partido', p, error);
        const detalle = this.describirErrorHttp(error);
        p.error = creacionEnviada
          ? `Partido creado, pero falló la lectura de su ID: ${detalle}`
          : `No se pudo crear el partido: ${detalle}`;
        errores++;
      }
    }

    this.autorizando = false;

    const conPartido = this.partidosConMatch.length;
    if (errores > 0) {
      alert(
        `Resultados procesados. Partidos creados: ${creados}. Con id para asistencias: ${conPartido}. Errores: ${errores}. Revisa las filas marcadas.`
      );
    } else {
      const detallePracticas =
        practicasOmitidas > 0
          ? ` Prácticas omitidas del backend: ${practicasOmitidas}. Genera sus PDFs en Registros.`
          : '';
      alert(`Resultados autorizados. Partidos creados: ${creados}.${detallePracticas}`);
    }

    if (conPartido > 0) {
      this.entrarPaso3();
    }
  }

  private describirErrorHttp(error: any): string {
    if (!error) return 'Error desconocido.';

    const status = error?.status ? `HTTP ${error.status}` : '';
    const cuerpo = error?.error;
    let detalle = '';

    if (typeof cuerpo === 'string') {
      detalle = cuerpo;
    } else if (cuerpo && typeof cuerpo === 'object') {
      detalle =
        cuerpo.message ||
        cuerpo.error ||
        cuerpo.detail ||
        cuerpo.mensaje ||
        JSON.stringify(cuerpo);
    }

    if (!detalle) {
      detalle = error?.message || 'Error desconocido.';
    }

    return [status, detalle].filter(Boolean).join(' · ');
  }

  private async resolverMatchId(p: RevisionPartido, respuesta: any): Promise<number | undefined> {
    const idDirecto = respuesta?.id ?? respuesta?.idMatch ?? respuesta?.matchId ?? respuesta?.insertId;
    if (idDirecto != null) return Number(idDirecto);

    try {
      const matches = (await firstValueFrom(this.partidoService.getMatchesByTorneoId(p.categoriaId))) || [];
      const encontrado = matches.find(
        (m: any) =>
          Number(m?.teamHome?.id) === p.localId &&
          Number(m?.teamAway?.id) === p.visitanteId &&
          Number(m?.matchday) === Number(p.matchday)
      );
      return encontrado ? Number(encontrado.id) : undefined;
    } catch (error) {
      console.error('No se pudo resolver el id del partido creado', error);
      return undefined;
    }
  }

  volverAPaso1(): void {
    this.paso = 1;
  }

  get puedeContinuarSinAutorizar(): boolean {
    const relevantes = this.revision.filter(
      (p) => !p.esPractica && Number(p.matchday) !== 0
    );
    if (relevantes.length === 0) return false;

    return relevantes.every(
      (p) =>
        p.matchCreadoId != null ||
        (p.estado === 'existente' && p.usarExistente)
    );
  }

  continuarAAsistencias(): void {
    const relevantes = this.revision.filter(
      (p) => !p.esPractica && Number(p.matchday) !== 0
    );
    if (relevantes.length === 0) {
      alert('No hay partidos para guardar asistencias.');
      return;
    }

    const sinResolver = relevantes.filter(
      (p) =>
        p.matchCreadoId == null &&
        !(p.estado === 'existente' && p.usarExistente)
    );
    if (sinResolver.length > 0) {
      alert('Hay partidos nuevos sin autorizar. Usa "Autorizar resultados" para crearlos.');
      return;
    }

    relevantes.forEach((p) => {
      if (p.matchCreadoId == null && p.estado === 'existente' && p.usarExistente) {
        p.matchCreadoId = p.matchExistenteId;
      }
      if (p.matchCreadoId != null) {
        this.guardarDraftDePartido(p);
      }
    });

    if (this.partidosConMatch.length === 0) {
      alert('No hay partidos con ID válido para abrir asistencias.');
      return;
    }

    this.entrarPaso3();
  }

  // ============================== Paso 3: asistencias ==============================

  get partidosConMatch(): RevisionPartido[] {
    return this.revision.filter((r) => r.matchCreadoId != null);
  }

  private async cargarAliasCategorias(): Promise<void> {
    if (this.aliasCategoriasCargados || !this.liga) return;
    if (this.aliasCategoriasPromesa) return this.aliasCategoriasPromesa;

    this.aliasCategoriasPromesa = (async () => {
      try {
        const categorias = await firstValueFrom(
          this.tournamentService.getUniqueCategoriesByLeague(this.liga)
        );
        await Promise.all(
          (categorias || []).map(async (nombreCategoria) => {
            const alias = String(nombreCategoria || '').trim().toLowerCase();
            if (!alias) return;

            try {
              const torneos = await firstValueFrom(
                this.tournamentService.getTournamentsByLeagueAndCategory(this.liga, alias)
              );
              (torneos || []).forEach((torneo) => {
                const id = Number(torneo?.id);
                if (Number.isInteger(id) && id > 0) {
                  this.aliasCategoriaPorTorneo[id] = alias;
                }
              });
            } catch (error) {
              console.warn('No se pudieron cargar los torneos de la categoría', alias, error);
            }
          })
        );
        this.aliasCategoriasCargados = true;
      } catch (error) {
        console.warn('No se pudieron cargar las categorías de la liga.', error);
      } finally {
        this.aliasCategoriasPromesa = null;
      }
    })();

    return this.aliasCategoriasPromesa;
  }

  private async resolverAliasCategoria(partido: {
    categoriaId?: number | null;
    categoria?: string;
  }): Promise<string> {
    const fallback = String(partido?.categoria || '').trim().toLowerCase();
    const categoriaId = Number(partido?.categoriaId);
    if (!Number.isInteger(categoriaId) || categoriaId <= 0) return fallback;

    if (!this.aliasCategoriaPorTorneo[categoriaId]) {
      await this.cargarAliasCategorias();
    }

    return this.aliasCategoriaPorTorneo[categoriaId] || fallback;
  }

  async abrirEditorPartido(p: RevisionPartido): Promise<void> {
    const matchId = Number(p.matchCreadoId);
    if (!Number.isInteger(matchId) || matchId <= 0) {
      alert('Este partido todavía no tiene un ID válido.');
      return;
    }

    if (!this.liga) {
      alert('No se pudo determinar la liga o categoría del partido.');
      return;
    }

    const categoria = await this.resolverAliasCategoria(p);
    if (!categoria) {
      alert('No se pudo determinar la liga o categoría del partido.');
      return;
    }

    this.guardarDraftDePartido(p);
    const url = this.router.serializeUrl(
      this.router.createUrlTree(['/', this.liga, categoria, 'partidos', matchId])
    );
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  async reprocesarPapeletaConIA(p: RevisionPartido, event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const archivo = input.files?.[0];
    input.value = '';
    if (!archivo) return;

    const matchId = Number(p.matchCreadoId);
    if (!Number.isInteger(matchId) || matchId <= 0) {
      alert('Este partido todavía no tiene un ID válido.');
      return;
    }

    p.procesando = true;
    try {
      const respuesta = await firstValueFrom(this.partidoService.getMatch(matchId));
      const match = Array.isArray(respuesta) ? respuesta[0] : respuesta;
      if (!match) {
        throw new Error('No se pudo cargar el partido para reprocesar la papeleta.');
      }

      const torneoForzado =
        this.extraerTorneoDePartido(match) ??
        (await this.resolverTorneoPorCategoria(p.categoria));
      const contexto = this.contextoDesdePartido(match, p, torneoForzado);
      await this.procesarPapeleta(p, archivo, contexto);
      p.guardadoAsistencia = false;
      this.jugadoresPaso3Listos.delete(matchId);
    } catch (error: any) {
      p.errorJugadores = error?.message || 'Error al reprocesar la papeleta.';
    } finally {
      p.procesando = false;
    }
  }

  async guardarAsistencias(): Promise<void> {
    const pendientes = this.revision.filter((r) => r.matchCreadoId != null && !r.guardadoAsistencia);
    if (pendientes.length === 0) {
      alert('No hay asistencias pendientes por guardar.');
      return;
    }

    this.guardandoAsistencias = true;
    let guardados = 0;
    let yaGuardados = 0;
    let sinAsistentes = 0;
    let errores = 0;

    for (const p of pendientes) {
      p.error = undefined;
      this.guardarDraftDePartido(p);
      const matchId = Number(p.matchCreadoId);

      try {
        const registrados = await this.obtenerParticipantesRegistrados(matchId);
        const local = this.construirPayloadStats(p.asistenciaLocal, matchId);
        const visitante = this.construirPayloadStats(p.asistenciaVisitante, matchId);

        if (local.length === 0 && visitante.length === 0) {
          p.error =
            'No hay jugadores marcados como asistentes. Abre el editor completo para marcarlos manualmente.';
          sinAsistentes++;
          continue;
        }

        const localNuevos = local.filter(
          (j) => !registrados.has(this.obtenerParticipanteId(j.participants))
        );
        const visitanteNuevos = visitante.filter(
          (j) => !registrados.has(this.obtenerParticipanteId(j.participants))
        );

        if (localNuevos.length === 0 && visitanteNuevos.length === 0) {
          this.draftService.eliminarPartido(matchId);
          this.marcarJugadoresGuardados(p);
          p.guardadoAsistencia = true;
          yaGuardados++;
          continue;
        }

        if (localNuevos.length > 0) {
          await firstValueFrom(this.playerStatsService.sendPlayerStats(localNuevos));
        }
        if (visitanteNuevos.length > 0) {
          await firstValueFrom(this.playerStatsService.sendPlayerStats(visitanteNuevos));
        }

        this.draftService.eliminarPartido(matchId);
        this.marcarJugadoresGuardados(p);
        p.guardadoAsistencia = true;
        guardados++;
      } catch (error) {
        console.error('Error guardando asistencias', p, error);
        p.error = `No se pudieron guardar las asistencias: ${this.describirErrorHttp(error)}`;
        errores++;
      }
    }

    this.guardandoAsistencias = false;

    const partes: string[] = [];
    if (guardados > 0) partes.push(`${guardados} guardado(s)`);
    if (yaGuardados > 0) partes.push(`${yaGuardados} ya estaban guardados`);
    if (sinAsistentes > 0) partes.push(`${sinAsistentes} sin asistentes detectados`);
    if (errores > 0) partes.push(`${errores} con error`);
    alert(
      `Asistencias: ${partes.length > 0 ? partes.join(', ') : '0 guardados'}.` +
        (errores > 0 ? ' Revisa los partidos marcados.' : '')
    );
  }

  private marcarJugadoresGuardados(p: RevisionPartido): void {
    [p.asistenciaLocal, p.asistenciaVisitante].forEach((lista) => {
      lista.forEach((jugador) => {
        jugador.prellenado = false;
        if (jugador.asistio && this.obtenerParticipanteId(jugador.participants) > 0) {
          jugador.yaRegistrado = true;
        }
      });
    });
  }

  private async obtenerParticipantesRegistrados(matchId: number): Promise<Set<number>> {
    try {
      const stats = await firstValueFrom(
        this.playerStatsService.getPlayerStatsByMatchId(matchId)
      );
      const ids = new Set<number>();
      (stats || []).forEach((stat: any) => {
        const id = this.obtenerParticipanteId(stat?.participants);
        if (id > 0) ids.add(id);
      });
      return ids;
    } catch (error) {
      console.warn('No se pudieron consultar las asistencias existentes.', error);
      return new Set<number>();
    }
  }

  private obtenerParticipanteId(participants: any): number {
    const id = Number(participants?.id ?? participants);
    return Number.isInteger(id) ? id : 0;
  }

  private construirPayloadStats(lista: JugadorAsistencia[], matchId: number): any[] {
    return (lista || [])
      .filter(
        (j) => j.asistio && !j.yaRegistrado && this.obtenerParticipanteId(j.participants) > 0
      )
      .map((j) => ({
        annotations: Number(j.goles) || 0,
        attendance: true,
        matches: matchId,
        participants: j.participants,
        teams: j.teams
      }));
  }
}
