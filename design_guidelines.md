# EcoCAR WebGIS Design Guidelines

## Design Approach

**Selected System**: Material Design 3
**Justification**: Optimal for data-intensive GIS applications requiring clear visual hierarchy, comprehensive component library for forms/tables/cards, and excellent support for interactive map interfaces.

**Design Principles**:
- Map-first layout with persistent sidebar navigation
- Clear information hierarchy for spatial analysis results
- Professional, accessible interface for environmental analysts
- Minimal visual distraction from map interactions

## Typography

**Font Stack**: Roboto (via Google Fonts CDN)
- **Headings**: Roboto Medium (500)
  - H1: 24px (page title)
  - H2: 20px (section headers)
  - H3: 16px (card titles)
- **Body**: Roboto Regular (400), 14px
- **Data/Metrics**: Roboto Mono Regular, 14px (property codes, coordinates)
- **Labels**: Roboto Medium (500), 12px, uppercase, letter-spacing: 0.5px

## Layout System

**Spacing Primitives**: Tailwind units 2, 4, 6, 8, 12, 16
- Component padding: p-4, p-6
- Section spacing: gap-4, gap-6
- Card spacing: p-6
- Form field spacing: gap-4

**Grid Structure**:
- Sidebar: Fixed 320px width (left), hidden on mobile (drawer)
- Map container: Flex-grow to fill remaining space
- Results section: Full-width below map, max-w-7xl centered
- Metric cards: 4-column grid (lg), 2-column (md), 1-column (mobile)

## Component Library

### Navigation
- **Sidebar Panel**: Elevated surface (shadow-md), fixed position
  - Logo/title area (h-16, border-b)
  - Query type selector (elevated button group)
  - Dynamic form section with conditional fields
  - Action button (primary, full-width)
  - Collapsible legend/help section

### Map Interface
- **Map Container**: Min-height 500px (mobile), 600px (desktop)
- **Layer Controls**: Positioned top-right, elevated cards with checkboxes
- **Coordinate Display**: Bottom-left overlay showing current mouse position
- **Click Marker**: Custom pin icon with subtle drop shadow

### Forms & Inputs
- **Text Input**: Outlined variant, 12px border-radius
  - Label above field
  - Helper text below
  - Error states with red accent
- **Select Dropdown**: Same styling as text input
- **File Upload**: Dashed border dropzone
  - Drag-and-drop area with icon
  - Accepted formats list below
  - Upload progress indicator
- **Number Input**: Coordinates (lat/lon) with step controls

### Data Display
- **Metric Cards**: Elevated (shadow-sm), rounded-lg (12px)
  - Large number (32px, Roboto Medium)
  - Label below (12px, uppercase)
  - Icon top-left (24px, subtle accent)
  - Grid layout: grid-cols-2 md:grid-cols-4, gap-4
  
- **Data Table**: Material table design
  - Sticky header row
  - Alternating row backgrounds (subtle)
  - Sortable columns with chevron icons
  - Row hover state
  - Pagination controls below
  - Download button (top-right)

- **Property Details Panel**: Expandable accordion
  - Property code (bold, larger)
  - Municipality, area, status in grid
  - RL/APP areas with progress bars showing percentages

### Map Layers Visualization
- **Property Boundaries**: Outlined polygons, medium stroke
- **Legal Reserve (RL)**: Semi-transparent fill, green tone
- **APP Areas**: Semi-transparent fill, blue tone
- **Development Polygon**: Bold outline, distinct contrasting tone
- **Intersection Areas**: Hatched pattern overlay

### Results Section
- **Summary Cards Row**: Immediately below map
  - Properties found
  - Total area
  - RL area affected
  - APP area affected
  
- **Intersection Table**: Full-width
  - Columns: Property Code, Municipality, Overlap Area, RL Affected, APP Affected
  - Download GeoJSON/Shapefile buttons above table

### Buttons
- **Primary**: Filled, rounded-lg (8px), py-3 px-6, medium weight text
- **Secondary**: Outlined, same dimensions
- **Icon Buttons**: Square 40px, rounded (6px)
- **Download**: Secondary with download icon

### Icons
**Library**: Material Icons (via CDN)
- Search, Map, Upload, Download, Layers, Close, ChevronDown, Info, Location, Folder

## Visual Hierarchy Rules

1. **Map dominates viewport** - largest visual element
2. **Sidebar is persistent** on desktop, drawer on mobile
3. **Results appear below map** in natural scroll flow
4. **Metrics before tables** - summary → details
5. **Actions grouped logically** - query controls in sidebar, download controls with results

## Responsive Behavior

- **Desktop (≥1024px)**: Sidebar + Map side-by-side
- **Tablet (768-1023px)**: Drawer sidebar, full-width map
- **Mobile (<768px)**: Bottom sheet sidebar, vertical stack

## Accessibility

- Aria labels on all interactive map elements
- Keyboard navigation for layer controls
- Focus indicators on all inputs (2px outline)
- Sufficient contrast ratios (WCAG AA minimum)
- Screen reader announcements for spatial query results

## Animations

**Minimal approach**:
- Sidebar drawer slide-in (300ms ease)
- Table row hover (150ms)
- Loading spinner for queries
- No map animations (Leaflet handles this)