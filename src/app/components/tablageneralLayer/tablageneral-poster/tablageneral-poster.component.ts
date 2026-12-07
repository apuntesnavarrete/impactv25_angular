import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { environment } from '../../../../environments/environment';

type ResultadoRacha = 'V' | 'E' | 'D' | 'N';

@Component({
  selector: 'app-tabla-general-poster',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './tablageneral-poster.component.html',
  styleUrl: './tablageneral-poster.component.css'
})
export class TablaGeneralPosterComponent {
  @Input() clasificacion: any[] = [];
  @Input() liga?: string;
  @Input() categoria?: string;
  @Input() jornada?: number | null;
  @Input() fecha = '';
  @Input() cancha = 'Canchas las gemelas';

  apiruta = environment.baseUrlPublic;

  getDF(equipo: any): number {
    return (equipo.goles ?? 0) - (equipo.golesRecibidos ?? 0);
  }

  getNombreEquipo(equipo: any): string {
    return (equipo.equipo ?? '').replace(/_/g, ' ');
  }

  getLogoEquipo(equipo: any): string {
    return `${this.apiruta}/teams/${equipo.logo}`;
  }

  getLogoLiga(): string | null {
    const liga = (this.liga ?? '').toUpperCase();

    if (liga === 'AGUIGOL') {
      return `${this.apiruta}/teams/aguigol.png`;
    }

    if (liga === 'ED' || liga === 'PRO') {
      return `${this.apiruta}/teams/liga${liga}.png`;
    }

    return null;
  }

  getCategoriaLabel(): string {
    if (!this.categoria) return '';

    return this.categoria
      .replace(/^sub\s*-?\s*(\d+)$/i, 'SUB-$1')
      .toUpperCase();
  }

  getSimboloRacha(resultado: ResultadoRacha): string {
    switch (resultado) {
      case 'V':
        return '✓';
      case 'E':
        return '—';
      case 'D':
        return '✗';
      default:
        return '·';
    }
  }

  getTituloRacha(resultado: ResultadoRacha): string {
    switch (resultado) {
      case 'V':
        return 'Victoria';
      case 'E':
        return 'Empate';
      case 'D':
        return 'Derrota';
      default:
        return 'Sin partido';
    }
  }
}
