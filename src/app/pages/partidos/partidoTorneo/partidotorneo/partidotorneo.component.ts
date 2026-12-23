import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms'; // Necesario para [(ngModel)]
import { TournamentsApiService } from '../../../../service/peticiones/torneos/torneos.service';
import { PartidotorneoService } from '../../../../service/peticiones/partidos/partidotorneo.service';
import { TablaGeneralService } from '../../../../service/peticiones/tablageneral/tabla-general.service';
import { GeminiService } from '../../../../service/gemini/gemini.service';
import { PlayersStadisticsService } from '../../../../service/peticiones/playersStadistics/players-stadistics.service';
import { BtnDescargarComponent } from '../../../../components/utils/btn-descargar/btn-descargar.component';
import { environment } from '../../../../../environments/environment';
import { getTemaLiga, LigaTheme } from '../../../../config/ligas-theme.config';
// 1. IMPORTACIONES NUEVAS


@Component({
  selector: 'app-partidotorneo',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, BtnDescargarComponent], // Importar FormsModule
  templateUrl: './partidotorneo.component.html',
  styleUrls: ['./partidotorneo.component.css']
})
export class PartidotorneoComponent implements OnInit {
  liga?: string;
  categoria?: string;
  idTorneo: number | null = null;
  torneoActual: any = null;
  partidos: any[] = [];
  searchTerm: string = ''; // Campo de búsqueda
  equipoUno: string = '';
  equipoDos: string = '';
  jornadaSeleccionada: number | 'todas' = 'todas';
  mostrarAcciones = true;
  apiruta = environment.baseUrlPublic;
  logoLigaCargado = true;

  // Variables para la narrativa de IA
  narrativaResultado: string = '';
  iaCargandoNarrativa: boolean = false;


  inputTokens = 0;
outputTokens = 0;
totalTokens = 0;
tokensNarrativa: any = null;
metricasNarrativa: any = null;

constructor(
    private route: ActivatedRoute,
    private tournamentService: TournamentsApiService,
    private partidoService: PartidotorneoService,
private playerStatsService: PlayersStadisticsService,

    private tablaGeneralService: TablaGeneralService,
    private geminiService: GeminiService
  ) {}

  ngOnInit(): void {
    this.liga = this.route.snapshot.paramMap.get('liga') ?? undefined;
    this.categoria = this.route.snapshot.paramMap.get('Categoria') ?? undefined;

    if (this.liga && this.categoria) {
      this.tournamentService.getTournamentsByLeagueAndCategory(this.liga, this.categoria).subscribe({
        next: (torneos) => {
          if (torneos.length > 0) {
            const torneoMasReciente = torneos.sort((a, b) => b.idName.localeCompare(a.idName))[0];
            this.torneoActual = torneoMasReciente;
            this.idTorneo = torneoMasReciente.id;

            if (this.idTorneo !== null) {
              this.partidoService.getMatchesByTorneoId(this.idTorneo).subscribe({
                next: (data) => {
                  this.partidos = data;
                  this.seleccionarUltimaJornada();
                },
                error: (err) => console.error('Error al obtener partidos:', err)
              });
            }
          } else {
            console.warn('No se encontró torneo para:', this.liga, this.categoria);
          }
        },
        error: (err) => console.error('Error al obtener torneos:', err)
      });
    } else {
      console.warn('Faltan parámetros de liga o categoría');
    }
  }

  // Método para filtrar partidos según búsqueda
  partidosFiltrados(): any[] {
    const equipo1 = this.equipoUno.toLowerCase();
    const equipo2 = this.equipoDos.toLowerCase();

    return this.partidos
      .filter(p => {
        if (this.jornadaSeleccionada !== 'todas' && Number(p.matchday) !== Number(this.jornadaSeleccionada)) {
          return false;
        }

        const home = p.teamHome.name.toLowerCase();
        const away = p.teamAway.name.toLowerCase();

        if (equipo1 && equipo2) {
          // Solo enfrentamientos exactos entre 2 equipos (en cualquier orden)
          return (
            (home.includes(equipo1) && away.includes(equipo2)) ||
            (home.includes(equipo2) && away.includes(equipo1))
          );
        } else if (equipo1) {
          // Cualquier partido donde esté equipo1
          return home.includes(equipo1) || away.includes(equipo1);
        }

        return true; // si no hay filtro, muestra todos
      })
      .sort((a, b) => b.matchday - a.matchday || Number(b.id) - Number(a.id)); // ordenar por jornada
  }

