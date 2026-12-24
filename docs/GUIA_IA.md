# Guía del proyecto Impactv25 / Impactv25 Project Guide

> **ES** — Documento de orientación para agentes de IA y nuevas sesiones. Describe qué hace la app, cómo está organizada, cómo se autentica, cómo habla con la API y qué convenciones/gotchas respetar antes de tocar código. Léelo antes de explorar el repositorio desde cero.
>
> **EN** — Onboarding document for AI agents and new sessions. It describes what the app does, how it is organized, how auth works, how it talks to the API, and which conventions/gotchas to respect before changing code. Read this before re-exploring the repo from scratch.

---

## 0. Cómo usar esta guía / How to use this guide

**ES**
1. Lee las secciones 1–8 para entender el sistema.
2. Consulta la sección 17 (índice archivo-por-archivo) para localizar responsabilidades.
3. Antes de implementar, revisa la sección 14 (recetas) y la 15 (convenciones y gotchas).
4. La sección 16 lista deuda técnica conocida: no la arregles sin que se te pida.

**EN**
1. Read sections 1–8 to understand the system.
2. Use section 17 (file-by-file index) to locate responsibilities.
3. Before implementing, check section 14 (recipes) and 15 (conventions & gotchas).
4. Section 16 lists known tech debt: do not fix it unless asked.

---

## 1. Resumen ejecutivo / Executive summary

**ES**
Aplicación web para administrar ligas de fútbol del proyecto “Impactv25”. Permite gestionar ligas, categorías, torneos, equipos, jugadores/participantes, planteles (rosters), partidos, tabla general, goleo y asistencias. Incluye vistas públicas de consulta, hojas imprimibles/descargables (PNG/PDF) y funciones asistidas por IA (Google Gemini) para digitalizar cédulas/roles desde imágenes y generar narrativas de partidos. La autenticación es por JWT almacenado en `localStorage`.

**EN**
Web application to manage football leagues for the “Impactv25” project. It supports leagues, categories, tournaments, teams, players/participants, rosters, matches, standings, top scorers and assists. It includes public read-only views, printable/downloadable sheets (PNG/PDF), and AI-assisted features (Google Gemini) to digitize match sheets/schedules from images and generate match narratives. Authentication is JWT stored in `localStorage`.

---

## 2. Stack y comandos / Stack & commands

| Aspecto / Aspect | Valor / Value |
|---|---|
| Framework | Angular 19.2 (standalone, sin `NgModule`) |
| Router | `provideRouter(routes)` en `src/main.ts` (NO en `appConfig`) |
| HTTP | `provideHttpClient(withFetch(), withInterceptorsFromDi())` (fetch API) |
| Estado / State | Sin NgRx; datos en componentes vía servicios |
| Estilos / Styles | CSS plano (`src/styles.css` + `.css` por componente) |
| IA / AI | `@google/generative-ai` (`gemini-2.5-flash`) |
| Descargas / Downloads | `html2canvas`, `html2pdf.js` |
| Tests | Karma + Jasmine (sin e2e) |
| Indentación / Indent | 2 espacios (`2 spaces`) |
| Comillas TS / TS quotes | Simples / Single quotes |

```sh
npm install      # instalar dependencias / install deps
npm start        # ng serve → http://localhost:4200
npm run build    # ng build → dist/
npm run watch    # ng build --watch --configuration development
npm test         # ng test (Karma)
```

> **ES** — No hay scripts de lint ni typecheck dedicados; Angular CLI es la única verificación base.
> **EN** — No dedicated lint or typecheck scripts; Angular CLI is the only baseline verification.

---

## 3. Arranque de la aplicación / Application bootstrap

**ES**
- El punto de entrada es `src/main.ts`: usa `bootstrapApplication(AppComponent, { providers: [...] })`.
- Providers reales: `provideRouter(routes)`, `provideHttpClient(withFetch(), withInterceptorsFromDi())` y el `ThrottleInterceptor` registrado vía `HTTP_INTERCEPTORS` (`multi: true`).
- **Importante:** `src/app/app.config.ts` existe pero **NO se usa**. No edites ahí asumiendo que afecta el arranque; la configuración efectiva está en `main.ts`.
- `AppComponent` renderiza el `<router-outlet>` junto con `LoginLinkComponent` y `MenuGeneralComponent` (visibles globalmente). El menú principal de inicio vive en `MenuMainComponent`, usado dentro de `HomeComponent`.

**EN**
- Entry point is `src/main.ts`: it calls `bootstrapApplication(AppComponent, { providers: [...] })`.
- Actual providers: `provideRouter(routes)`, `provideHttpClient(withFetch(), withInterceptorsFromDi())`, and `ThrottleInterceptor` registered via `HTTP_INTERCEPTORS` (`multi: true`).
- **Important:** `src/app/app.config.ts` exists but is **NOT used**. Do not edit it assuming it affects bootstrap; the effective config is in `main.ts`.
- `AppComponent` renders `<router-outlet>` plus `LoginLinkComponent` and `MenuGeneralComponent` (globally visible). The main home menu lives in `MenuMainComponent`, used inside `HomeComponent`.

---

## 4. Mapa de directorios / Directory map

```
src/
├── main.ts                      # bootstrap real / real bootstrap
├── index.html
├── styles.css                   # estilos globales / global styles
├── environments/
│   └── environment.ts           # baseUrl, baseUrlPublic, geminiApiKey
└── app/
    ├── app.component.*          # shell: outlet + login link + menu general
    ├── app.config.ts            # NO usado / NOT used
    ├── app.routes.ts            # todas las rutas / all routes
    ├── auth.guard.ts            # guard JWT / JWT guard
    ├── throttle.interceptor.ts  # anti doble clic / double-click blocker
    ├── components/              # UI reutilizable y CRUDs / reusable UI & CRUDs
    ├── pages/                   # vistas de página / page views
    ├── menu/                    # menús de navegación / navigation menus
    └── service/
        ├── auth/                # AuthService (localStorage)
        ├── gemini/              # GeminiService (IA)
        └── peticiones/          # un servicio por entidad / one service per entity
```

