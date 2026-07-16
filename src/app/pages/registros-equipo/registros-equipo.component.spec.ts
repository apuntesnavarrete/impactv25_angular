import { ComponentFixture, TestBed } from '@angular/core/testing';

import { RegistrosEquipoComponent } from './registros-equipo.component';

describe('RegistrosEquipoComponent', () => {
  let component: RegistrosEquipoComponent;
  let fixture: ComponentFixture<RegistrosEquipoComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RegistrosEquipoComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(RegistrosEquipoComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
