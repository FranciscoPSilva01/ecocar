import * as turf from "@turf/turf";
import type { Feature, Polygon, Point } from "geojson";
import type {
  CARProperty,
  LegalReserve,
  PermanentPreservationArea,
  IntersectionResult,
  MapBiomasAlert,
} from "@shared/schema";

export function isPointInProperty(
  point: [number, number],
  property: CARProperty
): boolean {
  const turfPoint = turf.point(point);
  const polygon = turf.polygon(property.geometry.geometry.coordinates);
  return turf.booleanPointInPolygon(turfPoint, polygon);
}

export function calculateIntersection(
  developmentPolygon: Feature<Polygon>,
  properties: CARProperty[],
  allLegalReserves: LegalReserve[],
  allAPPs: PermanentPreservationArea[]
): IntersectionResult[] {
  const results: IntersectionResult[] = [];
  const devPoly = turf.polygon(developmentPolygon.geometry.coordinates);

  for (const property of properties) {
    const propPoly = turf.polygon(property.geometry.geometry.coordinates);
    
    // Check if there's an intersection using featureCollection
    const fc = turf.featureCollection([devPoly, propPoly]);
    const intersection = turf.intersect(fc);

    if (intersection) {
      // Calculate overlap area in hectares
      const overlapArea = turf.area(intersection) / 10000; // Convert m² to hectares
      const propertyArea = turf.area(propPoly) / 10000;
      const percentageOverlap = (overlapArea / propertyArea) * 100;

      // Calculate RL affected - search by CAR code OR property ID
      const propertyRLs = allLegalReserves.filter(rl => 
        rl.propertyId === property.id || rl.carCode === property.carCode
      );
      let rlAffected = 0;
      for (const rl of propertyRLs) {
        try {
          const rlPoly = turf.polygon(rl.geometry.geometry.coordinates);
          const rlFc = turf.featureCollection([devPoly, rlPoly]);
          const rlIntersection = turf.intersect(rlFc);
          if (rlIntersection) {
            rlAffected += turf.area(rlIntersection) / 10000;
          }
        } catch (e) {
          // Skip invalid geometries
        }
      }

      // Calculate APP affected - search by CAR code OR property ID
      const propertyAPPs = allAPPs.filter(app => 
        app.propertyId === property.id || (app as any).carCode === property.carCode
      );
      let appAffected = 0;
      for (const app of propertyAPPs) {
        const appPoly = turf.polygon(app.geometry.geometry.coordinates);
        const appFc = turf.featureCollection([devPoly, appPoly]);
        const appIntersection = turf.intersect(appFc);
        if (appIntersection) {
          appAffected += turf.area(appIntersection) / 10000;
        }
      }

      results.push({
        property,
        overlapArea,
        rlAffected,
        appAffected,
        percentageOverlap,
      });
    }
  }

  return results;
}

export function calculateTotalArea(features: { geometry: Feature<Polygon> }[]): number {
  let total = 0;
  for (const feature of features) {
    const poly = turf.polygon(feature.geometry.geometry.coordinates);
    total += turf.area(poly) / 10000; // Convert to hectares
  }
  return total;
}

export function getPropertyBoundingBox(property: CARProperty): [number, number, number, number] {
  const coords = property.geometry.geometry.coordinates[0];
  let minLng = Infinity, minLat = Infinity, maxLng = -Infinity, maxLat = -Infinity;
  
  for (const [lng, lat] of coords) {
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }
  
  return [minLng, minLat, maxLng, maxLat];
}

export function getPropertyCentroid(property: CARProperty): { latitude: number; longitude: number } {
  const coords = property.geometry.geometry.coordinates[0];
  let sumLng = 0, sumLat = 0;
  
  for (const [lng, lat] of coords) {
    sumLng += lng;
    sumLat += lat;
  }
  
  return {
    longitude: sumLng / coords.length,
    latitude: sumLat / coords.length
  };
}

export function filterAlertsIntersectingProperty(
  alerts: MapBiomasAlert[],
  property: CARProperty
): MapBiomasAlert[] {
  if (!alerts || alerts.length === 0) return [];
  
  try {
    const propPoly = turf.polygon(property.geometry.geometry.coordinates);
    
    return alerts.filter(alert => {
      if (!alert.geometry || !alert.geometry.geometry) return false;
      
      try {
        const alertPoly = turf.polygon(alert.geometry.geometry.coordinates);
        const fc = turf.featureCollection([propPoly, alertPoly]);
        const intersection = turf.intersect(fc);
        return intersection !== null;
      } catch (e) {
        return false;
      }
    });
  } catch (e) {
    console.error("Error filtering alerts:", e);
    return [];
  }
}
