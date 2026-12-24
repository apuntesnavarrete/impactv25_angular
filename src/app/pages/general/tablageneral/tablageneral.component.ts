import { Component, OnInit } from '@angular/core';
import { TablaGeneralService } from '../../../service/peticiones/tablageneral/tabla-general.service';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin, of } from 'rxjs';
import { catchError, map, tap } from 'rxjs/operators';
import { TablaGeneralLayerComponent } from '../../../components/tablageneralLayer/tablageneral-layer/tablageneral-layer.component';
import { TablaGeneralPosterComponent } from '../../../components/tablageneralLayer/tablageneral-poster/tablageneral-poster.component';
import { BtnDescargarComponent } from '../../../components/utils/btn-descargar/btn-descargar.component';
import { BumpChartComponent } from '../../../components/bump-chart/bump-chart.component';
import { ActivatedRoute } from '@angular/router';
import { TournamentsApiService } from '../../../service/peticiones/torneos/torneos.service';
import { MenuCategoriaComponent } from "../../../menu/menu-categoria/menu-categoria.component";
import { EquiposApiService } from '../../../service/peticiones/teams/teams.service';
import { PartidotorneoService } from '../../../service/peticiones/partidos/partidotorneo.service';
import html2canvas from 'html2canvas';

type ResultadoRacha = 'V' | 'E' | 'D' | 'N';
type OrigenReferencia = 'archivo' | 'local';

interface ClasificacionRow {
  equipoId: number | string;
  equipo: string;
  logo?: string;
  puntos: number;
  goles: number;
  golesRecibidos: number;
  partidosJugados: number;
  partidosGanados: number;
  partidosPerdidos: number;
  partidosGanadosDesempate: number;
  partidosPerdidosDesempate: number;
  partidosEmpatados?: number;
  racha?: ResultadoRacha[];
  movimiento?: number | null;
}

@Component({
  selector: 'app-tablageneral',
  standalone: true,
  imports: [CommonModule, FormsModule, TablaGeneralLayerComponent, TablaGeneralPosterComponent, BtnDescargarComponent, MenuCategoriaComponent, BumpChartComponent],
  templateUrl: './tablageneral.component.html',
  styleUrls: ['./tablageneral.component.css']
})
export class TablageneralComponent implements OnInit {
  clasificacion: ClasificacionRow[] = [];
  tablaAnteriorBackend: ClasificacionRow[] = [];
  idTorneo: number | null = null;
  mostrarJson: boolean = false; // 👈 nueva variable
  mostrarTablaSimple: boolean = false;
  mostrarEvolucion = false;
  liga?: string;
  categoria?: string;
  nombreTorneo = '';
  nombreArchivo: string = 'tabla-general';
  jornada: number | null = null;
  jornadaSeleccionada: number | 'actual' = 'actual';
  jornadasDisponibles: number[] = [];
  cargandoTabla = false;
  fecha: string = '';
  referenciaClasificacion: ClasificacionRow[] = [];
  referenciaNombre = '';
  referenciaGuardadaEn = '';
  referenciaJornada: number | null = null;
  referenciaCargada = false;
  referenciaLocalDisponible = false;
  referenciaOrigen: OrigenReferencia | null = null;
  referenciaMensaje = '';
  referenciaError = '';
  private partidos: any[] = [];
  private partidosDisponibles = false;
  private equiposTorneoIds: number[] | null = null;
  private peticionTablaId = 0;

  constructor(
    private tablaService: TablaGeneralService,
    private tournamentService: TournamentsApiService,
    private route: ActivatedRoute,
    private equiposService: EquiposApiService,
    private partidoService: PartidotorneoService
  ) {}

 toggleJson(): void {
    this.mostrarJson = !this.mostrarJson;
  }

  toggleTablaSimple(): void {
    this.mostrarTablaSimple = !this.mostrarTablaSimple;
  }

