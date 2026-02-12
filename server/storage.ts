import type {
  CARProperty,
  LegalReserve,
  PermanentPreservationArea,
  Municipality,
  ANMProcess,
} from "@shared/schema";
import { randomUUID } from "crypto";
import type { Feature, Polygon, Point } from "geojson";
import shp from "shpjs";
import { readFile } from "fs/promises";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import * as turf from "@turf/turf";
import { Client as ObjectStorageClient } from "@replit/object-storage";

// Get the project root directory (works in both dev and production)
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Initialize object storage client
const bucketId = process.env.DEFAULT_OBJECT_STORAGE_BUCKET_ID;
let objectStorageClient: ObjectStorageClient | null = null;
if (bucketId) {
  objectStorageClient = new ObjectStorageClient({ bucketId });
}

// Load file from Object Storage or local filesystem
async function loadAssetBuffer(filename: string): Promise<ArrayBuffer> {
  // Try local filesystem first (faster in development)
  const localPaths = [
    join(process.cwd(), "attached_assets", filename),
    join(__dirname, "..", "attached_assets", filename),
    join(__dirname, "attached_assets", filename),
    join(process.cwd(), "dist", "attached_assets", filename),
  ];
  
  for (const path of localPaths) {
    try {
      const buffer = await readFile(path);
      console.log(`✓ Loaded ${filename} from local: ${path}`);
      return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
    } catch {
      continue;
    }
  }
  
  // Fallback to Object Storage (production) - download to temp file then read
  const objectPath = `.private/shapefiles/${filename}`;
  if (objectStorageClient) {
    try {
      console.log(`Tentando Object Storage para ${filename}...`);
      const tempPath = `/tmp/${filename}`;
      const result = await objectStorageClient.downloadToFilename(objectPath, tempPath);
      if (result.ok) {
        const buffer = await readFile(tempPath);
        console.log(`✓ Loaded ${filename} from Object Storage (${buffer.length} bytes)`);
        return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
      } else {
        console.log(`Object Storage download failed for ${filename}:`, result.error);
      }
    } catch (error) {
      console.log(`Object Storage error for ${filename}:`, error);
    }
  }
  
  throw new Error(`Could not find ${filename} in local filesystem or Object Storage`);
}

export interface IStorage {
  // Wait for data to be loaded
  waitForData(): Promise<void>;
  
  // CAR Properties
  getAllProperties(): Promise<CARProperty[]>;
  getPropertyByCarCode(carCode: string): Promise<CARProperty | undefined>;
  getPropertiesByMunicipality(municipality: string): Promise<CARProperty[]>;
  getPropertiesIntersectingPolygon(polygon: Feature<Polygon>): Promise<CARProperty[]>;
  getPropertyAtCoordinates(latitude: number, longitude: number): Promise<CARProperty | undefined>;
  
  // Legal Reserves
  getLegalReservesByPropertyId(propertyId: string): Promise<LegalReserve[]>;
  getLegalReservesByCarCode(carCode: string): Promise<LegalReserve[]>;
  getAllLegalReserves(): Promise<LegalReserve[]>;
  
  // APP Areas
  getAPPsByPropertyId(propertyId: string): Promise<PermanentPreservationArea[]>;
  getAllAPPs(): Promise<PermanentPreservationArea[]>;
  
  // Municipalities
  getAllMunicipalities(): Promise<Municipality[]>;
  
  // ANM Processes
  getAllANMProcesses(): Promise<ANMProcess[]>;
  getANMProcessByNumber(processNumber: string): Promise<ANMProcess | undefined>;
  getANMProcessesByName(name: string): Promise<ANMProcess[]>;
}

export class MemStorage implements IStorage {
  private properties: Map<string, CARProperty>;
  private legalReserves: Map<string, LegalReserve>;
  private apps: Map<string, PermanentPreservationArea>;
  private municipalities: Map<string, Municipality>;
  private anmProcesses: Map<string, ANMProcess>;
  private dataReadyPromise: Promise<void> | null = null;
  private dataReadyResolve: (() => void) | null = null;

  constructor() {
    this.properties = new Map();
    this.legalReserves = new Map();
    this.apps = new Map();
    this.municipalities = new Map();
    this.anmProcesses = new Map();
    
    // Create promise for data loading
    this.dataReadyPromise = new Promise((resolve) => {
      this.dataReadyResolve = resolve;
    });
  }

