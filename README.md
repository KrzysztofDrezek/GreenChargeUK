
# GreenChargeUK

### Charge smarter. Drive greener.

GreenChargeUK is a full-stack electric vehicle charging
and journey planning application developed as a technical
recruitment assignment for the Codibly IT Academy 2026.

The application combines real UK electricity generation
forecasts, electric vehicle charging infrastructure,
intelligent journey planning and simulated charging
reservations within a responsive, multilingual and
accessibility-focused interface.

## Live Application

- **Frontend:** https://green-charge-uk.vercel.app/
- **Backend API:** https://greenchargeuk-backend.onrender.com/api
- **API Health:** https://greenchargeuk-backend.onrender.com/api/health
- **Repository:** https://github.com/KrzysztofDrezek/GreenChargeUK

The application can be explored without creating an account.

> The backend is hosted on Render. After a period of
> inactivity, the initial request may take longer because
> of the hosting service's cold-start behaviour.

---

## Table of Contents

- Project Objectives
- Core Requirements
- Additional Features
- Technology Stack
- System Architecture
- Project Structure
- Data Sources
- Installation and Local Development
- Environment Variables
- Database
- API Reference
- Reservation Model
- Journey Planning
- Energy and Emissions
- Internationalisation
- Accessibility
- Security
- Performance
- Testing
- Deployment
- Design Decisions
- Known Limitations
- Future Development
- Acknowledgements
- Author

---

## Project Objectives

The primary objective was to develop a practical application
that helps electric vehicle drivers make more informed
charging decisions based on electricity generation
forecasts and available charging infrastructure.

The project extends beyond a basic charging reservation
system by combining environmental information, routing,
vehicle configuration and charging preferences.

The application was designed around the following principles:

- Real data rather than fabricated infrastructure.
- Clear separation between frontend and backend.
- Persistent relational database storage.
- Transparent handling of incomplete external data.
- Responsive and accessible user interfaces.
- Modular and maintainable source code.
- Automated testing.
- Explicit distinction between real data and simulations.

## Core Requirements

| Requirement | Implementation |
|---|---|
| TypeScript frontend | React and Vite |
| Separate backend | Node.js and Express |
| Relational database | PostgreSQL |
| Cloud database | Supabase |
| Three-day energy forecast | UK Carbon Intensity API |
| Average daily generation mix | Implemented |
| Clean energy percentage | Implemented |
| Optimal charging window | Implemented |
| Charging duration between 1 and 6 hours | Implemented |
| Charging stations stored in database | 2,399 imported stations |
| Charger discovery | List and interactive map |
| Create reservations | Implemented |
| View own reservations | Implemented |
| Cancel reservations | Implemented |
| Prevent overlapping reservations | Database-level protection |
| Prevent reservations in the past | Implemented |
| Reservation calendar | Implemented |
| Validation and error handling | Implemented |
| Public deployment | Vercel and Render |
| Automated tests | Frontend and backend |

## Additional Features

GreenChargeUK includes several features beyond the core
recruitment assignment.

### Dashboard

- Three-day electricity generation forecast.
- Daily clean energy percentage.
- Recommended charging windows.
- Charging infrastructure overview.
- Estimated carbon intensity.
- Explicit indication of incomplete forecast data.

### Charging Station Discovery

- Interactive Leaflet map.
- Real charging infrastructure across the United Kingdom.
- List and map views.
- Location and postcode search.
- Browser geolocation support.
- Charging operator filters.
- Connector type filters.
- Minimum charging power filters.
- Access restriction filters.
- Preferred charging operators.
- Road-based distance and travel time estimates.
- Charging station details.
- Source attribution.
- Pricing information where available.

### Journey Planner

- Origin and destination selection.
- Intermediate journey locations.
- Vehicle battery configuration.
- Estimated energy consumption.
- Minimum battery reserve.
- Charging stop recommendations.
- Charging duration estimates.
- Road-based route visualisation.
- Battery level visualisation.
- Journey timeline.
- Clean energy preferences.
- Preferred operator integration.
- Locally saved journeys.

### Smart Charging

- User-defined charging duration.
- Identification of cleaner charging windows.
- Comparison of electricity generation forecasts.
- Charging recommendations based on clean energy share.