> **ES** — Los `.spec.ts` conviven con cada archivo. Cada componente tiene `.ts/.html/.css` co-locados.
> **EN** — `.spec.ts` files sit next to each file. Each component has co-located `.ts/.html/.css`.

---

## 5. Modelo de rutas / Routing model

**ES**
- Rutas globales: `/`, `/jugadores`, `/equipos`, `/torneos`, `/ligas`, `/categorias`, `/login`, `/goleobymes`, `/Asistenciabymes`.
- CRUD protegidas con `authGuard`: `jugadores/NewJugador`, `jugadores/edit/:id`, `equipos/NewEquipo`, `equipos/edit/:id`, `torneos/NewTorneo`, `torneo/edit/:id`, `:liga/:Categoria/addpartidos`.
- Rutas dinámicas por liga: `/:liga` muestra `MenuLigaComponent` (lista categorías).
- Rutas dinámicas por categoría: `/:liga/:Categoria` muestra `MenuCategoriaComponent` y de ahí cuelgan las vistas (`general`, `goleo`, `partidos`, `planteles`, `equipos`, `roll`, `addpartidos`, `addplanteles`, `addequipos`, `primera/addequipos`, `primera/planteles`).
- Rutas especiales por liga: `AGUIGOL/roll`, `ED/roll` (usadas por `RollvisualComponent`), `AGUIGOL/registros`, `:liga/registroImprimir`.
- Los componentes leen los parámetros así:
  ```ts
  const liga = this.route.snapshot.paramMap.get('liga') ?? undefined;
  const categoria = this.route.snapshot.paramMap.get('Categoria') ?? undefined;
  ```
  Nota el nombre exacto del parámetro: **`Categoria`** (mayúscula), no `categoria`.
- El “torneo más reciente” suele calcularse ordenando por `idName` descendente y tomando el primero:
  ```ts
  torneos.sort((a, b) => b.idName.localeCompare(a.idName))[0]
  ```
- **Orden de rutas:** las rutas dinámicas `:liga` / `:liga/:Categoria` son muy genéricas. Si agregas rutas estáticas nuevas, regístralas **antes** de las dinámicas para evitar que sean capturadas por `:liga`.

**EN**
- Global routes: `/`, `/jugadores`, `/equipos`, `/torneos`, `/ligas`, `/categorias`, `/login`, `/goleobymes`, `/Asistenciabymes`.
- `authGuard`-protected CRUD: `jugadores/NewJugador`, `jugadores/edit/:id`, `equipos/NewEquipo`, `equipos/edit/:id`, `torneos/NewTorneo`, `torneo/edit/:id`, `:liga/:Categoria/addpartidos`.
- League dynamic routes: `/:liga` renders `MenuLigaComponent` (lists categories).
- Category dynamic routes: `/:liga/:Categoria` renders `MenuCategoriaComponent`, which links to views (`general`, `goleo`, `partidos`, `planteles`, `equipos`, `roll`, `addpartidos`, `addplanteles`, `addequipos`, `primera/addequipos`, `primera/planteles`).
- Special league routes: `AGUIGOL/roll`, `ED/roll` (used by `RollvisualComponent`), `AGUIGOL/registros`, `:liga/registroImprimir`.
- Components read params like this:
  ```ts
  const liga = this.route.snapshot.paramMap.get('liga') ?? undefined;
  const categoria = this.route.snapshot.paramMap.get('Categoria') ?? undefined;
  ```
  Note the exact param name: **`Categoria`** (capital C), not `categoria`.
- “Most recent tournament” is usually derived by sorting by `idName` descending and taking the first:
  ```ts
  torneos.sort((a, b) => b.idName.localeCompare(a.idName))[0]
  ```
- **Route order:** dynamic routes `:liga` / `:liga/:Categoria` are very generic. If you add new static routes, register them **before** the dynamic ones so they are not captured by `:liga`.

---

## 6. Dominio y glosario / Domain glossary

| Término / Term | ES | EN |
|---|---|---|
| Liga | Competición raíz, referenciada por alias en la URL (`:liga`). | Root competition, referenced by alias in the URL (`:liga`). |
| Categoría | Subdivisión de una liga (sub-16, libre, femenil…). Parámetro `:Categoria`. | League subdivision (sub-16, open, women…). Param `:Categoria`. |
| Torneo | Instancia de una categoría en una liga/edición; tiene `id`, `idName`. La mayoría de consultas usan `torneoId`. | Edition instance of a category; has `id`, `idName`. Most queries use `torneoId`. |
| Equipo | Team; participa en torneos vía `teams-tournament`. | Team; participates in tournaments via `teams-tournament`. |
| Participante / Jugador | Persona (`/participants`). Los rosters lo referencian. | Person (`/participants`). Rosters reference it. |
| Roster / Plantel | Lista de jugadores de un equipo en un torneo (`/rosters`). | Players list of a team in a tournament (`/rosters`). |
| Partido | Match (`/matches`) con `teamHome`, `teamAway`, goles, `tournaments`, `pointsLocal`, `pointsVisitan`. | Match (`/matches`) with `teamHome`, `teamAway`, goals, `tournaments`, `pointsLocal`, `pointsVisitan`. |
| Tabla general | Clasificación por torneo (`/tablageneral/{id}`) o acumulada hasta una jornada (`/tablageneral/{id}/jornada/{jornada}`). | Standings per tournament (`/tablageneral/{id}`) or cumulative up to a matchday (`/tablageneral/{id}/jornada/{jornada}`). |
| Goleo | Goleadores por torneo/mes/liga (`/goleo/...`). | Top scorers by tournament/month/league (`/goleo/...`). |
| Asistencia | Asistencias (pases de gol) por torneo/mes/liga (`/goleo/asistencias...`). | Assists by tournament/month/league (`/goleo/asistencias...`). |
| Estadísticas de jugador | Registros por partido (`/PlayerStatistics`). | Per-match records (`/PlayerStatistics`). |
| Roll | Rol/calendario de juegos visual, generado con IA y guardado en `localStorage`. | Visual weekly schedule, AI-generated and stored in `localStorage`. |

