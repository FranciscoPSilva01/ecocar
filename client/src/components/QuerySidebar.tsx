import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { FileUploader } from "@/components/FileUploader";
import { ANMPanel } from "@/components/ANMPanel";
import { Search, MapPin, Map, Upload, Layers, AlertTriangle, Pickaxe } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import type { QueryType, CARQueryResult, PolygonAnalysisResult, Municipality, MapBiomasAlert, MapBiomasAlertsResponse } from "@shared/schema";
import type { Feature, Polygon } from "geojson";
import logoUrl from "@assets/Nova_logo_1770255774318.png";

interface QuerySidebarProps {
  queryType: QueryType;
  onQueryTypeChange: (type: QueryType) => void;
  onQueryResult: (result: CARQueryResult, alerts?: MapBiomasAlert[]) => void;
  onAnalysisResult: (result: PolygonAnalysisResult) => void;
  selectedLayers: {
    properties: boolean;
    legalReserves: boolean;
    apps: boolean;
    development: boolean;
    alerts: boolean;
  };
  onLayersChange: (layers: any) => void;
  anmPolygon: Feature<Polygon> | null;
  onAnmPolygonChange: (polygon: Feature<Polygon> | null) => void;
  isDrawingAnm: boolean;
  onStartDrawingAnm: () => void;
  onStopDrawingAnm: () => void;
  onANMQueryResult?: (processes: any[]) => void;
}

