import { useState } from "react";
import { MapView } from "@/components/MapView";
import { QuerySidebar } from "@/components/QuerySidebar";
import { ResultsPanel } from "@/components/ResultsPanel";
import type { CARQueryResult, PolygonAnalysisResult, QueryType, MapBiomasAlert } from "@shared/schema";

export default function Home() {
  const [queryType, setQueryType] = useState<QueryType>("carCode");
  const [queryResult, setQueryResult] = useState<CARQueryResult | null>(null);
  const [analysisResult, setAnalysisResult] = useState<PolygonAnalysisResult | null>(null);
  const [mapBiomasAlerts, setMapBiomasAlerts] = useState<MapBiomasAlert[]>([]);
  const [selectedLayers, setSelectedLayers] = useState({
    properties: true,
    legalReserves: true,
    apps: true,
    development: true,
    alerts: true,
  });
  const [mapCenter, setMapCenter] = useState<[number, number]>([-5.0892, -42.8016]); // Teresina, PI
  const [mapZoom, setMapZoom] = useState(12);

  const handleQueryResult = (result: CARQueryResult, alerts?: MapBiomasAlert[]) => {
    setQueryResult(result);
    setAnalysisResult(null);
    setMapBiomasAlerts(alerts || []);
    
    // Center map on first property if available
    try {
      if (result.properties.length > 0 && result.properties[0].geometry?.geometry?.coordinates?.length > 0) {
        const coords = result.properties[0].geometry.geometry.coordinates[0][0];
        if (coords && coords.length === 2) {
          setMapCenter([coords[1], coords[0]]);
          setMapZoom(14);
        }
      }
    } catch (error) {
      console.warn("Error centering map on result:", error);
    }
  };

  const handleAnalysisResult = (result: PolygonAnalysisResult) => {
    setAnalysisResult(result);
    setQueryResult(null);
    setMapBiomasAlerts([]);
    
    // Center map on development polygon
    try {
      if (result.developmentPolygon?.geometry?.coordinates?.length > 0) {
        const coords = result.developmentPolygon.geometry.coordinates[0];
        if (coords && coords.length > 0) {
          // Calculate centroid of polygon
          let sumLng = 0, sumLat = 0;
          for (const [lng, lat] of coords) {
            sumLng += lng;
            sumLat += lat;
          }
          const centerLat = sumLat / coords.length;
          const centerLng = sumLng / coords.length;
          setMapCenter([centerLat, centerLng]);
          setMapZoom(13);
        }
      }
    } catch (error) {
      console.warn("Error centering map on analysis result:", error);
    }
  };

  const handleMapClick = (lat: number, lng: number) => {
    if (queryType === "coordinates") {
      // Trigger coordinate query
      console.log("Map clicked at:", lat, lng);
    }
  };

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background">
      {/* Sidebar */}
      <QuerySidebar
        queryType={queryType}
        onQueryTypeChange={setQueryType}
        onQueryResult={handleQueryResult}
        onAnalysisResult={handleAnalysisResult}
        selectedLayers={selectedLayers}
        onLayersChange={setSelectedLayers}
      />

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Map Container */}
        <div className="relative flex-1">
          <MapView
            center={mapCenter}
            zoom={mapZoom}
            queryResult={queryResult}
            analysisResult={analysisResult}
            mapBiomasAlerts={mapBiomasAlerts}
            selectedLayers={selectedLayers}
            onMapClick={handleMapClick}
          />
        </div>

        {/* Results Panel - Shows below map on mobile, or as overlay */}
        {(queryResult || analysisResult) && (
          <ResultsPanel
            queryResult={queryResult}
            analysisResult={analysisResult}
            mapBiomasAlerts={mapBiomasAlerts}
            onClose={() => {
              setQueryResult(null);
              setAnalysisResult(null);
              setMapBiomasAlerts([]);
            }}
          />
        )}
      </div>
    </div>
  );
}