**Relaciones clave / Key relations (ES):** torneo → equipos (`teams-tournament`) → roster → participantes. Tabla, goleo, asistencias y estadísticas se consultan por `torneoId` o por `partidoId`.
**EN:** tournament → teams (`teams-tournament`) → roster → participants. Standings, scorers, assists and statistics are queried by `torneoId` or `matchId`.

---

## 7. Autenticación y seguridad / Auth & security

**ES**
- Token JWT guardado en `localStorage` bajo la clave `token`.
- `AuthService` (`service/auth/auth.service.ts`) expone: `isLoggedIn()`, `login(token)`, `logout()`, `getToken()`. Solo gestiona `localStorage`; **no** hace login HTTP.
- El login real está en `LoginPageComponent`: `POST {baseUrl}/auth/login` con `{ email, password }`, guarda `response.token` y redirige a `/dashboard` (**revisar sección 16: esa ruta no existe**).
- `authGuard` (`auth.guard.ts`) decodifica el payload del JWT (`atob` del segmento `[1]`), compara `exp` con la hora actual y, si expiró o no hay token, lo elimina, muestra `alert(...)` y devuelve `false`. No hay refresh token ni redirección automática.
- Varios métodos de servicio leen el token directamente con `localStorage.getItem('token')`; otros lo reciben como argumento `token`. Mantén el patrón del servicio que estés tocando.

**EN**
- JWT token stored in `localStorage` under key `token`.
- `AuthService` (`service/auth/auth.service.ts`) exposes `isLoggedIn()`, `login(token)`, `logout()`, `getToken()`. It only manages `localStorage`; it does **not** perform the HTTP login.
- The actual login is in `LoginPageComponent`: `POST {baseUrl}/auth/login` with `{ email, password }`, stores `response.token` and redirects to `/dashboard` (**see section 16: that route does not exist**).
- `authGuard` (`auth.guard.ts`) decodes the JWT payload (`atob` of segment `[1]`), compares `exp` with current time and, if expired or missing, removes it, shows `alert(...)` and returns `false`. No refresh token nor automatic redirect.
- Some service methods read the token directly via `localStorage.getItem('token')`; others receive it as a `token` argument. Follow the pattern of the service you are editing.

---

## 8. Capa HTTP y contrato de API / HTTP layer & API contract

**ES**
- URLs base en `src/environments/environment.ts`:
  - `baseUrl = http://192.168.0.19:8080/api/v1`
  - `baseUrlPublic = http://192.168.0.19:8080/public` (logos/imágenes públicas)
- No hay `environment.prod.ts`; la IP es de red local (LAN). Cámbiala según el entorno.
- Patrón de headers autenticado:
  ```ts
  const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
  ```
- **FormData vs JSON:** si el body es `FormData`, NO agregues `Content-Type` (el navegador pone el boundary). Algunos servicios hacen `if (!(data instanceof FormData)) { headers.set('Content-Type','application/json'); }`.
- La app usa `withFetch()` (no XHR). Cualquier librería que asuma XHR puede comportarse distinto.

**EN**
- Base URLs in `src/environments/environment.ts`:
  - `baseUrl = http://192.168.0.19:8080/api/v1`
  - `baseUrlPublic = http://192.168.0.19:8080/public` (public logos/images)
- There is no `environment.prod.ts`; the IP is a LAN address. Adjust per environment.
- Authenticated headers pattern:
  ```ts
  const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
  ```
- **FormData vs JSON:** if the body is `FormData`, do NOT set `Content-Type` (the browser sets the boundary). Some services do `if (!(data instanceof FormData)) { headers.set('Content-Type','application/json'); }`.
- The app uses `withFetch()` (not XHR). Any library assuming XHR may behave differently.

### 8.1 Endpoints por servicio / Endpoints by service

