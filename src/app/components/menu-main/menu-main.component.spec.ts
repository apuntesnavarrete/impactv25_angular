import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { MenuMainComponent } from './menu-main.component';
import { LigasService } from '../../service/peticiones/ligas/ligas.service';
import { provideRouter } from '@angular/router';

describe('MenuMainComponent', () => {
  let component: MenuMainComponent;
  let fixture: ComponentFixture<MenuMainComponent>;
  let ligasServiceMock: { getAllLeagues: jasmine.Spy };

  beforeEach(async () => {
    ligasServiceMock = {
      getAllLeagues: jasmine.createSpy('getAllLeagues').and.returnValue(
        of([
          { id: 1, name: 'Pro Champions Leagues', Alias: 'PRO', logo: 'default_league.jpg' },
          { id: 2, name: 'Liga de las Estrellas ED', Alias: 'ED', logo: 'default_league.jpg' },
        ])
      ),
    };

    await TestBed.configureTestingModule({
      imports: [MenuMainComponent],
      providers: [provideRouter([]), { provide: LigasService, useValue: ligasServiceMock }],
    }).compileComponents();

    fixture = TestBed.createComponent(MenuMainComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should render league aliases and names from service', () => {
    const aliases = fixture.nativeElement.querySelectorAll('.league-alias');
    const names = fixture.nativeElement.querySelectorAll('.league-name');
    expect(aliases.length).toBe(2);
    expect(aliases[0].textContent).toContain('PRO');
    expect(aliases[1].textContent).toContain('ED');
    expect(names[0].textContent).toContain('Pro Champions Leagues');
  });

  it('should show error state when service fails', () => {
    ligasServiceMock.getAllLeagues.and.returnValue(throwError(() => new Error('fail')));
    fixture = TestBed.createComponent(MenuMainComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('No se pudieron cargar las ligas.');
  });
});