  toggleEvolucion(): void {
    this.mostrarEvolucion = !this.mostrarEvolucion;
  }

  getDFG(equipo: ClasificacionRow): number {
    return (equipo.goles ?? 0) - (equipo.golesRecibidos ?? 0);
  }

  descargarTablaSimpleJpg(): void {
    const element = document.getElementById('tabla-simple');
    if (!element) return;

    html2canvas(element, { scale: 2, backgroundColor: '#ffffff', useCORS: true })
      .then(canvas => {
        const link = document.createElement('a');
        link.download = `${this.nombreArchivo}-simple.jpg`;
        link.href = canvas.toDataURL('image/jpeg', 0.95);
        link.click();
      })
      .catch(err => console.error('Error al generar el JPG:', err));
  }

  descargarJson(): void {
    const data = JSON.stringify(this.clasificacion, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = `${this.nombreArchivo}.json`;
    link.href = url;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 100);
  }


  ngOnInit(): void {
    this.liga = this.route.snapshot.paramMap.get('liga') ?? undefined;
    this.categoria = this.route.snapshot.paramMap.get('Categoria') ?? undefined;
    this.fecha = this.formatearFecha(new Date());

    if (this.liga && this.categoria) {
      const fecha = new Date().toISOString().split('T')[0];
      this.nombreArchivo = `tabla-general-${this.liga}-${this.categoria}-${fecha}`;

      this.obtenerTorneoYClasificacion(this.liga, this.categoria);
    } else {
      console.warn('Parámetros de liga o categoría no encontrados en la URL');
    }
  }

  private obtenerTorneoYClasificacion(liga: string, categoria: string): void {
    this.tournamentService.getTournamentsByLeagueAndCategory(liga, categoria).subscribe({
      next: (torneos: any) => {
        if (torneos.length > 0) {
          const torneoMasReciente = torneos.sort((a: any, b: any) =>
            b.idName.localeCompare(a.idName)
          )[0];
          const id = torneoMasReciente.id;
          this.idTorneo = id;
          this.nombreTorneo = torneoMasReciente.idName ?? '';

          this.cargarReferenciaLocal(true);
          this.obtenerPartidosDelTorneo(id);
        } else {
          console.warn('No se encontró torneo para:', liga, categoria);
        }
      },
      error: (err) => {
        console.error('Error al obtener torneos:', err);
      }
    });
  }

  get jornadaMostrada(): number | null {
    return this.jornadaSeleccionada === 'actual' ? this.jornada : this.jornadaSeleccionada;
  }

  cargarTabla(): void {
    if (!this.idTorneo) return;

    const peticionId = ++this.peticionTablaId;
    const jornada = this.jornadaMostrada;
    this.cargandoTabla = true;

    const tabla$ = this.jornadaSeleccionada !== 'actual' && jornada !== null
      ? this.tablaService.getTablaGeneralByIdtorneoAndJornada(this.idTorneo, jornada)
      : this.tablaService.getTablaGeneralById(this.idTorneo);

    const tablaAnterior$ = jornada !== null && jornada > 1
      ? this.tablaService.getTablaGeneralByIdtorneoAndJornada(this.idTorneo, jornada - 1)
      : of([]);

    const equipos$ = this.equiposTorneoIds !== null
      ? of(this.equiposTorneoIds)
      : this.equiposService.getTeamsByTournaments(String(this.idTorneo)).pipe(
          map((equipos: any) => this.extraerIdsEquipos(equipos)),
          tap((ids) => { this.equiposTorneoIds = ids; }),
          catchError((err) => {
            console.warn('No se pudieron obtener los equipos del torneo:', err);
            return of(null);
          })
        );

    forkJoin({ tabla: tabla$, anterior: tablaAnterior$, ids: equipos$ }).subscribe({
      next: ({ tabla, anterior, ids }) => {
        if (peticionId !== this.peticionTablaId) return;

        this.tablaAnteriorBackend = this.filtrarEquipos(anterior as ClasificacionRow[], ids);
        this.clasificacion = this.filtrarEquipos(tabla as ClasificacionRow[], ids);
        this.actualizarFechaDesdePartidos();
        this.nombreArchivo = this.construirNombreArchivo();
        this.aplicarRachas();
        this.aplicarMovimiento();
        this.cargandoTabla = false;
      },
      error: (err) => {
        if (peticionId !== this.peticionTablaId) return;

        console.error('Error al obtener la tabla general:', err);
        this.clasificacion = [];
        this.tablaAnteriorBackend = [];
        this.cargandoTabla = false;
      }
    });
  }