  // Wait for all data to be loaded
  async waitForData(): Promise<void> {
    if (this.dataReadyPromise) {
      await this.dataReadyPromise;
    }
  }

  async initialize() {
    try {
      await this.loadRealData();
      console.log("✓ Dados reais carregados com sucesso");
    } catch (error) {
      console.warn("⚠ Erro ao carregar dados reais, usando dados de exemplo:", error);
      this.initializeSampleData();
    }
    
    // Signal that data is ready
    if (this.dataReadyResolve) {
      this.dataReadyResolve();
    }
  }

  private async loadRealData() {
    // Load municipalities from shapefile
    await this.loadMunicipalities();
    
    // Load CAR properties from shapefile
    await this.loadProperties();
    
    // Load legal reserves from shapefile
    await this.loadLegalReserves();
    
    // Load ANM processes from shapefile
    await this.loadANMProcesses();
    
    console.log(`Carregados: ${this.properties.size} imóveis, ${this.legalReserves.size} RLs, ${this.municipalities.size} municípios, ${this.anmProcesses.size} processos ANM`);
  }

  // Store municipality geometries for spatial analysis
  private municipalityGeometries: Map<string, { name: string; geometry: any }> = new Map();

  private async loadMunicipalities() {
    try {
      const arrayBuffer = await loadAssetBuffer("PI_Municipios_20241_1763274432245.zip");
      const geojson = await shp(arrayBuffer);
      
      if (!geojson.features || geojson.features.length === 0) {
        throw new Error("Nenhum município encontrado no shapefile");
      }

      geojson.features.forEach((feature: any) => {
        const name = feature.properties?.NM_MUN || feature.properties?.NOME || feature.properties?.nome;
        if (name) {
          const munId = randomUUID();
          const municipality: Municipality = {
            id: munId,
            name: name,
            state: "PI",
            propertyCount: 0, // Will be updated via spatial analysis
          };
          this.municipalities.set(munId, municipality);
          
          // Store geometry for spatial analysis
          this.municipalityGeometries.set(munId, {
            name: name,
            geometry: feature.geometry,
          });
        }
      });

      console.log(`✓ ${this.municipalities.size} municípios carregados (com geometrias para análise espacial)`);
    } catch (error) {
      console.error("Erro ao carregar municípios:", error);
      throw error;
    }
  }

