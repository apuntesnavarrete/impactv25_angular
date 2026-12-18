import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { HttpClient, HttpHeaders } from '@angular/common/http';

@Injectable({
  providedIn: 'root'
})
export class RostersService {
  private baseUrl = environment.baseUrl;

  constructor(private http: HttpClient) { }


  getRosters(): Observable<any> {
      return this.http.get<any>(`${this.baseUrl}/rosters`);
    }

  getRostersByIdTournament(id: string): Observable<any> {
    const headers = new HttpHeaders();

    return this.http.get(`${this.baseUrl}/rosters/tournament/${id}`, { headers });
  }


  getRostersByTournamentAndTeam(idTorneo: number, idTeam: number): Observable<any> {
  return this.http.get(`${this.baseUrl}/rosters/tournament/${idTorneo}/team/${idTeam}`);
}


  addRoster(data: any): Observable<any> {
  const token = localStorage.getItem('token');
  const headers = {
    Authorization: `Bearer ${token}`
  };

  return this.http.post(`${this.baseUrl}/rosters`, data, { headers });
}

  // TODO(backend): agregar PATCH /api/v1/Rosters/:id para actualización parcial (solo dorsal) y evitar enviar body completo.
  updateRoster(id: number | string, data: any): Observable<any> {
    const token = localStorage.getItem('token');
    const headers = new HttpHeaders({
      Authorization: `Bearer ${token}`
    });

    return this.http.put(`${this.baseUrl}/rosters/${id}`, data, { headers });
  }

  deleteRoster(id: number | string): Observable<any> {
    const token = localStorage.getItem('token');
    const headers = new HttpHeaders({
      Authorization: `Bearer ${token}`
    });

    return this.http.delete(`${this.baseUrl}/rosters/${id}`, { headers });
  }


}
