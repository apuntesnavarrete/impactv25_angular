import { Component, ElementRef, ViewChild, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import html2canvas from 'html2canvas';
import { BtnDescargarComponent } from '../utils/btn-descargar/btn-descargar.component';
import { FilarollComponent } from './filaroll/filaroll.component';
import { FormsModule } from '@angular/forms';
import { firstValueFrom, forkJoin, of } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { EquiposApiService } from '../../service/peticiones/teams/teams.service';
import { GeminiService } from '../../service/gemini/gemini.service';
import { TournamentsApiService } from '../../service/peticiones/torneos/torneos.service';
import { PartidotorneoService } from '../../service/peticiones/partidos/partidotorneo.service';
import { ActivatedRoute } from '@angular/router';
import { sugerirJornada } from '../../utils/jornada.utils';

@Component({
  selector: 'app-rollvisual',
  imports: [CommonModule, BtnDescargarComponent, FilarollComponent, FormsModule],
  templateUrl: './rollvisual.component.html',
  styleUrl: './rollvisual.component.css'
})
export class RollvisualComponent implements OnInit {

  readonly equipoNuevoId = 99999;

  numeroCampo: string = '1'; 
  diaSemana: string = 'LUNES';
  fechaSeleccionada: string = '';

  // Aquí guardaremos la lista oficial de equipos procesados para enviársela a Gemini
  listaOficialEquipos: any[] = [];

  // Guardará el JSON estructurado completo que regrese Gemini
  rolCompletoGemini: any = null;
liga: string = '';

  // Editor de resultados para el día/cancha seleccionados
  editorPartidos: any[] = [];
  advertenciasEditor: string[] = [];

  cargandoGemini: boolean = false;
  informacionAdicionalRoll: string = '';

  private readonly DIAS_SEMANA = [
    'domingo',
    'lunes',
    'martes',
    'miercoles',
    'jueves',
    'viernes',
    'sabado'
  ];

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
    private partidoService: PartidotorneoService,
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
    this.refrescarEditor();
  }

  onDiaSemanaChange() {
    this.filtrarPartidosPorFiltrosActuales();
    this.refrescarEditor();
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
      const resultado = await this.geminiService.procesarRolJuegos(
        archivo,
        this.listaOficialEquipos,
        this.informacionAdicionalRoll
      );
      
      // Guardamos la respuesta estructurada de Gemini
      this.rolCompletoGemini = resultado;
      // Normalizamos IDs, nombres y logos contra la lista oficial de la API
      this.normalizarRol(resultado);
      // Calculamos la fecha de cada día y la jornada de cada categoría
      this.calcularFechas();
      await this.calcularJornadas();
      this.jsonTexto = JSON.stringify(this.rolCompletoGemini, null, 2);

// NUEVO: Guardamos el JSON completo en el almacenamiento local del navegador
      localStorage.setItem('rol_juegos_aguigol', this.jsonTexto);

      // Sincronizamos el póster con el día y campo seleccionados actualmente
      this.filtrarPartidosPorFiltrosActuales();
      this.refrescarEditor();
      this.informacionAdicionalRoll = '';
      alert('¡Rol de juegos procesado de forma exitosa por la IA! Revisa el editor para corregir lecturas.');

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
        this.restaurarFechaBase();
        this.jsonTexto = JSON.stringify(this.rolCompletoGemini, null, 2);
        this.normalizarRolExistente();
        // Renderizamos los partidos que correspondan al día y campo seleccionados por defecto
        this.filtrarPartidosPorFiltrosActuales();
        this.refrescarEditor();
      } catch (error) {
        console.error('Error al parsear el rol del localStorage', error);
      }
    }
  }

  // Normaliza un rol ya cargado y lo vuelve a guardar si hay equipos oficiales
  private normalizarRolExistente(): void {
    if (!this.rolCompletoGemini || this.listaOficialEquipos.length === 0) return;

    this.normalizarRol(this.rolCompletoGemini);
    this.jsonTexto = JSON.stringify(this.rolCompletoGemini, null, 2);
    localStorage.setItem('rol_juegos_aguigol', this.jsonTexto);
  }

  // Resuelve IDs, nombres y logos localmente usando la lista oficial de la API
  private normalizarRol(rol: any): void {
    if (!rol || this.listaOficialEquipos.length === 0) return;

    const recorrer = (nodo: any) => {
      if (Array.isArray(nodo)) {
        nodo.forEach((p: any) => {
          if (!p || typeof p !== 'object') return;

          const local = p.localIdManual && this.idValido(p.localId)
            ? this.buscarEquipoPorId(p.localId)
            : this.buscarEquipoOficial(p.local, p.localId);
          const visitante = p.visitanteIdManual && this.idValido(p.visitanteId)
            ? this.buscarEquipoPorId(p.visitanteId)
            : this.buscarEquipoOficial(p.visitante, p.visitanteId);

          if (local) {
            p.local = local.nombreEquipo;
            p.localId = this.idValido(local.id_equipo) ? Number(local.id_equipo) : null;
            p.localLogo = local.logo || p.localLogo || '';
          }
          if (visitante) {
            p.visitante = visitante.nombreEquipo;
            p.visitanteId = this.idValido(visitante.id_equipo) ? Number(visitante.id_equipo) : null;
            p.visitanteLogo = visitante.logo || p.visitanteLogo || '';
          }

          if (!p.categoriaManual) {
            // La categoría se toma del local si está registrado; si no, del visitante.
            if (local) {
              p.categoria = local.categoria || p.categoria;
              if (local.id_categoria != null) p.categoria_id = local.id_categoria;
            } else if (visitante) {
              if (!this.idValido(p.categoria_id)) {
                p.categoria = visitante.categoria || p.categoria;
                if (visitante.id_categoria != null) p.categoria_id = visitante.id_categoria;
              }
            } else {
              const categoriaOficial = this.buscarCategoriaOficial(p.categoria, p.categoria_id);
              if (categoriaOficial) {
                p.categoria = categoriaOficial.categoria || p.categoria;
                p.categoria_id = categoriaOficial.id_categoria;
              }
            }
          }

          if (!local) p.localId = this.idValido(p.localId) ? Number(p.localId) : null;
          if (!visitante) p.visitanteId = this.idValido(p.visitanteId) ? Number(p.visitanteId) : null;
          if (!this.idValido(p.categoria_id)) p.categoria_id = null;
        });
      } else if (nodo && typeof nodo === 'object') {
        Object.values(nodo).forEach(recorrer);
      }
    };
    recorrer(rol);
  }

  private buscarEquipoOficial(nombre: any, id: any): any | undefined {
    const norm = this.normalizarNombre(nombre);
    if (norm) {
      const porNombre = this.listaOficialEquipos.find(
        (e: any) => this.normalizarNombre(e.nombreEquipo) === norm
      );
      if (porNombre) return porNombre;
    }

    return this.buscarEquipoPorId(id);
  }

  private buscarEquipoPorId(id: any): any | undefined {
    if (!this.idValido(id)) return undefined;

    return this.listaOficialEquipos.find((e: any) => Number(e.id_equipo) === Number(id));
  }

  private buscarCategoriaOficial(nombre: any, id: any): any | undefined {
    const norm = this.normalizarNombre(nombre);
    if (norm) {
      const porNombre = this.listaOficialEquipos.find(
        (e: any) => this.normalizarNombre(e.categoria) === norm
      );
      if (porNombre) return porNombre;
    }

    return this.buscarCategoriaPorId(id);
  }

  private buscarCategoriaPorId(id: any): any | undefined {
    if (!this.idValido(id)) return undefined;

    return this.listaOficialEquipos.find((e: any) => Number(e.id_categoria) === Number(id));
  }

  private normalizarNombre(valor: any): string {
    return String(valor ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  private idValido(valor: any): boolean {
    const n = Number(valor);
    return Number.isInteger(n) && n > 0;
  }

  // ============================== Fechas y jornadas ==============================

  private obtenerDiasDelRol(): string[] {
    if (!this.rolCompletoGemini || typeof this.rolCompletoGemini !== 'object') return [];
    return Object.keys(this.rolCompletoGemini).filter((clave) => !clave.startsWith('_'));
  }

  private asegurarMeta(fechaBase?: string): void {
    if (!this.rolCompletoGemini) return;
    const metaActual = this.rolCompletoGemini._meta;
    const meta = metaActual && typeof metaActual === 'object' ? metaActual : {};
    if (fechaBase) meta.fechaBase = fechaBase;
    this.rolCompletoGemini._meta = meta;
  }

  private parseFechaLocal(fecha: any): Date | null {
    if (typeof fecha !== 'string' || !fecha) return null;
    const partes = fecha.split('-').map(Number);
    if (partes.length !== 3 || partes.some((n) => !Number.isFinite(n))) return null;
    const [anio, mes, dia] = partes;
    const fechaObj = new Date(anio, mes - 1, dia);
    return Number.isNaN(fechaObj.getTime()) ? null : fechaObj;
  }

  private formatearISO(fecha: Date): string {
    const anio = fecha.getFullYear();
    const mes = String(fecha.getMonth() + 1).padStart(2, '0');
    const dia = String(fecha.getDate()).padStart(2, '0');
    return `${anio}-${mes}-${dia}`;
  }

  private indiceDiaSemana(nombre: string): number {
    return this.DIAS_SEMANA.indexOf(this.normalizarNombre(nombre));
  }

  private fechaParaDia(dia: string, fechaBase: string): string {
    const base = this.parseFechaLocal(fechaBase) || new Date();
    const objetivo = this.indiceDiaSemana(dia);
    if (objetivo < 0) return fechaBase;

    let diferencia = objetivo - base.getDay();
    diferencia = (diferencia + 7) % 7;
    if (diferencia > 3) diferencia -= 7;

    const fecha = new Date(base.getFullYear(), base.getMonth(), base.getDate() + diferencia);
    return this.formatearISO(fecha);
  }

  private recorrerPartidos(callback: (partido: any) => void): void {
    this.obtenerDiasDelRol().forEach((dia) => {
      const canchas = this.rolCompletoGemini?.[dia];
      if (!canchas || typeof canchas !== 'object') return;
      Object.values(canchas).forEach((lista: any) => {
        if (!Array.isArray(lista)) return;
        lista.forEach((partido: any) => {
          if (partido && typeof partido === 'object') callback(partido);
        });
      });
    });
  }

  calcularFechas(): void {
    if (!this.rolCompletoGemini) return;

    const base = this.fechaSeleccionada || this.formatearISO(new Date());
    this.asegurarMeta(base);

    this.obtenerDiasDelRol().forEach((dia) => {
      const fecha = this.fechaParaDia(dia, base);
      const canchas = this.rolCompletoGemini?.[dia];
      if (!canchas || typeof canchas !== 'object') return;
      Object.values(canchas).forEach((lista: any) => {
        if (!Array.isArray(lista)) return;
        lista.forEach((partido: any) => {
          if (partido && typeof partido === 'object') partido.fecha = fecha;
        });
      });
    });
  }

  private primerPartidoConFecha(): string {
    let encontrada = '';
    this.recorrerPartidos((partido) => {
      if (!encontrada && this.parseFechaLocal(partido.fecha)) {
        encontrada = partido.fecha;
      }
    });
    return encontrada;
  }

  private completarFechasFaltantes(): void {
    const base = this.fechaSeleccionada || this.formatearISO(new Date());
    this.obtenerDiasDelRol().forEach((dia) => {
      const fecha = this.fechaParaDia(dia, base);
      const canchas = this.rolCompletoGemini?.[dia];
      if (!canchas || typeof canchas !== 'object') return;
      Object.values(canchas).forEach((lista: any) => {
        if (!Array.isArray(lista)) return;
        lista.forEach((partido: any) => {
          if (partido && typeof partido === 'object' && !this.parseFechaLocal(partido.fecha)) {
            partido.fecha = fecha;
          }
        });
      });
    });
  }

  private restaurarFechaBase(): void {
    if (!this.rolCompletoGemini) return;

    const baseGuardada = this.rolCompletoGemini?._meta?.fechaBase;
    if (this.parseFechaLocal(baseGuardada)) {
      this.fechaSeleccionada = baseGuardada;
    } else {
      const primeraFecha = this.primerPartidoConFecha();
      if (primeraFecha) this.fechaSeleccionada = primeraFecha;
    }

    this.asegurarMeta(this.fechaSeleccionada);
    this.completarFechasFaltantes();
  }

  private obtenerCategoriasDelRol(): number[] {
    const categorias = new Set<number>();
    this.recorrerPartidos((partido) => {
      const categoriaId = Number(partido.categoria_id);
      if (Number.isInteger(categoriaId) && categoriaId > 0) categorias.add(categoriaId);
    });
    return Array.from(categorias);
  }

  async calcularJornadas(): Promise<void> {
    if (!this.rolCompletoGemini) return;

    const categorias = this.obtenerCategoriasDelRol();
    if (categorias.length === 0) return;

    const matchesPorCategoria = new Map<number, any[]>();
    await Promise.all(
      categorias.map(async (categoriaId) => {
        try {
          const respuesta = await firstValueFrom(
            this.partidoService.getMatchesByTorneoId(categoriaId)
          );
          matchesPorCategoria.set(categoriaId, Array.isArray(respuesta) ? respuesta : []);
        } catch (error) {
          console.error(`No se pudo calcular la jornada de la categoría ${categoriaId}`, error);
          matchesPorCategoria.set(categoriaId, []);
        }
      })
    );

    this.recorrerPartidos((partido) => {
      if (partido.jornadaManual) return;
      const categoriaId = Number(partido.categoria_id);
      if (!Number.isInteger(categoriaId) || categoriaId <= 0) return;
      const matches = matchesPorCategoria.get(categoriaId) ?? [];
      // Calcula por partido (fecha + semana calendario de la liga) para que
      // juegos de la misma semana conserven la misma jornada.
      partido.jornada = sugerirJornada(matches, partido.fecha, this.liga);
    });
  }

  async calcularFechasYJornadas(): Promise<void> {
    if (!this.rolCompletoGemini) {
      alert('No hay un rol para recalcular.');
      return;
    }

    this.calcularFechas();
    await this.calcularJornadas();
    this.jsonTexto = JSON.stringify(this.rolCompletoGemini, null, 2);
    localStorage.setItem('rol_juegos_aguigol', this.jsonTexto);
    this.filtrarPartidosPorFiltrosActuales();
    this.refrescarEditor();
    alert('Fechas y jornadas actualizadas.');
  }

  recalcularFechas(): void {
    if (!this.rolCompletoGemini) return;
    this.calcularFechas();
    this.jsonTexto = JSON.stringify(this.rolCompletoGemini, null, 2);
    this.refrescarEditor();
  }

  marcarJornadaManual(partido: any): void {
    if (!partido) return;
    const valor = partido.jornada;
    partido.jornadaManual = valor !== null && valor !== undefined && valor !== '';
    if (partido.jornadaManual) partido.jornada = Number(valor);
  }

  get fechaDelDiaSeleccionado(): string {
    const dia = this.resolverDiaKey();
    const canchas = this.rolCompletoGemini?.[dia];
    if (canchas && typeof canchas === 'object') {
      for (const lista of Object.values(canchas)) {
        if (!Array.isArray(lista)) continue;
        const conFecha = lista.find(
          (partido: any) =>
            partido && typeof partido === 'object' && this.parseFechaLocal(partido.fecha)
        );
        if (conFecha?.fecha) return conFecha.fecha;
      }
    }
    const base = this.fechaSeleccionada || this.formatearISO(new Date());
    return this.fechaParaDia(dia, base);
  }

  // Filtra los datos almacenados de Gemini según el día y campo seleccionados
  filtrarPartidosPorFiltrosActuales() {
    if (!this.rolCompletoGemini) return;

    const diaKey = this.resolverDiaKey();
    const dia = this.rolCompletoGemini?.[diaKey];

    if (dia && typeof dia === 'object') {
      const campoKey = this.resolverCampoKey(dia);
      this.listaPartidos = dia[campoKey] || [];
    } else {
      this.listaPartidos = []; // Vacío si no hay partidos agendados para ese día/campo
    }
  }

  private resolverDiaKey(): string {
    const canonico = this.capitalizarDias(this.diaSemana);
    if (!this.rolCompletoGemini) return canonico;

    const objetivo = this.normalizarNombre(canonico);
    const encontrado = Object.keys(this.rolCompletoGemini)
      .filter((k) => !k.startsWith('_'))
      .find((k) => this.normalizarNombre(k) === objetivo);
    return encontrado || canonico;
  }

  private resolverCampoKey(diaObj: any): string {
    const canonico = `Cancha ${this.numeroCampo}`;
    if (!diaObj || typeof diaObj !== 'object') return canonico;

    const objetivo = this.normalizarNombre(canonico);
    const claves = Object.keys(diaObj);
    const encontrado = claves.find((k) => this.normalizarNombre(k) === objetivo);
    if (encontrado) return encontrado;

    const numero = String(this.numeroCampo);
    const porNumero = claves.find((k) =>
      new RegExp(`(^|\\s)${numero}($|\\s)`).test(this.normalizarNombre(k))
    );
    return porNumero || canonico;
  }

  // Auxiliar para formatear las llaves del JSON de Gemini ("Lunes", "Martes", "Miercoles", "Jueves")
  private capitalizarDias(dia: string): string {
    const formato: { [key: string]: string } = {
      'LUNES': 'Lunes',
      'MARTES': 'Martes',
      'MIÉRCOLES': 'Miércoles',
      'JUEVES': 'Jueves',
      'VIERNES': 'Viernes',
      'SÁBADO': 'Sabado',
      'DOMINGO': 'Domingo'
    };
    return formato[dia] || dia;
  }

async actualizarPartidos(): Promise<void> {
    try {
      const datosParseados = JSON.parse(this.jsonTexto);
      
      // Si el usuario edita o pega directamente la estructura completa (Día -> Cancha)
      if (datosParseados && typeof datosParseados === 'object' && !Array.isArray(datosParseados)) {
        this.rolCompletoGemini = datosParseados;
        this.normalizarRol(datosParseados);
        this.calcularFechas();
        await this.calcularJornadas();

        // Conservamos los cambios manuales (incluyendo los IDs) en el LocalStorage
        this.jsonTexto = JSON.stringify(this.rolCompletoGemini, null, 2);
        localStorage.setItem('rol_juegos_aguigol', this.jsonTexto);
        
        this.filtrarPartidosPorFiltrosActuales();
        this.refrescarEditor();
      } else if (Array.isArray(datosParseados)) {
        // Si solo pega un arreglo plano de partidos directos
        this.normalizarRol(datosParseados);
        this.listaPartidos = datosParseados;
        this.jsonTexto = JSON.stringify(datosParseados, null, 2);
      }
      alert('¡Posters y datos actualizados con éxito!');
    } catch (error) {
      alert('Error: El formato del JSON no es correcto. Revisa las comillas y comas.');
    }
  }

  // ============================== Editor del rol ==============================

  get categoriasDisponibles(): any[] {
    const mapa = new Map<number, any>();
    this.listaOficialEquipos.forEach((e: any) => {
      if (!this.idValido(e.id_categoria)) return;
      const id = Number(e.id_categoria);
      if (!mapa.has(id)) {
        mapa.set(id, { id, nombre: e.categoria || 'Sin categoría' });
      }
    });
    return Array.from(mapa.values()).sort((a, b) => String(a.nombre).localeCompare(String(b.nombre)));
  }

  get equiposDisponibles(): any[] {
    const mapa = new Map<string, any>();
    this.listaOficialEquipos.forEach((e: any) => {
      if (!e.nombreEquipo || !this.idValido(e.id_equipo)) return;
      const id = Number(e.id_equipo);
      const idCategoria = this.idValido(e.id_categoria) ? Number(e.id_categoria) : null;
      // Clave compuesta: permite el mismo equipo en múltiples categorías.
      const clave = `${id}::${idCategoria ?? 'sin-cat'}`;
      if (!mapa.has(clave)) {
        mapa.set(clave, {
          id,
          nombre: e.nombreEquipo,
          categoria: e.categoria,
          idCategoria,
          logo: e.logo
        });
      }
    });
    return Array.from(mapa.values()).sort((a, b) => String(a.nombre).localeCompare(String(b.nombre)));
  }

  equiposPorCategoria(partido: any): any[] {
    const idCategoria = this.idValido(partido?.categoria_id) ? Number(partido.categoria_id) : null;
    if (idCategoria == null) {
      const unicos = new Map<number, any>();
      this.equiposDisponibles.forEach((equipo) => {
        if (!unicos.has(Number(equipo.id))) {
          unicos.set(Number(equipo.id), equipo);
        }
      });
      return Array.from(unicos.values());
    }
    return this.equiposDisponibles.filter((equipo) => Number(equipo.idCategoria) === idCategoria);
  }

  categoriaActualNoDisponible(partido: any): boolean {
    const id = this.idValido(partido?.categoria_id) ? Number(partido.categoria_id) : null;
    if (id == null) return false;
    return !this.categoriasDisponibles.some((cat) => Number(cat.id) === id);
  }

  equipoActualNoDisponible(partido: any, lado: 'local' | 'visitante'): boolean {
    const campoId = lado === 'local' ? 'localId' : 'visitanteId';
    const id = this.idValido(partido?.[campoId]) ? Number(partido[campoId]) : null;
    if (id == null || id === this.equipoNuevoId) return false;
    return !this.buscarEquipoPorId(id);
  }

  equipoEsProvisional(partido: any, lado: 'local' | 'visitante'): boolean {
    const campoId = lado === 'local' ? 'localId' : 'visitanteId';
    const id = this.idValido(partido?.[campoId]) ? Number(partido[campoId]) : null;
    return id === this.equipoNuevoId || this.equipoActualNoDisponible(partido, lado);
  }

  private obtenerListaActual(crear: boolean): any[] | null {
    if (!this.rolCompletoGemini) {
      if (!crear) return null;
      this.rolCompletoGemini = {};
    }

    const dia = this.resolverDiaKey();

    if (crear) {
      if (!this.rolCompletoGemini[dia]) this.rolCompletoGemini[dia] = {};
      const campo = this.resolverCampoKey(this.rolCompletoGemini[dia]);
      if (!Array.isArray(this.rolCompletoGemini[dia][campo])) {
        this.rolCompletoGemini[dia][campo] = [];
      }
      return this.rolCompletoGemini[dia][campo];
    }

    const campo = this.resolverCampoKey(this.rolCompletoGemini?.[dia]);
    const lista = this.rolCompletoGemini?.[dia]?.[campo];
    return Array.isArray(lista) ? lista : null;
  }

  refrescarEditor(): void {
    if (!this.rolCompletoGemini) {
      this.editorPartidos = [];
      this.actualizarAdvertencias();
      return;
    }

    this.editorPartidos = this.obtenerListaActual(false) || [];
    this.actualizarAdvertencias();
  }

  agregarPartido(): void {
    const lista = this.obtenerListaActual(true);
    if (!lista) return;

    lista.push({
      categoria: '',
      categoria_id: null,
      categoriaManual: false,
      local: '',
      localId: null,
      localIdManual: false,
      visitante: '',
      visitanteId: null,
      visitanteIdManual: false,
      horario: '',
      fecha: this.fechaDelDiaSeleccionado,
      jornada: null,
      jornadaManual: false
    });
    this.refrescarEditor();
  }

  seleccionarCategoria(partido: any, id: number | null): void {
    if (!partido) return;

    const categoriaAnterior = String(partido.categoria_id ?? '');
    const categoriaId = this.idValido(id) ? Number(id) : null;
    const categoria = categoriaId != null
      ? this.categoriasDisponibles.find((cat) => Number(cat.id) === categoriaId)
      : null;

    partido.categoria = categoria?.nombre ?? '';
    partido.categoria_id = categoriaId;
    partido.categoriaManual = false;

    if (String(partido.categoria_id ?? '') !== categoriaAnterior && !partido.jornadaManual) {
      partido.jornada = null;
    }

    if (String(partido.categoria_id ?? '') !== categoriaAnterior) {
      this.limpiarEquipoSiNoPertenece(partido, 'local', categoriaId);
      this.limpiarEquipoSiNoPertenece(partido, 'visitante', categoriaId);
    }

    this.actualizarAdvertencias();
  }

  seleccionarEquipo(partido: any, lado: 'local' | 'visitante', id: number | null): void {
    if (!partido) return;

    const campoId = lado === 'local' ? 'localId' : 'visitanteId';
    const campoManual = lado === 'local' ? 'localIdManual' : 'visitanteIdManual';
    const campoLogo = lado === 'local' ? 'localLogo' : 'visitanteLogo';
    const idAnterior = this.idValido(partido[campoId]) ? Number(partido[campoId]) : null;
    const equipoId = id === this.equipoNuevoId
      ? this.equipoNuevoId
      : this.idValido(id) ? Number(id) : null;

    partido[campoId] = equipoId;
    partido[campoManual] = equipoId != null;

    if (equipoId == null) {
      partido[lado] = '';
      partido[campoLogo] = '';
    } else if (equipoId === this.equipoNuevoId) {
      if (idAnterior !== this.equipoNuevoId) {
        partido[lado] = 'Nuevo equipo';
      }
      partido[campoLogo] = '';
    } else {
      const equipo = this.buscarEquipoPorId(equipoId);
      if (equipo) {
        partido[lado] = equipo.nombreEquipo;
        partido[campoLogo] = equipo.logo || '';
      }
    }

    this.actualizarAdvertencias();
  }

  private limpiarEquipoSiNoPertenece(partido: any, lado: 'local' | 'visitante', idCategoria: number | null): void {
    if (idCategoria == null) return;

    const campoId = lado === 'local' ? 'localId' : 'visitanteId';
    const campoManual = lado === 'local' ? 'localIdManual' : 'visitanteIdManual';
    const campoLogo = lado === 'local' ? 'localLogo' : 'visitanteLogo';
    const id = this.idValido(partido?.[campoId]) ? Number(partido[campoId]) : null;

    if (id == null || id === this.equipoNuevoId) return;

    // Un equipo puede existir en múltiples categorías: solo limpiar si ningún registro de ese equipo coincide.
    const registros = this.listaOficialEquipos.filter((e: any) => Number(e.id_equipo) === id);
    const coincideCategoria = registros.some(
      (e: any) => this.idValido(e.id_categoria) && Number(e.id_categoria) === idCategoria
    );
    const tieneCategoriaConocida = registros.some((e: any) => this.idValido(e.id_categoria));

    if (tieneCategoriaConocida && !coincideCategoria) {
      partido[campoId] = null;
      partido[lado] = '';
      partido[campoLogo] = '';
      partido[campoManual] = false;
    }
  }

  eliminarPartido(index: number): void {
    const lista = this.obtenerListaActual(false);
    if (!lista || index < 0 || index >= lista.length) return;

    lista.splice(index, 1);
    this.refrescarEditor();
  }

  resolverEquipoPorId(partido: any, lado: 'local' | 'visitante'): void {
    if (!partido) return;

    const campoId = lado === 'local' ? 'localId' : 'visitanteId';
    const campoManual = lado === 'local' ? 'localIdManual' : 'visitanteIdManual';
    const campoLogo = lado === 'local' ? 'localLogo' : 'visitanteLogo';
    const id = this.idValido(partido[campoId]) ? Number(partido[campoId]) : null;
    const categoriaAnterior = String(partido.categoria_id ?? '');

    partido[campoId] = id;
    partido[campoManual] = id != null;

    if (id == null) {
      this.resolverEquipoPorNombre(partido, lado);
      return;
    }

    const equipo = this.buscarEquipoPorId(id);
    if (equipo) {
      partido[lado] = equipo.nombreEquipo;
      partido[campoLogo] = equipo.logo || '';
      if (!partido.categoriaManual) {
        partido.categoria = equipo.categoria || partido.categoria;
        if (this.idValido(equipo.id_categoria)) {
          partido.categoria_id = Number(equipo.id_categoria);
        }
      }
    }

    if (String(partido.categoria_id ?? '') !== categoriaAnterior && !partido.jornadaManual) {
      partido.jornada = null;
    }

    this.actualizarAdvertencias();
  }

  resolverEquipoPorNombre(partido: any, lado: 'local' | 'visitante'): void {
    if (!partido) return;

    const campoId = lado === 'local' ? 'localId' : 'visitanteId';
    const campoManual = lado === 'local' ? 'localIdManual' : 'visitanteIdManual';
    const campoLogo = lado === 'local' ? 'localLogo' : 'visitanteLogo';
    const equipo = this.buscarEquipoOficial(partido[lado], partido[campoId]);
    const categoriaAnterior = String(partido.categoria_id ?? '');

    partido[campoManual] = false;

    if (equipo) {
      partido[lado] = equipo.nombreEquipo;
      partido[campoId] = this.idValido(equipo.id_equipo) ? Number(equipo.id_equipo) : null;
      partido[campoLogo] = equipo.logo || '';
      if (!partido.categoriaManual) {
        partido.categoria = equipo.categoria || partido.categoria;
        if (this.idValido(equipo.id_categoria)) {
          partido.categoria_id = Number(equipo.id_categoria);
        }
      }
    } else {
      partido[campoId] = this.idValido(partido[campoId]) ? Number(partido[campoId]) : null;
      partido[campoLogo] = '';
    }

    if (String(partido.categoria_id ?? '') !== categoriaAnterior && !partido.jornadaManual) {
      partido.jornada = null;
    }

    this.actualizarAdvertencias();
  }

  resolverCategoriaPorNombre(partido: any): void {
    if (!partido) return;

    const categoriaAnterior = String(partido.categoria_id ?? '');
    const nombre = this.normalizarNombre(partido.categoria);
    const categoria = this.buscarCategoriaOficial(partido.categoria, null);

    partido.categoriaManual = !!nombre;

    if (categoria) {
      partido.categoria = categoria.categoria || partido.categoria;
      partido.categoria_id = this.idValido(categoria.id_categoria)
        ? Number(categoria.id_categoria)
        : null;
    } else {
      partido.categoria_id = this.idValido(partido.categoria_id) ? Number(partido.categoria_id) : null;
    }

    if (String(partido.categoria_id ?? '') !== categoriaAnterior && !partido.jornadaManual) {
      partido.jornada = null;
    }

    this.actualizarAdvertencias();
  }

  resolverCategoriaPorId(partido: any): void {
    if (!partido) return;

    const categoriaAnterior = String(partido.categoria_id ?? '');
    const id = this.idValido(partido.categoria_id) ? Number(partido.categoria_id) : null;

    partido.categoria_id = id;
    partido.categoriaManual = id != null;

    if (id == null) {
      this.resolverCategoriaPorNombre(partido);
      return;
    }

    const categoria = this.buscarCategoriaPorId(id);
    if (categoria) {
      partido.categoria = categoria.categoria || partido.categoria;
    }

    if (String(partido.categoria_id ?? '') !== categoriaAnterior && !partido.jornadaManual) {
      partido.jornada = null;
    }

    this.actualizarAdvertencias();
  }

  private actualizarAdvertencias(): void {
    const avisos: string[] = [];

    (this.editorPartidos || []).forEach((p: any, i: number) => {
      const vacio = !p.local && !p.visitante && !p.horario && !p.categoria;
      if (vacio) return;

      const faltantes: string[] = [];
      if (!this.idValido(p.localId)) faltantes.push('ID local');
      if (!this.idValido(p.visitanteId)) faltantes.push('ID visitante');
      if (!this.idValido(p.categoria_id)) faltantes.push('ID categoría');

      if (faltantes.length > 0) {
        const nombre = [p.local, p.visitante].filter(Boolean).join(' vs ') || `Partido ${i + 1}`;
        avisos.push(
          `${nombre}: falta ${faltantes.join(', ')}. No se podrá usar en papeletas hasta registrar el equipo.`
        );
      }

      if (this.listaOficialEquipos.length > 0) {
        if (this.idValido(p.localId) && !this.buscarEquipoPorId(p.localId)) {
          avisos.push(
            `${p.local || 'Equipo local'}: el ID local ${p.localId} no está registrado (provisional). Si el partido no es práctica, fallará al crear el partido.`
          );
        }
        if (this.idValido(p.visitanteId) && !this.buscarEquipoPorId(p.visitanteId)) {
          avisos.push(
            `${p.visitante || 'Equipo visitante'}: el ID visitante ${p.visitanteId} no está registrado (provisional). Si el partido no es práctica, fallará al crear el partido.`
          );
        }
      }
    });

    this.advertenciasEditor = avisos;
  }

  async guardarCambiosEditor(): Promise<void> {
    if (!this.rolCompletoGemini) {
      alert('No hay un rol para guardar.');
      return;
    }

    const lista = this.obtenerListaActual(false);
    if (lista) {
      for (let i = lista.length - 1; i >= 0; i--) {
        const p = lista[i];
        const vacio = !p.local && !p.visitante && !p.horario && !p.categoria;
        if (vacio) lista.splice(i, 1);
      }
    }

    this.normalizarRol(this.rolCompletoGemini);
    this.calcularFechas();
    await this.calcularJornadas();
    this.jsonTexto = JSON.stringify(this.rolCompletoGemini, null, 2);
    localStorage.setItem('rol_juegos_aguigol', this.jsonTexto);
    this.filtrarPartidosPorFiltrosActuales();
    this.refrescarEditor();
    alert('Cambios guardados en el rol.');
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
        // Reparamos el rol cargado previamente con los IDs oficiales de la API
        this.normalizarRolExistente();
        this.filtrarPartidosPorFiltrosActuales();
        this.refrescarEditor();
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
