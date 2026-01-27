# EcoCAR WebGIS - Rural Environmental Registry Query System

## Overview

EcoCAR WebGIS is a geospatial web application designed to query and analyze data from Brazil's Rural Environmental Registry (CAR - Cadastro Ambiental Rural). The system enables environmental analysts to search for rural properties, visualize their boundaries, and examine environmental protection areas including Legal Reserves (Reserva Legal - RL) and Permanent Preservation Areas (APP - Áreas de Preservação Permanente).

The application provides multiple query methods: by CAR code, municipality, coordinates, or polygon upload. It performs spatial analysis to identify property intersections and calculate affected conservation areas, supporting environmental impact assessments and land-use planning decisions.

Additionally, the system includes an ANM (Agência Nacional de Mineração) module for drawing and importing mining claim polygons following ANM's orthogonal standard (90° angles only, with North-South and East-West sides).

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture

**Framework**: React with TypeScript using Vite as the build tool

**UI Component System**: Shadcn/ui with Radix UI primitives and Tailwind CSS
- **Design System**: Material Design 3 principles with New York style variant
- **Typography**: Roboto font family (Regular, Medium, Mono) via Google Fonts CDN
- **Styling**: Utility-first approach with Tailwind CSS, HSL-based color system supporting light/dark modes
- **Component Structure**: Modular, reusable components in `client/src/components/` with co-located UI primitives in `ui/` subdirectory

**State Management**:
- **React Query (@tanstack/react-query)**: Server state management, data fetching, and caching
- **Local State**: React hooks (useState, useEffect) for UI state and form management
- **Form Handling**: React Hook Form with Zod schema validation via @hookform/resolvers

**Mapping Architecture**:
- **Library**: Leaflet with React-Leaflet bindings
- **Geospatial Processing**: Turf.js for client-side spatial operations (point-in-polygon, intersection calculations, area measurements)
- **Data Format**: GeoJSON for geometry representation and exchange

**Layout System**:
- **Desktop**: Fixed sidebar (320px) + flex-grow map container
- **Mobile**: Drawer-based sidebar with full-width map
- **Responsive Grid**: Tailwind's responsive modifiers (lg:, md:, sm:)

### Backend Architecture

**Runtime**: Node.js with Express.js framework

**Type Safety**: Full TypeScript stack with shared type definitions in `shared/schema.ts`

**API Design**: RESTful endpoints organized by resource/operation

*CAR Query Endpoints:*
- `GET /api/municipalities` - List all municipalities
- `POST /api/query/car-code` - Query by CAR property code
- `POST /api/query/municipality` - Query by municipality name (limited to 100 properties)
- `POST /api/query/coordinates` - Query by point coordinates
- `POST /api/analyze/polygon` - Upload polygon for intersection analysis

*MapBiomas Alerts Endpoints:*
- `POST /api/mapbiomas/alerts/municipality` - Get deforestation alerts by municipality
- `POST /api/mapbiomas/alerts/coordinates` - Get deforestation alerts by coordinates (10km radius)

**Request Validation**: Zod schemas enforcing type safety at runtime, shared between client and server

**File Upload Handling**: 
- **Library**: Multer with memory storage (10MB limit)
- **Formats**: Shapefile (.zip), GeoJSON (.json, .geojson), GeoPackage (.gpkg)
- **Processing**: shpjs for Shapefile parsing, JSZip for archive handling

**Spatial Analysis Engine** (server/spatialAnalysis.ts):
- Point-in-polygon intersection detection
- Polygon-polygon intersection with area calculations
- Multi-property intersection analysis for uploaded development areas
- Hectare-based area reporting (conversion from square meters)

**Data Storage Strategy**:
- **Current**: In-memory storage (MemStorage class) with real Shapefile data for Piauí state
  - 5,000 properties loaded (from 326,387 total)
  - 5,000 legal reserves loaded (from 279,138 total)
  - 224 municipalities with spatial geometries
- **Interface-based Design**: IStorage abstraction allows future database implementation without changing business logic
- **Production Path**: PostgreSQL with PostGIS extension (drizzle.config.ts configured for PostgreSQL)

