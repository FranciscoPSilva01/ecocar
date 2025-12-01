import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { MetricCards } from "@/components/MetricCards";
import { DataTable } from "@/components/DataTable";
import { X, Download, FileDown, AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import type { CARQueryResult, PolygonAnalysisResult, MapBiomasAlert, CARProperty } from "@shared/schema";

function convertGeoJSONToKML(properties: CARProperty[]): string {
  const placemarks = properties.map(property => {
    const geometry = property.geometry?.geometry;
    if (!geometry || (geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon')) return '';

    let polygonKml = '';
    
    if (geometry.type === 'Polygon') {
      const ring = geometry.coordinates[0];
      const closedRing = ring[0][0] !== ring[ring.length - 1][0] || ring[0][1] !== ring[ring.length - 1][1]
        ? [...ring, ring[0]]
        : ring;
      const coords = closedRing.map((coord: number[]) => `${coord[0]},${coord[1]},0`).join(' ');
      polygonKml = `
        <Polygon>
          <outerBoundaryIs>
            <LinearRing>
              <coordinates>${coords}</coordinates>
            </LinearRing>
          </outerBoundaryIs>
        </Polygon>`;
    } else if (geometry.type === 'MultiPolygon') {
      polygonKml = '<MultiGeometry>' + geometry.coordinates.map((polygon: number[][][]) => {
        const ring = polygon[0];
        const closedRing = ring[0][0] !== ring[ring.length - 1][0] || ring[0][1] !== ring[ring.length - 1][1]
          ? [...ring, ring[0]]
          : ring;
        const coords = closedRing.map((coord: number[]) => `${coord[0]},${coord[1]},0`).join(' ');
        return `
          <Polygon>
            <outerBoundaryIs>
              <LinearRing>
                <coordinates>${coords}</coordinates>
              </LinearRing>
            </outerBoundaryIs>
          </Polygon>`;
      }).join('') + '</MultiGeometry>';
    }

    return `
    <Placemark>
      <name><![CDATA[${property.carCode}]]></name>
      <description><![CDATA[Município: ${property.municipality}
Estado: ${property.state}
Área: ${property.area.toFixed(2)} ha
Status: ${property.status}]]></description>
      <Style>
        <PolyStyle>
          <color>7f3b82f6</color>
          <outline>1</outline>
        </PolyStyle>
        <LineStyle>
          <color>ff2563eb</color>
          <width>2</width>
        </LineStyle>
      </Style>
      ${polygonKml}
    </Placemark>`;
  }).join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>Imóveis CAR</name>
    <description>Exportação de imóveis do Cadastro Ambiental Rural</description>
    ${placemarks}
  </Document>
</kml>`;
}

interface ResultsPanelProps {
  queryResult: CARQueryResult | null;
  analysisResult: PolygonAnalysisResult | null;
  mapBiomasAlerts: MapBiomasAlert[];
  onClose: () => void;
}

export function ResultsPanel({ queryResult, analysisResult, mapBiomasAlerts, onClose }: ResultsPanelProps) {
  const handleDownloadGeoJSON = () => {
    const data = queryResult || analysisResult;
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "car-query-results.geojson";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadKML = () => {
    let properties: CARProperty[] = [];
    
    if (queryResult?.properties && Array.isArray(queryResult.properties)) {
      properties = queryResult.properties;
    } else if (analysisResult?.intersections) {
      properties = analysisResult.intersections.map(i => i.property);
    }

    if (properties.length === 0) return;

    const kml = convertGeoJSONToKML(properties);
    const blob = new Blob([kml], { type: "application/vnd.google-earth.kml+xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "imoveis-car.kml";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="border-t border-border bg-background overflow-y-auto max-h-96">
      <div className="max-w-7xl mx-auto p-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-medium">Resultados da Consulta</h2>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleDownloadKML}
              data-testid="button-download-kml"
            >
              <FileDown className="w-4 h-4 mr-2" />
              Baixar KML
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleDownloadGeoJSON}
              data-testid="button-download-results"
            >
              <Download className="w-4 h-4 mr-2" />
              Baixar GeoJSON
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={onClose}
              data-testid="button-close-results"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {/* Metric Cards */}
        {queryResult && (
          <MetricCards
            totalProperties={Array.isArray(queryResult.properties) ? queryResult.properties.length : 0}
            totalArea={queryResult.totalArea || 0}
            totalRLArea={queryResult.totalRLArea || 0}
            totalAPPArea={queryResult.totalAPPArea || 0}
          />
        )}

        {analysisResult && (
          <MetricCards
            totalProperties={analysisResult.summary.totalIntersectedProperties}
            totalArea={analysisResult.summary.totalOverlapArea}
            totalRLArea={analysisResult.summary.totalRLAffected}
            totalAPPArea={analysisResult.summary.totalAPPAffected}
            isAnalysis
          />
        )}

        {/* Data Table */}
        <div className="mt-6">
          {queryResult && <DataTable queryResult={queryResult} />}
          {analysisResult && <DataTable analysisResult={analysisResult} />}
        </div>

        {/* MapBiomas Alerts Section */}
        {mapBiomasAlerts && mapBiomasAlerts.length > 0 && (
          <div className="mt-6">
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-red-600" />
                  <CardTitle>Alertas de Desmatamento (MapBiomas)</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <div className="mb-4 flex gap-4">
                  <div className="text-sm">
                    <span className="font-medium">Total de alertas:</span> {mapBiomasAlerts.length}
                  </div>
                  <div className="text-sm">
                    <span className="font-medium">Área total afetada:</span>{' '}
                    {mapBiomasAlerts.reduce((sum, alert) => sum + alert.areaHa, 0).toFixed(2)} ha
                  </div>
                </div>
                
                <Separator className="mb-4" />
                
                <div className="space-y-3 max-h-96 overflow-y-auto">
                  {mapBiomasAlerts.map((alert) => (
                    <Card key={alert.alertCode} className="bg-muted/30" data-testid={`alert-card-${alert.alertCode}`}>
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1 space-y-1">
                            <div className="flex items-center gap-2">
                              <p className="font-medium text-sm">Código: {alert.alertCode}</p>
                              <Badge variant="destructive" className="text-xs">
                                {alert.detectionYear}
                              </Badge>
                            </div>
                            <p className="text-sm text-muted-foreground">
                              Detecção: {new Date(alert.detectionDate).toLocaleDateString('pt-BR')}
                            </p>
                            <p className="text-sm text-muted-foreground">
                              Área: <span className="font-medium">{alert.areaHa.toFixed(2)} ha</span>
                            </p>
                            <div className="flex flex-wrap gap-1 mt-2">
                              {alert.sources.map((source, idx) => (
                                <Badge key={idx} variant="outline" className="text-xs">
                                  {source.name}
                                </Badge>
                              ))}
                            </div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
