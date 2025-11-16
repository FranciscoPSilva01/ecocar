import * as turf from "@turf/turf";
import type { Feature, Polygon, Point } from "geojson";
import type {
  CARProperty,
  LegalReserve,
  PermanentPreservationArea,
  IntersectionResult,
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
    
    // Check if there's an intersection
    const intersection = turf.intersect(devPoly, propPoly);

    if (intersection) {
      // Calculate overlap area in hectares
      const overlapArea = turf.area(intersection) / 10000; // Convert m² to hectares
      const propertyArea = turf.area(propPoly) / 10000;
      const percentageOverlap = (overlapArea / propertyArea) * 100;

      // Calculate RL affected
      const propertyRLs = allLegalReserves.filter(rl => rl.propertyId === property.id);
      let rlAffected = 0;
      for (const rl of propertyRLs) {
        const rlPoly = turf.polygon(rl.geometry.geometry.coordinates);
        const rlIntersection = turf.intersect(devPoly, rlPoly);
        if (rlIntersection) {
          rlAffected += turf.area(rlIntersection) / 10000;
        }
      }

      // Calculate APP affected
      const propertyAPPs = allAPPs.filter(app => app.propertyId === property.id);
      let appAffected = 0;
      for (const app of propertyAPPs) {
        const appPoly = turf.polygon(app.geometry.geometry.coordinates);
        const appIntersection = turf.intersect(devPoly, appPoly);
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