  jornadasDisponibles(): number[] {
    return Array.from(
      new Set(
        this.partidos
          .map((p: any) => Number(p.matchday))
          .filter((j: number) => !Number.isNaN(j))
      )
    ).sort((a, b) => b - a);
  }

  seleccionarUltimaJornada(): void {
    const jornadas = this.jornadasDisponibles();
    this.jornadaSeleccionada = jornadas.length > 0 ? jornadas[0] : 'todas';
  }

  obtenerNombreTorneo(): string {
    if (!this.torneoActual) return this.categoria || 'Sin torneo';
    return this.torneoActual.idName || this.torneoActual.nombre || this.torneoActual.name || `Torneo ${this.torneoActual.id ?? ''}`.trim();
  }

  obtenerFechaUltimaJornada(): string {
    const jornada = this.obtenerJornadaMostrada();
    if (jornada == null) return 'Sin fecha';

    const fechas = this.partidos
      .filter((p: any) => Number(p.matchday) === Number(jornada) && p.date)
      .map((p: any) => String(p.date).substring(0, 10))
      .sort();

    if (fechas.length === 0) return 'Sin fecha';
    const primera = fechas[0];
    const ultima = fechas[fechas.length - 1];
    return primera === ultima ? primera : `${primera} al ${ultima}`;
  }

  obtenerJornadaMostrada(): number | null {
    if (this.jornadaSeleccionada !== 'todas') return Number(this.jornadaSeleccionada);
    const jornadas = this.jornadasDisponibles();
    return jornadas.length > 0 ? jornadas[0] : null;
  }

  obtenerEtiquetaJornada(): string {
    if (this.jornadaSeleccionada === 'todas') return 'Todas';
    return `Jornada ${this.jornadaSeleccionada}`;
  }

  get temaLiga(): LigaTheme {
    return getTemaLiga(this.liga);
  }

  get estilosTema(): Record<string, string> {
    const t = this.temaLiga;
    return {
      '--liga-header-bg': t.headerBg,
      '--liga-header-text': t.headerText,
      '--liga-header-subtext': t.headerSubtext,
      '--liga-head-bg': t.tableHeadBg,
      '--liga-head-text': t.tableHeadText,
      '--liga-row-alt': t.rowAltBg,
      '--liga-row-hover': t.rowHoverBg,
      '--liga-accent': t.accent,
      '--liga-chip-bg': t.chipBg,
      '--liga-chip-border': t.chipBorder
    };
  }

  get logoLigaUrl(): string | null {
    const logo = this.temaLiga.logo;
    if (!logo) return null;
    if (logo.startsWith('http://') || logo.startsWith('https://')) return logo;
    return `${this.apiruta}/teams/${logo}`;
  }

  onLogoLigaError(): void {
    this.logoLigaCargado = false;
  }

  get inicialesLiga(): string {
    return (this.liga || '?').slice(0, 3).toUpperCase();
  }

  get nombreArchivoCaptura(): string {
    const liga = this.normalizarNombreArchivo(this.liga || 'liga');
    const categoria = this.normalizarNombreArchivo(this.categoria || 'categoria');
    const jornada = this.jornadaSeleccionada === 'todas'
      ? 'todas'
      : `jornada-${this.jornadaSeleccionada}`;
    return `partidos_${liga}_${categoria}_${jornada}`;
  }