| Servicio / Service | Método / Method | HTTP y ruta / HTTP & path | Notas / Notes |
|---|---|---|---|
| `JugadoresApiService` | `getPlayers` | `GET /participants` | |
| | `getPlayerById` | `GET /participants/{id}` | |
| | `addPlayers` | `POST /participants` | Bearer |
| | `updatePlayer` | `PUT /participants/{id}` | Bearer; JSON o FormData |
| `EquiposApiService` | `getTeams` | `GET /teams` | |
| | `getTeamById` | `GET /teams/{id}` | Bearer |
| | `getTeamsByTournaments` | `GET /teams-tournament/tournament/{id}` | Devuelve items `{ teams, tournaments }` |
| | `createTeamsTournament` | `POST /teams-tournament` | Bearer JSON; body `{ teamsId, tournamentsId, participantsId }` |
| | `addTeam` | `POST /teams` | Bearer; FormData |
| | `updateTeam` | `PUT /teams/{id}` | Bearer; JSON o FormData |
| | `deleteTeamTournament` | `DELETE /teams-tournament/{id}` | Bearer |
| `TournamentsApiService` | `getTournaments` | `GET /tournaments` | |
| | `getTournamentById` | `GET /tournaments/{id}` | Bearer |
| | `getTournamentsByLeagueAndCategory` | `GET /tournaments/{liga}/{categoria}` | Usado para hallar el torneo reciente |
| | `addTournament` | `POST /tournaments` | Bearer JSON |
| | `updateTournament` | `PUT /tournaments/{id}` | Bearer; JSON o FormData |
| | `getUniqueCategoriesByLeague` | `GET /tournaments/unique-categories/{alias}` | `string[]` de categorías |
| `LigasService` | `getAllLeagues` | `GET /leagues` | |
| | `getLeagueById` | `GET /leagues/{id}` | |
| | `addLeague` | `POST /leagues` | Bearer; FormData |
| | `updateLeague` | `PATCH /leagues/{id}` | Bearer; FormData |
| | `deleteLeague` | `DELETE /leagues/{id}` | Bearer |
| `CategoriasService` | `getAllCategories` | `GET /categories` | |
| | `getCategoryById` | `GET /categories/{id}` | |
| | `addCategory` | `POST /categories` | Bearer |
| | `updateCategory` | `PATCH /categories/{id}` | Bearer |
| | `deleteCategory` | `DELETE /categories/{id}` | Bearer |
| `PartidotorneoService` | `getMatchesByTorneoId` | `GET /matches/tournament/{idTorneo}` | |
| | `getMatch` | `GET /matches/{idMatch}` | |
| | `createMatch` | `POST /matches` | Bearer desde `localStorage` |
| `RostersService` | `getRosters` | `GET /rosters` | |
| | `getRostersByIdTournament` | `GET /rosters/tournament/{id}` | |
| | `getRostersByTournamentAndTeam` | `GET /rosters/tournament/{idTorneo}/team/{idTeam}` | |
| | `addRoster` | `POST /rosters` | Bearer desde `localStorage` |
| `PlayersStadisticsService` | `sendPlayerStats` | `POST /PlayerStatistics` | Bearer JSON; body es arreglo |
| | `getAllPlayerStats` | `GET /PlayerStatistics` | |
| | `getPlayerStatsByTournamentId` | `GET /PlayerStatistics/tournament/{id}` | |
| | `getPlayerStatsByMatchId` | `GET /PlayerStatistics/partido/{id}` | |
| `TablaGeneralService` | `getTablaGeneralById` | `GET /tablageneral/{idtorneo}` | Tabla acumulada final |
| | `getTablaGeneralByIdtorneoAndJornada` | `GET /tablageneral/{idtorneo}/jornada/{jornada}` | Tabla acumulada hasta esa jornada (`jornada >= 1`); el orden del array da la posición |
| | `getEvolucionPorJornada` | `forkJoin` de `GET /tablageneral/{idtorneo}/jornada/{jornada}` | Posiciones por jornada para el bump chart; cacheado por torneo (`shareReplay(1)`) |
| `GoleadoresService` | `getGoleadoresByTorneo` | `GET /goleo/{idTorneo}` | |
| | `getGoleadoresMesPorLiga` | `GET /goleo/goleadores-mes/{anio}/{mes}/liga/{liga}` | |
| | `getGoleadoresMesPorTorneo` | `GET /goleo/goleadores-mes/{anio}/{mes}/{idTorneo}` | |
| | `getGoleadoresGlobal` | `GET /goleo` | |
| | `getGoleadoresDelMes` | `GET /goleo/goleador-mes/{anio}/{mes}` | |
| | `getTop20GoleadoresAnio` | `GET /PlayerStatistics` | Filtra/agrupa en cliente por año |
| | `getTop20AsistenciasAnio` | `GET /PlayerStatistics` | Filtra/agrupa en cliente por año |
| `AsistenciasService` | `getAsistenciasGlobal` | `GET /goleo/asistencias` | |
| | `getAsistenciasByTorneo` | `GET /goleo/asistencias/{idTorneo}` | |
| | `getTopAsistenciasDelMes` | `GET /goleo/asistencias-mes/{anio}/{mes}` | |
| | `getTopAsistenciasDelMesPorLiga` | `GET /goleo/asistencias-mes/{anio}/{mes}/liga/{liga}` | |
| `RollService` | `getRollByIdTournament` | `GET /roll/{id}` | |
| Login (`LoginPageComponent`) | `handleSubmit` | `POST /auth/login` | Body `{ email, password }`, guarda `token` |

> **ES** — Todas las rutas anteriores se prefijan con `environment.baseUrl`.
> **EN** — All paths above are prefixed with `environment.baseUrl`.

---

## 9. Interceptor anti doble clic / Double-click interceptor

**ES**
`ThrottleInterceptor` (`src/app/throttle.interceptor.ts`) intercepta `POST` y, si pasaron menos de 3000 ms desde el último POST, cancela con `throwError(() => new Error('Doble clic detectado'))`. Es global e intencional para evitar dobles envíos; tenlo en cuenta si encadenas POST rápidos (p. ej. `forkJoin` de varios POST fallará). GET/PUT/PATCH/DELETE no se filtran.

**EN**
`ThrottleInterceptor` (`src/app/throttle.interceptor.ts`) intercepts `POST` and, if less than 3000 ms elapsed since the last POST, aborts with `throwError(() => new Error('Doble clic detectado'))`. It is global and intentional to prevent double submits; keep it in mind if you chain rapid POSTs (e.g. a `forkJoin` of several POSTs will fail). GET/PUT/PATCH/DELETE are not throttled.

---

## 10. Servicio Gemini / Gemini service

**ES** — `service/gemini/gemini.service.ts`, modelo `gemini-2.5-flash`, key en `environment.geminiApiKey`.

| Método / Method | Entrada / Input | Salida / Output |
|---|---|---|
| `procesarCedulaConImagen(imagenFile, baseDatosOficial)` | Imagen de cédula + JSON oficial (local/visitante) | JSON con `discrepanciasLocal/Visitante/Generales`, `jugadoresLocal/Visitante[{id, asistio, goles}]`, `usageMetadata` |
| `generarNarrativaPartido(nombreLiga, partidoActual, historialEquipos, tablaGeneral)` | Datos del partido + historial + tabla | `{ narrativa: string, usageMetadata }` (crónica en español) |
| `procesarRolJuegos(imagenFile, listaEquiposLogos)` | Imagen manuscrita del rol + equipos oficiales | JSON `{ Día: { "Cancha N": [{ categoria, categoria_id, local, localId, localLogo, visitante, visitanteId, visitanteLogo, horario }] } }` |

