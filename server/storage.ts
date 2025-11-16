import type {
  CARProperty,
  LegalReserve,
  PermanentPreservationArea,
  Municipality,
} from "@shared/schema";
import { randomUUID } from "crypto";
import type { Feature, Polygon } from "geojson";

export interface IStorage {
  // CAR Properties
  getAllProperties(): Promise<CARProperty[]>;
  getPropertyByCarCode(carCode: string): Promise<CARProperty | undefined>;
  getPropertiesByMunicipality(municipality: string): Promise<CARProperty[]>;
  
  // Legal Reserves
  getLegalReservesByPropertyId(propertyId: string): Promise<LegalReserve[]>;
  getAllLegalReserves(): Promise<LegalReserve[]>;
  
  // APP Areas
  getAPPsByPropertyId(propertyId: string): Promise<PermanentPreservationArea[]>;
  getAllAPPs(): Promise<PermanentPreservationArea[]>;
  
  // Municipalities
  getAllMunicipalities(): Promise<Municipality[]>;
}

export class MemStorage implements IStorage {
  private properties: Map<string, CARProperty>;
  private legalReserves: Map<string, LegalReserve>;
  private apps: Map<string, PermanentPreservationArea>;
  private municipalities: Map<string, Municipality>;

  constructor() {
    this.properties = new Map();
    this.legalReserves = new Map();
    this.apps = new Map();
    this.municipalities = new Map();
    this.initializeSampleData();
  }

