import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';

import { TablaGeneralService } from './tabla-general.service';
import { environment } from '../../../../environments/environment';

describe('TablaGeneralService', () => {
  let service: TablaGeneralService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule]
    });
    service = TestBed.inject(TablaGeneralService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should request standings up to a given matchday', () => {
    const filas = [{ equipoId: 1, puntos: 3 }];
    let respuesta: unknown;

    service.getTablaGeneralByIdtorneoAndJornada(7, 4).subscribe((data) => {
      respuesta = data;
    });

    const req = httpMock.expectOne(`${environment.baseUrl}/tablageneral/7/jornada/4`);
    expect(req.request.method).toBe('GET');
    req.flush(filas);

    expect(respuesta).toEqual(filas);
  });
});
