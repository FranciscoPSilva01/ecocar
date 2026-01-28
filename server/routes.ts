import type { Express } from "express";
import { createServer, type Server } from "http";
import multer from "multer";
import { storage } from "./storage";
import {
  isPointInProperty,
  calculateIntersection,
  calculateTotalArea,
  getPropertyCentroid,
  filterAlertsIntersectingProperty,
} from "./spatialAnalysis";
import type {
  CARQueryResult,
  PolygonAnalysisResult,
  QueryByCarCodeRequest,
  QueryByMunicipalityRequest,
  QueryByCoordinatesRequest,
  EnhancedCARQueryResult,
} from "@shared/schema";
import {
  queryByCarCodeSchema,
  queryByMunicipalitySchema,
  queryByCoordinatesSchema,
  queryMapBiomasByMunicipalitySchema,
} from "@shared/schema";
import { getMapBiomasClient } from "./mapbiomas";
import shp from "shpjs";
import JSZip from "jszip";
import type { Feature, Polygon } from "geojson";
import { DOMParser } from "@xmldom/xmldom";
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const togeojson = require("togeojson");

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
});

export async function registerRoutes(app: Express): Promise<Server> {
  // Get all municipalities
  app.get("/api/municipalities", async (req, res) => {
    try {
      // Wait for data to be loaded before processing query
      await storage.waitForData();
      
      const municipalities = await storage.getAllMunicipalities();
      res.json(municipalities);
    } catch (error) {
      console.error("Error fetching municipalities:", error);
      res.status(500).json({ error: "Failed to fetch municipalities" });
    }
  });

  // Query by CAR code
  app.post("/api/query/car-code", async (req, res) => {
    try {
      // Wait for data to be loaded before processing query
      await storage.waitForData();
      
      const validation = queryByCarCodeSchema.safeParse(req.body);
      
      if (!validation.success) {
        return res.status(400).json({ error: "Invalid request", details: validation.error });
      }
      
      const { carCode } = validation.data;

      const property = await storage.getPropertyByCarCode(carCode);
      
      if (!property) {
        return res.json({
          properties: [],
          legalReserves: [],
          apps: [],
          totalArea: 0,
          totalRLArea: 0,
          totalAPPArea: 0,
          mapBiomasAlerts: [],
        } as CARQueryResult);
      }

      // Buscar RLs pelo código CAR (cod_imovel no shapefile)
      const legalReserves = await storage.getLegalReservesByCarCode(carCode);
      const apps = await storage.getAPPsByPropertyId(property.id);

      // Buscar alertas MapBiomas na área do imóvel
      let mapBiomasAlerts: any[] = [];
      try {
        const mapBiomasClient = getMapBiomasClient();
        if (mapBiomasClient) {
          const centroid = getPropertyCentroid(property);
          // Buscar alertas em um raio de 5km ao redor do centróide do imóvel
          const allAlerts = await mapBiomasClient.getAlertsByCoordinates(
            centroid.latitude,
            centroid.longitude,
            5 // 5km radius
          );
          // Filtrar apenas os alertas que intersectam com o imóvel
          mapBiomasAlerts = filterAlertsIntersectingProperty(allAlerts, property);
          console.log(`MapBiomas: ${mapBiomasAlerts.length} alertas encontrados dentro do imóvel ${carCode}`);
        }
      } catch (alertError) {
        console.error("Erro ao buscar alertas MapBiomas:", alertError);
      }

      const result: CARQueryResult = {
        properties: [property],
        legalReserves,
        apps,
        totalArea: property.area,
        totalRLArea: legalReserves.reduce((sum, rl) => sum + rl.area, 0),
        totalAPPArea: apps.reduce((sum, app) => sum + app.area, 0),
        mapBiomasAlerts,
      };

      res.json(result);
    } catch (error) {
      console.error("Error querying by CAR code:", error);
      res.status(500).json({ error: "Failed to query by CAR code" });
    }
  });

  // Query by municipality (limitado a 100 imóveis para performance)
  app.post("/api/query/municipality", async (req, res) => {
    try {
      // Wait for data to be loaded before processing query
      await storage.waitForData();
      
      const validation = queryByMunicipalitySchema.safeParse(req.body);
      
      if (!validation.success) {
        return res.status(400).json({ error: "Invalid request", details: validation.error });
      }
      
      const { municipality } = validation.data;

      const allProperties = await storage.getPropertiesByMunicipality(municipality);

      if (allProperties.length === 0) {
        return res.json({
          properties: [],
          legalReserves: [],
          apps: [],
          totalArea: 0,
          totalRLArea: 0,
          totalAPPArea: 0,
        } as CARQueryResult);
      }

      // Limitar a 100 propriedades para evitar timeout
      const LIMIT = 100;
      const properties = allProperties.slice(0, LIMIT);
      const hasMore = allProperties.length > LIMIT;

      console.log(`Retornando ${properties.length} de ${allProperties.length} imóveis do município ${municipality}`);

      const allLegalReserves: any[] = [];
      const allAPPs: any[] = [];
      let totalRLArea = 0;
      let totalAPPArea = 0;

      // Buscar RLs e APPs para as propriedades limitadas
      for (const property of properties) {
        const legalReserves = await storage.getLegalReservesByCarCode(property.carCode);
        const apps = await storage.getAPPsByPropertyId(property.id);
        
        allLegalReserves.push(...legalReserves);
        allAPPs.push(...apps);
        
        totalRLArea += legalReserves.reduce((sum, rl) => sum + rl.area, 0);
        totalAPPArea += apps.reduce((sum, app) => sum + app.area, 0);
      }

      const result: CARQueryResult = {
        properties,
        legalReserves: allLegalReserves,
        apps: allAPPs,
        totalArea: properties.reduce((sum, p) => sum + p.area, 0),
        totalRLArea,
        totalAPPArea,
      };

      if (hasMore) {
        console.log(`⚠️  Atenção: Município tem ${allProperties.length} imóveis, retornando apenas ${LIMIT}`);
      }

      res.json(result);
    } catch (error) {
      console.error("Error querying by municipality:", error);
      res.status(500).json({ error: "Failed to query by municipality" });
    }
  });

  // Query by coordinates
  app.post("/api/query/coordinates", async (req, res) => {
    try {
      // Wait for data to be loaded before processing query
      await storage.waitForData();
      
      const validation = queryByCoordinatesSchema.safeParse(req.body);
      
      if (!validation.success) {
        return res.status(400).json({ error: "Invalid request", details: validation.error });
      }
      
      const { latitude, longitude } = validation.data;

      const allProperties = await storage.getAllProperties();
      const foundProperty = allProperties.find((property) =>
        isPointInProperty([longitude, latitude], property)
      );

      if (!foundProperty) {
        return res.json({
          properties: [],
          legalReserves: [],
          apps: [],
          totalArea: 0,
          totalRLArea: 0,
          totalAPPArea: 0,
        } as CARQueryResult);
      }

      const legalReserves = await storage.getLegalReservesByPropertyId(foundProperty.id);
      const apps = await storage.getAPPsByPropertyId(foundProperty.id);

      const result: CARQueryResult = {
        properties: [foundProperty],
        legalReserves,
        apps,
        totalArea: foundProperty.area,
        totalRLArea: legalReserves.reduce((sum, rl) => sum + rl.area, 0),
        totalAPPArea: apps.reduce((sum, app) => sum + app.area, 0),
      };

      res.json(result);
    } catch (error) {
      console.error("Error querying by coordinates:", error);
      res.status(500).json({ error: "Failed to query by coordinates" });
    }
  });

  // Polygon upload and intersection analysis
  app.post("/api/analyze/polygon", upload.single("file"), async (req, res) => {
    try {
      // Wait for data to be loaded before processing query
      await storage.waitForData();
      
      if (!req.file) {
        return res.status(400).json({ error: "No file uploaded" });
      }

      let parsedFeature: any;

      const fileName = req.file.originalname.toLowerCase();
      
      if (fileName.endsWith(".geojson") || fileName.endsWith(".json")) {
        // Parse GeoJSON
        const geojson = JSON.parse(req.file.buffer.toString());
        
        if (geojson.type === "FeatureCollection" && geojson.features.length > 0) {
          parsedFeature = geojson.features[0];
        } else if (geojson.type === "Feature") {
          parsedFeature = geojson;
        } else {
          return res.status(400).json({ error: "Invalid GeoJSON format" });
        }
      } else if (fileName.endsWith(".kml")) {
        // Parse KML using togeojson
        try {
          const kmlString = req.file.buffer.toString("utf-8");
          const dom = new DOMParser().parseFromString(kmlString, "text/xml");
          const geojson = togeojson.kml(dom);
          
          if (geojson.features && geojson.features.length > 0) {
            // Find first polygon or multipolygon feature
            const polygonFeature = geojson.features.find(
              (f: any) => f.geometry && (f.geometry.type === "Polygon" || f.geometry.type === "MultiPolygon")
            );
            if (polygonFeature) {
              parsedFeature = polygonFeature;
            } else {
              return res.status(400).json({ error: "No polygon found in KML file" });
            }
          } else {
            return res.status(400).json({ error: "No features found in KML file" });
          }
        } catch (kmlError) {
          console.error("KML parsing error:", kmlError);
          return res.status(400).json({ error: "Invalid KML file format" });
        }
      } else if (fileName.endsWith(".zip")) {
        // Parse Shapefile ZIP
        try {
          const arrayBuffer = req.file.buffer.buffer.slice(
            req.file.buffer.byteOffset,
            req.file.buffer.byteOffset + req.file.buffer.byteLength
          );
          const geojson = await shp(arrayBuffer);
          
          if (geojson.features && geojson.features.length > 0) {
            parsedFeature = geojson.features[0];
          } else {
            return res.status(400).json({ error: "No features found in shapefile" });
          }
        } catch (shpError) {
          console.error("Shapefile parsing error:", shpError);
          return res.status(400).json({ error: "Invalid shapefile format" });
        }
      } else {
        return res.status(400).json({ error: "Unsupported file format" });
      }

      // Validate geometry type
      if (!parsedFeature || !parsedFeature.geometry) {
        return res.status(400).json({ error: "Invalid feature: missing geometry" });
      }

      const geometryType = parsedFeature.geometry.type;
      if (geometryType !== "Polygon" && geometryType !== "MultiPolygon") {
        return res.status(400).json({ 
          error: `Unsupported geometry type: ${geometryType}. Only Polygon and MultiPolygon are supported.` 
        });
      }

      // Helper function to convert 3D coordinates to 2D (remove altitude)
      const to2DCoords = (coords: any[]): number[][] => {
        return coords.map(ring => 
          Array.isArray(ring[0]) 
            ? ring.map((coord: any) => [coord[0], coord[1]]) // ring of coordinates
            : [ring[0], ring[1]] // single coordinate
        );
      };

      // Convert to Polygon feature (handle MultiPolygon by using first polygon)
      let developmentPolygon: Feature<Polygon>;
      if (geometryType === "MultiPolygon") {
        const coords2D = parsedFeature.geometry.coordinates[0].map((ring: any[]) =>
          ring.map((coord: any) => [coord[0], coord[1]])
        );
        developmentPolygon = {
          type: "Feature",
          geometry: {
            type: "Polygon",
            coordinates: coords2D,
          },
          properties: parsedFeature.properties || {},
        };
      } else {
        // Convert 3D coordinates to 2D for Polygon
        const coords2D = parsedFeature.geometry.coordinates.map((ring: any[]) =>
          ring.map((coord: any) => [coord[0], coord[1]])
        );
        developmentPolygon = {
          type: "Feature",
          geometry: {
            type: "Polygon",
            coordinates: coords2D,
          },
          properties: parsedFeature.properties || {},
        };
      }

      // Perform intersection analysis - search in full shapefile if not found in memory
      const intersectingProperties = await storage.getPropertiesIntersectingPolygon(developmentPolygon);
      
      // For each found property, also fetch their legal reserves
      for (const property of intersectingProperties) {
        const rls = await storage.getLegalReservesByCarCode(property.carCode);
        // RLs are already added to memory by getLegalReservesByCarCode
      }
      
      const allLegalReserves = await storage.getAllLegalReserves();
      const allAPPs = await storage.getAllAPPs();

      const intersections = calculateIntersection(
        developmentPolygon,
        intersectingProperties,
        allLegalReserves,
        allAPPs
      );

      const summary = {
        totalIntersectedProperties: intersections.length,
        totalOverlapArea: intersections.reduce((sum, i) => sum + i.overlapArea, 0),
        totalRLAffected: intersections.reduce((sum, i) => sum + i.rlAffected, 0),
        totalAPPAffected: intersections.reduce((sum, i) => sum + i.appAffected, 0),
      };

      const result: PolygonAnalysisResult = {
        developmentPolygon,
        intersections,
        summary,
      };

      res.json(result);
    } catch (error) {
      console.error("Error analyzing polygon:", error);
      res.status(500).json({ error: "Failed to analyze polygon" });
    }
  });

  // MapBiomas Alerta - Get alerts by municipality
  app.post("/api/mapbiomas/alerts/municipality", async (req, res) => {
    try {
      const validation = queryMapBiomasByMunicipalitySchema.safeParse(req.body);
      
      if (!validation.success) {
        return res.status(400).json({ error: "Invalid request", details: validation.error });
      }
      
      const { municipality, state, startYear, endYear } = validation.data;
      
      const mapBiomasClient = getMapBiomasClient();
      if (!mapBiomasClient) {
        return res.status(503).json({ 
          error: "MapBiomas service not available",
          message: "MapBiomas credentials not configured"
        });
      }

      const alerts = await mapBiomasClient.getAlertsByMunicipality(
        municipality,
        state || "PI",
        startYear,
        endYear
      );

      res.json({ alerts, total: alerts.length });
    } catch (error) {
      console.error("Error fetching MapBiomas alerts:", error);
      res.status(500).json({ error: "Failed to fetch MapBiomas alerts" });
    }
  });

  // MapBiomas Alerta - Get alerts by coordinates
  app.post("/api/mapbiomas/alerts/coordinates", async (req, res) => {
    try {
      const validation = queryByCoordinatesSchema.safeParse(req.body);
      
      if (!validation.success) {
        return res.status(400).json({ error: "Invalid request", details: validation.error });
      }
      
      const { latitude, longitude } = validation.data;
      const radiusKm = req.body.radiusKm || 10;
      
      const mapBiomasClient = getMapBiomasClient();
      if (!mapBiomasClient) {
        return res.status(503).json({ 
          error: "MapBiomas service not available",
          message: "MapBiomas credentials not configured"
        });
      }

      const alerts = await mapBiomasClient.getAlertsByCoordinates(
        latitude,
        longitude,
        radiusKm
      );

      res.json({ alerts, total: alerts.length });
    } catch (error) {
      console.error("Error fetching MapBiomas alerts by coordinates:", error);
      res.status(500).json({ error: "Failed to fetch MapBiomas alerts" });
    }
  });

  // ANM Process queries
  app.post("/api/query/anm/process", async (req, res) => {
    try {
      // Wait for data to be loaded before processing query
      await storage.waitForData();
      
      const { processNumber } = req.body;
      
      if (!processNumber || typeof processNumber !== "string") {
        return res.status(400).json({ error: "Process number is required" });
      }

      const process = await storage.getANMProcessByNumber(processNumber);
      
      if (!process) {
        return res.json({ processes: [], totalArea: 0 });
      }

      res.json({
        processes: [process],
        totalArea: process.areaHa,
      });
    } catch (error) {
      console.error("Error querying ANM by process number:", error);
      res.status(500).json({ error: "Failed to query ANM process" });
    }
  });

  app.post("/api/query/anm/name", async (req, res) => {
    try {
      // Wait for data to be loaded before processing query
      await storage.waitForData();
      
      const { name } = req.body;
      
      if (!name || typeof name !== "string") {
        return res.status(400).json({ error: "Name is required" });
      }

      const processes = await storage.getANMProcessesByName(name);
      const totalArea = processes.reduce((sum, p) => sum + p.areaHa, 0);

      res.json({
        processes,
        totalArea,
      });
    } catch (error) {
      console.error("Error querying ANM by name:", error);
      res.status(500).json({ error: "Failed to query ANM processes" });
    }
  });

  app.get("/api/anm/all", async (req, res) => {
    try {
      // Wait for data to be loaded before processing query
      await storage.waitForData();
      
      const processes = await storage.getAllANMProcesses();
      const totalArea = processes.reduce((sum, p) => sum + p.areaHa, 0);
      res.json({ processes, totalArea });
    } catch (error) {
      console.error("Error fetching all ANM processes:", error);
      res.status(500).json({ error: "Failed to fetch ANM processes" });
    }
  });

  const httpServer = createServer(app);

  return httpServer;
}