### Reservations

- Interactive reservation calendar.
- Future charging reservations.
- Reservation duration between one and six hours.
- Reservation ownership.
- Cancellation of eligible future reservations.
- Conflict prevention.
- Charging station access confirmation.
- Anonymous browser-based user identity.

### Energy and Emissions

- Electricity generation mix visualisation.
- Daily forecast comparison.
- Chart and table views.
- Estimated carbon intensity.
- Charging energy calculator.
- Estimated charging-related emissions.
- Transparent calculation assumptions.

### Settings

- Five supported interface languages.
- Light and dark themes.
- System theme detection.
- Distance unit preferences.
- Preferred charging operators.
- Accessibility configuration.
- Persistent vehicle preferences.
- Default charging duration.
- Local preference storage.

---

## Technology Stack

### Frontend

- React
- TypeScript
- Vite
- React Router
- Tailwind CSS
- Custom CSS design system
- Leaflet
- React Leaflet
- i18next
- react-i18next
- Lucide React
- Vitest
- React Testing Library

### Backend

- Node.js 22
- TypeScript
- Express
- PostgreSQL
- node-postgres
- Zod
- Helmet
- CORS
- Luxon
- Vitest

### Infrastructure

| Component | Platform |
|---|---|
| Source control | GitHub |
| Frontend hosting | Vercel |
| Backend hosting | Render |
| Relational database | Supabase PostgreSQL |
| Package management | npm workspaces |

### External Services

- UK Carbon Intensity API
- Open Charge Map
- OpenStreetMap
- Open Source Routing Machine (OSRM)
- Postcodes.io
- Nominatim

---

## System Architecture

```mermaid
flowchart TD
    U[User Browser] --> FE[React Frontend - Vercel]
    FE --> BE[Express REST API - Render]
    FE --> LS[Browser Local Storage]
    FE --> MAP[OpenStreetMap Tiles]

    BE --> DB[(Supabase PostgreSQL)]
    BE --> CI[UK Carbon Intensity API]
    BE --> OSRM[OSRM Routing Service]
    BE --> PC[Postcodes.io]
    BE --> GEO[Nominatim]

    OCM[Open Charge Map] --> IMP[Data Import Scripts]
    IMP --> DB
```

The frontend communicates with the backend through
a REST API.

The backend is responsible for:

- Database access.
- Input validation.
- Reservation management.
- Energy data processing.
- Charging window calculations.
- Journey planning.
- External API communication.
- Error handling.

The frontend is responsible for:

- User interaction.
- Data visualisation.
- Responsive layouts.
- Accessibility preferences.
- Internationalisation.
- Local user preferences.
- Presentation of API results.

Database credentials and external service secrets
are not required by the frontend.

---

## Project Structure

```text
GreenChargeUK/
|
|-- apps/
|   |
|   |-- backend/
|   |   |-- src/
|   |   |   |-- config/
|   |   |   |-- database/
|   |   |   |-- repositories/
|   |   |   |-- routes/
|   |   |   |-- services/
|   |   |   |-- types/
|   |   |   |-- app.ts
|   |   |   |-- server.ts
|   |   |-- .env.example
|   |   |-- package.json
|   |   |-- tsconfig.json
|   |
|   |-- frontend/
|       |-- src/
|       |   |-- components/
|       |   |-- config/
|       |   |-- contexts/
|       |   |-- hooks/
|       |   |-- i18n/
|       |   |-- locales/
|       |   |-- pages/
|       |   |-- services/
|       |   |-- types/
|       |   |-- utils/
|       |   |-- App.tsx
|       |   |-- main.tsx
|       |   |-- index.css
|       |-- .env.example
|       |-- package.json
|       |-- vite.config.ts
|       |-- vercel.json
|
|-- scripts/
|-- package.json
|-- package-lock.json
|-- .gitignore
|-- README.md
```

The repository uses npm workspaces to manage the
frontend and backend as separate applications
within a single monorepo.

---

## Data Sources

### UK Carbon Intensity API

Source:

https://carbonintensity.org.uk/

Used to obtain:

- Electricity generation forecasts.
- Generation sources.
- Renewable and low-carbon energy shares.
- Half-hourly forecast intervals.