  private initializeSampleData() {
    // Sample municipalities in Piauí
    const municipalities: Municipality[] = [
      { id: randomUUID(), name: "Teresina", state: "PI", propertyCount: 3 },
      { id: randomUUID(), name: "Altos", state: "PI", propertyCount: 2 },
      { id: randomUUID(), name: "José de Freitas", state: "PI", propertyCount: 1 },
    ];

    municipalities.forEach((m) => this.municipalities.set(m.id, m));

    // Sample CAR properties around Teresina, PI
    const sampleProperties: CARProperty[] = [
      {
        id: randomUUID(),
        carCode: "PI-5305802-0001234567890ABC",
        municipality: "Teresina",
        state: "PI",
        area: 125.5,
        status: "active",
        geometry: {
          type: "Feature",
          geometry: {
            type: "Polygon",
            coordinates: [[
              [-42.8100, -5.0800],
              [-42.8050, -5.0800],
              [-42.8050, -5.0850],
              [-42.8100, -5.0850],
              [-42.8100, -5.0800],
            ]],
          },
          properties: {},
        },
      },
      {
        id: randomUUID(),
        carCode: "PI-5305802-0001234567890DEF",
        municipality: "Teresina",
        state: "PI",
        area: 89.3,
        status: "active",
        geometry: {
          type: "Feature",
          geometry: {
            type: "Polygon",
            coordinates: [[
              [-42.8200, -5.0900],
              [-42.8150, -5.0900],
              [-42.8150, -5.0950],
              [-42.8200, -5.0950],
              [-42.8200, -5.0900],
            ]],
          },
          properties: {},
        },
      },
      {
        id: randomUUID(),
        carCode: "PI-5305802-0001234567890GHI",
        municipality: "Teresina",
        state: "PI",
        area: 234.7,
        status: "pending",
        geometry: {
          type: "Feature",
          geometry: {
            type: "Polygon",
            coordinates: [[
              [-42.8000, -5.1000],
              [-42.7950, -5.1000],
              [-42.7950, -5.1050],
              [-42.8000, -5.1050],
              [-42.8000, -5.1000],
            ]],
          },
          properties: {},
        },
      },
      {
        id: randomUUID(),
        carCode: "PI-5301108-0001234567890JKL",
        municipality: "Altos",
        state: "PI",
        area: 156.2,
        status: "active",
        geometry: {
          type: "Feature",
          geometry: {
            type: "Polygon",
            coordinates: [[
              [-42.8300, -5.0700],
              [-42.8250, -5.0700],
              [-42.8250, -5.0750],
              [-42.8300, -5.0750],
              [-42.8300, -5.0700],
            ]],
          },
          properties: {},
        },
      },
      {
        id: randomUUID(),
        carCode: "PI-5301108-0001234567890MNO",
        municipality: "Altos",
        state: "PI",
        area: 98.5,
        status: "active",
        geometry: {
          type: "Feature",
          geometry: {
            type: "Polygon",
            coordinates: [[
              [-42.8400, -5.0600],
              [-42.8350, -5.0600],
              [-42.8350, -5.0650],
              [-42.8400, -5.0650],
              [-42.8400, -5.0600],
            ]],
          },
          properties: {},
        },
      },
      {
        id: randomUUID(),
        carCode: "PI-5304302-0001234567890PQR",
        municipality: "José de Freitas",
        state: "PI",
        area: 312.4,
        status: "active",
        geometry: {
          type: "Feature",
          geometry: {
            type: "Polygon",
            coordinates: [[
              [-42.7900, -5.1100],
              [-42.7850, -5.1100],
              [-42.7850, -5.1150],
              [-42.7900, -5.1150],
              [-42.7900, -5.1100],
            ]],
          },
          properties: {},
        },
      },
    ];

    sampleProperties.forEach((p) => {
      this.properties.set(p.id, p);
      
      // Create Legal Reserve for each property (20% of total area)
      const rlArea = p.area * 0.2;
      const rl: LegalReserve = {
        id: randomUUID(),
        propertyId: p.id,
        area: rlArea,
        geometry: {
          type: "Feature",
          geometry: {
            type: "Polygon",
            coordinates: [[
              p.geometry.geometry.coordinates[0][0],
              [
                p.geometry.geometry.coordinates[0][0][0] + 0.002,
                p.geometry.geometry.coordinates[0][0][1],
              ],
              [
                p.geometry.geometry.coordinates[0][0][0] + 0.002,
                p.geometry.geometry.coordinates[0][0][1] - 0.002,
              ],
              [
                p.geometry.geometry.coordinates[0][0][0],
                p.geometry.geometry.coordinates[0][0][1] - 0.002,
              ],
              p.geometry.geometry.coordinates[0][0],
            ]],
          },
          properties: {},
        },
      };
      this.legalReserves.set(rl.id, rl);

      // Create APP for each property (5% of total area)
      const appArea = p.area * 0.05;
      const app: PermanentPreservationArea = {
        id: randomUUID(),
        propertyId: p.id,
        type: "riparian",
        area: appArea,
        geometry: {
          type: "Feature",
          geometry: {
            type: "Polygon",
            coordinates: [[
              [
                p.geometry.geometry.coordinates[0][1][0],
                p.geometry.geometry.coordinates[0][1][1],
              ],
              [
                p.geometry.geometry.coordinates[0][1][0] - 0.001,
                p.geometry.geometry.coordinates[0][1][1],
              ],
              [
                p.geometry.geometry.coordinates[0][1][0] - 0.001,
                p.geometry.geometry.coordinates[0][1][1] - 0.001,
              ],
              [
                p.geometry.geometry.coordinates[0][1][0],
                p.geometry.geometry.coordinates[0][1][1] - 0.001,
              ],
              [
                p.geometry.geometry.coordinates[0][1][0],
                p.geometry.geometry.coordinates[0][1][1],
              ],
            ]],
          },
          properties: {},
        },
      };
      this.apps.set(app.id, app);
    });
  }

  async getAllProperties(): Promise<CARProperty[]> {
    return Array.from(this.properties.values());
  }

  async getPropertyByCarCode(carCode: string): Promise<CARProperty | undefined> {
    return Array.from(this.properties.values()).find((p) => p.carCode === carCode);
  }

  async getPropertiesByMunicipality(municipality: string): Promise<CARProperty[]> {
    return Array.from(this.properties.values()).filter(
      (p) => p.municipality.toLowerCase() === municipality.toLowerCase()
    );
  }

  async getLegalReservesByPropertyId(propertyId: string): Promise<LegalReserve[]> {
    return Array.from(this.legalReserves.values()).filter(
      (rl) => rl.propertyId === propertyId
    );
  }

  async getAllLegalReserves(): Promise<LegalReserve[]> {
    return Array.from(this.legalReserves.values());
  }

  async getAPPsByPropertyId(propertyId: string): Promise<PermanentPreservationArea[]> {
    return Array.from(this.apps.values()).filter((app) => app.propertyId === propertyId);
  }

  async getAllAPPs(): Promise<PermanentPreservationArea[]> {
    return Array.from(this.apps.values());
  }

  async getAllMunicipalities(): Promise<Municipality[]> {
    return Array.from(this.municipalities.values());
  }
}

export const storage = new MemStorage();
