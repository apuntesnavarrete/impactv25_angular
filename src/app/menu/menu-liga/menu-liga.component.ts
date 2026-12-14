import { Component, inject, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { TournamentsApiService } from '../../service/peticiones/torneos/torneos.service';
import { RouterModule } from '@angular/router';
import { CommonModule } from '@angular/common';
import { CategoriasEstadoService } from '../../service/config/categorias-estado.service';

@Component({
  selector: 'app-menu-liga',
  standalone: true,
  imports: [RouterModule, CommonModule],
  templateUrl: './menu-liga.component.html',
  styleUrl: './menu-liga.component.css'
})
export class MenuLigaComponent implements OnInit {

  constructor(private route: ActivatedRoute) {}

  private tournamentsApiService = inject(TournamentsApiService);
  private categoriasEstadoService = inject(CategoriasEstadoService);

  categoryNames: string[] = [];
  todasCategorias: string[] = [];
  liga = '';
  mostrarGestion = false;

  ngOnInit() {
    const liga = this.route.snapshot.paramMap.get('liga');
    this.liga = liga ?? '';

    if (liga) {
      this.cargarCategorias(liga);
    }
  }

  private cargarCategorias(liga: string) {
    // getUniqueCategoriesByLeague ya devuelve solo activas (filtro temporal en servicio).
    this.tournamentsApiService.getUniqueCategoriesByLeague(liga).subscribe((data: string[]) => {
      this.categoryNames = data ?? [];
    });

    // Para el panel de gestión necesitamos ver también las desactivadas.
    // TODO BACKEND: cuando exista ?active=true (o isActive), traer todas con un flag en vez de este parche.
    this.tournamentsApiService.getUniqueCategoriesByLeagueRaw(liga).subscribe((data: string[]) => {
      const inactivas = new Set(this.categoriasEstadoService.getInactivas(liga));
      const activasVisibles = new Set((this.categoryNames ?? []).map((n) => n.trim().toLowerCase()));
      const nombres = new Set<string>(this.todasCategorias ?? []);
      (data ?? []).forEach((n) => nombres.add(n));
      inactivas.forEach((n) => {
        if (!activasVisibles.has(n)) {
          const original = (data ?? []).find((d) => d.trim().toLowerCase() === n);
          nombres.add(original ?? n);
        }
      });
      this.todasCategorias = Array.from(nombres);
    });
  }

  isActiva(nombre: string): boolean {
    return this.categoriasEstadoService.isActiva(this.liga, nombre);
  }

  toggleActiva(nombre: string): void {
    this.categoriasEstadoService.setActiva(this.liga, nombre, !this.isActiva(nombre));
    if (this.liga) {
      this.cargarCategorias(this.liga);
    }
  }

  getCategoriasGestion(): { nombre: string; activa: boolean }[] {
    return (this.todasCategorias ?? []).map((nombre) => ({
      nombre,
      activa: this.isActiva(nombre)
    }));
  }
}