The application calculates daily averages and
identifies suitable charging windows.

Incomplete data is explicitly identified rather
than replaced with fabricated values.

### Open Charge Map

Source:

https://openchargemap.org/

The database contains real charging infrastructure
imported from Open Charge Map.

Dataset at the time of final development:

| Entity | Count |
|---|---:|
| Imported charging stations | 2,399 |
| Charging connectors | 4,809 |
| Import areas | 24 |

The imported dataset is a selected UK dataset,
not an exhaustive national charging station register.

Source attribution and available licensing
information are retained.

Charging station data is not a live connector
availability feed.

### OpenStreetMap

Source:

https://www.openstreetmap.org/

Used for geographic map visualisation.

### Open Source Routing Machine

Source:

https://project-osrm.org/

Used for:

- Road-based routing.
- Estimated driving distances.
- Estimated travel times.
- Route geometries.
- Journey planning.

Routing estimates do not include live traffic.

### Geocoding

- https://postcodes.io/
- https://nominatim.org/

Used for UK postcode and location lookup.

---

## Installation and Local Development

### Prerequisites

- Node.js 22
- npm
- Git
- PostgreSQL database
- Internet connection for external data services

### 1. Clone the Repository

```bash
git clone https://github.com/KrzysztofDrezek/GreenChargeUK.git
cd GreenChargeUK
```

### 2. Install Dependencies

Run the following command from the repository root:

```bash
npm ci
```

### 3. Configure Environment Variables

Create local environment files using the supplied
`.env.example` files.

PowerShell:

```powershell
Copy-Item apps/backend/.env.example apps/backend/.env
Copy-Item apps/frontend/.env.example apps/frontend/.env
```

Linux or macOS:

```bash
cp apps/backend/.env.example apps/backend/.env
cp apps/frontend/.env.example apps/frontend/.env
```

Configure the PostgreSQL connection and API URLs.

Never commit real environment files or secrets.

### 4. Configure the Database

Create a PostgreSQL database and apply the
SQL migrations included in the backend.

The migration scripts should be reviewed and
executed in numerical order using an appropriately
privileged database account.

The backend runtime should use a separate,
restricted database account.

Charging infrastructure can be populated using
the included Open Charge Map import scripts.

An Open Charge Map API key may be required
for data import operations.

### 5. Start the Backend

```bash
npm run dev:backend
```

Default backend address:

```text
http://localhost:3001
```

Health endpoint:

```text
http://localhost:3001/api/health
```

### 6. Start the Frontend

Open a second terminal from the repository root.

```bash
npm run dev:frontend
```

Default frontend address:

```text
http://localhost:5173
```

For local full-stack development, configure the
frontend API URL to use the local backend.

The hosted production backend restricts browser
access to its configured frontend origin.

---

## Environment Variables

### Frontend

| Variable | Example |
|---|---|
| VITE_API_URL | http://localhost:3001/api |
| VITE_DEFAULT_COUNTRY | GB |
| VITE_DEFAULT_LANGUAGE | en |
| VITE_DEFAULT_TIMEZONE | Europe/London |
| VITE_API_TIMEOUT_MS | 90000 |

Production frontend API URL:

```dotenv
VITE_API_URL=https://greenchargeuk-backend.onrender.com/api
```

Frontend environment variables are public
build-time configuration.

Database credentials and private API keys
must never be stored in VITE-prefixed variables.

### Backend

| Variable | Example |
|---|---|
| NODE_ENV | development |
| PORT | 3001 |
| FRONTEND_URL | http://localhost:5173 |
| DATABASE_URL | Your PostgreSQL connection string |
| CARBON_INTENSITY_API_URL | https://api.carbonintensity.org.uk |
| OPEN_CHARGE_MAP_API_URL | https://api.openchargemap.io/v3 |
| OPEN_CHARGE_MAP_API_KEY | Your API key |
| API_REQUEST_TIMEOUT_MS | 10000 |
| APP_TIMEZONE | Europe/London |

Production environment variables are configured
through the hosting platform.

Real credentials are intentionally excluded
from the repository.

---

## Database

PostgreSQL was selected because the application
requires structured relational data, reliable
transactions and reservation conflict protection.

The main database entities represent:

