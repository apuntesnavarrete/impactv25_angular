import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { PartidotorneoService } from '../../../service/peticiones/partidos/partidotorneo.service';
import { CommonModule } from '@angular/common';
import { RostersService } from '../../../service/peticiones/rosters/rosters.service';
import { TournamentsApiService } from '../../../service/peticiones/torneos/torneos.service';
import { FormsModule } from '@angular/forms';
import { environment } from '../../../../environments/environment';
import { PlayersStadisticsService } from '../../../service/peticiones/playersStadistics/players-stadistics.service';
import { GeminiService } from '../../../service/gemini/gemini.service';
import {
  DraftPartidoPapeleta,
  PapeletasDraftService
} from '../../../service/papeletas/papeletas-draft.service';

@Component({
  selector: 'app-players-stadistics',
  imports: [CommonModule, FormsModule],
  templateUrl: './players-stadistics.component.html',
  styleUrl: './players-stadistics.component.css'
})
export class PlayersStadisticsComponent implements OnInit {
  idpartido?: string;
  idtorneo?: number; // ahora es tipo número
  matchData: any;
  teamHome: any;
  teamAway: any;
  rostersTeamHome: any[] = [];
  rostersTeamAway: any[] = [];
  liga?: string;
  categoria?: string;
  torneo = '';
formularioHomeCompletado = false;
formularioAwayCompletado = false;
manualJsonInput: string = '';  // para guardar el texto del JSON
manualJsonError: string = '';  // para mostrar errores

tokensEntrada: number = 0;
tokensSalida: number = 0;
tokensTotales: number = 0;
metricasCedula: any = null;

// 2. Variables nuevas para el prototipo de IA
  imagenCedula: File | null = null;
  iaCargando = false;
  discrepanciasIA: string[] = [];
// Define estas variables en tu componente
discrepanciasLocal: string[] = [];
discrepanciasVisitante: string[] = [];
discrepanciasGenerales: string[] = [];
prellenadoDesdePapeletas = false;
discrepanciasPapeletas: string[] = [];
private draftPartido: DraftPartidoPapeleta | null = null;

editandoRosterId: number | null = null;
dorsalEdit: number | null = null;
guardandoDorsal = false;
mensajeDorsalOk = '';
mensajeDorsalError = '';
  

  constructor(
    private route: ActivatedRoute,
    private partidoService: PartidotorneoService,
    private rostersService: RostersService,
    private tournamentService: TournamentsApiService,
    private playerStatsService: PlayersStadisticsService,
    private geminiService: GeminiService,
    private draftService: PapeletasDraftService
  ) {}

  ngOnInit(): void {
    this.idpartido = this.route.snapshot.paramMap.get('idpartido') ?? undefined;
    this.liga = this.route.snapshot.paramMap.get('liga') ?? undefined;
    this.categoria = this.route.snapshot.paramMap.get('Categoria') ?? undefined;

    if (this.categoria) {
      this.torneo = this.categoria.charAt(0).toUpperCase() + this.categoria.slice(1);
    }

    const idPartido = Number(this.idpartido);
    if (Number.isInteger(idPartido) && idPartido > 0) {
      this.draftPartido = this.draftService.obtenerPartido(idPartido);
      this.discrepanciasPapeletas = [...(this.draftPartido?.discrepancias || [])];
    }

    if (!this.idpartido) {
      console.warn('Parámetro idpartido no encontrado en la URL');
      return;
    }

    this.loadMatch();
  }


// 4. Nueva función para capturar el archivo de imagen
  onCedulaSelected(event: any) {
    this.imagenCedula = event.target.files[0];
  }

