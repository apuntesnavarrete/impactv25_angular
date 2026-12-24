import { CommonModule } from '@angular/common';
import { Component, ElementRef, Input, OnChanges, OnDestroy, SimpleChanges, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { environment } from '../../../environments/environment';
import { getLogoLigaUrl } from '../../config/ligas-theme.config';
import { BtnDescargarComponent } from '../utils/btn-descargar/btn-descargar.component';
import { TablaGeneralService, TablaJornada } from '../../service/peticiones/tablageneral/tabla-general.service';

type EChartsCore = typeof import('echarts/core');
type EChartsInstance = import('echarts/core').ECharts;

let echartsCorePromise: Promise<EChartsCore> | null = null;

function cargarEcharts(): Promise<EChartsCore> {
  if (!echartsCorePromise) {
    echartsCorePromise = Promise.all([
      import('echarts/core'),
      import('echarts/charts'),
      import('echarts/components'),
      import('echarts/renderers')
    ]).then(([core, charts, components, renderers]) => {
      core.use([
        charts.LineChart,
        components.GridComponent,
        components.TooltipComponent,
        renderers.CanvasRenderer
      ]);
      return core;
    });
  }
  return echartsCorePromise;
}

interface EquipoEvolucion {
  id: string;
  nombre: string;
  logo: string;
  logoUrl: string;
  debut: number;
  posicionInicial: number;
  posicionFinal: number;
  posiciones: (number | null)[];
}

interface FilaPanel {
  id: string;
  nombre: string;
  logoUrl: string;
  posicion: number;
  color: string;
}

@Component({
  selector: 'app-bump-chart',
  standalone: true,
  imports: [CommonModule, FormsModule, BtnDescargarComponent],
  templateUrl: './bump-chart.component.html',
  styleUrl: './bump-chart.component.css'
})
export class BumpChartComponent implements OnChanges, OnDestroy {
  @Input() idTorneo: number | null = null;
  @Input() jornadasDisponibles: number[] = [];
  @Input() liga?: string;
  @Input() categoria?: string;
  @Input() nombreTorneo?: string;

  equipos: EquipoEvolucion[] = [];
  filasPanel: FilaPanel[] = [];
  opcionesEquipo: { id: string; nombre: string }[] = [];
  equipoSeleccionado = 'todos';
  mostrarLogosEnPuntos = false;
  jornadasOrdenadas: number[] = [];
  totalEquipos = 0;
  alturaGrafica = 320;
  cargando = false;
  error = '';

  private chart?: EChartsInstance;
  private contenedorGrafica?: ElementRef<HTMLDivElement>;
  private resizeObserver?: ResizeObserver;
  private inicializando = false;
  private destruido = false;

  @ViewChild('contenedorGrafica')
  set contenedorRef(ref: ElementRef<HTMLDivElement> | undefined) {
    if (!ref) return;
    this.contenedorGrafica = ref;
    this.inicializarGrafica(ref.nativeElement);
  }

  constructor(private tablaService: TablaGeneralService) {}

  get logoLigaUrl(): string | null {
    return getLogoLigaUrl(this.liga);
  }

  get ultimaJornada(): number | null {
    return this.jornadasOrdenadas.length > 0
      ? this.jornadasOrdenadas[this.jornadasOrdenadas.length - 1]
      : null;
  }

  get nombreArchivoDescarga(): string {
    return [
      'evolucion-posiciones',
      this.liga,
      this.categoria,
      this.nombreTorneo
    ]
      .filter(Boolean)
      .join('-')
      .replace(/[^a-zA-Z0-9_-]+/g, '-');
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['idTorneo'] || changes['jornadasDisponibles']) {
      if (this.idTorneo !== null && this.jornadasDisponibles.length > 0) {
        this.cargarDatos();
      } else {
        this.limpiar();
      }
    }
  }

  ngOnDestroy(): void {
    this.destruido = true;
    this.resizeObserver?.disconnect();
    this.chart?.dispose();
  }

  seleccionarEquipo(id: string): void {
    this.equipoSeleccionado = id;
    this.actualizarEstilos();
  }

  ocultarLogo(event: Event): void {
    (event.target as HTMLImageElement).style.display = 'none';
  }

  actualizarEstilos(): void {
    this.actualizarColoresPanel();
    if (!this.chart || this.equipos.length === 0) return;
    this.chart.setOption(
      {
        yAxis: { axisLabel: this.construirAxisLabelY() },
        series: this.construirSeries()
      },
      { replaceMerge: ['series'] }
    );
  }

  private limpiar(): void {
    this.equipos = [];
    this.filasPanel = [];
    this.opcionesEquipo = [];
    this.jornadasOrdenadas = [];
    this.totalEquipos = 0;
    this.error = '';
    this.cargando = false;
    this.renderizar();
  }

  private async inicializarGrafica(elemento: HTMLDivElement): Promise<void> {
    if (this.chart || this.inicializando || this.destruido) {
      this.renderizar();
      return;
    }

    this.inicializando = true;

    try {
      const core = await cargarEcharts();
      if (this.destruido || !elemento.isConnected) return;

      this.chart = core.init(elemento);

      if (typeof ResizeObserver !== 'undefined') {
        this.resizeObserver = new ResizeObserver(() => this.chart?.resize());
        this.resizeObserver.observe(elemento);
      }

      this.renderizar();
    } catch (err) {
      console.error('No se pudo inicializar la gráfica:', err);
      this.error = 'No se pudo inicializar la gráfica de evolución.';
    } finally {
      this.inicializando = false;
    }
  }

  private cargarDatos(): void {
    if (this.idTorneo === null) return;

    this.cargando = true;
    this.error = '';

    this.tablaService.getEvolucionPorJornada(this.idTorneo, this.jornadasDisponibles).subscribe({
      next: (tablas) => {
        this.cargando = false;
        this.procesarTablas(tablas);
        this.renderizar();
      },
      error: (err) => {
        console.error('Error al cargar la evolución de posiciones:', err);
        this.cargando = false;
        this.error = 'No se pudo cargar la evolución de posiciones.';
      }
    });
  }

  private procesarTablas(tablas: TablaJornada[]): void {
    const ordenadas = [...tablas].sort((a, b) => a.jornada - b.jornada);
    this.jornadasOrdenadas = ordenadas.map((t) => t.jornada);
    const cantidadJornadas = ordenadas.length;

    const porEquipo = new Map<string, EquipoEvolucion>();

    ordenadas.forEach(({ filas }, indiceJornada) => {
      const vistos = new Set<string>();

      filas.forEach((fila, posicion) => {
        const id = String(fila.equipoId);
        if (!id || vistos.has(id)) return;
        vistos.add(id);

        const nombre = (fila.equipo ?? '').replace(/_/g, ' ');
        let equipo = porEquipo.get(id);

        if (!equipo) {
          equipo = {
            id,
            nombre,
            logo: fila.logo ?? '',
            logoUrl: fila.logo ? `${environment.baseUrlPublic}/teams/${fila.logo}` : '',
            debut: indiceJornada,
            posicionInicial: posicion + 1,
            posicionFinal: posicion + 1,
            posiciones: Array<number | null>(cantidadJornadas).fill(null)
          };
          porEquipo.set(id, equipo);
        }

        equipo.nombre = nombre;
        equipo.logo = fila.logo ?? equipo.logo;
        equipo.posiciones[indiceJornada] = posicion + 1;
      });
    });

    const iniciales = Array.from(porEquipo.values())
      .filter((e) => e.debut === 0)
      .sort((a, b) => a.posicionInicial - b.posicionInicial);

    const tardios = Array.from(porEquipo.values())
      .filter((e) => e.debut > 0)
      .sort((a, b) => a.debut - b.debut || a.nombre.localeCompare(b.nombre, 'es'));

    const ordenInicial = [...iniciales, ...tardios];

    const ultima = cantidadJornadas - 1;

    ordenInicial.forEach((equipo, indice) => {
      equipo.posicionInicial = indice + 1;
      equipo.posicionFinal = equipo.posiciones[ultima] ?? equipo.posicionInicial;
      if (equipo.debut > 0) {
        for (let j = 0; j < equipo.debut; j++) {
          equipo.posiciones[j] = equipo.posicionInicial;
        }
      }
    });

    const porPosicionFinal = [...ordenInicial].sort(
      (a, b) => a.posicionFinal - b.posicionFinal
    );

    this.equipos = ordenInicial;
    this.filasPanel = porPosicionFinal.map((equipo) => ({
      id: equipo.id,
      nombre: equipo.nombre,
      logoUrl: equipo.logoUrl,
      posicion: equipo.posicionFinal,
      color: this.colorEquipo(ordenInicial.indexOf(equipo), false, false)
    }));
    this.actualizarColoresPanel();
    this.opcionesEquipo = porPosicionFinal.map((e) => ({ id: e.id, nombre: e.nombre }));
    this.totalEquipos = ordenInicial.length;
    this.alturaGrafica = Math.max(320, this.totalEquipos * 26);

    if (this.equipoSeleccionado !== 'todos' && !porEquipo.has(this.equipoSeleccionado)) {
      this.equipoSeleccionado = 'todos';
    }
  }

  private colorEquipo(indice: number, esSeleccionado: boolean, haySeleccion: boolean): string {
    if (esSeleccionado) return `hsl(${Math.round((indice * 137.508) % 360)}, 82%, 40%)`;
    if (haySeleccion) return '#cbd5e1';
    return `hsl(${Math.round((indice * 137.508) % 360)}, 55%, 55%)`;
  }

  private actualizarColoresPanel(): void {
    const haySeleccion = this.equipoSeleccionado !== 'todos';
    this.filasPanel = this.filasPanel.map((fila) => ({
      ...fila,
      color: this.colorEquipo(
        this.equipos.findIndex((e) => e.id === fila.id),
        haySeleccion && this.equipoSeleccionado === fila.id,
        haySeleccion
      )
    }));
  }

  private construirAxisLabelY(): any {
    return {
      show: true,
      color: '#475569',
      fontSize: 11,
      formatter: (valor: number) => (Number.isInteger(valor) ? String(valor) : '')
    };
  }

  private construirSeries(): any[] {
    const haySeleccion = this.equipoSeleccionado !== 'todos';
    const seriesEspera: any[] = [];
    const seriesReal: any[] = [];

    this.equipos.forEach((equipo, indice) => {
      const esSeleccionado = haySeleccion && this.equipoSeleccionado === equipo.id;
      const color = this.colorEquipo(indice, esSeleccionado, haySeleccion);

      if (equipo.debut > 0) {
        const datosEspera = equipo.posiciones.map((posicion, j) =>
          j <= equipo.debut ? posicion : null
        );
        seriesEspera.push({
          name: `${equipo.nombre} (espera)`,
          type: 'line',
          data: datosEspera,
          connectNulls: false,
          smooth: false,
          showSymbol: false,
          silent: true,
          z: 1,
          lineStyle: {
            color,
            width: esSeleccionado ? 2 : 1.5,
            type: 'dotted',
            opacity: haySeleccion && !esSeleccionado ? 0.25 : 0.45
          },
          itemStyle: { color },
          emphasis: { disabled: true }
        });
      }

      const usarLogo = !!equipo.logoUrl && (esSeleccionado || this.mostrarLogosEnPuntos);
      const datosReales = equipo.posiciones.map((posicion, j) => {
        if (j < equipo.debut || posicion === null) return null;
        return usarLogo
          ? { value: posicion, symbol: `image://${equipo.logoUrl}`, symbolSize: 14 }
          : posicion;
      });
      seriesReal.push({
        name: equipo.nombre,
        type: 'line',
        data: datosReales,
        connectNulls: false,
        smooth: false,
        showSymbol: !haySeleccion || esSeleccionado || usarLogo,
        symbol: 'circle',
        symbolSize: esSeleccionado ? 8 : haySeleccion ? 0 : 4,
        z: esSeleccionado ? 10 : 2,
        lineStyle: {
          color,
          width: esSeleccionado ? 4 : haySeleccion ? 1.5 : 2,
          opacity: haySeleccion && !esSeleccionado ? 0.45 : 0.85
        },
        itemStyle: {
          color,
          opacity: haySeleccion && !esSeleccionado ? 0.3 : 1,
          borderColor: '#ffffff',
          borderWidth: esSeleccionado ? 1.5 : 0
        },
        label: esSeleccionado
          ? {
              show: true,
              position: 'right',
              distance: 6,
              formatter: (params: any) => {
                const valor =
                  params.value && typeof params.value === 'object'
                    ? params.value.value
                    : params.value;
                return valor === null || valor === undefined ? '' : String(valor);
              },
              color,
              fontWeight: 'bold',
              fontSize: 11
            }
          : { show: false },
        emphasis: { focus: 'series' }
      });
    });

    return [...seriesEspera, ...seriesReal];
  }

  private renderizar(): void {
    if (!this.chart || !this.contenedorGrafica) return;

    this.contenedorGrafica.nativeElement.style.height = `${this.alturaGrafica}px`;
    this.chart.resize();

    if (this.equipos.length === 0) {
      this.chart.clear();
      return;
    }

    const etiquetas = this.jornadasOrdenadas.map((j) => `J${j}`);

    this.chart.setOption(
      {
        animationDuration: 350,
        grid: { left: 14, right: 28, top: 12, bottom: 36, containLabel: false },
        tooltip: {
          trigger: 'item',
          backgroundColor: '#ffffff',
          borderColor: '#d8dee9',
          borderWidth: 1,
          textStyle: { color: '#1c2b5e', fontSize: 12 },
          formatter: (params: any) => {
            const posicion =
              params.value && typeof params.value === 'object'
                ? params.value.value
                : params.value;
            if (posicion === null || posicion === undefined) return '';
            const jornada = this.jornadasOrdenadas[params.dataIndex];
            return `<strong>${params.seriesName}</strong><br/>Jornada ${jornada} · Posición #${posicion}`;
          }
        },
        xAxis: {
          type: 'category',
          data: etiquetas,
          boundaryGap: false,
          axisLine: { lineStyle: { color: '#cbd5e1' } },
          axisTick: { show: false },
          axisLabel: {
            color: '#475569',
            fontSize: 11,
            interval: etiquetas.length > 20 ? 'auto' : 0
          }
        },
        yAxis: {
          type: 'value',
          inverse: true,
          min: 1,
          max: Math.max(this.totalEquipos, 1),
          interval: 1,
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: this.construirAxisLabelY(),
          splitLine: { lineStyle: { color: '#e2e8f0' } }
        },
        series: this.construirSeries()
      },
      { notMerge: true }
    );
  }
}
