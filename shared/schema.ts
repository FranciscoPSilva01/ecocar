import { z } from "zod";
import type { Feature, FeatureCollection, Polygon, Point } from "geojson";

// CAR Property (Imóvel Rural)
export interface CARProperty {
  id: string;
  carCode: string;
  municipality: string;
  state: string;
  area: number; // in hectares
  status: "active" | "pending" | "cancelled";
  geometry: Feature<Polygon>;
}

// Legal Reserve (Reserva Legal - RL)
export interface LegalReserve {
  id: string;
  propertyId: string;
  carCode?: string; // CAR code from shapefile
  area: number; // in hectares
  geometry: Feature<Polygon>;
}

// Permanent Preservation Area (Área de Preservação Permanente - APP)
export interface PermanentPreservationArea {
  id: string;
  propertyId: string;
  type: "riparian" | "hilltop" | "slope" | "spring" | "other";
  area: number; // in hectares
  geometry: Feature<Polygon>;
}

// Municipality data
export interface Municipality {
  id: string;
  name: string;
  state: string;
  propertyCount: number;
}

// Query types
export type QueryType = "carCode" | "municipality" | "coordinates" | "polygon" | "anm";

// Query by CAR code request
export const queryByCarCodeSchema = z.object({
  carCode: z.string().min(1, "CAR code is required"),
});
export type QueryByCarCodeRequest = z.infer<typeof queryByCarCodeSchema>;

// Query by municipality request
export const queryByMunicipalitySchema = z.object({
  municipality: z.string().min(1, "Municipality is required"),
});
export type QueryByMunicipalityRequest = z.infer<typeof queryByMunicipalitySchema>;

// Query by coordinates request
export const queryByCoordinatesSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});
export type QueryByCoordinatesRequest = z.infer<typeof queryByCoordinatesSchema>;

// Intersection analysis result
export interface IntersectionResult {
  property: CARProperty;
  overlapArea: number;
  rlAffected: number;
  appAffected: number;
  percentageOverlap: number;
}

// Query results
export interface CARQueryResult {
  properties: CARProperty[];
  legalReserves: LegalReserve[];
  apps: PermanentPreservationArea[];
  totalArea: number;
  totalRLArea: number;
  totalAPPArea: number;
  mapBiomasAlerts?: MapBiomasAlert[];
}

// Polygon upload and analysis result
export interface PolygonAnalysisResult {
  developmentPolygon: Feature<Polygon>;
  intersections: IntersectionResult[];
  summary: {
    totalIntersectedProperties: number;
    totalOverlapArea: number;
    totalRLAffected: number;
    totalAPPAffected: number;
  };
}

// File upload types
export const fileUploadSchema = z.object({
  fileName: z.string(),
  fileType: z.enum(["geojson", "kml", "shapefile"]),
  fileUrl: z.string(),
});
export type FileUploadData = z.infer<typeof fileUploadSchema>;

// MapBiomas Alerta - Deforestation alerts
export interface MapBiomasBiome {
  name: string;
}

export interface MapBiomasCity {
  name: string;
  state?: string;
}

export interface MapBiomasSource {
  name: string;
  description?: string;
}

export interface MapBiomasAlert {
  alertCode: string;
  detectionYear: number;
  detectionDate: string;
  areaHa: number;
  biomes: MapBiomasBiome[];
  cities: MapBiomasCity[];
  sources: MapBiomasSource[];
  geometry?: Feature<Polygon>;
  publishedAt?: string;
}

// MapBiomas query schemas
export const queryMapBiomasByMunicipalitySchema = z.object({
  municipality: z.string().min(1, "Municipality is required"),
  state: z.string().optional(),
  startYear: z.number().optional(),
  endYear: z.number().optional(),
});
export type QueryMapBiomasByMunicipalityRequest = z.infer<typeof queryMapBiomasByMunicipalitySchema>;

export const queryMapBiomasByPropertySchema = z.object({
  carCode: z.string().min(1, "CAR code is required"),
});
export type QueryMapBiomasByPropertyRequest = z.infer<typeof queryMapBiomasByPropertySchema>;

// Enhanced query results with MapBiomas alerts
export interface EnhancedCARQueryResult extends CARQueryResult {
  mapBiomasAlerts?: MapBiomasAlert[];
}

// MapBiomas API response types
export interface MapBiomasAlertsResponse {
  alerts: MapBiomasAlert[];
  total: number;
}

// ANM Process (Processo ANM - Mineração)
export interface ANMProcess {
  id: string;
  processNumber: string; // NUMERO
  name: string; // NOME
  year: number; // ANO
  phase: string; // FASE
  substance: string; // SUBS
  use: string; // USO
  lastEvent: string; // ULT_EVENTO
  areaHa: number; // AREA_HA
  geometry: Feature<Polygon>;
}

// ANM Query schemas
export const queryANMByProcessSchema = z.object({
  processNumber: z.string().min(1, "Process number is required"),
});
export type QueryANMByProcessRequest = z.infer<typeof queryANMByProcessSchema>;

export const queryANMByNameSchema = z.object({
  name: z.string().min(1, "Name is required"),
});
export type QueryANMByNameRequest = z.infer<typeof queryANMByNameSchema>;

// ANM Query result
export interface ANMQueryResult {
  processes: ANMProcess[];
  totalArea: number;
}