**MapBiomas Integration** (server/mapbiomas.ts):
- **GraphQL Client**: Authenticated client for MapBiomas Alerta API (https://plataforma.alerta.mapbiomas.org/api/v2/graphql)
- **Token Caching**: 24-hour authentication token caching to minimize API calls
- **Alert Queries**: Municipality-based and coordinate-based deforestation alert retrieval
- **Territory Lookup**: Intelligent municipality name matching with normalization
- **Error Handling**: Graceful degradation when alerts API is unavailable
- **Credentials**: Managed via Replit Secrets (MAPBIOMAS_EMAIL, MAPBIOMAS_PASSWORD)

### Data Schema

**Core Entities** (shared/schema.ts):

1. **CARProperty**: Rural property registration
   - Fields: id, carCode, municipality, state, area, status, geometry (Feature<Polygon>)
   - Status: active | pending | cancelled

2. **LegalReserve**: Protected forest areas required by law
   - Fields: id, propertyId, area, geometry (Feature<Polygon>)
   - Relationship: Many-to-one with CARProperty

3. **PermanentPreservationArea**: Ecologically sensitive zones
   - Fields: id, propertyId, type, area, geometry (Feature<Polygon>)
   - Types: riparian, hilltop, slope, spring, other

4. **Municipality**: Administrative boundaries
   - Fields: id, name, state, propertyCount

5. **MapBiomasAlert**: Deforestation alerts from MapBiomas platform
   - Fields: alertCode, detectionYear, detectionDate, areaHa, biomes, cities, sources, geometry, publishedAt
   - Sources: SAD-CERRADO, DETER-CERRADO, PRODES-CERR, GLAD, etc.

**Query Response Types**:
- **CARQueryResult**: Contains arrays of properties, legal reserves, APPs
- **PolygonAnalysisResult**: Includes intersection results, summary statistics (total affected properties, areas)
- **MapBiomasAlertsResponse**: Contains alerts array and total count

### Development Environment

**Build System**:
- **Development**: Vite dev server with HMR, proxy to Express backend
- **Production**: Vite builds static assets, esbuild bundles server code
- **Type Checking**: TypeScript compiler in noEmit mode

**Module Resolution**:
- Path aliases configured in tsconfig.json and vite.config.ts
- `@/*` → client/src
- `@shared/*` → shared
- `@assets/*` → attached_assets

**Development Tools**:
- Replit-specific plugins for runtime error overlay, cartographer, dev banner
- PostCSS with Autoprefixer for CSS processing

## External Dependencies

### Mapping and Geospatial
- **Leaflet** (1.9.4): Core mapping library with CDN-loaded CSS
- **@turf/turf**: Comprehensive geospatial analysis toolkit
- **shpjs**: Shapefile to GeoJSON conversion
- **jszip**: ZIP archive handling for Shapefile uploads

### UI Component Libraries
- **Radix UI**: Headless component primitives (20+ components: Dialog, Dropdown, Select, Tabs, etc.)
- **Lucide React**: Icon system
- **class-variance-authority**: Variant-driven component styling
- **tailwind-merge**: Intelligent Tailwind class merging

### Data Fetching and Forms
- **@tanstack/react-query**: Async state management
- **react-hook-form**: Performant form library
- **zod**: Schema validation and TypeScript type inference

### Routing and Navigation
- **wouter**: Lightweight client-side router (< 2KB)

### Database (Configured but Not Yet Implemented)
- **Drizzle ORM**: TypeScript-first ORM with drizzle-kit for migrations
- **@neondatabase/serverless**: Neon PostgreSQL serverless driver
- **PostgreSQL with PostGIS**: Planned production database with spatial extensions

### File Upload (Configured but Not Yet Implemented)
- **@uppy/core, @uppy/react, @uppy/dashboard, @uppy/aws-s3**: File upload UI and AWS S3 integration prepared for production use

### Build and Development
- **Vite**: Fast build tool and dev server
- **esbuild**: JavaScript bundler for production server
- **TypeScript**: Type safety across full stack
- **Tailwind CSS**: Utility-first CSS framework