  private normalizarNombreArchivo(valor: string): string {
    return valor
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'archivo';
  }

// Lógica reutilizable para extraer el historial de enfrentamientos
  obtenerHistorialEquipos(partido: any) {
    const homeId = partido.teamHome.id;
    const awayId = partido.teamAway.id;

    const resumirPartido = (p: any) => ({
      jornada: p.matchday,
      fecha: p.date,
      local: p.teamHome.name,
      visitante: p.teamAway.name,
      golesLocal: p.localgoals,
      golesVisitante: p.visitangoals,
      resultado: `${p.localgoals}-${p.visitangoals}`
    });

    return {
      historialEquipoLocal: this.partidos.filter(p => p.teamHome.id === homeId || p.teamAway.id === homeId).map(resumirPartido),
      historialEquipoVisitante: this.partidos.filter(p => p.teamHome.id === awayId || p.teamAway.id === awayId).map(resumirPartido)
    };
  }

  generarJsonEquipos(partido: any): void {
    const historial = this.obtenerHistorialEquipos(partido);
    const resultado = {
      partidoActual: {
        jornada: partido.matchday,
        fecha: partido.date,
        local: partido.teamHome.name,
        visitante: partido.teamAway.name,
        resultado: `${partido.localgoals}-${partido.visitangoals}`
      },
      ...historial
    };

    const blob = new Blob([JSON.stringify(resultado, null, 2)], { type: 'application/json' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${partido.teamHome.name}-vs-${partido.teamAway.name}.json`;
    a.click();
    window.URL.revokeObjectURL(url);
  }



// 3. NUEVA FUNCIÓN PARA GENERAR NARRATIVA CON IA
generarNarrativaConIA(partido: any, forzar: boolean = false): void {
    if (!this.idTorneo) {
      alert('No hay un ID de torneo válido disponible.');
      return;
    }

    this.iaCargandoNarrativa = true;
    this.narrativaResultado = '';

    // 1. Pedimos la tabla general
    this.tablaGeneralService.getTablaGeneralById(this.idTorneo).subscribe({
      next: (tablaGeneral: any) => {

        // 2. Pedimos las estadísticas de los jugadores de este partido (asistencias y goles reales)
        this.playerStatsService.getPlayerStatsByMatchId(partido.id).subscribe({
          next: async (estadisticasJugadores: any) => {
            try {
              const nombreLiga = this.liga || 'Liga de Fútbol';

              // Reducimos a lo mínimo que necesita la crónica
              const anotadores = this.construirAnotadores(estadisticasJugadores);
              const firma = this.firmaNarrativa(partido, anotadores);
              const cacheKey = `narrativa_partido_${partido.id}`;

              // 3. Intentar reutilizar la narrativa cacheada
              if (!forzar) {
                const guardada = localStorage.getItem(cacheKey);
                if (guardada) {
                  try {
                    const cache = JSON.parse(guardada);
                    if (cache.firma === firma && cache.narrativa) {
                      this.narrativaResultado = cache.narrativa;
                      this.tokensNarrativa = cache.usageMetadata || null;
                      this.metricasNarrativa = cache.metricas || null;
                      console.log(`[narrativa] reutilizada de caché para el partido ${partido.id}`);
                      this.iaCargandoNarrativa = false;
                      return;
                    }
                  } catch {
                    // caché corrupta: se regenera
                  }
                }
              }

              // Estructuramos el partido actual incluyendo SOLO los anotadores
              const partidoActual = {
                jornada: partido.matchday,
                fecha: partido.date,
                local: partido.teamHome.name,
                visitante: partido.teamAway.name,
                golesLocal: partido.localgoals,
                golesVisitante: partido.visitangoals,
                anotadores: anotadores
              };

              const historialCompleto = this.obtenerHistorialEquipos(partido);
              const historial = {
                local: this.compactarHistorial(historialCompleto.historialEquipoLocal, partido.teamHome.name),
                visitante: this.compactarHistorial(historialCompleto.historialEquipoVisitante, partido.teamAway.name)
              };

              const tabla = {
                local: this.construirTablaCompacta(tablaGeneral, partido.teamHome.id, partido.teamHome.name),
                visitante: this.construirTablaCompacta(tablaGeneral, partido.teamAway.id, partido.teamAway.name)
              };

              console.log(
                '[payload narrativa]',
                `anotadores=${JSON.stringify(anotadores).length} chars`,
                `historial=${JSON.stringify(historial).length} chars`,
                `tabla=${JSON.stringify(tabla).length} chars`
              );

              // 4. Llamamos a Gemini con el payload ya reducido
              const respuesta = await this.geminiService.generarNarrativaPartido(
                nombreLiga,
                partidoActual,
                historial,
                tabla
              );

              this.narrativaResultado = respuesta.narrativa;
              this.tokensNarrativa = respuesta.usageMetadata;
              this.metricasNarrativa = respuesta.metricas || null;

              // TODO: además de cachear en localStorage, persistir esta narrativa en el backend
              // (por ejemplo POST /narrativas por partido) para no depender del navegador.
              localStorage.setItem(cacheKey, JSON.stringify({
                firma,
                narrativa: respuesta.narrativa,
                usageMetadata: respuesta.usageMetadata,
                metricas: respuesta.metricas,
                fecha: new Date().toISOString()
              }));

              const input = respuesta.usageMetadata.promptTokenCount;
              const output = respuesta.usageMetadata.candidatesTokenCount;

              console.log(`Entrada: ${input}`);
              console.log(`Salida: ${output}`);
              console.log(`Total: ${input + output}`);
              console.log(this.tokensNarrativa);
            } catch (error) {
              console.error('Error procesando la narrativa con Gemini:', error);
              alert('Ocurrió un error al generar la narrativa.');
            } finally {
              this.iaCargandoNarrativa = false;
            }
          },
          error: (err: any) => {
            console.error('Error al obtener estadísticas de jugadores:', err);
            alert('No se pudieron obtener los anotadores del partido.');
            this.iaCargandoNarrativa = false;
          }
        });

      },
      error: (err: any) => {
        console.error('Error al obtener la tabla general:', err);
        alert('No se pudo obtener la tabla general.');
        this.iaCargandoNarrativa = false;
      }
    });
  }

  // Solo los jugadores que anotaron, con campos mínimos
  private construirAnotadores(estadisticas: any[]): any[] {
    return (estadisticas || [])
      .filter((s: any) => Number(s?.annotations ?? 0) > 0)
      .map((s: any) => ({
        nombre: s?.participants?.name ?? s?.participants?.nombre ?? 'Jugador',
        goles: Number(s.annotations),
        equipo: s?.teams?.name ?? ''
      }));
  }

  // Últimos partidos, solo rival y marcador desde la perspectiva del equipo
  private compactarHistorial(partidos: any[], nombreEquipo: string, limite: number = 6): any[] {
    return (partidos || []).slice(0, limite).map((p: any) => {
      const esLocal = p.local === nombreEquipo;
      return {
        rival: esLocal ? p.visitante : p.local,
        favor: esLocal ? p.golesLocal : p.golesVisitante,
        contra: esLocal ? p.golesVisitante : p.golesLocal
      };
    });
  }

  // Solo la zona de la tabla alrededor del equipo (1 arriba, equipo, 1 abajo)
  private construirTablaCompacta(tablaGeneral: any[], equipoId: any, nombreEquipo: string, ventana: number = 1): any[] {
    if (!Array.isArray(tablaGeneral) || tablaGeneral.length === 0) return [];

    const idx = tablaGeneral.findIndex((row: any) =>
      (equipoId != null && String(row.equipoId) === String(equipoId)) || row.equipo === nombreEquipo
    );
    if (idx < 0) return [];

    const desde = Math.max(0, idx - ventana);
    const hasta = Math.min(tablaGeneral.length - 1, idx + ventana);
    const filas: any[] = [];
    for (let i = desde; i <= hasta; i++) {
      filas.push({ posicion: i + 1, equipo: tablaGeneral[i].equipo, puntos: tablaGeneral[i].puntos });
    }
    return filas;
  }

  // Firma simple para invalidar la caché si cambia el marcador o los anotadores
  private firmaNarrativa(partido: any, anotadores: any[]): string {
    return `${partido.id}|${partido.localgoals}-${partido.visitangoals}|${anotadores.length}`;
  }

  // Función útil para que copies toda la crónica generada al portapapeles con un clic
  copiarNarrativaCompleta(): void {
    if (!this.narrativaResultado) return;
    navigator.clipboard.writeText(this.narrativaResultado).then(() => {
      alert('¡Crónica copiada al portapapeles!');
    });
  }
}


