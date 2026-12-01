import { Component, OnInit, inject } from '@angular/core';
import { RouterModule } from '@angular/router';
import { environment } from '../../../environments/environment';
import { LigasService } from '../../service/peticiones/ligas/ligas.service';

interface League {
  id: number;
  name: string;
  Alias: string;
  logo?: string;
}

@Component({
  selector: 'app-menu-main',
  imports: [RouterModule],
  templateUrl: './menu-main.component.html',
  styleUrl: './menu-main.component.css',
  standalone: true,
})
export class MenuMainComponent implements OnInit {
  private ligasService = inject(LigasService);
  leagues: League[] = [];
  loading = true;
  error = '';
  imageBasePath = `${environment.baseUrlPublic}/teams`;

  ngOnInit(): void {
    this.ligasService.getAllLeagues().subscribe({
      next: (data: League[]) => {
        this.leagues = (data || []).filter((league) => league?.Alias);
        this.loading = false;
      },
      error: () => {
        this.error = 'No se pudieron cargar las ligas.';
        this.loading = false;
      },
    });
  }

  onLogoError(event: Event): void {
    const img = event.target as HTMLImageElement;
    img.style.display = 'none';
    img.parentElement?.classList.add('logo-fallback');
  }

  getInitials(alias: string): string {
    return (alias || '?').slice(0, 3).toUpperCase();
  }
}