- Convierte archivos a base64 con `FileReader` (`fileToGenerativePart`).
- Limpia bloques ```` ```json ```` de la respuesta antes de `JSON.parse`.
- Prompts largos embebidos en el código (español). Si cambias el contrato de salida, actualiza también los componentes que consumen estos JSON (`RollvisualComponent`, `RegistrosAguigolComponent`, vistas de estadísticas/narrativa).

**EN** — `service/gemini/gemini.service.ts`, model `gemini-2.5-flash`, key in `environment.geminiApiKey`.

| Method | Input | Output |
|---|---|---|
| `procesarCedulaConImagen(imageFile, officialDb)` | Match sheet image + official JSON (home/away) | JSON with `discrepanciasLocal/Visitante/Generales`, `jugadoresLocal/Visitante[{id, asistio, goles}]`, `usageMetadata` |
| `generarNarrativaPartido(leagueName, currentMatch, teamHistory, standings)` | Match data + history + standings | `{ narrativa: string, usageMetadata }` (Spanish match report) |
| `procesarRolJuegos(imageFile, officialTeams)` | Handwritten schedule image + official teams | JSON `{ Day: { "Cancha N": [{ categoria, categoria_id, local, localId, localLogo, visitante, visitanteId, visitanteLogo, horario }] } }` |

- Converts files to base64 via `FileReader` (`fileToGenerativePart`).
- Strips ```` ```json ```` fences before `JSON.parse`.
- Long prompts are embedded in code (Spanish). If you change the output contract, also update consumers (`RollvisualComponent`, `RegistrosAguigolComponent`, statistics/report views).

---

## 11. Utilidades de descarga / Download utilities

**ES**
- `BtnDescargarComponent` (`components/utils/btn-descargar/`): captura un elemento por `targetId` con `html2canvas` (`scale: 3`, `useCORS`, fondo transparente) y descarga un PNG con `nombreArchivo`.
- `html2pdf.js` está declarado como dependencia; algunas vistas imprimibles lo usan o generan vistas imprimibles con CSS (`@media print`).
- Logos públicos se sirven desde `baseUrlPublic`; por eso `html2canvas` usa `useCORS: true`.

**EN**
- `BtnDescargarComponent` (`components/utils/btn-descargar/`): captures an element by `targetId` with `html2canvas` (`scale: 3`, `useCORS`, transparent background) and downloads a PNG named `nombreArchivo`.
- `html2pdf.js` is a dependency; some printable views use it or rely on print CSS (`@media print`).
- Public logos are served from `baseUrlPublic`; that is why `html2canvas` uses `useCORS: true`.

---

## 12. Estado en `localStorage`

| Clave / Key | Escrita por / Written by | Leída por / Read by | Contenido / Content |
|---|---|---|---|
| `token` | `LoginPageComponent`, `AuthService.login` | `auth.guard`, servicios | JWT |
| `rol_juegos_aguigol` | `RollvisualComponent` | `RegistrosAguigolComponent`, `RollvisualComponent` | JSON Día → Cancha → partidos |

> **ES** — No hay estado global reactivo; el `localStorage` es la “fuente” para el roll y el token.
> **EN** — There is no reactive global state; `localStorage` is the source of truth for the roll and the token.

---

## 13. Patrones de componente / Component patterns

**ES**
- Componentes **standalone**. En Angular 19 `standalone` es `true` por defecto; algunos archivos lo declaran explícitamente y otros lo omiten. Ambos funcionan, pero sé consistente con el archivo que edites.
- Datos cargados en `ngOnInit` mediante `ActivatedRoute.snapshot.paramMap` y suscripciones directas (`subscribe({ next, error })`).
- Uso intensivo de `any` y de `console.log/warn`. No introduzcas `console.log` nuevos salvo depuración local.
- La mayoría de componentes no implementan `OnDestroy`; las llamadas HTTP completan solas, pero `forkJoin`/observables continuos pueden requerir limpieza.
- Formularios: `ReactiveFormsModule` (`FormBuilder`) en flujos de alta/edición; `FormsModule` (`ngModel`) en vistas de edición rápida/impresión.

**EN**
- **Standalone** components. In Angular 19 `standalone` defaults to `true`; some files declare it explicitly and others omit it. Both work, but be consistent with the file you edit.
- Data loaded in `ngOnInit` via `ActivatedRoute.snapshot.paramMap` and direct subscriptions (`subscribe({ next, error })`).
- Heavy use of `any` and `console.log/warn`. Do not add new `console.log` except for local debugging.
- Most components do not implement `OnDestroy`; HTTP calls complete on their own, but `forkJoin`/ongoing observables may need cleanup.
- Forms: `ReactiveFormsModule` (`FormBuilder`) for create/edit flows; `FormsModule` (`ngModel`) for quick-edit/print views.

---

## 14. Recetas / Recipes

### 14.1 Agregar una página y su ruta / Add a page + route

**ES**
1. Crea el componente standalone en `src/app/pages/<area>/<nombre>/` (`.ts/.html/.css`).
2. Importa `CommonModule` (y `FormsModule`/`ReactiveFormsModule` si aplica).
3. Regístralo en `src/app/app.routes.ts` **antes** de las rutas dinámicas `:liga`.
4. Si es hija de categoría, usa una ruta como `':liga/:Categoria/<segmento>'`.
5. Lee params con `route.snapshot.paramMap.get('liga')` y `get('Categoria')`.

