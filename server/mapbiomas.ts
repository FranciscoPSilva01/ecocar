import type { MapBiomasAlert } from "@shared/schema";

const MAPBIOMAS_API_URL = "https://plataforma.alerta.mapbiomas.org/api/v2/graphql";

interface MapBiomasConfig {
  email: string;
  password: string;
}

interface SignInResponse {
  signIn: {
    token: string;
  };
}

interface AlertsResponse {
  alerts: {
    items: Array<{
      alertCode: number;
      detectionYear: number;
      detectedAt: string;
      areaHa: number;
      crossedBiomesList: any;
      crossedCitiesList: any;
      sources: string[];
      geometryWkt?: string;
      publishedAt?: string;
    }>;
    total: number;
  };
}

interface TerritoryOption {
  id: number;
  name: string;
}

interface TerritoryCategory {
  category: string;
  categoryName: string;
  territories: TerritoryOption[];
}

export class MapBiomasClient {
  private config: MapBiomasConfig;
  private token: string | null = null;
  private tokenExpiresAt: Date | null = null;

  constructor(email: string, password: string) {
    this.config = { email, password };
  }

  private async authenticate(): Promise<string> {
    const query = `
      mutation SignIn($email: String!, $password: String!) {
        signIn(email: $email, password: $password) {
          token
        }
      }
    `;

    const variables = {
      email: this.config.email,
      password: this.config.password,
    };

    try {
      const response = await fetch(MAPBIOMAS_API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ query, variables }),
      });

      if (!response.ok) {
        throw new Error(`MapBiomas authentication failed: ${response.statusText}`);
      }

      const data = await response.json() as { data: SignInResponse; errors?: any[] };

      if (data.errors) {
        throw new Error(`MapBiomas authentication error: ${JSON.stringify(data.errors)}`);
      }

      if (!data.data?.signIn?.token) {
        throw new Error("MapBiomas authentication failed: no token received");
      }

      this.token = data.data.signIn.token;
      this.tokenExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

      console.log(`✓ MapBiomas authenticated successfully`);
      
      return this.token;
    } catch (error) {
      console.error("MapBiomas authentication error:", error);
      throw error;
    }
  }

  private async ensureAuthenticated(): Promise<string> {
    if (this.token && this.tokenExpiresAt && this.tokenExpiresAt > new Date()) {
      return this.token;
    }
    return this.authenticate();
  }

  private async graphqlRequest<T>(query: string, variables: Record<string, any> = {}): Promise<T> {
    const token = await this.ensureAuthenticated();

    const response = await fetch(MAPBIOMAS_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`,
      },
      body: JSON.stringify({ query, variables }),
    });

    if (!response.ok) {
      throw new Error(`MapBiomas API request failed: ${response.statusText}`);
    }

    const data = await response.json() as { data: T; errors?: any[] };

    if (data.errors) {
      throw new Error(`MapBiomas API error: ${JSON.stringify(data.errors)}`);
    }

    return data.data;
  }

  async getAlertsByMunicipality(
    municipalityName: string,
    state: string = "PI",
    startYear?: number,
    endYear?: number
  ): Promise<MapBiomasAlert[]> {
    // Step 1: Get municipality ID
    const municipalityId = await this.getMunicipalityId(municipalityName, state);
    if (!municipalityId) {
      console.warn(`Municipality ${municipalityName} not found in MapBiomas`);
      return [];
    }

    // Step 2: Query alerts for this municipality
    const query = `
      query GetAlerts(
        $territoryIds: [Int!]!
        $territoryCategory: String!
        $startDate: BaseDate
        $endDate: BaseDate
        $limit: Int
      ) {
        alerts(
          territoryIds: $territoryIds
          territoryCategory: $territoryCategory
          startDate: $startDate
          endDate: $endDate
          limit: $limit
        ) {
          items {
            alertCode
            detectionYear
            detectedAt
            areaHa
            crossedBiomesList
            crossedCitiesList
            sources
            geometryWkt
            publishedAt
          }
          total
        }
      }
    `;

    const startDate = `${startYear || 2019}-01-01`;
    const endDate = `${endYear || new Date().getFullYear()}-12-31`;

    const variables = {
      territoryIds: [municipalityId],
      territoryCategory: "city",
      startDate,
      endDate,
      limit: 100,
    };

    try {
      const data = await this.graphqlRequest<AlertsResponse>(query, variables);
      
      console.log(`MapBiomas: ${data.alerts.total} alertas encontrados para ${municipalityName}`);
      
      return data.alerts.items.map(alert => {
        // Parse biomes and cities from JSON lists
        let biomes: any[] = [];
        let cities: any[] = [];
        
        try {
          if (alert.crossedBiomesList) {
            biomes = typeof alert.crossedBiomesList === 'string' 
              ? JSON.parse(alert.crossedBiomesList) 
              : alert.crossedBiomesList;
          }
          if (alert.crossedCitiesList) {
            cities = typeof alert.crossedCitiesList === 'string'
              ? JSON.parse(alert.crossedCitiesList)
              : alert.crossedCitiesList;
          }
        } catch (e) {
          console.warn("Error parsing MapBiomas lists:", e);
        }

        return {
          alertCode: alert.alertCode.toString(),
          detectionYear: alert.detectionYear,
          detectionDate: alert.detectedAt,
          areaHa: alert.areaHa,
          biomes: biomes.map((b: any) => ({ name: b.name || b })),
          cities: cities.map((c: any) => ({ name: c.name || c })),
          sources: alert.sources.map((s: string) => ({ name: s })),
          geometry: alert.geometryWkt ? this.wktToGeoJSON(alert.geometryWkt) : undefined,
          publishedAt: alert.publishedAt,
        };
      });
    } catch (error) {
      console.error(`Error fetching MapBiomas alerts for ${municipalityName}:`, error);
      return [];
    }
  }

  private async getMunicipalityId(municipalityName: string, state: string): Promise<number | null> {
    const query = `
      query GetTerritoryOptions {
        territoryOptions {
          category
          categoryName
          territories {
            id
            name
          }
        }
      }
    `;

    try {
      const data = await this.graphqlRequest<{ territoryOptions: TerritoryCategory[] }>(query);
      
      // Find cities category
      const citiesCategory = data.territoryOptions.find(cat => cat.category === "city");
      if (!citiesCategory) {
        console.warn("Cities category not found in MapBiomas territory options");
        return null;
      }

      // Search for municipality (case-insensitive, with state support)
      const searchName = municipalityName.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      const municipality = citiesCategory.territories.find(t => {
        const tName = t.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        return tName.includes(searchName) || searchName.includes(tName);
      });

      if (municipality) {
        console.log(`Found municipality: ${municipality.name} (ID: ${municipality.id})`);
        return municipality.id;
      }

      console.warn(`Municipality ${municipalityName} not found`);
      return null;
    } catch (error) {
      console.error("Error fetching territory options:", error);
      return null;
    }
  }

  private wktToGeoJSON(wkt: string): any {
    // Simple WKT to GeoJSON conversion for POLYGON
    // WKT format: POLYGON((lon lat, lon lat, ...))
    if (!wkt.startsWith("POLYGON")) {
      return null;
    }

    try {
      const coordsStr = wkt.replace(/POLYGON\(\(/, "").replace(/\)\)/, "");
      const pairs = coordsStr.split(",").map(pair => {
        const [lon, lat] = pair.trim().split(" ").map(Number);
        return [lon, lat];
      });

      return {
        type: "Feature",
        geometry: {
          type: "Polygon",
          coordinates: [pairs],
        },
        properties: {},
      };
    } catch (error) {
      console.warn("Error parsing WKT:", error);
      return null;
    }
  }

  async getAlertsByCoordinates(
    latitude: number,
    longitude: number,
    radiusKm: number = 10
  ): Promise<MapBiomasAlert[]> {
    const query = `
      query GetAlerts(
        $boundingBox: [Float!]!
        $limit: Int
      ) {
        alerts(
          boundingBox: $boundingBox
          limit: $limit
        ) {
          items {
            alertCode
            detectionYear
            detectedAt
            areaHa
            crossedBiomesList
            crossedCitiesList
            sources
            geometryWkt
            publishedAt
          }
          total
        }
      }
    `;

    // Create a simple bounding box around the point
    const offset = radiusKm / 111.0; // Rough conversion km to degrees
    const boundingBox = [
      longitude - offset,
      latitude - offset,
      longitude + offset,
      latitude + offset,
    ];

    const variables = {
      boundingBox,
      limit: 50,
    };

    try {
      const data = await this.graphqlRequest<AlertsResponse>(query, variables);
      
      console.log(`MapBiomas: ${data.alerts.total} alertas encontrados em ${radiusKm}km do ponto`);
      
      return data.alerts.items.map(alert => {
        let biomes: any[] = [];
        let cities: any[] = [];
        
        try {
          if (alert.crossedBiomesList) {
            biomes = typeof alert.crossedBiomesList === 'string' 
              ? JSON.parse(alert.crossedBiomesList) 
              : alert.crossedBiomesList;
          }
          if (alert.crossedCitiesList) {
            cities = typeof alert.crossedCitiesList === 'string'
              ? JSON.parse(alert.crossedCitiesList)
              : alert.crossedCitiesList;
          }
        } catch (e) {
          console.warn("Error parsing MapBiomas lists:", e);
        }

        return {
          alertCode: alert.alertCode.toString(),
          detectionYear: alert.detectionYear,
          detectionDate: alert.detectedAt,
          areaHa: alert.areaHa,
          biomes: biomes.map((b: any) => ({ name: b.name || b })),
          cities: cities.map((c: any) => ({ name: c.name || c })),
          sources: alert.sources.map((s: string) => ({ name: s })),
          geometry: alert.geometryWkt ? this.wktToGeoJSON(alert.geometryWkt) : undefined,
          publishedAt: alert.publishedAt,
        };
      });
    } catch (error) {
      console.error(`Error fetching MapBiomas alerts by coordinates:`, error);
      return [];
    }
  }
}

let mapBiomasClient: MapBiomasClient | null = null;

export function getMapBiomasClient(): MapBiomasClient | null {
  if (mapBiomasClient) {
    return mapBiomasClient;
  }

  const email = process.env.MAPBIOMAS_EMAIL;
  const password = process.env.MAPBIOMAS_PASSWORD;

  if (!email || !password) {
    console.warn("⚠️  MapBiomas credentials not configured. Alerts will not be available.");
    return null;
  }

  try {
    mapBiomasClient = new MapBiomasClient(email, password);
    console.log("✓ MapBiomas client initialized");
    return mapBiomasClient;
  } catch (error) {
    console.error("Failed to initialize MapBiomas client:", error);
    return null;
  }
}