- Charging stations.
- Charging connectors.
- Reservations.

Charging stations and connectors are connected
through relational database associations.

Reservation conflict prevention is implemented
at database level rather than relying solely on
frontend validation.

This protects reservation integrity when multiple
users attempt to reserve the same charging station
at overlapping times.

Database migration scripts are included in the
repository to support reproducible database setup.

---

## API Reference

Production base URL:

```text
https://greenchargeuk-backend.onrender.com/api
```

### General

| Method | Endpoint | Description |
|---|---|---|
| GET | /api | API information |
| GET | /api/health | Health check |

### Energy

| Method | Endpoint | Description |
|---|---|---|
| GET | /api/energy/mix | Electricity generation forecast |
| GET | /api/energy/best-window | Optimal charging window |

Example:

```text
/api/energy/best-window?duration=3
```

### Charging Stations

| Method | Endpoint | Description |
|---|---|---|
| GET | /api/chargers | Search and list stations |
| GET | /api/chargers/filters | Available filter options |
| GET | /api/chargers/nearby | Nearby stations |
| GET | /api/chargers/recommended | Recommended stations |
| GET | /api/chargers/:id | Station details |
| GET | /api/chargers/:id/route | Driving route |

Example:

```text
/api/chargers?countryCode=GB&limit=20&offset=0
```

### Location Search

| Method | Endpoint | Description |
|---|---|---|
| GET | /api/geocoding/search | Location and postcode search |

### Journey Planning

| Method | Endpoint | Description |
|---|---|---|
| POST | /api/journey/plan | Generate a charging journey |

### Reservations

| Method | Endpoint | Description |
|---|---|---|
| GET | /api/reservations | List owned reservations |
| POST | /api/reservations | Create a reservation |
| GET | /api/reservations/:id | Reservation details |
| PATCH | /api/reservations/:id/cancel | Cancel a reservation |
| GET | /api/reservations/availability/:chargerId | Reserved time slots |

Ownership-protected reservation endpoints require
a valid anonymous owner bearer token.

### Response Format

Successful responses use a consistent envelope:

```json
{
  "success": true,
  "data": {}
}
```

Errors use a structured response:

```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "A descriptive error message."
  }
}
```

---

## Reservation Model

Reservations are simulated within GreenChargeUK.

They are persisted in PostgreSQL and behave as
shared reservations across application users.

However, they do not reserve physical charging
connectors with external charging operators.

### Reservation Rules

- Charging duration must be between one and six hours.
- Duration must use whole-hour increments.
- Reservations cannot start in the past.
- Overlapping reservations for the same station are prevented.
- Different stations may be reserved for overlapping periods.
- Eligible future reservations can be cancelled.
- Cancelled reservations no longer block time slots.
- Access restrictions must be respected.
- Reservations are isolated by owner identity.

### Anonymous Identity

To reduce friction, users are not required to
register an account.

The frontend generates a cryptographically random
owner token and stores it locally in the browser.

The token is used to identify the user's
reservations.

The backend stores a hashed representation
of the owner token.

This approach allows reservations to persist
between browser sessions without requiring
personal information.

Different browser profiles and devices normally
have independent reservation identities.

Clearing browser storage may remove access to
previously created reservations.

Account recovery and cross-device identity
synchronisation are future improvements.

---

## Journey Planning

The journey planner combines routing information,
charging infrastructure, vehicle configuration
and environmental preferences.

Users can configure:

- Starting location.
- Destination.
- Intermediate locations.
- Battery capacity.
- Starting battery percentage.
- Average energy consumption.
- Maximum charging power.
- Charging efficiency.
- Minimum battery reserve.
- Preferred charging operators.

The planner evaluates charging station candidates
along the journey and estimates suitable charging
stops.

Estimated charging times account for relevant
vehicle and charging station constraints.

The model includes simplified charging power
reduction at higher battery levels.

### Journey Planning Limitations

Recommendations are estimates rather than
guaranteed navigation instructions.

Actual outcomes depend on:

- Vehicle-specific charging curves.
- Weather conditions.
- Driving behaviour.
- Road conditions.
- Battery temperature.
- Charger availability.
- Charging operator restrictions.

Live traffic and real-time physical connector
availability are not included.