**EN**
1. Create the standalone component under `src/app/pages/<area>/<name>/` (`.ts/.html/.css`).
2. Import `CommonModule` (plus `FormsModule`/`ReactiveFormsModule` if needed).
3. Register it in `src/app/app.routes.ts` **before** dynamic `:liga` routes.
4. If it is a category child, use a route like `':liga/:Categoria/<segment>'`.
5. Read params with `route.snapshot.paramMap.get('liga')` and `get('Categoria')`.

### 14.2 Agregar un endpoint a un servicio / Add a service endpoint

**ES**
- Añade el método en el servicio de la entidad en `src/app/service/peticiones/<entidad>/`.
- Prefija con `environment.baseUrl` (o `apiUrl`).
- Si requiere auth: `Authorization: Bearer <token>` (recibido por parámetro o desde `localStorage`).
- Si el body es `FormData`, no pongas `Content-Type`.
- Devuelve `Observable<any>` (el código existente no usa modelos tipados).

**EN**
- Add the method to the entity service in `src/app/service/peticiones/<entity>/`.
- Prefix with `environment.baseUrl` (or `apiUrl`).
- If auth is required: `Authorization: Bearer <token>` (from a parameter or `localStorage`).
- If body is `FormData`, do not set `Content-Type`.
- Return `Observable<any>` (existing code uses no typed models).

### 14.3 Crear un CRUD nuevo / Create a new CRUD

**ES** — Copia el patrón de `LigasService`/`CategoriasService`: `getAll`, `getById`, `add`, `update` (`PUT` o `PATCH`), `delete`, con headers Bearer. Luego crea componentes de lista + formulario reutilizable + alta/edición, siguiendo `components/equipos/*` o `components/torneos/*`.

**EN** — Follow the `LigasService`/`CategoriasService` pattern: `getAll`, `getById`, `add`, `update` (`PUT` or `PATCH`), `delete`, with Bearer headers. Then create list + reusable form + create/edit components, following `components/equipos/*` or `components/torneos/*`.

### 14.4 Ruta hija bajo `:liga/:Categoria` / Child route under `:liga/:Categoria`

**ES** — Agrega la entrada `{ path: ':liga/:Categoria/<segmento>', component: ... }` en `app.routes.ts` y un ítem en `menu/menu-categoria/menu-categoria.component.ts` (`menu[].suboptions[].path`). El router la resuelve relativa al menú.

**EN** — Add `{ path: ':liga/:Categoria/<segment>', component: ... }` to `app.routes.ts` and an entry in `menu/menu-categoria/menu-categoria.component.ts` (`menu[].suboptions[].path`). The router resolves it relative to the menu.

---

## 15. Convenciones y gotchas / Conventions & gotchas

**ES**
- **Indentación** 2 espacios; **comillas simples** en TS; CSS co-locado.
- `standalone` se declara de forma inconsistente (a veces omitido). En v19 el default es `true`.
- **`app.config.ts` no se usa**: la config real está en `main.ts`.
- **FormData:** nunca fijar `Content-Type` manualmente.
- **Params:** `:Categoria` con mayúscula; no lo cambies a `:categoria` sin actualizar todos los `paramMap.get(...)`.
- **Orden de rutas:** estáticas antes que `:liga`/`:liga/:Categoria`.
- **ThrottleInterceptor** corta POST <3 s: cuidado con flujos de varios POST.
- **Tipado laxo:** predomina `any`; mantén el estilo salvo que se pida migrar a interfaces.
- **baseUrl LAN** y **geminiApiKey** están hardcodeados en `environment.ts` (ver deuda técnica).
- **IDs fijos** en `RollvisualComponent` (`AGUIGOL`: 60/59/54/55; `ED`: 66/58/67) y en `RegistrosAguigolComponent` (`idTorneoActual = 1`): no son dinámicos.
- **Ruta `/dashboard`** referenciada en el login no existe en `app.routes.ts`.
- No hay manejo centralizado de errores ni loading states estandarizados; cada componente gestiona lo suyo.

**EN**
- **Indent** 2 spaces; **single quotes** in TS; co-located CSS.
- `standalone` is declared inconsistently (sometimes omitted). In v19 the default is `true`.
- **`app.config.ts` is unused**: the real config is in `main.ts`.
- **FormData:** never set `Content-Type` manually.
- **Params:** `:Categoria` with capital C; do not rename to `:categoria` without updating every `paramMap.get(...)`.
- **Route order:** static before `:liga`/`:liga/:Categoria`.
- **ThrottleInterceptor** blocks POSTs <3 s apart: be careful with multi-POST flows.
- **Loose typing:** `any` dominates; keep the style unless asked to migrate to interfaces.
- **LAN baseUrl** and **geminiApiKey** are hardcoded in `environment.ts` (see tech debt).
- **Hardcoded IDs** in `RollvisualComponent` (`AGUIGOL`: 60/59/54/55; `ED`: 66/58/67) and in `RegistrosAguigolComponent` (`idTorneoActual = 1`): not dynamic.
- **`/dashboard` route** referenced in login does not exist in `app.routes.ts`.
- No centralized error handling nor standardized loading states; each component handles its own.

---

## 16. Deuda técnica y TODOs / Tech debt & TODOs

**ES** (no corregir sin pedido explícito / do not fix unless explicitly requested)
1. **Seguridad:** `geminiApiKey` está en el repo. Mover la llamada a Gemini a un backend/proxy y rotar la key.
2. **Config de entorno:** `baseUrl` apunta a IP LAN; crear `environment.prod.ts` y externalizar.
3. **`app.config.ts` muerto:** eliminar o unificar con `main.ts`.
4. **Login roto:** redirige a `/dashboard` inexistente; usar una ruta real (p. ej. `/`).
5. **Auth:** `authGuard` usa `alert` y `window.alert`, sin redirección a `/login`.
6. **IDs hardcodeados** en `RollvisualComponent` y `RegistrosAguigolComponent`.
7. **Tipado:** sustituir `any` por interfaces/modelos (participants, teams, matches, rosters, stats).
8. **Rutas:** unificar convención `torneos/NewTorneo` vs `torneo/edit/:id` (plural/singular inconsistente).
9. **Posible bug:** `getTop20AsistenciasAnio` cuenta asistencias usando `s.attendance !== true` (probablemente confunde asistencia a partido con asistencias/pases de gol).
10. **Logs:** limpiar `console.log/warn` de producción.
11. **Consistencia standalone:** declarar `standalone: true` de forma uniforme.
12. **Sin `unsubscribe`:** revisar flujos con observables de larga vida.

