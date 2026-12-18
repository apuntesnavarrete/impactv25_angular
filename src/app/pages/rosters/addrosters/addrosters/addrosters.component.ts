import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { TournamentsApiService } from '../../../../service/peticiones/torneos/torneos.service';
import { EquiposApiService } from '../../../../service/peticiones/teams/teams.service';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RostersService } from '../../../../service/peticiones/rosters/rosters.service';
import { JugadoresApiService } from '../../../../service/peticiones/jugadores-api.service';
import { JugadoresComponent } from "../../../jugadores/jugadores.component";

@Component({
  selector: 'app-addrosters',
  imports: [CommonModule, ReactiveFormsModule, JugadoresComponent],
  templateUrl: './addrosters.component.html',
  styleUrl: './addrosters.component.css'
})
export class AddrostersComponent implements OnInit {
  liga?: string;
  categoria?: string;
  idTorneo: number | null = null;
  teams: any[] = []; // se llena con los equipos del torneo
  form!: FormGroup;
  rosters: any[] = [];
  playerExistsMessage: string = '';
  jugadorNuevoInfo: any = null; // Para mostrar los datos si no existe en rosters
  rosterExistente: any = null;
  searchJugador: string = '';
  successMessage: string = '';
  errorMessage: string = '';
  eliminando = false;

  constructor(
    private fb: FormBuilder,
    private route: ActivatedRoute,
    private tournamentService: TournamentsApiService,
    private equiposService: EquiposApiService,
    private rostersService: RostersService,
    private jugadoresApiService: JugadoresApiService
  ) {}

  ngOnInit(): void {
    this.liga = this.route.snapshot.paramMap.get('liga') ?? undefined;
    this.categoria = this.route.snapshot.paramMap.get('Categoria') ?? undefined;

    this.form = this.fb.group({
      team: [null],
      jugador: [null],
      dorsal: [null]
    });

    this.form.get('jugador')?.valueChanges.subscribe(jugadorId => {
      const idNum = Number(jugadorId);
      this.searchJugador = (jugadorId ?? '').toString();
      this.actualizarEstadoJugador(idNum);
    });

    if (this.liga && this.categoria) {
      this.tournamentService.getTournamentsByLeagueAndCategory(this.liga, this.categoria).subscribe({
        next: (torneos: any[]) => {
          if (torneos.length > 0) {
            const torneoMasReciente = torneos.sort((a, b) => b.idName.localeCompare(a.idName))[0];
            this.idTorneo = torneoMasReciente.id;

            if (this.idTorneo !== null) {
              this.equiposService.getTeamsByTournaments(this.idTorneo.toString()).subscribe({
                next: (res: any[]) => {
                  this.teams = res.map(t => t.teams);
                },
                error: (err) => console.error('Error al obtener equipos:', err)
              });
              this.cargarRosters();
            }
          }
        },
        error: (error) => console.error('Error cargando torneos:', error)
      });
    }
  }

  cargarRosters(): void {
    if (this.idTorneo === null) {
      return;
    }

    this.rostersService.getRostersByIdTournament(this.idTorneo.toString()).subscribe({
      next: (rosters: any) => {
        this.rosters = rosters;
        this.actualizarEstadoJugador(Number(this.form?.get('jugador')?.value));
      },
      error: (err) => console.error('Error al obtener los rosters:', err)
    });
  }

  private actualizarEstadoJugador(idNum: number): void {
    if (!Number.isFinite(idNum) || idNum <= 0) {
      this.rosterExistente = null;
      this.playerExistsMessage = '';
      return;
    }

    const found = this.rosters.find((r: any) => Number(r.participants?.id) === idNum);
    this.rosterExistente = found || null;
    if (found) {
      this.playerExistsMessage = `⚠️ Player already registered: ${found.participants?.name} in team ${found.teams?.name}`;
      this.jugadorNuevoInfo = null;
    } else {
      this.playerExistsMessage = '';
    }
  }

  onSubmit(): void {
    const formData = {
      dorsal: this.form.value.dorsal,
      participants: Number(this.form.value.jugador),
      teams: Number(this.form.value.team),
      tournaments: this.idTorneo,
      typeParticipant: "Jugador"
    };

    const equipo = this.teams.find((t: any) => String(t.id) === String(formData.teams));
    const nombreEquipo = equipo?.name ?? `ID ${formData.teams}`;
    console.log(formData);

    this.rostersService.addRoster(formData).subscribe({
      next: res => {
        console.log('Roster creado:', res);
        const dorsal = res.dorsal ?? formData.dorsal;
        const fecha = res.createdAt ? new Date(res.createdAt).toLocaleString() : new Date().toLocaleString();
        const base = `Equipo: ${nombreEquipo} (ID ${formData.teams}) | Dorsal: ${dorsal} | Registro plantel #${res.id} | Torneo #${formData.tournaments}`;
        this.errorMessage = '';
        this.form.reset();
        this.searchJugador = '';
        this.rosterExistente = null;
        this.playerExistsMessage = '';
        this.cargarRosters();

        this.jugadoresApiService.getPlayerById(String(formData.participants)).subscribe({
          next: (response: any) => {
            const jugador = Array.isArray(response) ? response[0] : response;
            const nombreJugador = jugador?.name ?? `ID ${formData.participants}`;
            this.successMessage = `Jugador registrado: ${nombreJugador} (ID ${formData.participants}) | ${base} | ${fecha}`;
          },
          error: () => {
            this.successMessage = `Jugador registrado: ID ${formData.participants} | ${base} | ${fecha}`;
          }
        });
      },
      error: err => {
        console.error('Error al crear roster:', err);
        this.errorMessage = 'Error al crear roster.';
        this.successMessage = '';
      }
    });
  }

  eliminarDelPlantel(): void {
    if (!this.rosterExistente || this.eliminando) {
      return;
    }

    const nombre = this.rosterExistente.participants?.name ?? 'este jugador';
    const equipo = this.rosterExistente.teams?.name ?? 'su equipo';
    const confirmado = confirm(`¿Dar de baja a ${nombre} del plantel de ${equipo}? Esto no elimina al jugador.`);
    if (!confirmado) {
      return;
    }

    this.eliminando = true;
    this.errorMessage = '';
    this.successMessage = '';
    this.rostersService.deleteRoster(this.rosterExistente.id).subscribe({
      next: () => {
        this.eliminando = false;
        this.successMessage = `${nombre} fue dado de baja del plantel de ${equipo}.`;
        this.rosterExistente = null;
        this.playerExistsMessage = '';
        this.cargarRosters();
      },
      error: (err) => {
        this.eliminando = false;
        this.errorMessage = 'Error al dar de baja del plantel.';
        console.error('Error al eliminar roster:', err);
      }
    });
  }

}