  private async loadProperties() {
    try {
      console.log("Iniciando carregamento de imóveis...");
      const arrayBuffer = await loadAssetBuffer("AREA_IMOVEL_(1)_1770863312456.zip");
      console.log(`Arquivo de imóveis carregado: ${arrayBuffer.byteLength} bytes`);
      const geojson = await shp(arrayBuffer);
      console.log(`Shapefile de imóveis parseado: ${geojson?.features?.length || 0} features`);
      
      if (!geojson.features || geojson.features.length === 0) {
        throw new Error("Nenhum imóvel encontrado no shapefile");
      }

      const municipalityCounts = new Map<string, number>();
      
      // Limit to first 5000 properties for performance (demo/development)
      const MAX_PROPERTIES = 5000;
      const features = geojson.features.slice(0, MAX_PROPERTIES);
      console.log(`Carregando ${features.length} de ${geojson.features.length} imóveis (limitado para performance)`);

      // Log first feature to see column names
      if (features.length > 0 && features[0].properties) {
        console.log("Colunas do shapefile de imóveis:", Object.keys(features[0].properties).join(", "));
        console.log("Exemplo de dados:", JSON.stringify(features[0].properties).substring(0, 200));
      }

      features.forEach((feature: any, index: number) => {
        const props = feature.properties;
        const carCode = props?.cod_imovel || props?.COD_IMOVEL || props?.codigo || `PI-${randomUUID().slice(0, 8)}`;
        const municipality = props?.nom_munici || props?.NOM_MUNICI || props?.municipio || "Desconhecido";
        const area = parseFloat(props?.num_area || props?.area_ha || props?.AREA_HA || props?.area || 0);
        const status = props?.ind_status || props?.situacao || props?.SITUACAO || "active";
        
        // Log primeiros 3 municípios para debug
        if (index < 3) {
          console.log(`Imóvel ${index + 1}: Município="${municipality}", CAR="${carCode.substring(0, 20)}..."`);
        }

        let geometry: Feature<Polygon>;
        if (feature.geometry.type === "Polygon") {
          geometry = feature as Feature<Polygon>;
        } else if (feature.geometry.type === "MultiPolygon") {
          geometry = {
            type: "Feature",
            geometry: {
              type: "Polygon",
              coordinates: feature.geometry.coordinates[0],
            },
            properties: feature.properties || {},
          };
        } else {
          return; // Skip non-polygon features
        }

        const property: CARProperty = {
          id: randomUUID(),
          carCode,
          municipality,
          state: "PI",
          area,
          status: status === "Ativo" || status === "ativo" ? "active" : status === "Cancelado" || status === "cancelado" ? "cancelled" : "pending",
          geometry,
        };

        this.properties.set(property.id, property);
      });

      // Update municipality property counts via spatial analysis (sobreposição de camadas)
      console.log("Calculando quantidade de imóveis por município via análise espacial...");
      const spatialCounts = new Map<string, number>();
      
      let analyzed = 0;
      const municipalityEntries = Array.from(this.municipalityGeometries.entries());
      
      this.properties.forEach((property) => {
        try {
          // Get centroid of property polygon
          const centroid = turf.centroid(property.geometry);
          
          // Find which municipality contains this point
          for (const [munId, munData] of municipalityEntries) {
            const isInside = turf.booleanPointInPolygon(centroid, munData.geometry);
            if (isInside) {
              const currentCount = spatialCounts.get(munId) || 0;
              spatialCounts.set(munId, currentCount + 1);
              
              // Update property municipality name to match (com acentuação)
              property.municipality = munData.name;
              break;
            }
          }
          analyzed++;
          if (analyzed % 1000 === 0) {
            console.log(`  Analisados ${analyzed}/${this.properties.size} imóveis...`);
          }
        } catch (error) {
          // Skip properties with invalid geometries
        }
      });

      // Update municipality property counts
      spatialCounts.forEach((count, munId) => {
        const mun = this.municipalities.get(munId);
        if (mun) {
          mun.propertyCount = count;
        }
      });
      
      const municipiosComImoveis = Array.from(this.municipalities.values()).filter(m => m.propertyCount > 0);
      console.log(`✓ Análise espacial completa: ${municipiosComImoveis.length} municípios com imóveis`);

      console.log(`✓ ${this.properties.size} imóveis carregados`);
    } catch (error) {
      console.error("Erro ao carregar imóveis:", error);
      throw error;
    }
  }