**EN** (do not fix unless explicitly requested)
1. **Security:** `geminiApiKey` is committed. Move Gemini calls to a backend/proxy and rotate the key.
2. **Env config:** `baseUrl` points to a LAN IP; add `environment.prod.ts` and externalize it.
3. **Dead `app.config.ts`:** remove or merge into `main.ts`.
4. **Broken login:** redirects to non-existent `/dashboard`; use a real route (e.g. `/`).
5. **Auth:** `authGuard` uses `alert`/`window.alert` without redirecting to `/login`.
6. **Hardcoded IDs** in `RollvisualComponent` and `RegistrosAguigolComponent`.
7. **Typing:** replace `any` with interfaces/models (participants, teams, matches, rosters, stats).
8. **Routes:** unify `torneos/NewTorneo` vs `torneo/edit/:id` (inconsistent plural/singular).
9. **Possible bug:** `getTop20AsistenciasAnio` counts assists using `s.attendance !== true` (likely confusing match attendance with assists).
10. **Logs:** remove `console.log/warn` from production.
11. **Standalone consistency:** declare `standalone: true` uniformly.
12. **No `unsubscribe`:** review long-lived observable flows.

---

## 17. Índice archivo-por-archivo / File-by-file index

> **ES** — No se listan `.html/.css/.spec.ts` (co-locados con su `.ts`). Rutas relativas a `src/app/`.
> **EN** — `.html/.css/.spec.ts` are omitted (co-located with their `.ts`). Paths relative to `src/app/`.

### Raíz / Root

| Archivo / File | Responsabilidad / Responsibility |
|---|---|
| `src/main.ts` | Bootstrap real con router, HTTP fetch e interceptor. / Real bootstrap with router, fetch HTTP and interceptor. |
| `src/environments/environment.ts` | `baseUrl`, `baseUrlPublic`, `geminiApiKey`. |
| `app.component.ts` | Shell: `<router-outlet>` + `LoginLink` + `MenuGeneral`. |
| `app.routes.ts` | Todas las rutas de la app. / All app routes. |
| `app.config.ts` | **No usado** (config duplicada). / **Unused** (duplicate config). |
| `auth.guard.ts` | Valida expiración del JWT antes de activar rutas. / Validates JWT expiry before activating routes. |
| `throttle.interceptor.ts` | Bloquea POST duplicados <3 s. / Blocks duplicate POSTs <3 s. |

### Componentes / Components

| Archivo / File | Responsabilidad / Responsibility |
|---|---|
| `components/login-link/` | Muestra login/logout según `token`. / Shows login/logout based on `token`. |
| `components/menu-general/` | Menú general superior global. / Global top menu. |
| `components/menu-main/` | Menú principal del home. / Home main menu. |
| `components/create/create-table-main/` | Tabla genérica con búsqueda, columnas y enlace de alta. / Generic searchable table with add link. |
| `components/goleo/goleo-layer/` | Capa presentacional de tabla de goleo. / Presentational scoring table layer. |
| `components/tablageneralLayer/tablageneral-layer/` | Capa presentacional de tabla general. / Presentational standings layer. |
| `components/utils/btn-descargar/` | Descarga un elemento como PNG (`html2canvas`). / Exports an element as PNG. |
| `components/jugador/jugador-form-component/` | Formulario reutilizable de jugador. / Reusable player form. |
| `components/jugador/new-jugador/` | Alta de jugador (`jugadores/NewJugador`). / Create player. |
| `components/jugador/edit-jugador/` | Edición de jugador (`jugadores/edit/:id`). / Edit player. |
| `components/equipos/equipos/` | Listado de equipos. / Team list. |
| `components/equipos/equipo-form/` | Formulario reutilizable de equipo. / Reusable team form. |
| `components/equipos/new-equipo/` | Alta de equipo. / Create team. |
| `components/equipos/edit-equipo/` | Edición de equipo. / Edit team. |
| `components/equipos/equipos-tournaments/` | Equipos inscritos en un torneo. / Teams registered in a tournament. |
| `components/equipos/addequiposbytournaments/` | Inscribe equipos existentes a un torneo. / Register existing teams into a tournament. |
| `components/equipos/equipos-inicio/` | Reusa equipos del torneo anterior al iniciar uno nuevo. / Reuse teams from previous tournament. |
| `components/ligas/liga/` | Listado/CRUD de ligas. / League list/CRUD. |
| `components/categorias/categoria/` | Listado/CRUD de categorías. / Category list/CRUD. |
| `components/torneos/torneo/` | Listado de torneos. / Tournament list. |
| `components/torneos/torneo-form/` | Formulario reutilizable de torneo. / Reusable tournament form. |
| `components/torneos/new-torneo/` | Alta de torneo. / Create tournament. |
| `components/torneos/edit-torneo/` | Edición de torneo. / Edit tournament. |
| `components/rollvisual/rollvisual/` | Póster visual del rol; sube imagen a Gemini y guarda en `localStorage`. / Visual schedule; uploads image to Gemini and stores in `localStorage`. |
| `components/rollvisual/filaroll/` | Fila/partido individual del rol. / Single match row in the roll. |

