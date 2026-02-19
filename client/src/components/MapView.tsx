import { useEffect, useRef, useState, useCallback } from "react";
import { MapContainer, TileLayer, GeoJSON, useMap, LayersControl, Popup, Polyline, CircleMarker, Marker, useMapEvents } from "react-leaflet";
import type { Map as LeafletMap } from "leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { CARQueryResult, PolygonAnalysisResult, MapBiomasAlert, ANMProcess, CARProperty } from "@shared/schema";
import type { Feature, Polygon } from "geojson";
import { Button } from "@/components/ui/button";
import { Download, Loader2, MapPin, Copy } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";

// Convert GeoJSON polygon to KML format
function geojsonToKml(geometry: Feature<Polygon>, name: string): string {
  const ring = geometry.geometry.coordinates[0];
  // Ensure polygon is closed (last coordinate equals first)
  const closedRing = ring[0][0] !== ring[ring.length - 1][0] || ring[0][1] !== ring[ring.length - 1][1]
    ? [...ring, ring[0]]
    : ring;
  const coordString = closedRing.map(coord => `${coord[0]},${coord[1]},0`).join(" ");
  
  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${name}</name>
    <Style id="polygonStyle">
      <LineStyle>
        <color>ffed3a7c</color>
        <width>2</width>
      </LineStyle>
      <PolyStyle>
        <color>4d6b5cf8</color>
      </PolyStyle>
    </Style>
    <Placemark>
      <name>${name}</name>
      <styleUrl>#polygonStyle</styleUrl>
      <Polygon>
        <outerBoundaryIs>
          <LinearRing>
            <coordinates>${coordString}</coordinates>
          </LinearRing>
        </outerBoundaryIs>
      </Polygon>
    </Placemark>
  </Document>
</kml>`;
}

function downloadKml(geometry: Feature<Polygon>, processNumber: string | number) {
  const kmlContent = geojsonToKml(geometry, `Processo_${processNumber}`);
  const blob = new Blob([kmlContent], { type: "application/vnd.google-earth.kml+xml" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `processo_${processNumber}.kml`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

const { BaseLayer } = LayersControl;

delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

interface MapViewProps {
  center: [number, number];
  zoom: number;
  queryResult: CARQueryResult | null;
  analysisResult: PolygonAnalysisResult | null;
  mapBiomasAlerts: MapBiomasAlert[];
  selectedLayers: {
    properties: boolean;
    legalReserves: boolean;
    apps: boolean;
    development: boolean;
    alerts: boolean;
  };
  queryType?: string;
  onMapClick: (lat: number, lng: number) => void;
  onMapDoubleClick?: (lat: number, lng: number) => void;
  anmPolygon?: Feature<Polygon> | null;
  anmDrawPoints?: Array<[number, number]>;
  isDrawingAnm?: boolean;
  anmQueryResults?: ANMProcess[];
}

function MapController({ center, zoom }: { center: [number, number]; zoom: number }) {
  const map = useMap();
  
  useEffect(() => {
    map.setView(center, zoom);
  }, [center, zoom, map]);
  
  return null;
}

interface IdentifyResult {
  lat: number;
  lng: number;
  loading: boolean;
  properties: CARProperty[];
  error?: string;
}

function MapClickHandler({ 
  onMapClick, 
  onMapDoubleClick,
  isDrawingAnm,
  onIdentify,
}: { 
  onMapClick: (lat: number, lng: number) => void; 
  onMapDoubleClick?: (lat: number, lng: number) => void;
  isDrawingAnm: boolean;
  onIdentify: (lat: number, lng: number) => void;
}) {
  useMapEvents({
    click: (e) => {
      onMapClick(e.latlng.lat, e.latlng.lng);
      if (!isDrawingAnm) {
        onIdentify(e.latlng.lat, e.latlng.lng);
      }
    },
    dblclick: (e) => {
      if (onMapDoubleClick && isDrawingAnm) {
        e.originalEvent.preventDefault();
        onMapDoubleClick(e.latlng.lat, e.latlng.lng);
      }
    },
  });
  
  return null;
}

export function MapView({
  center,
  zoom,
  queryResult,
  analysisResult,
  mapBiomasAlerts,
  selectedLayers,
  queryType,
  onMapClick,
  onMapDoubleClick,
  anmPolygon,
  anmDrawPoints = [],
  isDrawingAnm = false,
  anmQueryResults = [],
}: MapViewProps) {
  const mapRef = useRef<LeafletMap | null>(null);
  const [identifyResult, setIdentifyResult] = useState<IdentifyResult | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  useEffect(() => {
    if (queryType !== "carCode") {
      setIdentifyResult(null);
    }
  }, [queryType]);

  const handleIdentify = useCallback(async (lat: number, lng: number) => {
    setIdentifyResult({ lat, lng, loading: true, properties: [] });
    try {
      const res = await apiRequest("POST", "/api/query/coordinates", {
        latitude: lat,
        longitude: lng,
      });
      const data = await res.json();
      setIdentifyResult({
        lat,
        lng,
        loading: false,
        properties: data.properties || [],
      });
    } catch (err: any) {
      setIdentifyResult({
        lat,
        lng,
        loading: false,
        properties: [],
        error: err.message || "Erro ao consultar",
      });
    }
  }, []);

  const copyCoords = useCallback((text: string) => {
    navigator.clipboard.writeText(text);
  }, []);

  const propertyStyle = {
    color: "#2563eb",
    weight: 2,
    fillColor: "#3b82f6",
    fillOpacity: 0.2,
  };

  const rlStyle = {
    color: "#16a34a",
    weight: 2,
    fillColor: "#22c55e",
    fillOpacity: 0.3,
  };

  const appStyle = {
    color: "#0284c7",
    weight: 2,
    fillColor: "#0ea5e9",
    fillOpacity: 0.3,
  };

  const developmentStyle = {
    color: "#dc2626",
    weight: 3,
    fillColor: "#ef4444",
    fillOpacity: 0.1,
    dashArray: "10, 5",
  };

  const alertStyle = {
    color: "#dc2626",
    weight: 2,
    fillColor: "#ef4444",
    fillOpacity: 0.4,
  };

  return (
    <div className="h-full w-full" data-testid="map-container">
      <MapContainer
        center={center}
        zoom={zoom}
        className="h-full w-full z-0"
        ref={mapRef}
        scrollWheelZoom={true}
      >
        <MapController center={center} zoom={zoom} />
        <MapClickHandler onMapClick={onMapClick} onMapDoubleClick={onMapDoubleClick} isDrawingAnm={isDrawingAnm} onIdentify={(lat, lng) => { if (queryType === "carCode") handleIdentify(lat, lng); else setIdentifyResult(null); }} />
        
        <LayersControl position="topright">
          <BaseLayer checked name="Mapa (OpenStreetMap)">
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
          </BaseLayer>
          
          <BaseLayer name="Satélite (Esri)">
            <TileLayer
              attribution='Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community'
              url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
              maxZoom={19}
            />
          </BaseLayer>
          
          <BaseLayer name="Satélite com Rótulos">
            <TileLayer
              attribution='Tiles &copy; Esri &mdash; Source: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community'
              url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
              maxZoom={19}
            />
            <TileLayer
              attribution=''
              url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}"
            />
          </BaseLayer>
          
          <BaseLayer name="Híbrido (Google-like)">
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <TileLayer
              attribution='Tiles &copy; Esri'
              url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
              opacity={0.5}
            />
          </BaseLayer>
        </LayersControl>

        {/* CAR Properties */}
        {queryResult && selectedLayers.properties && Array.isArray(queryResult.properties) && queryResult.properties.map((property) => (
          <GeoJSON
            key={property.id}
            data={property.geometry}
            style={propertyStyle}
          >
            <Popup>
              <div className="p-2">
                <p className="font-medium">Código CAR: {property.carCode}</p>
                <p className="text-sm text-muted-foreground">Município: {property.municipality}</p>
                <p className="text-sm text-muted-foreground">Área: {property.area.toFixed(2)} ha</p>
                <p className="text-sm text-muted-foreground">Status: {property.status}</p>
              </div>
            </Popup>
          </GeoJSON>
        ))}

        {/* Legal Reserves */}
        {queryResult && selectedLayers.legalReserves && Array.isArray(queryResult.legalReserves) && queryResult.legalReserves.map((rl) => (
          <GeoJSON
            key={rl.id}
            data={rl.geometry}
            style={rlStyle}
          >
            <Popup>
              <div className="p-2">
                <p className="font-medium">Reserva Legal</p>
                <p className="text-sm text-muted-foreground">Área: {rl.area.toFixed(2)} ha</p>
              </div>
            </Popup>
          </GeoJSON>
        ))}

        {/* APP Areas */}
        {queryResult && selectedLayers.apps && Array.isArray(queryResult.apps) && queryResult.apps.map((app) => (
          <GeoJSON
            key={app.id}
            data={app.geometry}
            style={appStyle}
          >
            <Popup>
              <div className="p-2">
                <p className="font-medium">APP - {app.type}</p>
                <p className="text-sm text-muted-foreground">Área: {app.area.toFixed(2)} ha</p>
              </div>
            </Popup>
          </GeoJSON>
        ))}

        {/* Development Polygon - User uploaded polygon */}
        {analysisResult && selectedLayers.development && (
          <GeoJSON
            key={`dev-${JSON.stringify(analysisResult.developmentPolygon.geometry.coordinates[0][0])}`}
            data={analysisResult.developmentPolygon}
            style={developmentStyle}
          >
            <Popup>
              <div className="p-2">
                <p className="font-medium">Polígono Enviado</p>
                <p className="text-sm text-muted-foreground">
                  {analysisResult.summary.totalIntersectedProperties} imóveis sobrepostos
                </p>
              </div>
            </Popup>
          </GeoJSON>
        )}

        {/* Intersected Properties from Analysis */}
        {analysisResult && selectedLayers.properties && analysisResult.intersections.map((intersection) => (
          <GeoJSON
            key={intersection.property.id}
            data={intersection.property.geometry}
            style={{ ...propertyStyle, fillOpacity: 0.4 }}
          >
            <Popup>
              <div className="p-2">
                <p className="font-medium">Código CAR: {intersection.property.carCode}</p>
                <p className="text-sm text-muted-foreground">Sobreposição: {intersection.overlapArea.toFixed(2)} ha ({intersection.percentageOverlap.toFixed(1)}%)</p>
                <p className="text-sm text-muted-foreground">RL Afetada: {intersection.rlAffected.toFixed(2)} ha</p>
                <p className="text-sm text-muted-foreground">APP Afetada: {intersection.appAffected.toFixed(2)} ha</p>
              </div>
            </Popup>
          </GeoJSON>
        ))}

        {/* MapBiomas Deforestation Alerts */}
        {selectedLayers.alerts && mapBiomasAlerts && mapBiomasAlerts
          .filter(alert => alert.geometry)
          .map((alert) => (
          <GeoJSON
            key={alert.alertCode}
            data={alert.geometry!}
            style={alertStyle}
          >
            <Popup>
              <div className="p-2" data-testid={`alert-popup-${alert.alertCode}`}>
                <p className="font-medium text-red-600">Alerta de Desmatamento</p>
                <p className="text-sm text-muted-foreground mt-1">Código: {alert.alertCode}</p>
                <p className="text-sm text-muted-foreground">Detecção: {new Date(alert.detectionDate).toLocaleDateString('pt-BR')}</p>
                <p className="text-sm text-muted-foreground">Área: {alert.areaHa.toFixed(2)} ha</p>
                <p className="text-sm text-muted-foreground">
                  Fontes: {alert.sources.map(s => s.name).join(', ')}
                </p>
              </div>
            </Popup>
          </GeoJSON>
        ))}

        {/* ANM Polygon */}
        {anmPolygon && (
          <GeoJSON
            key={`anm-polygon-${JSON.stringify(anmPolygon.geometry.coordinates[0].slice(0, 2))}`}
            data={anmPolygon}
            style={{
              color: "#f59e0b",
              weight: 3,
              fillColor: "#fbbf24",
              fillOpacity: 0.2,
              dashArray: "5, 5",
            }}
          >
            <Popup>
              <div className="p-2" data-testid="anm-polygon-popup">
                <p className="font-medium text-amber-600">Requerimento ANM</p>
                <p className="text-sm text-muted-foreground mt-1">
                  Vértices: {anmPolygon.geometry.coordinates[0].length - 1}
                </p>
                <p className="text-sm text-muted-foreground">
                  Polígono ortogonal (90°)
                </p>
              </div>
            </Popup>
          </GeoJSON>
        )}

        {/* ANM Drawing Points */}
        {isDrawingAnm && anmDrawPoints.length > 0 && (
          <>
            <Polyline
              positions={[
                ...anmDrawPoints.map(([lng, lat]) => [lat, lng] as [number, number]),
                ...(anmDrawPoints.length >= 2 ? [[anmDrawPoints[0][1], anmDrawPoints[0][0]] as [number, number]] : [])
              ]}
              pathOptions={{
                color: "#f59e0b",
                weight: 2,
                dashArray: "5, 5",
              }}
            />
            {anmDrawPoints.map((point, index) => (
              <CircleMarker
                key={index}
                center={[point[1], point[0]]}
                radius={6}
                pathOptions={{
                  color: "#f59e0b",
                  fillColor: index === 0 ? "#22c55e" : "#fbbf24",
                  fillOpacity: 1,
                  weight: 2,
                }}
              >
                <Popup>Vértice {index + 1}</Popup>
              </CircleMarker>
            ))}
          </>
        )}

        {/* ANM Query Results */}
        {anmQueryResults.map((process) => (
          <GeoJSON
            key={`anm-query-${process.id}`}
            data={process.geometry}
            style={{
              color: "#7c3aed",
              weight: 2,
              fillColor: "#8b5cf6",
              fillOpacity: 0.3,
            }}
          >
            <Popup>
              <div className="p-2" data-testid={`anm-query-popup-${process.id}`}>
                <p className="font-medium text-purple-600">{process.processNumber}/{process.year}</p>
                <p className="text-sm font-medium mt-1">{process.name}</p>
                <p className="text-sm text-muted-foreground">Fase: {process.phase}</p>
                <p className="text-sm text-muted-foreground">Substância: {process.substance}</p>
                <p className="text-sm text-muted-foreground">Área: {process.areaHa.toFixed(2)} ha</p>
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-2 w-full"
                  onClick={() => downloadKml(process.geometry, `${process.processNumber}_${process.year}`)}
                  data-testid={`button-download-kml-${process.id}`}
                >
                  <Download className="w-4 h-4 mr-2" />
                  Baixar KML
                </Button>
              </div>
            </Popup>
          </GeoJSON>
        ))}

        {/* Identify Click Marker */}
        {identifyResult && queryType === "carCode" && (
          <Marker
            position={[identifyResult.lat, identifyResult.lng]}
            ref={markerRef}
            eventHandlers={{
              add: (e) => {
                e.target.openPopup();
              },
            }}
          >
            <Popup>
              <div className="p-2 min-w-[220px]" data-testid="identify-popup">
                <div className="flex items-center gap-1 mb-2">
                  <MapPin className="w-4 h-4 text-blue-600 shrink-0" />
                  <span className="font-medium text-sm">Identificação do Ponto</span>
                </div>
                <div className="text-xs space-y-1 mb-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Latitude:</span>
                    <span className="font-mono">{identifyResult.lat.toFixed(6)}°</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Longitude:</span>
                    <span className="font-mono">{identifyResult.lng.toFixed(6)}°</span>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-xs h-auto py-1 px-2 mt-1"
                    onClick={() => copyCoords(`${identifyResult.lat.toFixed(6)}, ${identifyResult.lng.toFixed(6)}`)}
                    data-testid="button-copy-coords"
                  >
                    <Copy className="w-3 h-3 mr-1" />
                    Copiar coordenadas
                  </Button>
                </div>
                <div className="border-t pt-2 mt-2">
                  {identifyResult.loading ? (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground" data-testid="identify-loading">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Consultando imóveis CAR...
                    </div>
                  ) : identifyResult.error ? (
                    <p className="text-xs text-red-500" data-testid="identify-error">{identifyResult.error}</p>
                  ) : identifyResult.properties.length > 0 ? (
                    <div className="space-y-2" data-testid="identify-results">
                      <p className="text-xs font-medium text-green-700">
                        {identifyResult.properties.length} imóvel(is) CAR encontrado(s):
                      </p>
                      {identifyResult.properties.map((prop, idx) => (
                        <div key={idx} className="text-xs bg-blue-50 rounded p-1.5 space-y-0.5">
                          <p className="font-medium text-blue-800">{prop.carCode}</p>
                          <p className="text-muted-foreground">Município: {prop.municipality}</p>
                          <p className="text-muted-foreground">Área: {prop.area?.toFixed(2)} ha</p>
                          <p className="text-muted-foreground">Status: {(prop.status as string) === "AT" ? "Ativo" : prop.status}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground" data-testid="identify-no-results">
                      Nenhum imóvel CAR encontrado neste ponto.
                    </p>
                  )}
                </div>
              </div>
            </Popup>
          </Marker>
        )}
      </MapContainer>

      {/* Layer Control Legend */}
      <div className="absolute top-4 left-4 z-[400] bg-card border border-card-border rounded-lg p-4 shadow-md">
        <h3 className="font-medium text-sm mb-3">Camadas</h3>
        <div className="space-y-2 text-sm">
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 border-2 border-[#2563eb] bg-[#3b82f6]/20 rounded-sm"></div>
            <span>Imóveis CAR</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 border-2 border-[#16a34a] bg-[#22c55e]/30 rounded-sm"></div>
            <span>Reserva Legal</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 border-2 border-[#0284c7] bg-[#0ea5e9]/30 rounded-sm"></div>
            <span>APP</span>
          </div>
          {mapBiomasAlerts && mapBiomasAlerts.length > 0 && (
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 border-2 border-[#dc2626] bg-[#ef4444]/40 rounded-sm"></div>
              <span>Alertas Desmatamento</span>
            </div>
          )}
          {analysisResult && (
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 border-2 border-[#dc2626] bg-[#ef4444]/10 rounded-sm" style={{ borderStyle: "dashed" }}></div>
              <span>Empreendimento</span>
            </div>
          )}
          {anmPolygon && (
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 border-2 border-[#f59e0b] bg-[#fbbf24]/20 rounded-sm" style={{ borderStyle: "dashed" }}></div>
              <span>Requerimento ANM</span>
            </div>
          )}
        </div>
      </div>

      {/* Coordinates Display */}
      <div className="absolute bottom-4 left-4 z-[1000] bg-card border border-card-border rounded-lg px-3 py-2 text-xs font-mono">
        Centro: {center[0].toFixed(4)}°, {center[1].toFixed(4)}°
      </div>
    </div>
  );
}