  private async loadLegalReserves() {
    try {
      const arrayBuffer = await loadAssetBuffer("RESERVA_LEGAL_1769539197240.zip");
      const geojson = await shp(arrayBuffer);
      
      if (!geojson.features || geojson.features.length === 0) {
        throw new Error("Nenhuma reserva legal encontrada no shapefile");
      }

      // Limit to first 5000 legal reserves for performance (demo/development)
      const MAX_LEGAL_RESERVES = 5000;
      const features = geojson.features.slice(0, MAX_LEGAL_RESERVES);
      console.log(`Carregando ${features.length} de ${geojson.features.length} reservas legais (limitado para performance)`);

      features.forEach((feature: any) => {
        const props = feature.properties;
        const totalArea = parseFloat(props?.num_area || props?.area_ha || props?.AREA_HA || props?.area || 0);
        const carCode = props?.cod_imovel || props?.COD_IMOVEL || props?.codigo;

        // Try to find matching property by CAR code
        let propertyId = randomUUID();
        if (carCode) {
          const matchingProperty = Array.from(this.properties.values()).find(p => p.carCode === carCode);
          if (matchingProperty) {
            propertyId = matchingProperty.id;
          }
        }

        if (feature.geometry.type === "Polygon") {
          const geometry: Feature<Polygon> = feature as Feature<Polygon>;
          const rl: LegalReserve = {
            id: randomUUID(),
            propertyId,
            carCode,
            area: totalArea,
            geometry,
          };
          this.legalReserves.set(rl.id, rl);
        } else if (feature.geometry.type === "MultiPolygon") {
          // Create separate RL records for each polygon in the MultiPolygon
          const polygonCount = feature.geometry.coordinates.length;
          const areaPerPolygon = totalArea / polygonCount;
          
          feature.geometry.coordinates.forEach((polygonCoords: number[][][], index: number) => {
            const geometry: Feature<Polygon> = {
              type: "Feature",
              geometry: {
                type: "Polygon",
                coordinates: polygonCoords,
              },
              properties: { ...feature.properties, partIndex: index + 1, totalParts: polygonCount },
            };
            
            const rl: LegalReserve = {
              id: randomUUID(),
              propertyId,
              carCode,
              area: areaPerPolygon,
              geometry,
            };
            this.legalReserves.set(rl.id, rl);
          });
        }
        // Skip non-polygon features
      });

      console.log(`✓ ${this.legalReserves.size} reservas legais carregadas`);
    } catch (error) {
      console.error("Erro ao carregar reservas legais:", error);
      throw error;
    }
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
    // First, try to find in memory (fast)
    const inMemory = Array.from(this.properties.values()).find((p) => p.carCode === carCode);
    if (inMemory) {
      return inMemory;
    }

    // If not in memory, search directly in the shapefile (slower but finds everything)
    try {
      console.log(`Código CAR "${carCode}" não encontrado na memória. Buscando no shapefile completo...`);
      const arrayBuffer = await loadAssetBuffer("AREA_IMOVEL_(1)_1770863312456.zip");
      const geojson = await shp(arrayBuffer);
      
      if (!geojson.features || geojson.features.length === 0) {
        return undefined;
      }

      // Search for the CAR code in all features
      const feature = geojson.features.find((f: any) => {
        const codImovel = f.properties?.cod_imovel || f.properties?.COD_IMOVEL || f.properties?.codigo;
        return codImovel === carCode;
      });

      if (!feature) {
        console.log(`Código CAR "${carCode}" não encontrado no shapefile (total de ${geojson.features.length} imóveis)`);
        return undefined;
      }

      // Found it! Parse and return
      const props = feature.properties;
      const municipality = props?.nom_munici || props?.NOM_MUNICI || props?.municipio || "Desconhecido";
      const area = parseFloat(props?.num_area || props?.area_ha || props?.AREA_HA || props?.area || 0);
      const status = props?.ind_status || props?.situacao || props?.SITUACAO || "active";

      let geometry: Feature<Polygon>;
      if (feature.geometry.type === "Polygon") {
        geometry = feature as Feature<Polygon>;
      } else if (feature.geometry.type === "MultiPolygon") {
        geometry = {
          type: "Feature",
          geometry: {
            type: "Polygon",
            coordinates: feature.geometry.coordinates[0],
          },
          properties: feature.properties || {},
        };
      } else {
        return undefined;
      }

      const property: CARProperty = {
        id: randomUUID(),
        carCode,
        municipality,
        state: "PI",
        area,
        status: status === "Ativo" || status === "ativo" ? "active" : status === "Cancelado" || status === "cancelado" ? "cancelled" : "pending",
        geometry,
      };

      // Add to memory for future queries
      this.properties.set(property.id, property);
      console.log(`✓ Imóvel "${carCode}" encontrado e adicionado à memória (${municipality}, ${area.toFixed(2)} ha)`);

      return property;
    } catch (error) {
      console.error("Erro ao buscar no shapefile:", error);
      return undefined;
    }
  }

  async getPropertiesByMunicipality(municipality: string): Promise<CARProperty[]> {
    return Array.from(this.properties.values()).filter(
      (p) => p.municipality.toLowerCase() === municipality.toLowerCase()
    );
  }