  // 5. Función principal que conecta la IA con tus listas de datos
  async procesarCedulaConIA() {
    if (!this.imagenCedula) {
      alert('Por favor selecciona una imagen de la cédula primero.');
      return;
    }

    this.iaCargando = true;
    this.discrepanciasIA = [];
    

    // Empaquetamos la información que ya descargaste de tu backend para pasársela a Gemini
    const datosDeControl = {
      nombreLocal: this.teamHome?.name || 'Local',
      nombreVisitante: this.teamAway?.name || 'Visitante',
      rosterLocal: this.rostersTeamHome.map(j => ({ id: j.participants.id, nombre: j.participants.name, dorsal: j.participants.dorsal || j.dorsal })),
      rosterVisitante: this.rostersTeamAway.map(j => ({ id: j.participants.id, nombre: j.participants.name, dorsal: j.participants.dorsal || j.dorsal }))
    };

   try {
      const respuestaIA = await this.geminiService.procesarCedulaConImagen(this.imagenCedula, datosDeControl);
      
      // Guardamos las discrepancias para mostrarlas en la interfaz
this.discrepanciasLocal = respuestaIA.discrepanciasLocal || [];
this.discrepanciasVisitante = respuestaIA.discrepanciasVisitante || [];
this.discrepanciasGenerales = respuestaIA.discrepanciasGenerales || [];

// 🔹 AQUÍ ASIGNAMOS LOS TOKENS DESDE LA RESPUESTA
    this.tokensEntrada = respuestaIA.usageMetadata?.promptTokenCount || 0;
    this.tokensSalida = respuestaIA.usageMetadata?.candidatesTokenCount || 0;
    this.tokensTotales = respuestaIA.usageMetadata?.totalTokenCount || 0;
    this.metricasCedula = respuestaIA.metricas || null;

      // 🔹 AUTO-RELLENADO INTELIGENTE Y DINÁMICO:
      
      // 1. Procesar Equipo Local
      if (respuestaIA.jugadoresLocal && Array.isArray(respuestaIA.jugadoresLocal)) {
        this.rostersTeamHome.forEach(jugador => {
          if (jugador.yaRegistrado) return;
          const matchIA = respuestaIA.jugadoresLocal.find((j: any) => j.id === jugador.participants.id);
          if (matchIA) {
            jugador.asistio = matchIA.asistio;
            jugador.goles = matchIA.goles || 0;
          } else {
            jugador.asistio = false;
            jugador.goles = 0;
          }
          jugador.prellenado = true;
        });
      }

      // 2. Procesar Equipo Visitante
      if (respuestaIA.jugadoresVisitante && Array.isArray(respuestaIA.jugadoresVisitante)) {
        this.rostersTeamAway.forEach(jugador => {
          if (jugador.yaRegistrado) return;
          const matchIA = respuestaIA.jugadoresVisitante.find((j: any) => j.id === jugador.participants.id);
          if (matchIA) {
            jugador.asistio = matchIA.asistio;
            jugador.goles = matchIA.goles || 0;
          } else {
            jugador.asistio = false;
            jugador.goles = 0;
          }
          jugador.prellenado = true;
        });
      }

      alert('¡Cédula procesada con éxito! Se han pre-llenado las asistencias y los goles detectados.');

    } catch (error) {
      console.error("Error al procesar con IA en el componente:", error);
      alert('Ocurrió un error al analizar la imagen con la IA.');
    } finally {
      this.iaCargando = false;
    }
  }





  loadMatch() {
    if (!this.idpartido) return;

    const id = parseInt(this.idpartido, 10);
    if (!Number.isInteger(id) || id <= 0) return;

    this.partidoService.getMatch(id).subscribe({
      next: (data) => {
        const match = Array.isArray(data) ? data[0] : data;
        if (!match) {
          console.warn('⚠️ El partido no tiene datos válidos');
          return;
        }

        this.matchData = match;
        this.teamHome = match.teamHome;
        this.teamAway = match.teamAway;

        console.log('🏠 Team Home:', this.teamHome?.id);
        console.log('🚌 Team Away:', this.teamAway?.id);

        const torneoId = this.extraerTorneoId(match);
        if (torneoId) {
          this.idtorneo = torneoId;
          this.cargarEstadisticasYPlantillas(id);
          return;
        }

        this.resolverTorneoPorCategoria(() => this.cargarEstadisticasYPlantillas(id));
      },
      error: (err) => {
        console.error('Error fetching match', err);
      }
    });
  }