---

## Energy and Emissions

### Electricity Generation Mix

The application processes half-hourly national
electricity generation forecast intervals.

The generation mix includes:

- Biomass.
- Coal.
- Imports.
- Gas.
- Nuclear.
- Other.
- Hydro.
- Solar.
- Wind.

### Clean Energy Classification

For this project, the clean energy calculation
includes:

- Biomass.
- Nuclear.
- Hydro.
- Solar.
- Wind.

This follows the project's defined classification
and is not intended as a universal environmental
classification of all generation technologies.

### Optimal Charging Window

The application searches the two following days
for continuous charging windows between one
and six hours.

Candidate windows are evaluated using the
average clean energy percentage across the
required half-hourly intervals.

Missing forecast intervals are handled explicitly.

### Emissions Calculator

The calculator estimates the energy required
to charge a vehicle between selected battery
levels.

Charging efficiency is included in the estimated
electricity drawn from the grid.

Estimated emissions are calculated using
generation-mix-based carbon intensity assumptions.

The implemented demonstration model uses
the following fixed generation factors:

| Source | Assumed gCO2/kWh |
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

These values are modelling assumptions used
by the demonstration calculator.

They are not presented as universally applicable
official lifecycle emission factors.

The calculator uses national generation data
and does not measure actual electricity consumed
at a particular charging station.

All emissions comparisons should therefore
be interpreted as illustrative estimates.

---

## Internationalisation

The application supports five interface languages:

| Language | Code |
|---|---|
| English | en |
| Polish | pl |
| German | de |
| French | fr |
| Spanish | es |

English is the original application language.

Additional translation dictionaries contain
1,279 entries per language, representing
5,116 translated dictionary entries.

### Translation Implementation

The internationalisation implementation includes:

- i18next integration.
- Reactive language switching.
- Persistent language preferences.
- English fallback.
- Dynamic parameter interpolation.
- Translation dictionary validation.
- Automated TypeScript AST extraction.
- Automated integration scripts.
- Lazy-loaded language dictionaries.

Translation extraction and dictionary preparation
scripts are included in the repository.

Machine translation was used to accelerate
initial dictionary generation.

Selected terminology was subsequently corrected
manually.

The current implementation does not claim
complete professional localisation.

Some technical labels, configuration-derived
labels and backend messages remain in English.

Further language review is included in the
development roadmap.

---

## Accessibility

Accessibility was considered throughout the
frontend development process.

Implemented features include:

- Keyboard-accessible controls.
- Semantic HTML.
- Accessible control labels.
- Visible focus indicators.
- Skip navigation link.
- High-contrast mode.
- Light and dark themes.
- Adjustable text size.
- Enhanced text spacing.
- Reduced-motion preferences.
- Simplified interface mode.
- Colour vision accessibility options.
- Alternative chart and table views.
- Responsive mobile layouts.
- Additional textual status indicators.

Supported colour vision preferences include:

- Protanopia.
- Deuteranopia.
- Tritanopia.
- Monochrome.

The design was developed with WCAG 2.2 AA
principles in mind.

Formal accessibility certification and a complete
independent WCAG compliance audit have not
been performed.

---

## Security

Security measures implemented in the project include:

- Helmet security middleware.
- Restricted CORS configuration.
- Disabled Express technology disclosure header.
- Request body size limits.
- Environment variable validation.
- Structured error handling.
- Restricted database permissions.
- Reservation ownership validation.
- Cryptographically random owner tokens.
- Hashed reservation ownership identifiers.
- Database-level reservation conflict protection.
- Environment secrets excluded from source control.
- External routing request coordination.
- Dependency vulnerability auditing.

The production dependency audit performed
during final development reported:

```text
found 0 vulnerabilities
```

This result reflects the dependency database
and package versions at the time of the audit.

It does not represent a guarantee that the
application is free from security vulnerabilities.

A full independent penetration test has not
been performed.

Global API rate limiting and additional production
security hardening remain future improvements.

---

## Performance

Performance optimisation was considered
particularly important for mobile users.

Implemented approaches include:

- Route-based code splitting.
- Lazy-loaded application pages.
- Lazy-loaded map components.
- Lazy-loaded translation dictionaries.
- Charging station pagination.
- Deferred loading of additional data.
- Reusable components.
- Production JavaScript minification.
- Controlled external routing requests.

