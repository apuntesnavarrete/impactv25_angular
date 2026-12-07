import { Component, OnInit } from '@angular/core';
import { TablaGeneralService } from '../../../service/peticiones/tablageneral/tabla-general.service';
import { CommonModule } from '@angular/common';
import { TablaGeneralLayerComponent } from '../../../components/tablageneralLayer/tablageneral-layer/tablageneral-layer.component';
import { TablaGeneralPosterComponent } from '../../../components/tablageneralLayer/tablageneral-poster/tablageneral-poster.component';
import { BtnDescargarComponent } from '../../../components/utils/btn-descargar/btn-descargar.component';
import { ActivatedRoute } from '@angular/router';
import { TournamentsApiService } from '../../../service/peticiones/torneos/torneos.service';
import { MenuCategoriaComponent } from "../../../menu/menu-categoria/menu-categoria.component";
import { EquiposApiService } from '../../../service/peticiones/teams/teams.service';
import { PartidotorneoService } from '../../../service/peticiones/partidos/partidotorneo.service';
import html2canvas from 'html2canvas';

type ResultadoRacha = 'V' | 'E' | 'D' | 'N';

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
}

@Component({
  selector: 'app-tablageneral',
  standalone: true,
  imports: [CommonModule, TablaGeneralLayerComponent, TablaGeneralPosterComponent, BtnDescargarComponent, MenuCategoriaComponent],
  templateUrl: './tablageneral.component.html',
  styleUrls: ['./tablageneral.component.css']
})
export class TablageneralComponent implements OnInit {
  clasificacion: ClasificacionRow[] = [];
  idTorneo: number | null = null;
  mostrarJson: boolean = false; // 👈 nueva variable
  mostrarTablaSimple: boolean = false;
  liga?: string;
  categoria?: string;
  nombreArchivo: string = 'tabla-general';
  jornada: number | null = null;
  fecha: string = '';
  private partidos: any[] = [];
  private partidosDisponibles = false;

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

          this.obtenerPartidosDelTorneo(id);
          this.obtenerClasificacionFiltrada(id);
        } else {
          console.warn('No se encontró torneo para:', liga, categoria);
        }
      },
      error: (err) => {
        console.error('Error al obtener torneos:', err);
      }
    });
  }

  private obtenerClasificacionFiltrada(idTorneo: number): void {
    this.tablaService.getTablaGeneralById(idTorneo).subscribe({
      next: (data: any) => {
        const filas = data as ClasificacionRow[];
        this.equiposService.getTeamsByTournaments(String(idTorneo)).subscribe({
          next: (equipos: any) => {
            const idsEquiposTorneo = equipos
              .map((e: any) => e.teams?.id)
              .filter((id: any) => id !== undefined && id !== null)
              .map(Number);

            this.clasificacion = filas.filter((item: ClasificacionRow) =>
              idsEquiposTorneo.includes(Number(item.equipoId)) // 👈 compara número con número
            );
            this.aplicarRachas();
          },
          error: (err) => {
            console.warn('No se pudieron obtener los equipos del torneo:', err);
            this.clasificacion = filas;
            this.aplicarRachas();
          }
        });
      },
      error: (err) => {
        console.error('Error al obtener la tabla general:', err);
        this.clasificacion = [];
      }
    });
  }

  private obtenerPartidosDelTorneo(idTorneo: number): void {
    this.partidoService.getMatchesByTorneoId(idTorneo).subscribe({
      next: (partidos: any[]) => {
        this.partidos = Array.isArray(partidos) ? partidos : [];
        this.partidosDisponibles = true;

        if (this.partidos.length === 0) {
          this.aplicarRachas();
          return;
        }

        const jornadas = this.partidos
          .map((partido) => Number(partido.matchday))
          .filter((jornada) => Number.isFinite(jornada));

        if (jornadas.length > 0) {
          this.jornada = Math.max(...jornadas);
        }

        const fechas = this.partidos
          .map((partido) => partido.date)
          .filter((fecha: string) => !!fecha)
          .sort();

        if (fechas.length > 0) {
          const ultimaFecha = new Date(`${fechas[fechas.length - 1]}T00:00:00`);

          if (!Number.isNaN(ultimaFecha.getTime())) {
            ultimaFecha.setDate(ultimaFecha.getDate() + 1);
            this.fecha = this.formatearFecha(ultimaFecha);
          }
        }

        this.aplicarRachas();
      },
      error: (err) => {
        console.warn('No se pudo obtener la jornada/fecha de los partidos:', err);
      }
    });
  }

  private aplicarRachas(): void {
    if (!this.partidosDisponibles || this.clasificacion.length === 0) return;

    const rachas = this.calcularRachas(this.partidos, 5);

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




