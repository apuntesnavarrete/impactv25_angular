import {
  Component,
  ElementRef,
  OnInit,
  ViewChild
} from '@angular/core';

import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { TournamentsApiService } from '../../service/peticiones/torneos/torneos.service';
import { EquiposApiService } from '../../service/peticiones/teams/teams.service';
import { RostersService } from '../../service/peticiones/rosters/rosters.service';
import { environment } from '../../../environments/environment';

// <-- Ajusta las rutas

interface Jugador{

    id:string;

    dorsal:string;

    nombre:string;

    categoria:string;

    equipo:string;

  logoEquipo: string;

    foto:string;

}

@Component({
  selector: 'app-registros-equipo',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule
  ],
  templateUrl: './registros-equipo.component.html',
  styleUrls: ['./registros-equipo.component.css']
})
export class RegistrosEquipoComponent implements OnInit {

  @ViewChild('jornadaEquipo')
  jornadaElement!: ElementRef;

  liga = '';

apiruta = environment.baseUrlPublic;
modo: 'frente' | 'reverso' = 'frente';

  // SELECT 1
  categoryNames: string[] = [];
  categoriaSeleccionada = '';

  // Datos del torneo
  torneos: any[] = [];
  torneoSeleccionado: any = null;

  // SELECT 2
  equipos: any[] = [];
  equipoSeleccionado: any = null;

  // Roster
  jugadores: Jugador[] = [];

  // Páginas para imprimir
  paginas: Jugador[][] = [];

mostrarEditorJson = false;

jsonJugadores = '';

  constructor(

    private route: ActivatedRoute,

    private tournamentsApiService: TournamentsApiService,

    private equiposApiService: EquiposApiService,

    private rostersService: RostersService

  ) {}

  ngOnInit(): void {

    const liga = this.route.snapshot.paramMap.get('liga');
    if (!liga) {
      return;
    }

    this.liga = liga;

    this.cargarCategorias();

  }

  cargarCategorias() {

    this.tournamentsApiService
      .getUniqueCategoriesByLeague(this.liga)
      .subscribe({

        next: (categorias: string[]) => {

          this.categoryNames = categorias;

        },

        error: err => console.error(err)

      });

  }

  onCategoriaChange() {

    this.torneoSeleccionado = null;
    this.equipoSeleccionado = null;

    this.equipos = [];
    this.jugadores = [];
    this.paginas = [];

    this.tournamentsApiService
      .getTournamentsByLeagueAndCategory(
        this.liga,
        this.categoriaSeleccionada
      )
      .subscribe({

        next: (torneos) => {

          this.torneos = torneos;

          if (this.torneos.length > 0) {

            // normalmente habrá uno
         
this.torneoSeleccionado = this.torneos[this.torneos.length - 1];
            this.cargarEquipos();

          }

        },

        error: err => console.error(err)

      });

  }

  cargarEquipos() {

    if (!this.torneoSeleccionado) {
      return;
    }
  

    this.equiposApiService
      .getTeamsByTournaments(
        this.torneoSeleccionado.id
      )
      .subscribe({

        next: (equipos) => {

          this.equipos = equipos;

        },

        error: err => console.error(err)

      });

  }

  onEquipoChange() {

    if (!this.equipoSeleccionado) {
      return;
    }

    this.rostersService
      .getRostersByTournamentAndTeam(

        this.torneoSeleccionado.id,

        this.equipoSeleccionado.teams.id

      )
      .subscribe({

        next: (roster: any[]) => {
          console.log("buscando equipo")
          console.log(roster[0].teams.logo);
          this.jugadores = roster.map(j => ({

            id: j.participants?.id?.toString() ?? '',

            dorsal: j.dorsal ?? '',

         nombre: this.formatearNombre(
  j.participants?.name ?? ''
),

            categoria:
              this.torneoSeleccionado.categories.categorias,

            equipo:
              this.equipoSeleccionado.teams.name,

          foto: j.participants?.Photo ?? '',

  logoEquipo: j.teams?.logo ?? ''
          
          }));
          console.log("jugadores")
          console.log(this.jugadores);

          this.dividirJugadores();
          this.actualizarJson();

        },

        error: err => console.error(err)

      });

  }

  dividirJugadores() {

    this.paginas = [];

    const porPagina = 8;

    for (
      let i = 0;
      i < this.jugadores.length;
      i += porPagina
    ) {

      this.paginas.push(

        this.jugadores.slice(
          i,
          i + porPagina
        )

      );

    }

  }

  obtener8Jugadores(
    jugadoresPagina: Jugador[]
  ): Jugador[] {

    const copia = [...jugadoresPagina];

    while (copia.length < 8) {

      copia.push({

        id: '',

        dorsal: '',

        nombre: '',

        categoria: '',

        equipo: '',

        foto: '',

       logoEquipo: ''


      });

    }

    return copia;

  }

  obtener8JugadoresReverso(pagina: any[]) {

    const jugadores = this.obtener8Jugadores(pagina);

    const resultado = [];

    for (let i = 0; i < jugadores.length; i += 2) {

        resultado.push(jugadores[i + 1] ?? null);
        resultado.push(jugadores[i]);

    }

    return resultado;
}

  async descargarJornadaCompleta() {

    const elementoHtml = this.jornadaElement.nativeElement;

    const opciones = {

      margin: 0,

      filename:
        `${this.equipoSeleccionado?.teams?.name ?? 'Equipo'}.pdf`,

      image: {
        type: 'jpeg',
        quality: 0.98
      },

      html2canvas: {
        scale: 2,
        useCORS: true
      },

      pagebreak: {
        mode: ['css', 'legacy'],
        before: '.salto-de-pagina'
      },

      jsPDF: {

        unit: 'in',

        format: 'letter',

        orientation: 'portrait'

      }

    } as const;

    const html2pdf =
      (await import('html2pdf.js')).default;

    html2pdf()

      .from(elementoHtml)

      .set(opciones)

      .save();

  }

  formatearNombre(nombre: string): string {

  if (!nombre) {
    return '';
  }

  return nombre
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .map(palabra =>
      palabra.charAt(0).toUpperCase() + palabra.slice(1)
    )
    .join(' ');

}

actualizarJson() {

  this.jsonJugadores = JSON.stringify(
    this.jugadores,
    null,
    2
  );

}

aplicarCambiosJson() {

  try {

    const jugadoresEditados = JSON.parse(
      this.jsonJugadores
    );

    this.jugadores = jugadoresEditados;

    this.dividirJugadores();

    alert('JSON actualizado correctamente');

  } catch (error) {

    alert('El JSON tiene errores');

    console.error(error);

  }

}

}