  private extraerTorneoId(match: any): number | undefined {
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

  private resolverTorneoPorCategoria(onListo: () => void): void {
    if (!this.liga || !this.categoria) {
      console.warn('No se pudo determinar el torneo del partido.');
      return;
    }

    this.tournamentService.getTournamentsByLeagueAndCategory(this.liga, this.categoria).subscribe({
      next: (torneos) => {
        const lista = Array.isArray(torneos) ? torneos : [];
        if (lista.length === 0) {
          console.warn('No se encontró torneo para:', this.liga, this.categoria);
          return;
        }

        const torneoMasReciente = [...lista].sort((a, b) =>
          String(b?.idName ?? '').localeCompare(String(a?.idName ?? ''))
        )[0];
        const idTorneo = Number(torneoMasReciente?.id);
        if (!Number.isInteger(idTorneo) || idTorneo <= 0) {
          console.warn('El torneo encontrado no tiene un ID válido:', torneoMasReciente);
          return;
        }

        this.idtorneo = idTorneo;
        onListo();
      },
      error: (err) => {
        console.error('Error al obtener torneos:', err);
      }
    });
  }

  private cargarEstadisticasYPlantillas(id: number): void {
    if (!this.idtorneo) return;

    this.playerStatsService.getPlayerStatsByMatchId(id).subscribe({
      next: (stats) => {
        const registrados = new Map<number, any>();
        (stats || []).forEach((stat: any) => {
          const pid = Number(stat.participants?.id ?? stat.participants);
          if (!Number.isNaN(pid)) {
            registrados.set(pid, stat);
          }
        });
        this.loadRosters(registrados);
      },
      error: (err) => {
        console.error('Error cargando estadísticas existentes:', err);
        this.loadRosters(new Map<number, any>());
      }
    });
  }

  private loadRosters(registrados: Map<number, any>) {
    if (!this.idtorneo || !this.teamHome || !this.teamAway) return;

    this.rostersService.getRostersByTournamentAndTeam(this.idtorneo, this.teamHome.id).subscribe({
      next: (data) => {
        const rosters = data
          .sort((a: { participants: { id: number; }; }, b: { participants: { id: number; }; }) => a.participants.id - b.participants.id)
          .map((jugador: any) => this.aplicarEstadoRegistrado(jugador, registrados));
        this.rostersTeamHome = this.aplicarDraftPapeletas(rosters, 'local');
        console.log('👕 Rosters Home (ordenados):', this.rostersTeamHome);
      },
      error: (err) => {
        console.error('❌ Error cargando rosters Home:', err);
      }
    });

    this.rostersService.getRostersByTournamentAndTeam(this.idtorneo, this.teamAway.id).subscribe({
      next: (data) => {
        const rosters = data
          .sort((a: { participants: { id: number; }; }, b: { participants: { id: number; }; }) => a.participants.id - b.participants.id)
          .map((jugador: any) => this.aplicarEstadoRegistrado(jugador, registrados));
        this.rostersTeamAway = this.aplicarDraftPapeletas(rosters, 'visitante');
        console.log('👕 Rosters Away (ordenados):', this.rostersTeamAway);
      },
      error: (err) => {
        console.error('❌ Error cargando rosters Away:', err);
      }
    });
  }

  private aplicarDraftPapeletas(
    lista: any[],
    lado: 'local' | 'visitante'
  ): any[] {
    const draft = this.draftPartido;
    if (!draft) return lista;

    const guardado = lado === 'local' ? draft.localGuardado : draft.visitanteGuardado;
    if (guardado) return lista;

    const datos = lado === 'local' ? draft.local : draft.visitante;
    if (!Array.isArray(datos) || datos.length === 0) return lista;

    let aplicado = false;
    const resultado = lista.map((jugador) => {
      if (jugador.yaRegistrado) return jugador;

      const pid = Number(jugador.participants?.id ?? jugador.participants);
      const dato = datos.find((item) => Number(item.id) === pid);
      if (!dato) return jugador;

      aplicado = true;
      return {
        ...jugador,
        asistio: Boolean(dato.asistio),
        goles: Number(dato.goles) || 0,
        prellenado: true
      };
    });

    if (aplicado) {
      this.prellenadoDesdePapeletas = true;
    }

    return resultado;
  }

  private aplicarEstadoRegistrado(jugador: any, registrados: Map<number, any>) {
    const pid = Number(jugador.participants?.id ?? jugador.participants);
    const existente = registrados.get(pid);
    if (existente) {
      return {
        ...jugador,
        asistio: true,
        goles: Number(existente.annotations ?? 0),
        yaRegistrado: true
      };
    }
    return {
      ...jugador,
      yaRegistrado: false
    };
  }

  iniciarEdicionDorsal(jugador: any): void {
    this.editandoRosterId = jugador?.id ?? null;
    this.dorsalEdit = jugador?.dorsal ?? null;
    this.mensajeDorsalOk = '';
    this.mensajeDorsalError = '';
  }

  cancelarEdicionDorsal(): void {
    this.editandoRosterId = null;
    this.dorsalEdit = null;
  }

  guardarDorsal(jugador: any): void {
    if (this.guardandoDorsal || this.editandoRosterId !== jugador?.id) {
      return;
    }

    const dorsal = Number(this.dorsalEdit);
    if (!Number.isFinite(dorsal) || dorsal < 0) {
      this.mensajeDorsalError = 'Dorsal inválido.';
      return;
    }

    const tournaments = this.idtorneo ?? jugador?.tournaments?.id ?? jugador?.tournaments;
    const teams = jugador?.teams?.id ?? jugador?.teams;
    const participants = jugador?.participants?.id ?? jugador?.participants;
    if (!tournaments || !teams || !participants) {
      this.mensajeDorsalError = 'No se pudo actualizar el dorsal (faltan datos del roster).';
      return;
    }

    const payload = {
      dorsal,
      participants,
      teams,
      tournaments,
      typeParticipant: jugador?.typeParticipant || 'Jugador'
    };

    this.guardandoDorsal = true;
    this.mensajeDorsalError = '';
    this.mensajeDorsalOk = '';
    this.rostersService.updateRoster(jugador.id, payload).subscribe({
      next: () => {
        jugador.dorsal = dorsal;
        this.guardandoDorsal = false;
        this.mensajeDorsalOk = `Dorsal actualizado para ${jugador?.participants?.name ?? 'el jugador'}.`;
        this.cancelarEdicionDorsal();
      },
      error: (err) => {
        this.guardandoDorsal = false;
        this.mensajeDorsalError = 'Error al actualizar el dorsal.';
        console.error('Error al actualizar dorsal del roster:', err);
      }
    });
  }

  private marcarDraftGuardado(lado: 'local' | 'visitante'): void {
    const id = Number(this.idpartido);
    if (!Number.isInteger(id) || id <= 0) return;

    this.draftService.marcarLadoGuardado(id, lado);
    this.draftPartido = this.draftService.obtenerPartido(id);

    if (!this.draftPartido) {
      this.prellenadoDesdePapeletas = false;
      this.discrepanciasPapeletas = [];
    }
  }


submitHomeForm() {
  const seleccionados = this.rostersTeamHome.filter(j => j.asistio && !j.yaRegistrado);
  if (seleccionados.length === 0) {
    alert('No hay jugadores nuevos para registrar en el equipo local.');
    return;
  }

  const filteredArray = seleccionados.map(j => ({
    annotations: Number(j.goles) || 0,
    attendance: true,
    matches: this.matchData.id,
    participants: j.participants,
    teams: j.teams
  }));

  this.playerStatsService.sendPlayerStats(filteredArray).subscribe({
    next: () => {
      seleccionados.forEach(j => j.yaRegistrado = true);
      this.rostersTeamHome.forEach(j => j.prellenado = false);
      this.marcarDraftGuardado('local');
      alert(`${filteredArray.length} jugadores registrados correctamente (local).`);
      this.formularioHomeCompletado = true;
    },
    error: (err) => {
      console.error('❌ Error enviando datos:', err);
      alert('Error al registrar asistencia local');
    }
  });
}

submitAwayForm() {
  const seleccionados = this.rostersTeamAway.filter(j => j.asistio && !j.yaRegistrado);
  if (seleccionados.length === 0) {
    alert('No hay jugadores nuevos para registrar en el equipo visitante.');
    return;
  }

  const filteredArray = seleccionados.map(j => ({
    annotations: Number(j.goles) || 0,
    attendance: true,
    matches: this.matchData.id,
    participants: j.participants,
    teams: j.teams
  }));

  this.playerStatsService.sendPlayerStats(filteredArray).subscribe({
    next: () => {
      seleccionados.forEach(j => j.yaRegistrado = true);
      this.rostersTeamAway.forEach(j => j.prellenado = false);
      this.marcarDraftGuardado('visitante');
      alert(`${filteredArray.length} jugadores registrados correctamente (visitante).`);
      this.formularioAwayCompletado = true;
    },
    error: (err) => {
      console.error('❌ Error enviando datos:', err);
      alert('Error al registrar asistencia visitante');
    }
  });
}

get todosMarcadosHome(): boolean {
  const pendientes = this.rostersTeamHome.filter(j => !j.yaRegistrado);
  return pendientes.length > 0 && pendientes.every(j => j.asistio);
}

get todosMarcadosAway(): boolean {
  const pendientes = this.rostersTeamAway.filter(j => !j.yaRegistrado);
  return pendientes.length > 0 && pendientes.every(j => j.asistio);
}

toggleAsistenciaHome(): void {
  const marcar = !this.todosMarcadosHome;
  this.rostersTeamHome.forEach(j => {
    if (!j.yaRegistrado) j.asistio = marcar;
  });
}

toggleAsistenciaAway(): void {
  const marcar = !this.todosMarcadosAway;
  this.rostersTeamAway.forEach(j => {
    if (!j.yaRegistrado) j.asistio = marcar;
  });
}

get countAsistentesHome(): number {
  return this.rostersTeamHome.filter(j => j.asistio).length;
}

get totalGolesHome(): number {
  return this.rostersTeamHome
    .filter(j => j.asistio)
    .reduce((sum, j) => sum + (Number(j.goles) || 0), 0);
}

get countRegistradosHome(): number {
  return this.rostersTeamHome.filter(j => j.yaRegistrado).length;
}

get countPendientesHome(): number {
  return this.rostersTeamHome.filter(j => j.asistio && !j.yaRegistrado).length;
}

get countAsistentesAway(): number {
  return this.rostersTeamAway.filter(j => j.asistio).length;
}

get totalGolesAway(): number {
  return this.rostersTeamAway
    .filter(j => j.asistio)
    .reduce((sum, j) => sum + (Number(j.goles) || 0), 0);
}

get countRegistradosAway(): number {
  return this.rostersTeamAway.filter(j => j.yaRegistrado).length;
}

get countPendientesAway(): number {
  return this.rostersTeamAway.filter(j => j.asistio && !j.yaRegistrado).length;
}

get golesRestantesHome(): number {
  if (!this.matchData) return 0;
  const totalForm = this.totalGolesHome;
  const matchGoals = this.matchData.localgoals || 0;
  return matchGoals - totalForm; // positive if faltan goles, negative if sobra
}

get golesRestantesAway(): number {
  if (!this.matchData) return 0;
  const totalForm = this.totalGolesAway;
  const matchGoals = this.matchData.visitangoals || 0;
  return matchGoals - totalForm;
}

sendManualJson() {
  if (!this.matchData?.id) {
    this.manualJsonError = '❌ No hay partido cargado.';
    return;
  }

  try {
    const parsed = JSON.parse(this.manualJsonInput);

    if (!Array.isArray(parsed)) {
      this.manualJsonError = 'El JSON debe ser un arreglo ([]) de objetos.';
      return;
    }

    // 🔹 Inyectar el campo "matches" en cada objeto
    const readyData = parsed.map(obj => ({
      ...obj,
      matches: this.matchData.id
    }));

    console.log('✅ Enviando datos transformados:', readyData);

    this.playerStatsService.sendPlayerStats(readyData).subscribe({
      next: () => {
        alert(`✅ ${readyData.length} registros enviados correctamente.`);
        this.manualJsonInput = '';
        this.manualJsonError = '';
      },
      error: (err) => {
        console.error('❌ Error enviando JSON manual:', err);
        this.manualJsonError = 'Error al enviar al backend.';
      }
    });
  } catch (error: any) {
    this.manualJsonError = '❌ Error parseando el JSON: ' + error.message;
  }
}

copiarTodasLasDiscrepancias(lista: string[], titulo: string): void {
  if (lista.length === 0) return;
  
  // Juntamos todos los elementos con un salto de línea
  const textoCompleto = `${titulo}:\n` + lista.map(item => `• ${item}`).join('\n');
  
  navigator.clipboard.writeText(textoCompleto).then(() => {
    alert(`¡Todas las discrepancias de "${titulo}" copiadas!`);
  }).catch(err => {
    console.error('Error al copiar: ', err);
  });
}

eliminarDiscrepancia(lista: string[], index: number): void {
  lista.splice(index, 1);
}

}