### Translation Bundle Optimisation

During development, introducing four additional
translation dictionaries increased the initial
JavaScript bundle to approximately 870.23 kB.

The translation architecture was then changed
to load only the selected language dictionary.

Previously loaded dictionaries are retained
in memory for the current application session.

| Metric | Before | After |
|---|---:|---:|
| Main JavaScript chunk | 870.23 kB | approx. 407 kB |

Reduction:

```text
Approximately 53.2%
```

The main JavaScript chunk was reduced below
the configured Vite 500 kB warning threshold
without increasing that threshold.

The figures represent minified JavaScript chunk
sizes reported by the production build, not the
complete application download size.

---

## Testing

Automated testing is implemented for both
frontend and backend.

### Frontend Testing

The frontend uses Vitest and React Testing Library.

Tested areas include:

- API client integrations.
- Journey configuration.
- Reservation management.
- Browser storage utilities.
- Smart charging.
- Energy and emissions calculations.
- Vehicle preferences.
- Translation dictionaries.
- Language switching.
- Dynamic translation parameters.
- Lazy loading behaviour.

### Backend Testing

The backend uses Vitest.

Tested areas include:

- API routes.
- Request validation.
- Electricity generation data processing.
- Charging window calculations.
- Charging station queries.
- Access classification.
- Routing services.
- Reservation conflict handling.
- Reservation ownership.
- Journey planning.

### Available Commands

Run all commands from the repository root.

Type checking:

```bash
npm run typecheck
```

Linting:

```bash
npm run lint
```

All automated tests:

```bash
npm run test
```

Frontend tests:

```bash
npm run test --workspace=apps/frontend
```

Backend tests:

```bash
npm run test --workspace=apps/backend
```

Production build:

```bash
npm run build
```

Production dependency audit:

```bash
npm audit --omit=dev
```

### Final Verification

The final development verification included:

- TypeScript type checking.
- ESLint.
- Frontend automated tests.
- Backend automated tests.
- Production builds.
- Production dependency auditing.
- Production API health checks.
- Database-backed charger endpoint verification.
- Live energy forecast endpoint verification.
- Manual frontend testing.
- Frontend deployment verification.
- Frontend-to-backend connectivity verification.

### Production Data Verification

During final production verification on
2 December 2026:

- The backend health endpoint responded successfully.
- The database-backed charger endpoint returned
  2,399 charging stations.
- Live electricity generation forecasts were retrieved.
- Incomplete forecast coverage was correctly
  represented as partial data.

No fabricated forecast intervals were required
to complete the response.

---

## Deployment

### Frontend

Hosted on Vercel.

Production URL:

https://green-charge-uk.vercel.app/

Configuration:

- Framework: Vite.
- Root directory: apps/frontend.
- Build command: npm run build.
- Output directory: dist.
- GitHub deployment integration.
- SPA routing configuration through vercel.json.

### Backend

Hosted on Render.

Production URL:

https://greenchargeuk-backend.onrender.com/api

The backend is deployed independently
from the frontend.

Production CORS is configured to allow the
production Vercel frontend origin.

### Database

Hosted using Supabase PostgreSQL.

Database credentials are configured through
backend environment variables.

They are not included in the public frontend
or committed source files.

---

## Design Decisions

### Monorepo Architecture

A monorepo was selected to simplify development,
dependency management and version control while
maintaining independent frontend and backend
applications.

### PostgreSQL Instead of Browser-only Storage

Charging reservations require shared and
persistent state.

PostgreSQL provides reliable conflict protection
that cannot be achieved through isolated
browser storage alone.

### Real Charging Infrastructure

Real Open Charge Map data was selected instead
of manually creating a small fictional dataset.

This provides more meaningful search, filtering,
mapping and journey planning capabilities.

### Simulated Reservations

Direct integration with individual charging
operators would require additional commercial
APIs, authentication and permissions.

Simulated reservations provide functional
reservation logic without falsely claiming to
control physical charging infrastructure.

### Anonymous User Identity

Anonymous browser-based identity reduces
registration friction and avoids unnecessary
collection of personal information.