  async getPropertiesIntersectingPolygon(polygon: Feature<Polygon>): Promise<CARProperty[]> {
    const results: CARProperty[] = [];
    
    // First, check properties in memory
    const memoryProperties = Array.from(this.properties.values());
    const devPoly = turf.polygon(polygon.geometry.coordinates);
    
    for (const property of memoryProperties) {
      try {
        const propPoly = turf.polygon(property.geometry.geometry.coordinates);
        const fc = turf.featureCollection([devPoly, propPoly]);
        const intersection = turf.intersect(fc);
        if (intersection) {
          results.push(property);
        }
      } catch (e) {
        // Skip invalid geometries
      }
    }
    
    // If no results in memory, search the full shapefile
    if (results.length === 0) {
      console.log("Nenhum imóvel encontrado na memória. Buscando no shapefile completo...");
      try {
        const arrayBuffer = await loadAssetBuffer("AREA_IMOVEL_(1)_1770863312456.zip");
        const geojson = await shp(arrayBuffer);
        
        if (!geojson.features || geojson.features.length === 0) {
          return results;
        }

        console.log(`Analisando ${geojson.features.length} imóveis do shapefile...`);
        let checked = 0;
        
        for (const feature of geojson.features) {
          try {
            checked++;
            if (checked % 50000 === 0) {
              console.log(`  Analisados ${checked}/${geojson.features.length} imóveis...`);
            }
            
            if (feature.geometry.type !== "Polygon" && feature.geometry.type !== "MultiPolygon") {
              continue;
            }
            
            let propPoly;
            if (feature.geometry.type === "MultiPolygon") {
              propPoly = turf.polygon(feature.geometry.coordinates[0]);
            } else {
              propPoly = turf.polygon(feature.geometry.coordinates);
            }
            
            const fc = turf.featureCollection([devPoly, propPoly]);
            const intersection = turf.intersect(fc);
            
            if (intersection) {
              const props = feature.properties;
              const carCode = props?.cod_imovel || props?.COD_IMOVEL || "";
              const municipality = props?.municipio || props?.MUNICIPIO || props?.nom_munic || "Desconhecido";
              const area = parseFloat(props?.num_area || props?.AREA_HA || props?.area || 0);
              const statusMap: Record<string, "active" | "pending" | "cancelled"> = {
                "AT": "active",
                "PE": "pending",
                "CA": "cancelled"
              };
              const status = statusMap[props?.ind_status] || "pending";
              
              const geometry: Feature<Polygon> = feature.geometry.type === "MultiPolygon" 
                ? {
                    type: "Feature",
                    geometry: {
                      type: "Polygon",
                      coordinates: feature.geometry.coordinates[0],
                    },
                    properties: props,
                  }
                : (feature as Feature<Polygon>);
              
              const property: CARProperty = {
                id: randomUUID(),
                carCode,
                municipality,
                state: "PI",
                area,
                status,
                geometry,
              };
              
              // Add to memory for future queries
              this.properties.set(property.id, property);
              results.push(property);
              console.log(`✓ Imóvel "${carCode}" encontrado (${municipality}, ${area.toFixed(2)} ha)`);
            }
          } catch (e) {
            // Skip features with invalid geometry
          }
        }
        
        console.log(`✓ Busca completa: ${results.length} imóveis encontrados`);
      } catch (error) {
        console.error("Erro ao buscar no shapefile:", error);
      }
    }
    
    return results;
  }

  async getPropertyAtCoordinates(latitude: number, longitude: number): Promise<CARProperty | undefined> {
    const point = turf.point([longitude, latitude]);
    
    // First, check properties in memory
    const memoryProperties = Array.from(this.properties.values());
    
    for (const property of memoryProperties) {
      try {
        const propPoly = turf.polygon(property.geometry.geometry.coordinates);
        if (turf.booleanPointInPolygon(point, propPoly)) {
          return property;
        }
      } catch (e) {
        // Skip invalid geometries
      }
    }
    
    // If not found in memory, search the full shapefile
    console.log("Imóvel não encontrado na memória para coordenadas. Buscando no shapefile completo...");
    try {
      const arrayBuffer = await loadAssetBuffer("AREA_IMOVEL_(1)_1770863312456.zip");
      const geojson = await shp(arrayBuffer);
      
      if (!geojson.features || geojson.features.length === 0) {
        return undefined;
      }

      console.log(`Analisando ${geojson.features.length} imóveis do shapefile para coordenadas...`);
      let checked = 0;
      
      for (const feature of geojson.features) {
        try {
          checked++;
          if (checked % 50000 === 0) {
            console.log(`  Analisados ${checked}/${geojson.features.length} imóveis...`);
          }
          
          if (feature.geometry.type !== "Polygon" && feature.geometry.type !== "MultiPolygon") {
            continue;
          }
          
          let propPoly;
          if (feature.geometry.type === "MultiPolygon") {
            propPoly = turf.polygon(feature.geometry.coordinates[0]);
          } else {
            propPoly = turf.polygon(feature.geometry.coordinates);
          }
          
          if (turf.booleanPointInPolygon(point, propPoly)) {
            const props = feature.properties;
            const carCode = props?.cod_imovel || props?.COD_IMOVEL || "";
            const municipality = props?.municipio || props?.MUNICIPIO || props?.nom_munic || "Desconhecido";
            const area = parseFloat(props?.num_area || props?.AREA_HA || props?.area || 0);
            const statusMap: Record<string, "active" | "pending" | "cancelled"> = {
              "AT": "active",
              "PE": "pending",
              "CA": "cancelled"
            };
            const status = statusMap[props?.ind_status] || "pending";
            
            const geometry: Feature<Polygon> = feature.geometry.type === "MultiPolygon" 
              ? {
                  type: "Feature",
                  geometry: {
                    type: "Polygon",
                    coordinates: feature.geometry.coordinates[0],
                  },
                  properties: props,
                }
              : (feature as Feature<Polygon>);
            
            const property: CARProperty = {
              id: randomUUID(),
              carCode,
              municipality,
              state: "PI",
              area,
              status,
              geometry,
            };
            
            // Add to memory for future queries
            this.properties.set(property.id, property);
            console.log(`✓ Imóvel "${carCode}" encontrado nas coordenadas (${municipality}, ${area.toFixed(2)} ha)`);
            return property;
          }
        } catch (e) {
          // Skip features with invalid geometry
        }
      }
      
      console.log(`Busca completa: nenhum imóvel encontrado nas coordenadas`);
    } catch (error) {
      console.error("Erro ao buscar no shapefile:", error);
    }
    
    return undefined;
  }

