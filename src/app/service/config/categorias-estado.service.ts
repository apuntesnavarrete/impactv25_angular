import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class CategoriasEstadoService {
  // TEMP FRONT: estado local por navegador, por liga.
  // Quitar cuando backend exponga isActive/active por liga-categoría o soporte ?active=true en /tournaments/unique-categories/:alias.
  private readonly storageKey = 'impactv25.categorias.inactivas.porLiga';

  private normalizar(valor: string): string {
    return String(valor ?? '').trim().toLowerCase();
  }

  private leerTodo(): Record<string, string[]> {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
      const out: Record<string, string[]> = {};
      for (const [liga, categorias] of Object.entries(parsed as Record<string, unknown>)) {
        const ligaKey = this.normalizar(liga);
        if (!ligaKey || !Array.isArray(categorias)) continue;
        out[ligaKey] = categorias.map((n: any) => this.normalizar(String(n))).filter(Boolean);
      }
      return out;
    } catch {
      return {};
    }
  }

  private guardarTodo(todo: Record<string, string[]>): void {
    localStorage.setItem(this.storageKey, JSON.stringify(todo));
  }

  private leerInactivas(liga: string): Set<string> {
    const ligaKey = this.normalizar(liga);
    if (!ligaKey) return new Set();
    const todo = this.leerTodo();
    return new Set(todo[ligaKey] ?? []);
  }

  isActiva(liga: string, nombre: string): boolean {
    const ligaKey = this.normalizar(liga);
    const catKey = this.normalizar(nombre);
    if (!ligaKey || !catKey) return true;
    return !this.leerInactivas(liga).has(catKey);
  }

  setActiva(liga: string, nombre: string, activa: boolean): void {
    const ligaKey = this.normalizar(liga);
    const catKey = this.normalizar(nombre);
    if (!ligaKey || !catKey) return;
    const todo = this.leerTodo();
    const inactivas = new Set(todo[ligaKey] ?? []);
    if (activa) {
      inactivas.delete(catKey);
    } else {
      inactivas.add(catKey);
    }
    if (inactivas.size === 0) {
      delete todo[ligaKey];
    } else {
      todo[ligaKey] = Array.from(inactivas);
    }
    this.guardarTodo(todo);
  }

  filtrarActivas(liga: string, nombres: string[]): string[] {
    return (nombres ?? []).filter((nombre) => this.isActiva(liga, nombre));
  }

  getInactivas(liga: string): string[] {
    return Array.from(this.leerInactivas(liga));
  }
}
