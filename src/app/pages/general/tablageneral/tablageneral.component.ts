import { Component, OnInit } from '@angular/core';
import { TablaGeneralService } from '../../../service/peticiones/tablageneral/tabla-general.service';
import { CommonModule } from '@angular/common';
import { TablaGeneralLayerComponent } from '../../../components/tablageneralLayer/tablageneral-layer/tablageneral-layer.component';
import { BtnDescargarComponent } from '../../../components/utils/btn-descargar/btn-descargar.component';
import { ActivatedRoute } from '@angular/router';
import { TournamentsApiService } from '../../../service/peticiones/torneos/torneos.service';
import { MenuCategoriaComponent } from "../../../menu/menu-categoria/menu-categoria.component";
import { EquiposApiService } from '../../../service/peticiones/teams/teams.service';
import html2canvas from 'html2canvas';

interface ClasificacionRow {
  equipoId: number | string;
  equipo: string;
  puntos: number;
  goles: number;
  golesRecibidos: number;
  partidosJugados: number;
  partidosGanados: number;
  partidosPerdidos: number;
  partidosGanadosDesempate: number;
  partidosPerdidosDesempate: number;
}

@Component({
  selector: 'app-tablageneral',
  standalone: true,
  imports: [CommonModule, TablaGeneralLayerComponent, BtnDescargarComponent, MenuCategoriaComponent],
  templateUrl: './tablageneral.component.html',
  styleUrls: ['./tablageneral.component.css']
})
export class TablageneralComponent implements OnInit {
  clasificacion: ClasificacionRow[] = [];
  idTorneo: number | null = null;
  mostrarJson: boolean = false; // 👈 nueva variable
  mostrarTablaSimple: boolean = false;
  liga?: string;
  categoria?: string;
  nombreArchivo: string = 'tabla-general';

  constructor(
    private tablaService: TablaGeneralService,
    private tournamentService: TournamentsApiService,
    private route: ActivatedRoute,
    private equiposService: EquiposApiService
  ) {}

 toggleJson(): void {
    this.mostrarJson = !this.mostrarJson;
  }

  toggleTablaSimple(): void {
    this.mostrarTablaSimple = !this.mostrarTablaSimple;
  }

  getDFG(equipo: ClasificacionRow): number {
    return (equipo.goles ?? 0) - (equipo.golesRecibidos ?? 0);
  }

  descargarTablaSimpleJpg(): void {
    const element = document.getElementById('tabla-simple');
    if (!element) return;

    html2canvas(element, { scale: 2, backgroundColor: '#ffffff', useCORS: true })
      .then(canvas => {
        const link = document.createElement('a');
        link.download = `${this.nombreArchivo}-simple.jpg`;
        link.href = canvas.toDataURL('image/jpeg', 0.95);
        link.click();
      })
      .catch(err => console.error('Error al generar el JPG:', err));
  }

  descargarJson(): void {
    const data = JSON.stringify(this.clasificacion, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = `${this.nombreArchivo}.json`;
    link.href = url;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 100);
  }


  ngOnInit(): void {
    this.liga = this.route.snapshot.paramMap.get('liga') ?? undefined;
    this.categoria = this.route.snapshot.paramMap.get('Categoria') ?? undefined;

    if (this.liga && this.categoria) {
      const fecha = new Date().toISOString().split('T')[0];
      this.nombreArchivo = `tabla-general-${this.liga}-${this.categoria}-${fecha}`;

      this.obtenerTorneoYClasificacion(this.liga, this.categoria);
    } else {
      console.warn('Parámetros de liga o categoría no encontrados en la URL');
    }
  }

  private obtenerTorneoYClasificacion(liga: string, categoria: string): void {
    this.tournamentService.getTournamentsByLeagueAndCategory(liga, categoria).subscribe({
      next: (torneos: any) => {
        if (torneos.length > 0) {
          const torneoMasReciente = torneos.sort((a: any, b: any) =>
            b.idName.localeCompare(a.idName)
          )[0];
          const id = torneoMasReciente.id;
          this.idTorneo = id;

          this.obtenerClasificacionFiltrada(id);
        } else {
          console.warn('No se encontró torneo para:', liga, categoria);
        }
      },
      error: (err) => {
        console.error('Error al obtener torneos:', err);
      }
    });
  }

  private obtenerClasificacionFiltrada(idTorneo: number): void {
    this.tablaService.getTablaGeneralById(idTorneo).subscribe({
      next: (data: any) => {
        const filas = data as ClasificacionRow[];
        this.equiposService.getTeamsByTournaments(String(idTorneo)).subscribe({
          next: (equipos: any) => {
            const idsEquiposTorneo = equipos
              .map((e: any) => e.teams?.id)
              .filter((id: any) => id !== undefined && id !== null)
              .map(Number);

            this.clasificacion = filas.filter((item: ClasificacionRow) =>
              idsEquiposTorneo.includes(Number(item.equipoId)) // 👈 compara número con número
            );
          },
          error: (err) => {
            console.warn('No se pudieron obtener los equipos del torneo:', err);
            this.clasificacion = filas;
          }
        });
      },
      error: (err) => {
        console.error('Error al obtener la tabla general:', err);
        this.clasificacion = [];
      }
    });
  }
}