> Nota: `rollvisual` está en `components/rollvisual/rollvisual.component.ts` (no en subcarpeta). / Note: `rollvisual` is at `components/rollvisual/rollvisual.component.ts` (no subfolder).

### Menús / Menus

| Archivo / File | Responsabilidad / Responsibility |
|---|---|
| `menu/menu-liga/` | Lista las categorías de una liga (`/:liga`). / Lists categories of a league. |
| `menu/menu-categoria/` | Submenú de una categoría con enlaces a general/goleo/partidos/etc. / Category submenu. |

### Páginas / Pages

| Archivo / File | Responsabilidad / Responsibility |
|---|---|
| `pages/home/` | Landing (`/`). / Landing page. |
| `pages/auth/login-page/` | Login (`POST /auth/login`), guarda token y redirige. / Login, stores token and redirects. |
| `pages/jugadores/` | Listado público de jugadores. / Public players list. |
| `pages/general/tablageneral/` | Tabla general por torneo. / Standings per tournament. |
| `pages/goleo/goleo/` | Tabla de goleo por torneo. / Top scorers per tournament. |
| `pages/goleo/goleobymes/` | Goleadores del mes. / Monthly top scorers. |
| `pages/asistencia/asistenciabymes/` | Asistencias del mes. / Monthly assists. |
| `pages/partidos/partidoTorneo/` | Listado de partidos del torneo. / Tournament matches list. |
| `pages/partidos/addPartido/addpartido/` | Alta de partido; calcula puntos y permite importar JSON. / Add match; computes points and supports JSON import. |
| `pages/rosters/rosters/` | Planteles por torneo. / Rosters by tournament. |
| `pages/rosters/addrosters/` | Alta de entradas de plantel. / Add roster entries. |
| `pages/rosters/inicio_rosters/` | Reusa planteles de torneos pasados. / Reuse past rosters. |
| `pages/playerStadistics/players-stadistics/` | Captura de estadísticas de jugadores por partido. / Capture per-match player stats. |
| `pages/playerStadistics/verplayerStadistics/verplayers-stadistics/` | Vista de estadísticas por partido. / View per-match stats. |
| `pages/playerStadistics/vernewplayer-stadistics/` | Vista alternativa de estadísticas. / Alternative stats view. |
| `pages/roll/roll/` | Vista del rol/calendario. / Roll/schedule view. |
| `pages/registrosAguigol/registros-aguigol/` | Hojas de registro imprimibles desde `rol_juegos_aguigol`. / Printable match sheets from `rol_juegos_aguigol`. |
| `pages/registros-equipo/` | Hojas imprimibles de plantilla (frente/reverso) por liga. / Printable roster sheets (front/back) per league. |

### Servicios / Services

| Archivo / File | Responsabilidad / Responsibility |
|---|---|
| `service/auth/auth.service.ts` | Gestión de token en `localStorage`. / Token management in `localStorage`. |
| `service/gemini/gemini.service.ts` | 3 funciones IA (cédula, narrativa, rol). / 3 AI functions (sheet, narrative, schedule). |
| `service/peticiones/jugadores-api.service.ts` | Participantes / participantes. / Participants. |
| `service/peticiones/teams/teams.service.ts` | Equipos y `teams-tournament`. / Teams & `teams-tournament`. |
| `service/peticiones/torneos/torneos.service.ts` | Torneos, categorías únicas, búsqueda por liga/categoría. / Tournaments, unique categories, lookup by league/category. |
| `service/peticiones/ligas/ligas.service.ts` | Ligas. / Leagues. |
| `service/peticiones/categorias/categorias.service.ts` | Categorías. / Categories. |
| `service/peticiones/partidos/partidotorneo.service.ts` | Partidos (`/matches`). / Matches. |
| `service/peticiones/rosters/rosters.service.ts` | Planteles. / Rosters. |
| `service/peticiones/playersStadistics/players-stadistics.service.ts` | Estadísticas de jugador. / Player statistics. |
| `service/peticiones/tablageneral/tabla-general.service.ts` | Tabla general. / Standings. |
| `service/peticiones/goleo/goleadores.service.ts` | Goleo y top-20 (cliente). / Scoring and top-20 (client-side). |
| `service/peticiones/asistencias/asistencias.service.ts` | Asistencias. / Assists. |
| `service/peticiones/roll/roll.service.ts` | Rol por torneo (`/roll/{id}`). / Roll by tournament. |

---

## 18. Testing

**ES**
- Framework: **Karma + Jasmine**. Sin e2e ni integración.
- Specs co-locados (`*.spec.ts`). Los tests usan `TestBed.configureTestingModule({})` y, para guards, `TestBed.runInInjectionContext`.
- No se mockean HTTP/router a nivel de módulo; se hace a nivel de spec con `HttpClientTestingController`.
- Comando: `npm test`.

**EN**
- Framework: **Karma + Jasmine**. No e2e or integration.
- Co-located specs (`*.spec.ts`). Tests use `TestBed.configureTestingModule({})` and, for guards, `TestBed.runInInjectionContext`.
- HTTP/router are not mocked at module level; they are mocked at spec level with `HttpClientTestingController`.
- Command: `npm test`.

---

## 19. Verificación antes de dar por terminado / Verification before finishing

**ES**
1. `npm run build` compila sin errores (no hay lint/typecheck dedicado).
2. Si tocaste rutas, verifica que las estáticas sigan antes de `:liga`.
3. Si tocaste `FormData`, confirma que no fijaste `Content-Type`.
4. Si agregaste POSTs encadenados, recuerda el throttle de 3 s.
5. No hagas commit/push salvo que se te pida.

**EN**
1. `npm run build` compiles cleanly (no dedicated lint/typecheck).
2. If you changed routes, ensure static ones still precede `:liga`.
3. If you touched `FormData`, confirm you did not set `Content-Type`.
4. If you added chained POSTs, remember the 3 s throttle.
5. Do not commit/push unless asked.
