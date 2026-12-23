import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { TournamentsApiService } from '../../../../service/peticiones/torneos/torneos.service';
import { EquiposApiService } from '../../../../service/peticiones/teams/teams.service';
import { PartidotorneoService } from '../../../../service/peticiones/partidos/partidotorneo.service';

@Component({
  selector: 'app-addpartido',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule],
  templateUrl: './addpartido.component.html',
  styleUrls: ['./addpartido.component.css']
})
export class AddpartidoComponent implements OnInit {
  form!: FormGroup;
  liga?: string;
  categoria?: string;
  idTorneo: number | null = null;
  teams: any[] = []; // se llena con los equipos del torneo
  matchGuardado: any = null;
  idPartido: number | null = null;
  modoEdicion = false;
  cargandoPartido = false;

  constructor(
    private fb: FormBuilder,
    private route: ActivatedRoute,
    private tournamentService: TournamentsApiService,
    private equiposService: EquiposApiService,
    private partidoService: PartidotorneoService
  ) {}

  ngOnInit(): void {
    this.liga = this.route.snapshot.paramMap.get('liga') ?? undefined;
    this.categoria = this.route.snapshot.paramMap.get('Categoria') ?? undefined;

    const idPartidoParam = this.route.snapshot.paramMap.get('idpartido');
    this.idPartido = idPartidoParam ? Number(idPartidoParam) : null;
    this.modoEdicion = !!this.idPartido && !Number.isNaN(this.idPartido);

    this.form = this.fb.group({
      teamHome: [null],
      teamAway: [null],
      date: [null],
      matchday: [1],
      localgoals: [null],
      visitangoals: [null],
      ganadorDesempate: [null]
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
                  this.teams = res.map((t: any) => t.teams);
                  if (this.modoEdicion && this.idPartido) {
                    this.cargarPartido(this.idPartido);
                  }
                },
                error: (err) => console.error('Error al obtener equipos:', err)
              });
            }
          }
        },
        error: (error) => console.error('Error cargando torneos:', error)
      });
    }
  }

  private cargarPartido(idPartido: number): void {
    this.cargandoPartido = true;
    this.partidoService.getMatch(idPartido).subscribe({
      next: (res: any) => {
        const match = Array.isArray(res) ? res[0] : res;
        if (!match) {
          console.warn('No se encontró el partido para editar:', idPartido);
          this.cargandoPartido = false;
          return;
        }

        const teamHomeId = match.teamHome?.id ?? match.teamHome ?? null;
        const teamAwayId = match.teamAway?.id ?? match.teamAway ?? null;
        const localgoals = match.localgoals ?? match.localGoals ?? null;
        const visitangoals = match.visitangoals ?? match.visitGoals ?? null;
        const pointsLocal = Number(match.pointsLocal ?? 0);
        const pointsVisitan = Number(match.pointsVisitan ?? 0);

        let ganadorDesempate: string | null = null;
        if (Number(localgoals) === Number(visitangoals)) {
          if (pointsLocal === 2 && pointsVisitan === 1) ganadorDesempate = 'local';
          if (pointsLocal === 1 && pointsVisitan === 2) ganadorDesempate = 'visitante';
        }

        this.form.patchValue({
          teamHome: teamHomeId != null ? Number(teamHomeId) : null,
          teamAway: teamAwayId != null ? Number(teamAwayId) : null,
          date: this.normalizarFecha(match.date),
          matchday: match.matchday ?? 1,
          localgoals,
          visitangoals,
          ganadorDesempate
        });

        // Mantener el torneo original del partido si viene en la respuesta
        const torneoMatch = match.tournaments?.id ?? match.tournaments ?? null;
        if (torneoMatch != null && !Number.isNaN(Number(torneoMatch))) {
          this.idTorneo = Number(torneoMatch);
        }

        this.cargandoPartido = false;
      },
      error: (err) => {
        console.error('Error al cargar partido para editar:', err);
        this.cargandoPartido = false;
      }
    });
  }

  private normalizarFecha(fecha: any): string | null {
    if (!fecha) return null;
    if (typeof fecha === 'string') {
      // Soporta "YYYY-MM-DD" y ISO "YYYY-MM-DDTHH:mm:ss..."
      return fecha.length >= 10 ? fecha.substring(0, 10) : fecha;
    }
    return null;
  }

  private calcularPuntos(formValue: any): { pointsLocal: number; pointsVisitan: number } {
    const golesLocal = Number(formValue.localgoals ?? 0);
    const golesVisitante = Number(formValue.visitangoals ?? 0);

    let pointsLocal = 0;
    let pointsVisitan = 0;

    if (golesLocal > golesVisitante) {
      pointsLocal = 3;
    } else if (golesVisitante > golesLocal) {
      pointsVisitan = 3;
    } else {
      if (formValue.ganadorDesempate === 'local') {
        pointsLocal = 2;
        pointsVisitan = 1;
      } else if (formValue.ganadorDesempate === 'visitante') {
        pointsVisitan = 2;
        pointsLocal = 1;
      }
    }

    return { pointsLocal, pointsVisitan };
  }

  private construirPayload(formValue: any): any {
    const puntos = this.calcularPuntos(formValue);
    const payload: any = {
      teamHome: Number(formValue.teamHome),
      teamAway: Number(formValue.teamAway),
      date: formValue.date,
      matchday: Number(formValue.matchday),
      localgoals: Number(formValue.localgoals ?? 0),
      visitangoals: Number(formValue.visitangoals ?? 0),
      pointsLocal: puntos.pointsLocal,
      pointsVisitan: puntos.pointsVisitan
    };

    if (this.idTorneo != null) {
      payload.tournaments = this.idTorneo;
    }

    return payload;
  }

  onSubmit(): void {
    const finalData = this.construirPayload(this.form.value);
    console.log(finalData);

    if (this.modoEdicion && this.idPartido) {
      this.partidoService.updateMatch(this.idPartido, finalData).subscribe({
        next: (res) => {
          this.matchGuardado = res;
          console.log('✅ Partido actualizado:', res);
        },
        error: (err) => {
          console.error('Error al actualizar el partido:', err);
          alert('Error al actualizar el partido');
        }
      });
      return;
    }

    this.partidoService.createMatch(finalData).subscribe({
      next: (res) => {
        this.matchGuardado = res;
        this.form.reset({ matchday: 1 });
      },
      error: (err) => {
        console.error('Error al guardar el partido:', err);
        alert('Error al guardar el partido');
      }
    });
  }

  getTeamNameById(id: number | string): string {
    const team = this.teams.find((t: any) => t.id === Number(id));
    return team ? team.name : 'Equipo no encontrado';
  }

  /** Enviar un partido usando un JSON ya armado */
  submitFromJSON(json: any) {
    const finalData = this.construirPayload({
      teamHome: json.teamHome,
      teamAway: json.teamAway,
      date: json.date,
      matchday: json.matchday,
      localgoals: json.localgoals ?? 0,
      visitangoals: json.visitangoals ?? 0,
      ganadorDesempate: json.ganadorDesempate ?? null
    });

    console.log('📤 Enviando partido desde JSON:', finalData);

    if (this.modoEdicion && this.idPartido) {
      this.partidoService.updateMatch(this.idPartido, finalData).subscribe({
        next: (res) => {
          this.matchGuardado = res;
          console.log('✅ Partido actualizado desde JSON:', res);
        },
        error: (err) => console.error('❌ Error al actualizar partido desde JSON:', err)
      });
      return;
    }

    this.partidoService.createMatch(finalData).subscribe({
      next: (res) => {
        this.matchGuardado = res;
        console.log('✅ Partido guardado desde JSON:', res);
      },
      error: (err) => console.error('❌ Error al guardar partido desde JSON:', err)
    });
  }

  // Propiedad para enlazar el textarea
  jsonInput: string = '';

  // Método que llama a submitFromJSON
  onSubmitJSON() {
    if (!this.jsonInput) return alert('Por favor ingresa un JSON válido');

    try {
      const parsedJSON = JSON.parse(this.jsonInput);
      this.submitFromJSON(parsedJSON);
    } catch (err) {
      alert('JSON inválido: ' + err);
      console.error('Error parseando JSON:', err);
    }
  }
}

