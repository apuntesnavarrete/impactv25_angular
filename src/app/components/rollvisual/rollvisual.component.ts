import { Component, ElementRef, ViewChild, OnInit } from '@angular/core';
import html2canvas from 'html2canvas';
import { BtnDescargarComponent } from '../utils/btn-descargar/btn-descargar.component';
import { FilarollComponent } from './filaroll/filaroll.component';
import { FormsModule } from '@angular/forms';
import { forkJoin, of } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { EquiposApiService } from '../../service/peticiones/teams/teams.service';
import { GeminiService } from '../../service/gemini/gemini.service';
import { TournamentsApiService } from '../../service/peticiones/torneos/torneos.service';
import { ActivatedRoute } from '@angular/router';

@Component({
  selector: 'app-rollvisual',
  imports: [BtnDescargarComponent, FilarollComponent, FormsModule],
  templateUrl: './rollvisual.component.html',
  styleUrl: './rollvisual.component.css'
})
export class RollvisualComponent implements OnInit {

  numeroCampo: string = '1'; 
  diaSemana: string = 'LUNES';
  fechaSeleccionada: string = '';

  // Aquí guardaremos la lista oficial de equipos procesados para enviársela a Gemini
  listaOficialEquipos: any[] = [];

  // Guardará el JSON estructurado completo que regrese Gemini
  rolCompletoGemini: any = null;
liga: string = '';

  cargandoGemini: boolean = false;



  // Lista de partidos activa que se renderiza en el póster
  listaPartidos: any[] = [
    {
      "categoria": "sub 16",
      "local": "Juventus",
      "localLogo": "juventus.png",
      "visitante": "Arsenal",
      "visitanteLogo": "arsenal.png",
      "horario": "7:20pm"
    }
  ];

  jsonTexto: string = JSON.stringify(this.listaPartidos, null, 2);


  @ViewChild('poster', { static: false }) posterElement!: ElementRef;

  constructor(
    private equiposService: EquiposApiService,
    private geminiService: GeminiService,
    private tournamentsService: TournamentsApiService,
    private route: ActivatedRoute
  ) {}

ngOnInit(): void {

 this.establecerFechaDeHoy();
  this.liga = this.route.snapshot.url[0]?.path?.toUpperCase() || '';
    this.obtenerEImprimirEquipos();
    // Cargar el rol guardado en localStorage si existe
    this.cargarRolDesdeStorage();
  }

  // Al cambiar el campo o el día, filtramos automáticamente el JSON guardado de Gemini
  cambiarCampo(nuevoCampo: string) {
    this.numeroCampo = nuevoCampo;
    this.filtrarPartidosPorFiltrosActuales();
  }

  onDiaSemanaChange() {
    this.filtrarPartidosPorFiltrosActuales();
  }

  // Método para manejar la carga de la imagen desde el HTML
  async capturarYProcesarImagen(event: any) {
    const archivo = event.target.files[0];
    if (!archivo) return;

    if (this.listaOficialEquipos.length === 0) {
      alert('Aún no se ha cargado la base de datos oficial de equipos. Inténtalo de nuevo en unos segundos.');
      return;
    }

    try {
      this.cargandoGemini = true;
      
      // Llamamos al método de tu servicio mandando la imagen y la lista oficial cargada en OnInit
      const resultado = await this.geminiService.procesarRolJuegos(archivo, this.listaOficialEquipos);
      
      // Guardamos la respuesta estructurada de Gemini
      this.rolCompletoGemini = resultado;
      // El catálogo ya no viaja con logos: los resolvemos por id/nombre en el cliente
      this.rellenarLogos(resultado);
      this.jsonTexto = JSON.stringify(resultado, null, 2);

// NUEVO: Guardamos el JSON completo en el almacenamiento local del navegador
      localStorage.setItem('rol_juegos_aguigol', this.jsonTexto);

      // Sincronizamos el póster con el día y campo seleccionados actualmente
      this.filtrarPartidosPorFiltrosActuales();
      alert('¡Rol de juegos procesado de forma exitosa por la IA!');

    } catch (error) {
      console.error('Error al procesar con Gemini:', error);
      alert('Hubo un error al procesar la imagen con Gemini. Revisa la consola.');
    } finally {
      this.cargandoGemini = false;
    }
  }

