# GreenChargeUK

**English** | [Polski](README.pl.md)

### Charge smarter. Drive greener.

GreenChargeUK is a full-stack electric vehicle charging and journey planning application developed for the Codibly IT Academy 2026 technical recruitment assignment. It combines UK electricity generation forecasts, real charging infrastructure, journey planning and simulated charging reservations in a responsive, multilingual interface designed with accessibility in mind.

## Live application

- **Frontend:** [green-charge-uk.vercel.app](https://green-charge-uk.vercel.app/)
- **Backend:** [REST API](https://greenchargeuk-backend.onrender.com/api)
- **Health check:** [API health](https://greenchargeuk-backend.onrender.com/api/health)
- **Source code:** [GitHub](https://github.com/KrzysztofDrezek/GreenChargeUK)

No registration is required. The hosted backend may experience a cold start after inactivity. Reservations are demonstration reservations, not bookings with physical charging operators.

## Contents

- [Core requirements](#core-requirements)
- [Application features](#application-features)
- [Technology and architecture](#technology-and-architecture)
- [Data sources](#data-sources)
- [Local development](#local-development)
- [Environment variables](#environment-variables)
- [Database and reservations](#database-and-reservations)
- [API reference](#api-reference)
- [Journey planning](#journey-planning)
- [Energy and emissions](#energy-and-emissions)
- [Internationalisation and accessibility](#internationalisation-and-accessibility)
- [Security and performance](#security-and-performance)
- [Testing and deployment](#testing-and-deployment)
- [Design decisions](#design-decisions)
- [Limitations and future development](#limitations-and-future-development)
- [Development approach and author](#development-approach-and-author)

## Core requirements

| Requirement | Implementation |
|---|---|
| TypeScript frontend and separate backend | React/Vite and Node.js/Express |
| Cloud relational database | Supabase PostgreSQL |
| Three-day generation forecast and daily averages | UK Carbon Intensity API |
| Clean energy percentage | Calculated from the generation mix |
| Best continuous charging window | Search over the following two days, 1–6 whole hours |
| At least three stored charging stations | 2,399 imported stations |
| List charging stations through API | Implemented |
| Create, list and cancel own reservations | Implemented |
| Reject past starts and overlapping bookings at one station | Server validation and database constraint |
| Allow overlapping bookings at different stations | Implemented |
| Reservation calendar and clear error handling | Implemented |
| Incomplete forecast handling | Explicit coverage and status indicators |
| Automated tests and public deployment | Frontend/backend tests; Vercel and Render |

## Application features

| Area | Features |
|---|---|
| Dashboard | Three-day energy forecast, clean energy share, recommended charging window, infrastructure overview and estimated carbon intensity |
| Find Chargers | Leaflet map and list, postcode/location search, geolocation, operator/access/connector/power filters, preferred operators, station details, attribution, road distance and travel time, source pricing where available |
| Journey Planner | Origin, destination, intermediate locations, vehicle configuration, charging stops, battery chart, timeline, road route, clean energy and operator preferences, locally saved journeys |
| Smart Charging | User-defined charging duration and cleaner charging recommendations |
| Reservations | Calendar, create/list/cancel, ownership, access confirmation and conflict prevention |
| Energy & Emissions | Daily generation charts and tables, energy requirements and estimated emissions calculator |
| Settings | Five interface languages, themes, system theme detection, distance units, accessibility options, vehicle preferences and default charging duration |

## Technology and architecture

| Layer | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite, React Router, Tailwind CSS, custom CSS design system, Leaflet/React Leaflet, Lucide React, i18next/react-i18next |
| Backend | Node.js 22, Express, TypeScript, node-postgres, Zod, Helmet, CORS, Luxon |
| Testing | Vitest, React Testing Library |
| Infrastructure | GitHub, Vercel, Render, Supabase PostgreSQL, npm workspaces |

```mermaid
flowchart TD
    U[Browser] --> FE[React / Vercel]
    FE --> BE[Express REST API / Render]
    FE --> LS[Browser local storage]
    FE --> MAP[OpenStreetMap tiles]
    BE --> DB[(Supabase PostgreSQL)]
    BE --> CI[UK Carbon Intensity API]
    BE --> OSRM[OSRM]
    BE --> PC[Postcodes.io]
    BE --> GEO[Nominatim]
    OCM[Open Charge Map] --> IMP[Import scripts]
    IMP --> DB
```

The backend owns database operations, validation, reservations, energy calculations, routing integration and external service communication. The frontend handles interaction, visualisation, local preferences and accessibility. Database credentials are never required by the frontend.

### Repository structure (overview)

```text
GreenChargeUK/
├── apps/
│   ├── backend/
│   │   ├── src/          # configuration, database, routes, repositories, services
│   │   ├── .env.example
│   │   └── package.json
│   └── frontend/
│       ├── src/          # components, pages, hooks, services, i18n, locales
│       ├── .env.example
│       ├── vite.config.ts
│       ├── vercel.json
│       └── package.json
├── scripts/              # translation preparation and integration
├── package.json
├── package-lock.json
├── README.md
└── README.pl.md
```

## Data sources

- [UK Carbon Intensity API](https://carbonintensity.org.uk/): national generation forecasts and half-hourly intervals. Missing intervals are not fabricated.
- [Open Charge Map](https://openchargemap.org/): 2,399 charging stations, 4,809 connectors, imported across 24 UK areas during development. This is a selected dataset, not a complete national register or live availability feed. Available source attribution and licence information are retained.
- [OpenStreetMap](https://www.openstreetmap.org/): map visualisation.
- [OSRM](https://project-osrm.org/): road routes, geometry, estimated distance and driving time, without live traffic.
- [Postcodes.io](https://postcodes.io/) and [Nominatim](https://nominatim.org/): postcode and location search.

## Local development

Prerequisites: Node.js 22, npm, Git, PostgreSQL and an internet connection for external services.

```bash
git clone https://github.com/KrzysztofDrezek/GreenChargeUK.git
cd GreenChargeUK
npm ci
```

Create local environment files (PowerShell):

```powershell
Copy-Item apps/backend/.env.example apps/backend/.env
Copy-Item apps/frontend/.env.example apps/frontend/.env
```

On Linux/macOS:

```bash
cp apps/backend/.env.example apps/backend/.env
cp apps/frontend/.env.example apps/frontend/.env
```

Create a PostgreSQL database, review and apply the supplied SQL migrations in numerical order using a privileged account, and configure a restricted runtime database account. Populate charging infrastructure with the supplied backend Open Charge Map import scripts; an OCM API key may be required. Review the scripts and migration prerequisites before execution. Never commit real credentials.

Configure the environment files for local development, then start the backend and frontend in separate terminals at the repository root:

```bash
npm run dev:backend
```

```bash
npm run dev:frontend
```

Frontend: `http://localhost:5173`. Backend health: `http://localhost:3001/api/health`. The production backend allows the production frontend origin, so use the local API for local development.

## Environment variables

### Frontend

| Variable | Local example |
|---|---|
| VITE_API_URL | http://localhost:3001/api |
| VITE_DEFAULT_COUNTRY | GB |
| VITE_DEFAULT_LANGUAGE | en |
| VITE_DEFAULT_TIMEZONE | Europe/London |
| VITE_API_TIMEOUT_MS | 90000 |

Production `VITE_API_URL`: `https://greenchargeuk-backend.onrender.com/api`. VITE-prefixed settings are public build-time configuration, never secrets.

### Backend

| Variable | Example |
|---|---|
| NODE_ENV | development |
| PORT | 3001 |
| FRONTEND_URL | http://localhost:5173 |
| DATABASE_URL | Your PostgreSQL connection string |
| CARBON_INTENSITY_API_URL | https://api.carbonintensity.org.uk |
| OPEN_CHARGE_MAP_API_URL | https://api.openchargemap.io/v3 |
| OPEN_CHARGE_MAP_API_KEY | Your import API key |
| API_REQUEST_TIMEOUT_MS | 10000 |
| APP_TIMEZONE | Europe/London |

Production secrets are configured on Render, not committed to Git or exposed in Vercel's frontend environment. Consult the supplied environment examples for the repository configuration.

## Database and reservations

PostgreSQL stores charging stations, related connectors and reservations. A database-level exclusion constraint prevents overlapping active reservations at the same station, including concurrent requests. Different stations may be booked simultaneously; adjacent reservations are permitted. Cancelled reservations release their time slots.

Reservations must start in the future and last between one and six whole hours. Access restrictions are considered, with confirmation where required. Eligible future reservations may be cancelled.

The application uses a cryptographically random 256-bit owner token stored in the browser and sent as a bearer token to ownership-protected endpoints. The backend stores a hash of the token. Separate browser profiles and devices normally have separate identities. Clearing storage may permanently remove access to previous reservations. There is no registration, account recovery or cross-device identity synchronisation in this version.

Reservations are shared, persistent simulations within GreenChargeUK. They do not reserve physical chargers or communicate bookings to operators.

## API reference

Production host: `https://greenchargeuk-backend.onrender.com`. Paths below include the `/api` prefix.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api` | API information |
| GET | `/api/health` | Health check |
| GET | `/api/energy/mix` | Generation forecast |
| GET | `/api/energy/best-window?duration=3` | Optimal charging window |
| GET | `/api/chargers` | Search/list stations |
| GET | `/api/chargers/filters` | Filter options |
| GET | `/api/chargers/nearby` | Nearby stations |
| GET | `/api/chargers/recommended` | Recommended stations |
| GET | `/api/chargers/:id` | Station details |
| GET | `/api/chargers/:id/route` | Road route |
| GET | `/api/geocoding/search` | Location/postcode lookup |
| POST | `/api/journey/plan` | Plan charging journey |
| GET | `/api/reservations` | List owned reservations |
| POST | `/api/reservations` | Create reservation |
| GET | `/api/reservations/:id` | Owned reservation details |
| PATCH | `/api/reservations/:id/cancel` | Cancel reservation |
| GET | `/api/reservations/availability/:chargerId` | Reserved slots |

Ownership-protected reservation endpoints require `Authorization: Bearer <owner-token>`. Responses use `{ "success": true, "data": ... }` or `{ "success": false, "error": { "code": "...", "message": "..." } }`.

## Journey planning

The planner combines road routing, charging infrastructure, vehicle battery capacity, starting charge, energy consumption, charging power, efficiency, minimum reserve and preferred operators. It evaluates station candidates along the route and estimates charging stops, driving time and battery progression. The model includes simplified power reduction at higher battery levels.

Recommendations are estimates, not guaranteed navigation instructions. Weather, driving behaviour, battery temperature, vehicle-specific charging curves, traffic and physical charger availability may affect actual results.

## Energy and emissions

The application calculates daily average generation shares from half-hourly national forecasts. For this assignment, clean energy includes biomass, nuclear, hydro, solar and wind; this is a project-specific classification, not a universal environmental definition.

The charging-window algorithm searches the following two days for continuous windows of one to six whole hours and evaluates their average clean energy share. Missing forecast intervals are handled explicitly.

The emissions calculator estimates grid electricity requirements from battery capacity, selected charge levels and charging efficiency. Its demonstration carbon intensity model uses these fixed assumptions:

| Source | Assumed gCO₂/kWh |
|---|---:|
| Biomass | 120 |
| Coal | 937 |
| Imports | 300 |
| Gas | 394 |
| Nuclear | 0 |
| Other | 300 |
| Hydro | 0 |
| Solar | 0 |
| Wind | 0 |

These are illustrative model factors, not verified universal lifecycle emission factors. National daily generation estimates do not measure actual electricity at a particular charger or charging session. No real emissions saving is guaranteed.

## Internationalisation and accessibility

The interface supports English, Polish, German, French and Spanish. English is the source language; the four additional dictionaries contain 1,279 entries each (5,116 entries in total). The implementation includes reactive switching, persistent preferences, English fallback, parameter interpolation, TypeScript AST extraction scripts, machine-assisted dictionary generation, selected manual terminology corrections and lazy-loaded dictionaries.

Some technical labels and backend messages remain in English; full professional localisation is not claimed.

Accessibility features include semantic controls, keyboard navigation, visible focus, skip navigation, accessible labels, high contrast, light/dark themes, adjustable text size, enhanced text spacing, reduced motion, simplified interface, colour vision settings (protanopia, deuteranopia, tritanopia and monochrome), chart/table alternatives and responsive layouts. WCAG 2.2 AA principles informed the design; formal conformance has not been established.

## Security and performance

Security measures include Helmet, restricted CORS, disabled Express technology disclosure, a 100 kB JSON body limit, Zod environment validation, structured errors, restricted database permissions, hashed reservation ownership, database-level conflict protection and coordinated routing requests. Global API rate limiting is not implemented.

The production dependency audit on 2 December 2026 (`npm audit --omit=dev`) reported **0 known vulnerabilities**. This is not a penetration test or a guarantee of security.

Performance measures include route-level code splitting, lazy-loaded pages/maps/dictionaries, station pagination, deferred data loading and minification. Language dictionaries are loaded on demand and retained in memory during the session.

| Main minified JavaScript chunk | Size |
|---|---:|
| Before dictionary optimisation | 870.23 kB |
| After optimisation | approx. 407 kB |
| Reduction | approx. 53.2% |

The main chunk was reduced below the configured 500 kB Vite warning threshold without raising it. These figures are chunk sizes, not total application transfer sizes.

## Testing and deployment

Frontend tests cover API integration, journey configuration, reservations, local storage, smart charging, emissions, vehicle preferences and translation behaviour. Backend tests cover routes, validation, energy calculations, charging windows, station queries, routing, reservation ownership/conflicts and journey planning.

Run from the repository root:

```bash
npm run typecheck
npm run lint
npm run test
npm run test --workspace=apps/frontend
npm run test --workspace=apps/backend
npm run build
npm audit --omit=dev
```

Final development verification included type checking, linting, automated tests, production builds, dependency auditing, manual UI checks, deployment and frontend/backend connectivity. On 2 December 2026, the production health endpoint responded successfully, the charger endpoint returned 2,399 stations and the energy endpoint retrieved forecasts while explicitly marking incomplete coverage as partial (25 of 48 intervals on the third day).

| Deployment | Configuration |
|---|---|
| Vercel frontend | `apps/frontend`, Vite, `npm run build`, `dist`, SPA rewrites via `vercel.json` |
| Render backend | Independent Express deployment, production CORS restricted to the Vercel origin |
| Supabase | PostgreSQL database, credentials configured in backend environment |

## Design decisions

- **Monorepo:** shared dependency management with independent applications and deployments.
- **PostgreSQL:** shared persistent reservations and database-level conflict prevention rather than browser-only booking storage.
- **Real data:** Open Charge Map and national energy forecasts provide meaningful discovery and calculations.
- **Simulated bookings:** avoid claiming physical operator integration that has not been implemented.
- **Anonymous identity:** reduce registration friction and unnecessary personal data collection, accepting recovery limitations.
- **Road routing:** estimated road distances and driving times are more useful than straight-line distance for journeys.
- **Lazy-loaded translations:** reduce startup payload without removing language options.
- **Transparency:** distinguish source data, forecast gaps, estimated emissions and simulated reservations.

## Limitations and future development

| Current limitation | Future improvement |
|---|---|
| No PWA installation or offline mode | Service worker, installable shell, selected offline data and controlled synchronisation |
| UK-only dataset | Country-specific expansion to France, Germany, Netherlands and Poland, including units and energy data |
| Browser-specific anonymous identity | Optional accounts, cross-device synchronisation and recovery |
| Simulated bookings, imported station records, limited source pricing | Live availability, operator APIs, membership, dynamic pricing and payments |
| No live traffic, simplified battery and charging curves | Weather, traffic, vehicle-specific curves and advanced route optimisation |
| Illustrative emissions model and incomplete external forecasts | Refined modelling and improved data coverage |
| Partial localisation | Professional review, pluralisation and backend error translations |
| No global API rate limiting or independent penetration test | Distributed limits, security testing, monitoring and alerting |
| No formal accessibility audit | WCAG 2.2 AA audit and assistive technology/user testing |
| Hosting cold starts | Reliability improvements, expanded end-to-end tests and deployment automation |

## Development approach and author

The application was developed incrementally through requirements analysis, architectural decisions, database design, API integration, implementation, automated testing, manual verification, optimisation and deployment.

AI-assisted tools supported implementation, refactoring, translation and test generation. Application logic, architecture, feature selection, integration and validation were directed and reviewed during development. Generated implementations were checked through TypeScript, ESLint, automated tests and manual testing.

**Acknowledgements:** UK Carbon Intensity API, Open Charge Map and its contributors, OpenStreetMap and its contributors, OSRM, Postcodes.io, Nominatim and the open-source React, Node.js and TypeScript ecosystems. External data and services are subject to their respective terms and licences.

**Author:** Krzysztof Drezek — BSc (Hons) Computing student; Software Engineering / Frontend / Full-Stack Development. [GitHub profile](https://github.com/KrzysztofDrezek).

Developed for the Codibly IT Academy 2026 technical recruitment assignment, December 2026.

**GreenChargeUK — Charge smarter. Drive greener.**
