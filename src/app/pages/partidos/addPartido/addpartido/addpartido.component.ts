import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { TournamentsApiService } from '../../../../service/peticiones/torneos/torneos.service';
import { EquiposApiService } from '../../../../service/peticiones/teams/teams.service';
import { PartidotorneoService } from '../../../../service/peticiones/partidos/partidotorneo.service';
import { fechaDefaultParaLiga, sugerirJornada } from '../../../../utils/jornada.utils';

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
  matchesTorneo: any[] = [];
  jornadaManual = false;

  constructor(
    private fb: FormBuilder,
    private route: ActivatedRoute,
    private router: Router,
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

    // Recalcula jornada cuando cambia la fecha (solo en alta y si el usuario no la fijó manualmente).
    this.form.get('date')?.valueChanges.subscribe((fecha) => {
      if (this.modoEdicion || this.jornadaManual) return;
      this.aplicarJornadaSugerida(fecha);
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
                  this.cargarMatchesYTorneo(this.idTorneo as number);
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
        // En edición se respeta la jornada del partido (no recalcular automáticamente).
        this.jornadaManual = true;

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

  private cargarMatchesYTorneo(idTorneo: number): void {
    this.partidoService.getMatchesByTorneoId(idTorneo).subscribe({
      next: (matches: any[]) => {
        this.matchesTorneo = Array.isArray(matches) ? matches : [];
        if (this.modoEdicion && this.idPartido) {
          this.cargarPartido(this.idPartido);
        } else {
          // Alta: fecha por defecto según liga (AGUIGOL/PRO=hoy, ED=sábado de la semana) y jornada sugerida.
          const fechaDefault = fechaDefaultParaLiga(this.liga);
          this.form.patchValue({ date: fechaDefault }, { emitEvent: false });
          this.aplicarJornadaSugerida(fechaDefault);
        }
      },
      error: (err) => {
        console.error('Error al obtener partidos del torneo:', err);
        this.matchesTorneo = [];
        if (this.modoEdicion && this.idPartido) {
          this.cargarPartido(this.idPartido);
        } else {
          const fechaDefault = fechaDefaultParaLiga(this.liga);
          this.form.patchValue({ date: fechaDefault }, { emitEvent: false });
          this.aplicarJornadaSugerida(fechaDefault);
        }
      }
    });
  }

  private aplicarJornadaSugerida(fecha: unknown): void {
    if (this.modoEdicion || this.jornadaManual) return;
    const jornada = sugerirJornada(this.matchesTorneo, fecha, this.liga);
    this.form.patchValue({ matchday: jornada }, { emitEvent: false });
  }

  onJornadaManual(): void {
    // El usuario fijó la jornada explícitamente: no sobreescribir al cambiar fecha.
    this.jornadaManual = true;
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
        // Incluir el creado para que la siguiente sugerencia considere esta semana/jornada.
        const creado = (res && typeof res === 'object') ? { ...finalData, ...res } : { ...finalData };
        this.matchesTorneo = [...this.matchesTorneo, creado];

        // Conservar fecha y jornada (aunque se hayan modificado) mientras la ventana siga abierta;
        // solo limpiar los campos del partido para capturar el siguiente.
        const fechaActual = this.form.get('date')?.value ?? fechaDefaultParaLiga(this.liga);
        const jornadaActual = this.form.get('matchday')?.value ?? sugerirJornada(this.matchesTorneo, fechaActual, this.liga);
        this.form.reset({
          teamHome: null,
          teamAway: null,
          date: fechaActual,
          matchday: jornadaActual,
          localgoals: null,
          visitangoals: null,
          ganadorDesempate: null
        }, { emitEvent: false });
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

  get ultimosPartidos(): any[] {
    return [...this.matchesTorneo]
      .sort((a: any, b: any) => {
        const fechaA = this.normalizarFecha(a?.date) ?? '';
        const fechaB = this.normalizarFecha(b?.date) ?? '';
        if (fechaA !== fechaB) return fechaB.localeCompare(fechaA);
        const jornadaA = Number(a?.matchday ?? a?.jornada ?? 0);
        const jornadaB = Number(b?.matchday ?? b?.jornada ?? 0);
        if (jornadaA !== jornadaB) return jornadaB - jornadaA;
        return Number(b?.id ?? 0) - Number(a?.id ?? 0);
      })
      .slice(0, 5);
  }

  teamId(match: any, lado: 'home' | 'away'): number | null {
    const raw = lado === 'home'
      ? (match?.teamHome?.id ?? match?.teamHome ?? match?.homeTeam?.id)
      : (match?.teamAway?.id ?? match?.teamAway ?? match?.awayTeam?.id);
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  teamName(match: any, lado: 'home' | 'away'): string {
    const directo = lado === 'home'
      ? (match?.teamHome?.name ?? match?.homeTeam?.name ?? match?.homeName)
      : (match?.teamAway?.name ?? match?.awayTeam?.name ?? match?.awayName);
    if (typeof directo === 'string' && directo.trim()) return directo;
    const id = this.teamId(match, lado);
    return id != null ? this.getTeamNameById(id) : 'Equipo';
  }

  golesDe(match: any, lado: 'home' | 'away'): number {
    const raw = lado === 'home'
      ? (match?.localgoals ?? match?.localGoals ?? 0)
      : (match?.visitangoals ?? match?.visitGoals ?? 0);
    const n = Number(raw);
    return Number.isFinite(n) ? n : 0;
  }

  esReciente(match: any): boolean {
    const id = Number(match?.id);
    return !!id && id === Number(this.matchGuardado?.id);
  }

  editarPartido(match: any): void {
    const id = Number(match?.id);
    if (!id || !this.liga || !this.categoria) return;
    this.router.navigate(['/', this.liga, this.categoria, 'editpartidos', id]);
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