  private extraerIdsEquipos(equipos: any): number[] {
    if (!Array.isArray(equipos)) return [];
    return equipos
      .map((e: any) => e.teams?.id)
      .filter((id: any) => id !== undefined && id !== null)
      .map(Number);
  }

  private filtrarEquipos(
    filas: ClasificacionRow[],
    idsEquiposTorneo: number[] | null
  ): ClasificacionRow[] {
    if (!Array.isArray(filas)) return [];
    if (idsEquiposTorneo === null) return filas;
    return filas.filter((item: ClasificacionRow) =>
      idsEquiposTorneo.includes(Number(item.equipoId))
    );
  }

  private partidosHastaJornada(jornada: number | null): any[] {
    if (jornada === null) return this.partidos;
    return this.partidos.filter((partido) => {
      const matchday = Number(partido.matchday);
      return Number.isFinite(matchday) && matchday <= jornada;
    });
  }

  private actualizarFechaDesdePartidos(): void {
    const partidos = this.partidosHastaJornada(this.jornadaMostrada);
    const fechas = partidos
      .map((partido) => partido.date)
      .filter((fecha: string) => !!fecha)
      .sort();

    if (fechas.length === 0) return;

    const ultimaFecha = new Date(`${fechas[fechas.length - 1]}T00:00:00`);

    if (!Number.isNaN(ultimaFecha.getTime())) {
      ultimaFecha.setDate(ultimaFecha.getDate() + 1);
      this.fecha = this.formatearFecha(ultimaFecha);
    }
  }

  private construirNombreArchivo(): string {
    const fecha = new Date().toISOString().split('T')[0];
    const base = `tabla-general-${this.liga}-${this.categoria}-${fecha}`;
    const jornada = this.jornadaMostrada;

    return jornada !== null && this.jornadaSeleccionada !== 'actual'
      ? `${base}-jornada-${jornada}`
      : base;
  }

  private obtenerPartidosDelTorneo(idTorneo: number): void {
    this.partidoService.getMatchesByTorneoId(idTorneo).subscribe({
      next: (partidos: any[]) => {
        this.partidos = Array.isArray(partidos) ? partidos : [];
        this.partidosDisponibles = true;

        const partidosConResultado = this.partidos.filter(
          (partido) =>
            partido.pointsLocal !== null && partido.pointsLocal !== undefined &&
            partido.pointsVisitan !== null && partido.pointsVisitan !== undefined
        );

        const jornadas = Array.from(
          new Set(
            partidosConResultado
              .map((partido) => Number(partido.matchday))
              .filter((jornada) => Number.isFinite(jornada) && jornada >= 1)
          )
        ).sort((a, b) => a - b);

        this.jornadasDisponibles = [...jornadas].reverse();
        this.jornada = jornadas.length > 0 ? jornadas[jornadas.length - 1] : null;

        if (this.jornadaSeleccionada !== 'actual' && !jornadas.includes(Number(this.jornadaSeleccionada))) {
          this.jornadaSeleccionada = 'actual';
        }

        this.cargarTabla();
      },
      error: (err) => {
        console.warn('No se pudo obtener la jornada/fecha de los partidos:', err);
        this.cargarTabla();
      }
    });
  }

