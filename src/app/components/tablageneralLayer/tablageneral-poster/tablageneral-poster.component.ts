import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { environment } from '../../../../environments/environment';
import { getTemaPoster } from '../../../config/ligas-theme.config';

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

  get estilosTema(): Record<string, string> {
    const t = getTemaPoster(this.liga);
    return {
      '--poster-bg': t.background,
      '--poster-shadow': t.shadow,
      '--poster-text': t.text,
      '--poster-title': t.title,
      '--poster-fecha': t.fecha,
      '--poster-border': t.border,
      '--poster-cell-border': t.cellBorder,
      '--poster-head-bg': t.headBg,
      '--poster-head-border': t.headBorder,
      '--poster-head-text': t.headText,
      '--poster-row-bg': t.rowBg,
      '--poster-row-alt': t.rowAltBg,
      '--poster-dots': t.dots
    };
  }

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

  getMovimientoTexto(equipo: any): string {
    const movimiento = equipo?.movimiento;

    if (movimiento === null || movimiento === undefined) return '·';
    if (movimiento > 0) return `▲ ${movimiento}`;
    if (movimiento < 0) return `▼ ${Math.abs(movimiento)}`;

    return '=';
  }

  getMovimientoClase(equipo: any): string {
    const movimiento = equipo?.movimiento;

    if (movimiento === null || movimiento === undefined) return 'poster-mov-nuevo';
    if (movimiento > 0) return 'poster-mov-sube';
    if (movimiento < 0) return 'poster-mov-baja';

    return 'poster-mov-igual';
  }

  getMovimientoTitulo(equipo: any): string {
    const movimiento = equipo?.movimiento;

    if (movimiento === null || movimiento === undefined) return 'Sin referencia anterior';
    if (movimiento > 0) return `Subió ${movimiento} posición(es)`;
    if (movimiento < 0) return `Bajó ${Math.abs(movimiento)} posición(es)`;

    return 'Se mantuvo en la misma posición';
  }
}
