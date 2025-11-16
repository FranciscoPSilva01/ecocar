import { useState } from "react";
import { MapView } from "@/components/MapView";
import { QuerySidebar } from "@/components/QuerySidebar";
import { ResultsPanel } from "@/components/ResultsPanel";
import type { CARQueryResult, PolygonAnalysisResult, QueryType } from "@shared/schema";

export default function Home() {
  const [queryType, setQueryType] = useState<QueryType>("carCode");
  const [queryResult, setQueryResult] = useState<CARQueryResult | null>(null);
  const [analysisResult, setAnalysisResult] = useState<PolygonAnalysisResult | null>(null);
  const [selectedLayers, setSelectedLayers] = useState({
    properties: true,
    legalReserves: true,
    apps: true,
    development: true,
  });
  const [mapCenter, setMapCenter] = useState<[number, number]>([-5.0892, -42.8016]); // Teresina, PI
  const [mapZoom, setMapZoom] = useState(12);

  const handleQueryResult = (result: CARQueryResult) => {
    setQueryResult(result);
    setAnalysisResult(null);
    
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
            selectedLayers={selectedLayers}
            onMapClick={handleMapClick}
          />
        </div>

        {/* Results Panel - Shows below map on mobile, or as overlay */}
        {(queryResult || analysisResult) && (
          <ResultsPanel
            queryResult={queryResult}
            analysisResult={analysisResult}
            onClose={() => {
              setQueryResult(null);
              setAnalysisResult(null);
            }}
          />
        )}
      </div>
    </div>
  );
}
