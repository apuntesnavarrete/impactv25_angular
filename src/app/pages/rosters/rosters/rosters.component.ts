import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { RostersService } from '../../../service/peticiones/rosters/rosters.service';
import { TournamentsApiService } from '../../../service/peticiones/torneos/torneos.service';
import { GoleadoresService } from '../../../service/peticiones/goleo/goleadores.service';
import { CommonModule } from '@angular/common';
import { environment } from '../../../../environments/environment';
import { FormsModule } from '@angular/forms';
import { BtnDescargarComponent } from "../../../components/utils/btn-descargar/btn-descargar.component";

@Component({
  selector: 'app-rosters',
  templateUrl: './rosters.component.html',
  styleUrls: ['./rosters.component.css'],
  imports: [
    CommonModule, FormsModule
    // otros módulos que uses como FormsModule o RouterModule
    ,
    BtnDescargarComponent
],
})
export class RostersComponent implements OnInit {
  liga?: string;
  categoria?: string;
  idTorneo: string | null = null;
  rostersConEstadisticas: any[] = []; // para mostrarlo en la vista
  apiruta = environment.baseUrlPublic;
  mostrarTabla: boolean = false;
  equipoSeleccionado: string = '';
  filtroJugador: string = ''; // 👈 nuevo filtro
  minAsistencias: number | null = null;
  mostrarAutorizado: boolean = false;
  nombreArchivo: string = 'Registros';

  editandoRosterId: number | null = null;
  dorsalEdit: number | null = null;
  guardando = false;
  eliminandoRosterId: number | null = null;
  mensajeError = '';
  mensajeOk = '';

  constructor(
    private route: ActivatedRoute,
    private rostersService: RostersService,
    private tournamentService: TournamentsApiService,
    private goleadoresService: GoleadoresService
  ) {}

  ngOnInit(): void {
    this.liga = this.route.snapshot.paramMap.get('liga') ?? undefined;
    this.categoria = this.route.snapshot.paramMap.get('Categoria') ?? undefined;

    if (this.liga && this.categoria) {
      this.tournamentService.getTournamentsByLeagueAndCategory(this.liga, this.categoria).subscribe({
        next: (torneos) => {
          if (torneos.length > 0) {
            const torneoMasReciente = torneos.sort((a, b) => b.idName.localeCompare(a.idName))[0];
            this.idTorneo = torneoMasReciente.id;
            const fecha = new Date().toISOString().split('T')[0];
            this.nombreArchivo = `Registros-${this.liga}-${this.categoria}-${fecha}`;
            this.cargarRosters();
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

  cargarRosters(): void {
    if (!this.idTorneo) {
      return;
    }

    this.rostersService.getRostersByIdTournament(this.idTorneo).subscribe({
      next: (rosters) => {
        this.goleadoresService.getGoleadoresByTorneo(+this.idTorneo!).subscribe({
          next: (goleadores) => {
            const rostersConEstadisticas = rosters.map((roster: any) => {
              const nombreJugador = roster.participants.name;
              const idjugador = roster.participants.id;
              const goleador = goleadores.find((g: any) => g.nombre === nombreJugador);

              return {
                rosterId: roster.id,
                participantId: idjugador,
                teamId: roster.teams?.id,
                tournamentsId: roster.tournaments?.id ?? roster.tournaments ?? this.idTorneo,
                typeParticipant: roster.typeParticipant ?? 'Jugador',
                nombre: nombreJugador,
                dorsal: roster.dorsal,
                equipo: roster.teams.name,
                foto: roster.participants.Photo,
                equipoLogo: roster.teams.logo,
                goles: goleador ? goleador.goles : 0,
                asistencias: goleador ? goleador.asistencias : 0
              };
            }).sort((a: { equipo: string; participantId: number; }, b: { equipo: any; participantId: number; }) => {
              const compareEquipos = a.equipo.localeCompare(b.equipo);
              if (compareEquipos !== 0) return compareEquipos;
              return a.participantId - b.participantId;
            });
            this.rostersConEstadisticas = rostersConEstadisticas;
            console.log('Rosters con estadísticas:', rostersConEstadisticas);
          },
          error: (err) => console.error('Error al obtener goleadores:', err)
        });
      },
      error: (err) => console.error('Error al obtener los rosters:', err)
    });
  }

  get rostersFiltrados(): any[] {
    return this.rostersConEstadisticas.filter((item) => {
      const coincideEquipo = this.equipoSeleccionado
        ? item.equipo.toLowerCase().includes(this.equipoSeleccionado.toLowerCase())
        : true;

      const coincideJugador = this.filtroJugador
        ? item.nombre.toLowerCase().includes(this.filtroJugador.toLowerCase()) ||
          item.participantId.toString().includes(this.filtroJugador)
        : true;

      const cumpleAsistencias = this.minAsistencias != null
        ? item.asistencias >= this.minAsistencias
        : true;

      return coincideEquipo && coincideJugador && cumpleAsistencias;
    });
  }

  toggleMostrarAutorizado() {
    this.mostrarAutorizado = !this.mostrarAutorizado;
  }

  iniciarEdicion(item: any): void {
    this.editandoRosterId = item.rosterId;
    this.dorsalEdit = item.dorsal;
    this.mensajeError = '';
    this.mensajeOk = '';
  }

  cancelarEdicion(): void {
    this.editandoRosterId = null;
    this.dorsalEdit = null;
  }

  guardarDorsal(item: any): void {
    if (this.editandoRosterId !== item.rosterId || this.guardando) {
      return;
    }

    const dorsal = Number(this.dorsalEdit);
    if (!Number.isFinite(dorsal) || dorsal < 0) {
      this.mensajeError = 'Dorsal inválido.';
      return;
    }

    const payload = {
      dorsal,
      participants: item.participantId,
      teams: item.teamId,
      tournaments: item.tournamentsId,
      typeParticipant: item.typeParticipant || 'Jugador'
    };

    this.guardando = true;
    this.mensajeError = '';
    this.mensajeOk = '';
    this.rostersService.updateRoster(item.rosterId, payload).subscribe({
      next: () => {
        this.guardando = false;
        this.mensajeOk = `Dorsal actualizado para ${item.nombre}.`;
        this.cancelarEdicion();
        this.cargarRosters();
      },
      error: (err) => {
        this.guardando = false;
        this.mensajeError = 'Error al actualizar el dorsal.';
        console.error('Error al actualizar roster:', err);
      }
    });
  }

  eliminarRoster(item: any): void {
    if (this.guardando || this.eliminandoRosterId !== null) {
      return;
    }

    const confirmado = confirm(`¿Eliminar a ${item.nombre} (${item.equipo}) del plantel? Esto no elimina al jugador.`);
    if (!confirmado) {
      return;
    }

    this.eliminandoRosterId = item.rosterId;
    this.mensajeError = '';
    this.mensajeOk = '';
    this.rostersService.deleteRoster(item.rosterId).subscribe({
      next: () => {
        this.eliminandoRosterId = null;
        this.mensajeOk = `${item.nombre} fue eliminado del plantel.`;
        if (this.editandoRosterId === item.rosterId) {
          this.cancelarEdicion();
        }
        this.cargarRosters();
      },
      error: (err) => {
        this.eliminandoRosterId = null;
        this.mensajeError = 'Error al eliminar del plantel.';
        console.error('Error al eliminar roster:', err);
      }
    });
  }
}

