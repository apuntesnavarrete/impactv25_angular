import { Component, inject, OnInit } from '@angular/core';
import { environment } from '../../../../environments/environment';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../../service/auth/auth.service';
import { CategoriasService } from '../../../service/peticiones/categorias/categorias.service';

@Component({
  selector: 'app-categoria',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './categoria.component.html',
  styleUrls: ['./categoria.component.css']
})
export class CategoriaComponent implements OnInit {
  private categoriesApiService = inject(CategoriasService);
  private authService = inject(AuthService);

  categorias: any[] = [];
  apiruta: string = environment.baseUrlPublic;
  searchQuery: string = '';
  isLoggedIn = false;

  ngOnInit(): void {
    this.categoriesApiService.getAllCategories().subscribe((data: any) => {
      this.categorias = data || [];
    });

    this.isLoggedIn = this.authService.isLoggedIn();
  }

  filteredCategories() {
    const base = (this.categorias || []).slice().reverse();
    if (!this.searchQuery) return base;
    const query = this.searchQuery.toLowerCase();
    return base.filter((cat) =>
      String(cat.categorias || '').toLowerCase().includes(query) ||
      String(cat.id ?? '').toLowerCase().includes(query)
    );
  }
}
