import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';
import { forkJoin, Observable } from 'rxjs';
import { map, shareReplay } from 'rxjs/operators';

export interface FilaTablaJornada {
  equipoId: number | string;
  equipo: string;
  logo?: string;
  [key: string]: any;
}

export interface TablaJornada {
  jornada: number;
  filas: FilaTablaJornada[];
}

@Injectable({
  providedIn: 'root'
})
export class TablaGeneralService {
  private baseUrl = environment.baseUrl;
  private cacheEvolucion = new Map<string, Observable<TablaJornada[]>>();

  constructor(private http: HttpClient) {}

  getTablaGeneralById(idtorneo: number) {
    return this.http.get(`${this.baseUrl}/tablageneral/${idtorneo}`);
  }

  getTablaGeneralByIdtorneoAndJornada(idtorneo: number, jornada: number) {
    return this.http.get(`${this.baseUrl}/tablageneral/${idtorneo}/jornada/${jornada}`);
  }

  getEvolucionPorJornada(idtorneo: number, jornadas: number[]): Observable<TablaJornada[]> {
    const ordenadas = [...jornadas].sort((a, b) => a - b);
    const clave = `${idtorneo}:${ordenadas.join(',')}`;
    const cache = this.cacheEvolucion.get(clave);

    if (cache) return cache;

    const peticion = forkJoin(
      ordenadas.map((jornada) =>
        this.http
          .get<FilaTablaJornada[]>(`${this.baseUrl}/tablageneral/${idtorneo}/jornada/${jornada}`)
          .pipe(map((filas) => ({ jornada, filas: Array.isArray(filas) ? filas : [] })))
      )
    ).pipe(shareReplay(1));

    this.cacheEvolucion.set(clave, peticion);
    return peticion;
  }
}