  async getLegalReservesByPropertyId(propertyId: string): Promise<LegalReserve[]> {
    return Array.from(this.legalReserves.values()).filter(
      (rl) => rl.propertyId === propertyId
    );
  }

  async getLegalReservesByCarCode(carCode: string): Promise<LegalReserve[]> {
    // First, try to find in memory (fast)
    const inMemory = Array.from(this.legalReserves.values()).filter(
      (rl) => rl.carCode === carCode
    );
    
    if (inMemory.length > 0) {
      return inMemory;
    }

    // If not in memory, search directly in the shapefile (slower but finds everything)
    try {
      console.log(`Reserva Legal para CAR "${carCode}" não encontrada na memória. Buscando no shapefile completo...`);
      const arrayBuffer = await loadAssetBuffer("RESERVA_LEGAL_1769539197240.zip");
      const geojson = await shp(arrayBuffer);
      
      if (!geojson.features || geojson.features.length === 0) {
        return [];
      }

      // Search for all legal reserves with this CAR code
      const matchingFeatures = geojson.features.filter((f: any) => {
        const codImovel = f.properties?.cod_imovel || f.properties?.COD_IMOVEL || f.properties?.codigo;
        return codImovel === carCode;
      });

      if (matchingFeatures.length === 0) {
        console.log(`Reserva Legal para CAR "${carCode}" não encontrada no shapefile`);
        return [];
      }

      // Parse and return all matching legal reserves
      const legalReserves: LegalReserve[] = [];
      const propertyId = randomUUID();
      
      for (const feature of matchingFeatures) {
        const props = feature.properties;
        const totalArea = parseFloat(props?.num_area || props?.area_ha || props?.AREA_HA || props?.area || 0);

        if (feature.geometry.type === "Polygon") {
          const geometry: Feature<Polygon> = feature as Feature<Polygon>;
          const rl: LegalReserve = {
            id: randomUUID(),
            propertyId,
            carCode,
            area: totalArea,
            geometry,
          };
          this.legalReserves.set(rl.id, rl);
          legalReserves.push(rl);
        } else if (feature.geometry.type === "MultiPolygon") {
          // Create separate RL records for each polygon in the MultiPolygon
          const polygonCount = feature.geometry.coordinates.length;
          const areaPerPolygon = totalArea / polygonCount;
          
          for (let i = 0; i < polygonCount; i++) {
            const polygonCoords = feature.geometry.coordinates[i];
            const geometry: Feature<Polygon> = {
              type: "Feature",
              geometry: {
                type: "Polygon",
                coordinates: polygonCoords,
              },
              properties: { ...feature.properties, partIndex: i + 1, totalParts: polygonCount },
            };
            
            const rl: LegalReserve = {
              id: randomUUID(),
              propertyId,
              carCode,
              area: areaPerPolygon,
              geometry,
            };
            this.legalReserves.set(rl.id, rl);
            legalReserves.push(rl);
          }
        }
        // Skip non-polygon features
      }

      console.log(`✓ ${legalReserves.length} Reserva(s) Legal(is) encontrada(s) para CAR "${carCode}" e adicionada(s) à memória`);
      return legalReserves;
    } catch (error) {
      console.error("Erro ao buscar Reserva Legal no shapefile:", error);
      return [];
    }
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

  private async loadANMProcesses() {
    try {
      console.log("Iniciando carregamento de processos ANM...");
      const arrayBuffer = await loadAssetBuffer("ANM_PI.zip");
      console.log(`Arquivo ANM carregado: ${arrayBuffer.byteLength} bytes`);
      const geojson = await shp(arrayBuffer);
      console.log(`Shapefile ANM parseado: ${geojson?.features?.length || 0} features`);
      
      if (!geojson.features || geojson.features.length === 0) {
        console.warn("Nenhum processo ANM encontrado no shapefile");
        return;
      }

      console.log(`Carregando ${geojson.features.length} processos ANM...`);
      
      if (geojson.features.length > 0) {
        console.log("Colunas do shapefile ANM:", Object.keys(geojson.features[0].properties || {}).join(", "));
      }

      for (const feature of geojson.features) {
        if (!feature.geometry || (feature.geometry.type !== "Polygon" && feature.geometry.type !== "MultiPolygon")) {
          continue;
        }

        const props = feature.properties || {};
        const processNumber = props.NUMERO || props.numero || props.PROCESSO || "";
        const name = props.NOME || props.nome || "";
        const year = parseInt(props.ANO || props.ano || "0") || 0;
        const phase = props.FASE || props.fase || "";
        const substance = props.SUBS || props.subs || props.SUBSTANCIA || "";
        const use = props.USO || props.uso || "";
        const lastEvent = props.ULT_EVENTO || props.ult_evento || "";
        const areaHa = parseFloat(props.AREA_HA || props.area_ha || "0") || 0;

        // Remove Z coordinate if present (shapefiles may have 3D coordinates)
        const removeZCoordinate = (coords: any[]): any[] => {
          return coords.map((item) => {
            if (Array.isArray(item) && typeof item[0] === "number") {
              return [item[0], item[1]]; // Keep only lng, lat
            }
            return removeZCoordinate(item);
          });
        };

        let geometry: Feature<Polygon>;
        if (feature.geometry.type === "MultiPolygon") {
          geometry = {
            type: "Feature",
            geometry: {
              type: "Polygon",
              coordinates: removeZCoordinate(feature.geometry.coordinates[0]),
            },
            properties: props,
          };
        } else {
          geometry = {
            type: "Feature",
            geometry: {
              type: "Polygon",
              coordinates: removeZCoordinate(feature.geometry.coordinates),
            },
            properties: props,
          };
        }

        const anmProcess: ANMProcess = {
          id: randomUUID(),
          processNumber,
          name,
          year,
          phase,
          substance,
          use,
          lastEvent,
          areaHa,
          geometry,
        };

        this.anmProcesses.set(anmProcess.id, anmProcess);
      }

      console.log(`✓ ${this.anmProcesses.size} processos ANM carregados`);
    } catch (error) {
      console.warn("⚠ Erro ao carregar processos ANM:", error);
    }
  }

  async getAllANMProcesses(): Promise<ANMProcess[]> {
    return Array.from(this.anmProcesses.values());
  }

  async getANMProcessByNumber(processNumber: string): Promise<ANMProcess | undefined> {
    // Check if format includes year (e.g., "803124/2017")
    const parts = processNumber.split("/");
    const searchNumber = parts[0].replace(/[^0-9]/g, "");
    const searchYear = parts.length > 1 ? parseInt(parts[1].replace(/[^0-9]/g, "")) : null;
    
    return Array.from(this.anmProcesses.values()).find((p) => {
      const processStr = String(p.processNumber);
      const numberMatch = processStr.includes(searchNumber) || searchNumber.includes(processStr);
      
      if (searchYear && numberMatch) {
        return p.year === searchYear;
      }
      return numberMatch;
    });
  }

  async getANMProcessesByName(name: string): Promise<ANMProcess[]> {
    const normalizedSearch = name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return Array.from(this.anmProcesses.values()).filter((p) => {
      const normalizedName = p.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      return normalizedName.includes(normalizedSearch);
    });
  }
}

export const storage = new MemStorage();

// Initialize storage asynchronously
export async function initializeStorage() {
  await storage.initialize();
}