  private aplicarRachas(): void {
    if (!this.partidosDisponibles || this.clasificacion.length === 0) return;

    const rachas = this.calcularRachas(this.partidosHastaJornada(this.jornadaMostrada), 5);

    this.clasificacion = this.clasificacion.map((equipo) => ({
      ...equipo,
      racha: rachas.get(Number(equipo.equipoId)) ?? this.rachaVacia(5)
    }));
  }

  private calcularRachas(partidos: any[], limite: number): Map<number, ResultadoRacha[]> {
    const historial = new Map<number, { fecha: string; id: number; resultado: ResultadoRacha }[]>();

    partidos.forEach((partido) => {
      if (
        partido.pointsLocal === null || partido.pointsLocal === undefined ||
        partido.pointsVisitan === null || partido.pointsVisitan === undefined
      ) {
        return;
      }

      const fecha = partido.date ?? '';
      const id = Number(partido.id) || 0;
      const equipoLocal = Number(partido.teamHome?.id);
      const equipoVisitante = Number(partido.teamAway?.id);

      if (Number.isFinite(equipoLocal)) {
        this.agregarJuego(
          historial,
          equipoLocal,
          fecha,
          id,
          this.resultadoDesdePuntos(Number(partido.pointsLocal))
        );
      }

      if (Number.isFinite(equipoVisitante)) {
        this.agregarJuego(
          historial,
          equipoVisitante,
          fecha,
          id,
          this.resultadoDesdePuntos(Number(partido.pointsVisitan))
        );
      }
    });

    const rachas = new Map<number, ResultadoRacha[]>();

    historial.forEach((juegos, equipoId) => {
      juegos.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id - b.id);

      const ultimos = juegos.slice(-limite).map((juego) => juego.resultado);
      const relleno = this.rachaVacia(Math.max(0, limite - ultimos.length));

      rachas.set(equipoId, [...relleno, ...ultimos]);
    });