  // NUEVO: Método para recuperar los datos cuando se refresca la pantalla
  cargarRolDesdeStorage() {
    const datosGuardados = localStorage.getItem('rol_juegos_aguigol');
    if (datosGuardados) {
      try {
        this.rolCompletoGemini = JSON.parse(datosGuardados);
        this.jsonTexto = datosGuardados;
        // Renderizamos los partidos que correspondan al día y campo seleccionados por defecto
        this.filtrarPartidosPorFiltrosActuales();
      } catch (error) {
        console.error('Error al parsear el rol del localStorage', error);
      }
    }
  }

  // Resuelve los logos localmente usando el id/nombre que devolvió Gemini
  private rellenarLogos(rol: any): void {
    if (!rol || this.listaOficialEquipos.length === 0) return;

    const logoPorId = new Map<string, string>();
    const logoPorNombre = new Map<string, string>();
    this.listaOficialEquipos.forEach((e: any) => {
      if (e.id_equipo != null) logoPorId.set(String(e.id_equipo), e.logo);
      if (e.nombreEquipo) logoPorNombre.set(e.nombreEquipo, e.logo);
    });

    const recorrer = (nodo: any) => {
      if (Array.isArray(nodo)) {
        nodo.forEach((p: any) => {
          if (!p || typeof p !== 'object') return;
          p.localLogo = logoPorId.get(String(p.localId)) || logoPorNombre.get(p.local) || p.localLogo || '';
          p.visitanteLogo = logoPorId.get(String(p.visitanteId)) || logoPorNombre.get(p.visitante) || p.visitanteLogo || '';
        });
      } else if (nodo && typeof nodo === 'object') {
        Object.values(nodo).forEach(recorrer);
      }
    };
    recorrer(rol);
  }

  // Filtra los datos almacenados de Gemini según el día y campo seleccionados
  filtrarPartidosPorFiltrosActuales() {
    if (!this.rolCompletoGemini) return;

    // Convertimos el string 'LUNES' a 'Lunes' o 'MIÉRCOLES' a 'Miercoles' para coincidir con las llaves del JSON
    const diaKey = this.capitalizarDias(this.diaSemana);
    const campoKey = `Cancha ${this.numeroCampo}`;

    if (this.rolCompletoGemini[diaKey] && this.rolCompletoGemini[diaKey][campoKey]) {
      this.listaPartidos = this.rolCompletoGemini[diaKey][campoKey];
    } else {
      this.listaPartidos = []; // Vacío si no hay partidos agendados para ese día/campo
    }
  }

  // Auxiliar para formatear las llaves del JSON de Gemini ("Lunes", "Martes", "Miercoles", "Jueves")
  private capitalizarDias(dia: string): string {
    const formato: { [key: string]: string } = {
      'LUNES': 'Lunes',
      'MARTES': 'Martes',
      'MIÉRCOLES': 'Miércoles', // Corregido: con tilde para coincidir con el JSON      'JUEVES': 'Jueves',
      'VIERNES': 'Viernes',
      'SÁBADO': 'Sabado',
      'DOMINGO': 'Domingo'
    };
    return formato[dia] || dia;
  }

actualizarPartidos() {
    try {
      const datosParseados = JSON.parse(this.jsonTexto);
      
      // Si el usuario edita o pega directamente la estructura completa (Día -> Cancha)
      if (datosParseados.Lunes || datosParseados.Martes) {
        this.rolCompletoGemini = datosParseados;
        
        // Conservamos los cambios manuales (incluyendo los IDs) en el LocalStorage
        localStorage.setItem('rol_juegos_aguigol', this.jsonTexto);
        
        this.filtrarPartidosPorFiltrosActuales();
      } else if (Array.isArray(datosParseados)) {
        // Si solo pega un arreglo plano de partidos directos
        this.listaPartidos = datosParseados;
      }
      alert('¡Posters y datos actualizados con éxito!');
    } catch (error) {
      alert('Error: El formato del JSON no es correcto. Revisa las comillas y comas.');
    }
  }