A registered account system can be added later.

### Road-based Routing

Road distances and estimated driving times
are more useful for journey planning than
straight-line distance alone.

OSRM was selected to provide this functionality.

### Lazy-loaded Translation Dictionaries

Loading every language at application startup
increased the main JavaScript bundle
unnecessarily.

Language-specific dynamic imports reduced
the initial bundle size while retaining
multilingual functionality.

### Separation of Real Data and Estimates

Real charging station records and electricity
generation forecasts are kept conceptually
separate from simulated reservations and
estimated emissions calculations.

This avoids presenting demonstration features
as verified commercial charging services.

---

## Known Limitations

The current version is a functional recruitment
project and technical demonstration.

Its limitations include:

- Charging station reservations are simulated.
- Physical connector availability is not verified.
- Charging infrastructure data is not continuously
  synchronised in real time.
- Charging prices depend on available source data.
- Live traffic is not included.
- Journey recommendations are estimates.
- Charging curves are simplified.
- Emissions calculations use modelling assumptions.
- Some electricity forecasts may be incomplete.
- Some interface translations remain incomplete.
- Anonymous identity is browser-specific.
- Account recovery is not available.
- Offline functionality is not implemented.
- PWA installation is not implemented.
- The production backend may experience cold starts.
- Formal accessibility certification is not included.
- Global API rate limiting is not implemented.

These limitations are intentionally documented
rather than concealed.

---

## Future Development

### Progressive Web Application

- Installable application.
- Service worker integration.
- Offline application shell.
- Selected offline data availability.
- Controlled synchronisation after reconnecting.

### International Expansion

Potential expansion beyond the United Kingdom:

- France.
- Germany.
- Netherlands.
- Poland.

Country-specific distance units, charging
infrastructure and electricity generation
data would be introduced.

### User Accounts

- Optional registration.
- Secure authentication.
- Cross-device synchronisation.
- Reservation recovery.
- User profile management.
- Migration of anonymous reservations.

### Charging Operator Integration

- Live connector availability.
- Operator authentication.
- Real charging reservations.
- Membership integration.
- Dynamic charging prices.
- Payment integration.

### Advanced Journey Planning

- Live traffic.
- Weather-dependent energy consumption.
- Vehicle-specific charging curves.
- More advanced route optimisation.
- Real-time journey recalculation.

### Internationalisation Improvements

- Professional language review.
- Complete translation coverage.
- Improved pluralisation.
- Translation of backend error messages.
- Improved terminology consistency.

### Security and Reliability

- Global API rate limiting.
- Distributed request limiting.
- Enhanced monitoring.
- Production alerting.
- Independent security testing.
- Automated deployment pipelines.
- Expanded end-to-end testing.

### Accessibility

- Formal WCAG 2.2 AA audit.
- Additional assistive technology testing.
- Further keyboard navigation testing.
- Testing with users with accessibility needs.

---

## Development Approach

The project was developed incrementally using
a modular architecture and repeated validation
of individual application features.

Development included:

- Requirements analysis.
- Architecture selection.
- Database design.
- API integration.
- Incremental feature implementation.
- Automated testing.
- Manual verification.
- Performance optimisation.
- Production deployment.
- Documentation.

AI-assisted development tools were used
to support implementation, refactoring,
translation and test generation.

Architecture decisions, application logic,
feature selection, integration decisions
and validation were directed and reviewed
through the development process.

Generated implementations were checked
using TypeScript, ESLint, automated tests
and manual application testing.

---

## Acknowledgements

GreenChargeUK uses data and services provided by:

- UK Carbon Intensity API.
- Open Charge Map and its contributors.
- OpenStreetMap and its contributors.
- OSRM.
- Postcodes.io.
- Nominatim.

The project also uses open-source libraries
from the React, Node.js and TypeScript ecosystems.

External data and services remain subject
to their respective terms and licences.

---

## Author

**Krzysztof Drezek**

BSc (Hons) Computing student

Software Engineering | Frontend | Full-Stack Development

GitHub:

https://github.com/KrzysztofDrezek

Developed for the Codibly IT Academy 2026
technical recruitment assignment.

December 2026

---

**GreenChargeUK — Charge smarter. Drive greener.**
