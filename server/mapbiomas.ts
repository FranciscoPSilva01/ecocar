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
    collection: Array<{
      alertCode: number;
      detectedAt: string;
      areaHa: number;
      sources: string[];
      publishedAt?: string;
      geometryWkt?: string;
      bbox?: string;
    }>;
    metadata: {
      totalCount: number;
      currentPage: number;
    };
  };
}

interface TerritoryOption {
  code: number;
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

    // Step 2: Query alerts for this municipality with geometry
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
          collection {
            alertCode
            detectedAt
            areaHa
            sources
            publishedAt
            geometryWkt
            bbox
          }
          metadata {
            totalCount
          }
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
      
      console.log(`MapBiomas: ${data.alerts.metadata.totalCount} alertas encontrados para ${municipalityName}`);
      
      return data.alerts.collection.map(alert => {
        // Extract year from detectedAt date string (format: YYYY-MM-DD)
        const year = parseInt(alert.detectedAt.substring(0, 4));

        // Convert WKT or bbox to GeoJSON
        let geometry: any = undefined;
        if (alert.geometryWkt) {
          geometry = this.wktToGeoJSON(alert.geometryWkt);
        } else if (alert.bbox) {
          // Parse bbox string format: "-42.801597,-5.089217,-42.701597,-4.989217"
          const coords = alert.bbox.split(',').map(parseFloat);
          if (coords.length === 4) {
            const [minLng, minLat, maxLng, maxLat] = coords;
            geometry = {
              type: "Feature",
              geometry: {
                type: "Polygon",
                coordinates: [[
                  [minLng, minLat],
                  [maxLng, minLat],
                  [maxLng, maxLat],
                  [minLng, maxLat],
                  [minLng, minLat]
                ]]
              },
              properties: {}
            };
          }
        }

        return {
          alertCode: alert.alertCode.toString(),
          detectionYear: year,
          detectionDate: alert.detectedAt,
          areaHa: alert.areaHa,
          biomes: [],
          cities: [],
          sources: alert.sources.map((s: string) => ({ name: s })),
          geometry,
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
            code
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
        console.log(`Found municipality: ${municipality.name} (ID: ${municipality.code})`);
        return municipality.code;
      }

      console.warn(`Municipality ${municipalityName} not found`);
      return null;
    } catch (error) {
      console.error("Error fetching territory options:", error);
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
          collection {
            alertCode
            detectedAt
            areaHa
            sources
            publishedAt
            geometryWkt
            bbox
          }
          metadata {
            totalCount
          }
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
      
      console.log(`MapBiomas: ${data.alerts.metadata.totalCount} alertas encontrados em ${radiusKm}km do ponto`);
      
      return data.alerts.collection.map(alert => {
        const year = parseInt(alert.detectedAt.substring(0, 4));

        // Convert WKT or bbox to GeoJSON
        let geometry: any = undefined;
        if (alert.geometryWkt) {
          geometry = this.wktToGeoJSON(alert.geometryWkt);
        } else if (alert.bbox) {
          // Parse bbox string format: "-42.801597,-5.089217,-42.701597,-4.989217"
          const coords = alert.bbox.split(',').map(parseFloat);
          if (coords.length === 4) {
            const [minLng, minLat, maxLng, maxLat] = coords;
            geometry = {
              type: "Feature",
              geometry: {
                type: "Polygon",
                coordinates: [[
                  [minLng, minLat],
                  [maxLng, minLat],
                  [maxLng, maxLat],
                  [minLng, maxLat],
                  [minLng, minLat]
                ]]
              },
              properties: {}
            };
          }
        }

        return {
          alertCode: alert.alertCode.toString(),
          detectionYear: year,
          detectionDate: alert.detectedAt,
          areaHa: alert.areaHa,
          biomes: [],
          cities: [],
          sources: alert.sources.map((s: string) => ({ name: s })),
          geometry,
          publishedAt: alert.publishedAt,
        };
      });
    } catch (error) {
      console.error(`Error fetching MapBiomas alerts by coordinates:`, error);
      return [];
    }
  }

  // Convert WKT to GeoJSON Feature
  private wktToGeoJSON(wkt: string): any {
    try {
      if (!wkt) return undefined;
      
      // Handle MULTIPOLYGON
      if (wkt.startsWith('MULTIPOLYGON')) {
        // Extract all polygon rings from MULTIPOLYGON
        // Format: MULTIPOLYGON(((lng lat, lng lat, ...)), ((lng lat, lng lat, ...)))
        const multiMatch = wkt.match(/MULTIPOLYGON\s*\(\(\(([\s\S]+)\)\)\)/);
        if (!multiMatch) return undefined;
        
        // Split by )),((  to get individual polygons
        const polygonStrings = multiMatch[1].split(/\)\),\s*\(\(/);
        
        // Just use the first polygon for simplicity (largest usually)
        const firstPolygonStr = polygonStrings[0];
        const coordinates = this.parseCoordinateString(firstPolygonStr);
        
        if (coordinates.length === 0) return undefined;
        
        return {
          type: "Feature",
          geometry: {
            type: "Polygon",
            coordinates: [coordinates]
          },
          properties: {}
        };
      }
      
      // Handle POLYGON
      if (wkt.startsWith('POLYGON')) {
        // Format: POLYGON((lng lat, lng lat, ...))
        // Use greedy match to get all coordinates
        const polyMatch = wkt.match(/POLYGON\s*\(\(([\s\S]+)\)\)/);
        if (!polyMatch) return undefined;
        
        // Handle polygons with holes - split by ),(
        const rings = polyMatch[1].split(/\),\s*\(/);
        
        // Parse outer ring (first one)
        const outerRing = this.parseCoordinateString(rings[0]);
        
        if (outerRing.length === 0) return undefined;
        
        return {
          type: "Feature",
          geometry: {
            type: "Polygon",
            coordinates: [outerRing]
          },
          properties: {}
        };
      }
      
      return undefined;
    } catch (error) {
      console.error("Error converting WKT to GeoJSON:", error);
      return undefined;
    }
  }
  
  // Parse coordinate string like "lng1 lat1, lng2 lat2, ..."
  private parseCoordinateString(coordStr: string): number[][] {
    try {
      return coordStr.split(',').map(pair => {
        const trimmed = pair.trim();
        const parts = trimmed.split(/\s+/);
        if (parts.length >= 2) {
          const lng = parseFloat(parts[0]);
          const lat = parseFloat(parts[1]);
          if (!isNaN(lng) && !isNaN(lat)) {
            return [lng, lat];
          }
        }
        return null;
      }).filter((coord): coord is number[] => coord !== null);
    } catch (error) {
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