    return rachas;
  }

  private agregarJuego(
    historial: Map<number, { fecha: string; id: number; resultado: ResultadoRacha }[]>,
    equipoId: number,
    fecha: string,
    id: number,
    resultado: ResultadoRacha
  ): void {
    const juegos = historial.get(equipoId) ?? [];
    juegos.push({ fecha, id, resultado });
    historial.set(equipoId, juegos);
  }

  private resultadoDesdePuntos(puntos: number): ResultadoRacha {
    if (puntos === 3) return 'V';
    if (puntos === 0) return 'D';
    return 'E';
  }

  private rachaVacia(cantidad: number): ResultadoRacha[] {
    return Array.from({ length: cantidad }, () => 'N' as ResultadoRacha);
  }

  cargarReferenciaLocal(silent = false): void {
    if (!this.idTorneo) return;

    this.referenciaMensaje = '';
    this.referenciaError = '';

    const key = this.getReferenciaKey();
    let raw: string | null = null;

    try {
      raw = localStorage.getItem(key);
    } catch (err) {
      this.referenciaLocalDisponible = false;
      if (!silent) this.referenciaError = 'No se pudo acceder al almacenamiento local.';
      console.warn('No se pudo acceder al almacenamiento local:', err);
      return;
    }

    if (!raw) {
      this.referenciaLocalDisponible = false;
      if (!silent) this.referenciaError = 'No hay una referencia guardada para esta tabla.';
      return;
    }

    try {
      const parsed = JSON.parse(raw);
      const clasificacion = Array.isArray(parsed) ? parsed : parsed?.clasificacion;

      if (!Array.isArray(clasificacion) || clasificacion.length === 0) {
        throw new Error('Formato inválido');
      }

      this.referenciaClasificacion = clasificacion as ClasificacionRow[];
      this.referenciaNombre = parsed?.nombre || 'Referencia guardada';
      this.referenciaGuardadaEn = this.fechaReferenciaValida(parsed?.guardadaEn);
      this.referenciaJornada = this.normalizarJornadaReferencia(parsed?.jornada);
      this.referenciaOrigen = 'local';
      this.referenciaCargada = true;
      this.referenciaLocalDisponible = true;

      this.aplicarMovimiento();

      if (!silent) {
        this.referenciaMensaje = 'Referencia guardada cargada.';
      }
    } catch (err) {
      this.referenciaLocalDisponible = false;

      try {
        localStorage.removeItem(key);
      } catch {
        // Sin acción: la referencia inválida no se pudo eliminar.
      }

      if (!silent) {
        this.referenciaError = 'La referencia guardada no tiene un formato válido.';
      }

      console.warn('No se pudo cargar la referencia local:', err);
    }
  }

  guardarReferenciaLocal(): void {
    if (!this.idTorneo || this.clasificacion.length === 0) return;

    this.referenciaMensaje = '';
    this.referenciaError = '';

    const referencia = {
      nombre: this.nombreReferenciaActual(),
      guardadaEn: new Date().toISOString(),
      liga: this.liga,
      categoria: this.categoria,
      idTorneo: this.idTorneo,
      jornada: this.jornadaMostrada,
      fecha: this.fecha,
      clasificacion: this.sinMovimiento(this.clasificacion)
    };

    try {
      localStorage.setItem(this.getReferenciaKey(), JSON.stringify(referencia));
      this.referenciaLocalDisponible = true;
      this.referenciaMensaje = 'Tabla actual guardada como referencia para la próxima comparación.';
    } catch (err) {
      this.referenciaError = 'No se pudo guardar la referencia en el almacenamiento local.';
      console.warn('No se pudo guardar la referencia local:', err);
    }
  }

  cargarReferenciaDesdeArchivo(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];

    if (!file) return;

    this.referenciaMensaje = '';
    this.referenciaError = '';

    file.text()
      .then((texto) => {
        try {
          const parsed = JSON.parse(texto);
          const clasificacion = Array.isArray(parsed) ? parsed : parsed?.clasificacion;

          if (!Array.isArray(clasificacion) || clasificacion.length === 0) {
            throw new Error('Formato inválido');
          }

          const filasValidas = clasificacion.every(
            (equipo: any) => equipo && equipo.equipoId !== null && equipo.equipoId !== undefined
          );

          if (!filasValidas) {
            throw new Error('Faltan equipoId');
          }

          this.referenciaClasificacion = clasificacion as ClasificacionRow[];
          this.referenciaNombre = parsed?.nombre || file.name;
          this.referenciaGuardadaEn =
            this.fechaReferenciaValida(parsed?.guardadaEn) ||
            new Date(file.lastModified || Date.now()).toISOString();
          this.referenciaJornada = this.normalizarJornadaReferencia(parsed?.jornada);
          this.referenciaOrigen = 'archivo';
          this.referenciaCargada = true;
          this.referenciaError = '';

          this.aplicarMovimiento();

          const guardada = this.persistirReferenciaCargada();
          this.referenciaMensaje = guardada
            ? 'Tabla anterior cargada y guardada localmente.'
            : 'Tabla anterior cargada para esta comparación.';
        } catch (err) {
          this.referenciaError = 'El archivo no es un JSON de tabla general válido.';
          console.warn('No se pudo interpretar el JSON de referencia:', err);
        } finally {
          input.value = '';
        }
      })
      .catch((err) => {
        this.referenciaError = 'No se pudo leer el archivo.';
        input.value = '';
        console.warn('No se pudo leer el archivo de referencia:', err);
      });
  }

  limpiarComparacion(): void {
    this.referenciaClasificacion = [];
    this.referenciaNombre = '';
    this.referenciaGuardadaEn = '';
    this.referenciaJornada = null;
    this.referenciaCargada = false;
    this.referenciaOrigen = null;
    this.referenciaError = '';
    this.referenciaMensaje = '';

    this.aplicarMovimiento();
  }

  borrarReferenciaLocal(): void {
    if (!this.idTorneo) return;

    this.referenciaMensaje = '';
    this.referenciaError = '';

    try {
      localStorage.removeItem(this.getReferenciaKey());
      this.referenciaLocalDisponible = false;

      if (this.referenciaOrigen === 'local') {
        this.limpiarComparacion();
      }

      this.referenciaMensaje = 'Referencia guardada eliminada.';
    } catch (err) {
      this.referenciaError = 'No se pudo eliminar la referencia guardada.';
      console.warn('No se pudo borrar la referencia local:', err);
    }
  }

  private aplicarMovimiento(): void {
    if (this.clasificacion.length === 0) return;

    const tablaReferencia = this.referenciaCargada && this.referenciaClasificacion.length > 0
      ? this.referenciaClasificacion
      : this.tablaAnteriorBackend;

    const posicionesAnteriores = this.construirPosiciones(tablaReferencia);

    this.clasificacion = this.clasificacion.map((equipo, index) => {
      const key = equipo.equipoId === null || equipo.equipoId === undefined
        ? ''
        : String(equipo.equipoId);
      const posicionAnterior = key ? posicionesAnteriores.get(key) : undefined;
      const movimiento = posicionAnterior === undefined
        ? null
        : posicionAnterior - (index + 1);

      return { ...equipo, movimiento };
    });
  }

  private construirPosiciones(clasificacion: ClasificacionRow[]): Map<string, number> {
    const posiciones = new Map<string, number>();

    clasificacion.forEach((equipo, index) => {
      if (equipo.equipoId === null || equipo.equipoId === undefined) return;

      const key = String(equipo.equipoId);
      if (!key || posiciones.has(key)) return;

      posiciones.set(key, index + 1);
    });

    return posiciones;
  }

  private persistirReferenciaCargada(): boolean {
    if (!this.idTorneo) return false;

    const referencia = {
      nombre: this.referenciaNombre,
      guardadaEn: this.referenciaGuardadaEn,
      liga: this.liga,
      categoria: this.categoria,
      idTorneo: this.idTorneo,
      jornada: this.referenciaJornada,
      fecha: this.fecha,
      clasificacion: this.sinMovimiento(this.referenciaClasificacion)
    };

    try {
      localStorage.setItem(this.getReferenciaKey(), JSON.stringify(referencia));
      this.referenciaLocalDisponible = true;
      return true;
    } catch (err) {
      console.warn('No se pudo guardar la referencia cargada:', err);
      return false;
    }
  }

  private getReferenciaKey(): string {
    return `tabla-general-ref-${this.liga ?? ''}-${this.categoria ?? ''}-${this.idTorneo ?? ''}`;
  }

  private nombreReferenciaActual(): string {
    const partes: string[] = [];

    if (this.jornadaMostrada) partes.push(`Jornada ${this.jornadaMostrada}`);
    if (this.fecha) partes.push(this.fecha);

    return partes.length > 0 ? partes.join(' · ') : 'Referencia guardada';
  }

  private fechaReferenciaValida(valor: any): string {
    return typeof valor === 'string' && !Number.isNaN(new Date(valor).getTime()) ? valor : '';
  }

  private normalizarJornadaReferencia(valor: any): number | null {
    const jornada = Number(valor);
    return Number.isFinite(jornada) && jornada > 0 ? jornada : null;
  }

  private sinMovimiento(clasificacion: ClasificacionRow[]): ClasificacionRow[] {
    return clasificacion.map((equipo) => {
      const copia = { ...equipo };
      delete copia.movimiento;
      return copia;
    });
  }

  private formatearFecha(fecha: string | Date): string {
    const date = fecha instanceof Date ? fecha : new Date(`${fecha}T00:00:00`);
    if (Number.isNaN(date.getTime())) return '';

    const meses = [
      'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
      'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
    ];

    return `${date.getDate()}-${meses[date.getMonth()]}-${date.getFullYear()}`;
  }
}