export function QuerySidebar({
  queryType,
  onQueryTypeChange,
  onQueryResult,
  onAnalysisResult,
  selectedLayers,
  onLayersChange,
  anmPolygon,
  onAnmPolygonChange,
  isDrawingAnm,
  onStartDrawingAnm,
  onStopDrawingAnm,
  onANMQueryResult,
}: QuerySidebarProps) {
  const { toast } = useToast();
  const [carCode, setCarCode] = useState("");
  const [selectedMunicipality, setSelectedMunicipality] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  
  // MapBiomas filter states
  const [startYear, setStartYear] = useState("2019");
  const [endYear, setEndYear] = useState("2024");
  const [radiusKm, setRadiusKm] = useState("10");

  // Fetch municipalities
  const { data: municipalities = [] } = useQuery<Municipality[]>({
    queryKey: ["/api/municipalities"],
  });

  // Query by CAR code
  const carCodeQuery = useMutation({
    mutationFn: async () => {
      return apiRequest<CARQueryResult>("POST", "/api/query/car-code", { carCode });
    },
    onSuccess: (data) => {
      const alerts = data.mapBiomasAlerts || [];
      onQueryResult(data, alerts);
      
      const alertsMsg = alerts.length > 0 
        ? ` - ${alerts.length} alerta(s) de desmatamento detectado(s)!` 
        : "";
      
      toast({
        title: "Consulta realizada",
        description: `${data.properties.length} imóvel(is), ${data.legalReserves.length} RL(s)${alertsMsg}`,
        variant: alerts.length > 0 ? "destructive" : "default",
      });
    },
    onError: () => {
      toast({
        title: "Erro na consulta",
        description: "Não foi possível realizar a consulta. Verifique o código CAR.",
        variant: "destructive",
      });
    },
  });

  // Query by municipality
  const municipalityQuery = useMutation({
    mutationFn: async () => {
      const carResult = await apiRequest<CARQueryResult>("POST", "/api/query/municipality", { municipality: selectedMunicipality });
      
      try {
        const alertsResult = await apiRequest<MapBiomasAlertsResponse>("POST", "/api/mapbiomas/alerts/municipality", { 
          municipality: selectedMunicipality,
          state: "PI",
          startYear: parseInt(startYear),
          endYear: parseInt(endYear)
        });
        return { carResult, alerts: alertsResult.alerts };
      } catch (error) {
        console.warn("MapBiomas alerts fetch failed, continuing with CAR data only", error);
        return { carResult, alerts: [] };
      }
    },
    onSuccess: ({ carResult, alerts }) => {
      onQueryResult(carResult, alerts);
      toast({
        title: "Consulta realizada",
        description: `${carResult.properties.length} imóvel(is) e ${alerts.length} alerta(s) encontrado(s)`,
      });
    },
    onError: () => {
      toast({
        title: "Erro na consulta",
        description: "Não foi possível realizar a consulta.",
        variant: "destructive",
      });
    },
  });

  // Query by coordinates
  const coordinatesQuery = useMutation({
    mutationFn: async () => {
      const lat = parseFloat(latitude);
      const lng = parseFloat(longitude);
      
      const carResult = await apiRequest<CARQueryResult>("POST", "/api/query/coordinates", {
        latitude: lat,
        longitude: lng,
      });
      
      try {
        const alertsResult = await apiRequest<MapBiomasAlertsResponse>("POST", "/api/mapbiomas/alerts/coordinates", { 
          latitude: lat,
          longitude: lng,
          radiusKm: parseFloat(radiusKm)
        });
        return { carResult, alerts: alertsResult.alerts };
      } catch (error) {
        console.warn("MapBiomas alerts fetch failed for coordinates, continuing with CAR data only", error);
        return { carResult, alerts: [] };
      }
    },
    onSuccess: ({ carResult, alerts }) => {
      onQueryResult(carResult, alerts);
      toast({
        title: "Consulta realizada",
        description: carResult.properties.length > 0 
          ? `Imóvel encontrado + ${alerts.length} alerta(s) na região` 
          : `Nenhum imóvel encontrado. ${alerts.length} alerta(s) na região`,
      });
    },
    onError: () => {
      toast({
        title: "Erro na consulta",
        description: "Não foi possível realizar a consulta. Verifique as coordenadas.",
        variant: "destructive",
      });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    switch (queryType) {
      case "carCode":
        if (carCode) carCodeQuery.mutate();
        break;
      case "municipality":
        if (selectedMunicipality) municipalityQuery.mutate();
        break;
      case "coordinates":
        if (latitude && longitude) coordinatesQuery.mutate();
        break;
    }
  };

  const isLoading = carCodeQuery.isPending || municipalityQuery.isPending || coordinatesQuery.isPending;

  return (
    <div className="w-80 h-full border-r border-border bg-sidebar overflow-y-auto flex flex-col">
      {/* Header */}
      <div className="p-6 border-b border-sidebar-border">
        <div className="flex items-center gap-3 mb-2">
          <img src={logoUrl} alt="EcoCAR Logo" className="w-12 h-12 bg-white rounded-lg p-1" />
          <div>
            <h1 className="text-xl font-medium text-sidebar-foreground">EcoCAR WebGIS</h1>
            <p className="text-sm text-muted-foreground">Sistema de Consulta ao CAR</p>
          </div>
        </div>
      </div>

      {/* Query Type Selection */}
      <div className="p-6 space-y-4">
        <div className="space-y-2">
          <Label htmlFor="query-type">Tipo de Consulta</Label>
          <Select value={queryType} onValueChange={(value) => onQueryTypeChange(value as QueryType)}>
            <SelectTrigger id="query-type" data-testid="select-query-type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="carCode">
                <div className="flex items-center gap-2">
                  <Search className="w-4 h-4" />
                  <span>Por Código CAR</span>
                </div>
              </SelectItem>
              <SelectItem value="municipality">
                <div className="flex items-center gap-2">
                  <Map className="w-4 h-4" />
                  <span>Por Município</span>
                </div>
              </SelectItem>
              <SelectItem value="coordinates">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4" />
                  <span>Por Coordenadas</span>
                </div>
              </SelectItem>
              <SelectItem value="polygon">
                <div className="flex items-center gap-2">
                  <Upload className="w-4 h-4" />
                  <span>Upload de Polígono</span>
                </div>
              </SelectItem>
              <SelectItem value="anm">
                <div className="flex items-center gap-2">
                  <Pickaxe className="w-4 h-4" />
                  <span>ANM - Requerimento</span>
                </div>
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <Separator />

        {/* MapBiomas Filters - Only show for municipality and coordinates queries */}
        {(queryType === "municipality" || queryType === "coordinates") && (
          <Card>
            <CardHeader className="p-4 pb-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-destructive" />
                <CardTitle className="text-sm">Filtros MapBiomas</CardTitle>
              </div>
              <CardDescription className="text-xs">
                Configure a busca de alertas de desmatamento
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 pt-0 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="start-year" className="text-xs">Ano Inicial</Label>
                  <Input
                    id="start-year"
                    data-testid="input-start-year"
                    type="number"
                    min="2008"
                    max="2024"
                    value={startYear}
                    onChange={(e) => setStartYear(e.target.value)}
                    className="h-8 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="end-year" className="text-xs">Ano Final</Label>
                  <Input
                    id="end-year"
                    data-testid="input-end-year"
                    type="number"
                    min="2008"
                    max="2024"
                    value={endYear}
                    onChange={(e) => setEndYear(e.target.value)}
                    className="h-8 text-sm"
                  />
                </div>
              </div>
              
              {queryType === "coordinates" && (
                <div className="space-y-1.5">
                  <Label htmlFor="radius-km" className="text-xs">Raio de Busca (km)</Label>
                  <Input
                    id="radius-km"
                    data-testid="input-radius-km"
                    type="number"
                    min="1"
                    max="50"
                    step="0.1"
                    value={radiusKm}
                    onChange={(e) => setRadiusKm(e.target.value)}
                    className="h-8 text-sm"
                  />
                  <p className="text-xs text-muted-foreground">
                    Distância ao redor do ponto
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        <Separator />

        {/* Dynamic Query Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {queryType === "carCode" && (
            <div className="space-y-2">
              <Label htmlFor="car-code">Código do Imóvel CAR</Label>
              <Input
                id="car-code"
                data-testid="input-car-code"
                placeholder="Ex: PI-5305802-1234567890ABCDEF"
                value={carCode}
                onChange={(e) => setCarCode(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Digite o código completo do imóvel rural
              </p>
            </div>
          )}

          {queryType === "municipality" && (
            <div className="space-y-2">
              <Label htmlFor="municipality">Município</Label>
              <Select value={selectedMunicipality} onValueChange={setSelectedMunicipality}>
                <SelectTrigger id="municipality" data-testid="select-municipality">
                  <SelectValue placeholder="Selecione um município" />
                </SelectTrigger>
                <SelectContent>
                  {municipalities.map((m) => (
                    <SelectItem key={m.id} value={m.name}>
                      {m.name} - {m.state} ({m.propertyCount} imóveis)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {queryType === "coordinates" && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="latitude">Latitude</Label>
                <Input
                  id="latitude"
                  data-testid="input-latitude"
                  type="number"
                  step="0.000001"
                  placeholder="-5.089217"
                  value={latitude}
                  onChange={(e) => setLatitude(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="longitude">Longitude</Label>
                <Input
                  id="longitude"
                  data-testid="input-longitude"
                  type="number"
                  step="0.000001"
                  placeholder="-42.801597"
                  value={longitude}
                  onChange={(e) => setLongitude(e.target.value)}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Use coordenadas WGS84 (EPSG:4326)
              </p>
            </div>
          )}

          {queryType === "polygon" && (
            <div className="space-y-4">
              <FileUploader onAnalysisResult={onAnalysisResult} />
              <p className="text-xs text-muted-foreground">
                Formatos aceitos: GeoJSON, KML, Shapefile (ZIP)
              </p>
            </div>
          )}

          {queryType === "anm" && (
            <ANMPanel
              onPolygonDrawn={onAnmPolygonChange}
              drawnPolygon={anmPolygon}
              onClearPolygon={() => onAnmPolygonChange(null)}
              isDrawing={isDrawingAnm}
              onStartDrawing={onStartDrawingAnm}
              onStopDrawing={onStopDrawingAnm}
              onANMQueryResult={onANMQueryResult}
            />
          )}

          {queryType !== "polygon" && queryType !== "anm" && (
            <Button
              type="submit"
              className="w-full"
              disabled={isLoading}
              data-testid="button-execute-query"
            >
              {isLoading ? "Consultando..." : "Executar Consulta"}
            </Button>
          )}
        </form>
      </div>

      {/* Layer Controls */}
      <div className="mt-auto p-6 border-t border-sidebar-border">
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm">
            <Layers className="w-4 h-4" />
            <span className="font-medium">Controle de Camadas</span>
          </div>
          
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={selectedLayers.properties}
                onChange={(e) => onLayersChange({ ...selectedLayers, properties: e.target.checked })}
                className="rounded border-input"
                data-testid="checkbox-layer-properties"
              />
              <span>Imóveis CAR</span>
            </label>
            
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={selectedLayers.legalReserves}
                onChange={(e) => onLayersChange({ ...selectedLayers, legalReserves: e.target.checked })}
                className="rounded border-input"
                data-testid="checkbox-layer-reserves"
              />
              <span>Reserva Legal</span>
            </label>
            
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={selectedLayers.apps}
                onChange={(e) => onLayersChange({ ...selectedLayers, apps: e.target.checked })}
                className="rounded border-input"
                data-testid="checkbox-layer-app"
              />
              <span>APP</span>
            </label>
            
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={selectedLayers.alerts}
                onChange={(e) => onLayersChange({ ...selectedLayers, alerts: e.target.checked })}
                className="rounded border-input"
                data-testid="checkbox-layer-alerts"
              />
              <span className="text-destructive">Alertas Desmatamento</span>
            </label>
            
            {selectedLayers.development && (
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedLayers.development}
                  onChange={(e) => onLayersChange({ ...selectedLayers, development: e.target.checked })}
                  className="rounded border-input"
                  data-testid="checkbox-layer-development"
                />
                <span>Empreendimento</span>
              </label>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
