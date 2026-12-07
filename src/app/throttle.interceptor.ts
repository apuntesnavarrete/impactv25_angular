import {
  HttpInterceptor,
  HttpRequest,
  HttpHandler,
  HttpEvent
} from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { tap } from 'rxjs/operators';

@Injectable()
export class ThrottleInterceptor implements HttpInterceptor {
  private readonly ventanaMs = 3000;
  private readonly ultimasPeticiones = new Map<string, number>();

  intercept(req: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {
    if (req.method !== 'POST') {
      return next.handle(req);
    }

    const ahora = Date.now();
    this.limpiarAntiguas(ahora);

    const clave = this.clavePeticion(req);
    const ultima = this.ultimasPeticiones.get(clave);
    if (ultima != null && ahora - ultima < this.ventanaMs) {
      console.warn('Petición POST duplicada bloqueada', clave);
      return throwError(() => new Error('Doble clic detectado'));
    }

    this.ultimasPeticiones.set(clave, ahora);
    return next.handle(req).pipe(
      tap({
        error: () => this.ultimasPeticiones.delete(clave)
      })
    );
  }

  private limpiarAntiguas(ahora: number): void {
    for (const [clave, timestamp] of this.ultimasPeticiones) {
      if (ahora - timestamp >= this.ventanaMs) {
        this.ultimasPeticiones.delete(clave);
      }
    }
  }

  private clavePeticion(req: HttpRequest<any>): string {
    return `${req.method} ${req.urlWithParams} ${this.huellaBody(req.body)}`;
  }

  private huellaBody(body: any): string {
    if (body == null) return '';

    if (body instanceof FormData) {
      const partes: string[] = [];
      body.forEach((valor, clave) => {
        if (valor instanceof File) {
          partes.push(`${clave}:${valor.name}:${valor.size}:${valor.lastModified}`);
        } else {
          partes.push(`${clave}:${String(valor)}`);
        }
      });
      return partes.join('|');
    }

    if (typeof body === 'string') return body;

    try {
      return JSON.stringify(body);
    } catch {
      return String(body);
    }
  }
}