  obtenerEImprimirEquipos() {
    if (!this.liga) {
      console.warn('No se pudo determinar la liga para cargar torneos.');
      this.listaOficialEquipos = [];
      return;
    }

    this.tournamentsService.getUniqueCategoriesByLeague(this.liga).pipe(
      switchMap((categorias: string[]) => {
        if (!categorias || categorias.length === 0) {
          return of([]);
        }

        const peticionesTorneos = categorias.map(categoria =>
          this.tournamentsService.getTournamentsByLeagueAndCategory(this.liga, categoria).pipe(
            catchError(error => {
              console.error(`Error obteniendo torneos para ${this.liga}/${categoria}:`, error);
              return of([]);
            })
          )
        );

        return forkJoin(peticionesTorneos).pipe(
          map((torneosPorCategoria: any[][]) => {
            return torneosPorCategoria
              .map(torneos => (torneos && torneos.length > 0 ? torneos[torneos.length - 1] : null))
              .filter(torneo => torneo?.id != null);
          })
        );
      }),
      switchMap((torneosSeleccionados: any[]) => {
        if (torneosSeleccionados.length === 0) {
          return of([]);
        }

        const peticionesEquipos = torneosSeleccionados.map(torneo =>
          this.equiposService.getTeamsByTournaments(String(torneo.id)).pipe(
            map((equipos: any[]) => ({ torneo, equipos: equipos || [] })),
            catchError(error => {
              console.error(`Error obteniendo equipos para torneo ${torneo.id}:`, error);
              return of({ torneo, equipos: [] });
            })
          )
        );

        return forkJoin(peticionesEquipos);
      }),
      map((respuestas: any[]) => {
        return respuestas.flatMap(({ torneo, equipos }) =>
          equipos.map((item: any) => ({
            categoria: item.tournaments?.idName || torneo?.categories?.categorias || 'Sin categoría',
            id_categoria: item.tournaments?.id || torneo?.id || 'sin id',
            nombreEquipo: item.teams?.name || 'Sin nombre',
            id_equipo: item.teams?.id || 'Sin id',
            logo: item.teams?.logo || 'Sin logo'
          }))
        );
      }),
      catchError(error => {
        console.error('Error cargando la lista oficial de equipos:', error);
        return of([]);
      })
    ).subscribe({
      next: (resultadoLimpio) => {
        this.listaOficialEquipos = resultadoLimpio;
        console.log('--- LISTA DE EQUIPOS PUESTA EN MEMORIA ---', resultadoLimpio);
        if (resultadoLimpio.length === 0) {
          console.warn('No se encontraron equipos/torneos para la liga actual.');
        }
      },
      error: (error) => {
        console.error('Error al obtener los equipos:', error);
        this.listaOficialEquipos = [];
      }
    });
  }

  // NUEVA FUNCIÓN: Envuelves la lógica aquí
establecerFechaDeHoy(): void {
  const hoy = new Date();
  const año = hoy.getFullYear();
  const mes = String(hoy.getMonth() + 1).padStart(2, '0');
  const dia = String(hoy.getDate()).padStart(2, '0');
  
  this.fechaSeleccionada = `${año}-${mes}-${dia}`;
}

transformarFecha(fecha: string): string {
  if (!fecha) return '';
  
  // Evitamos problemas de zona horaria dividiendo el string
  const [año, mes, dia] = fecha.split('-');
  const fechaObj = new Date(Number(año), Number(mes) - 1, Number(dia));
  
  // Obtenemos el nombre del mes en español
  const mesEspanal = fechaObj.toLocaleDateString('es-MX', { month: 'short' });
  
  // Armamos el formato exacto: "26 DE JUNIO DEL 2026"
  return `${dia} DE ${mesEspanal} DEL ${año}`.toUpperCase();
}
}
