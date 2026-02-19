import { useState } from "react";
import { MapView } from "@/components/MapView";
import { QuerySidebar } from "@/components/QuerySidebar";
import { ResultsPanel } from "@/components/ResultsPanel";
import type { CARQueryResult, PolygonAnalysisResult, QueryType, MapBiomasAlert, ANMProcess } from "@shared/schema";
import type { Feature, Polygon } from "geojson";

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
  const [mapCenter, setMapCenter] = useState<[number, number]>([-5.0892, -42.8016]);
  const [mapZoom, setMapZoom] = useState(12);
  
  const [anmPolygon, setAnmPolygon] = useState<Feature<Polygon> | null>(null);
  const [isDrawingAnm, setIsDrawingAnm] = useState(false);
  const [anmDrawPoints, setAnmDrawPoints] = useState<Array<[number, number]>>([]);
  const [anmQueryResults, setAnmQueryResults] = useState<ANMProcess[]>([]);

  const handleQueryResult = (result: CARQueryResult, alerts?: MapBiomasAlert[]) => {
    setQueryResult(result);
    setAnalysisResult(null);
    setMapBiomasAlerts(alerts || []);
    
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
    
    try {
      if (result.developmentPolygon?.geometry?.coordinates?.length > 0) {
        const coords = result.developmentPolygon.geometry.coordinates[0];
        if (coords && coords.length > 0) {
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
      console.log("Map clicked at:", lat, lng);
    }
    
    if (isDrawingAnm && queryType === "anm") {
      const newPoints = [...anmDrawPoints];
      
      if (newPoints.length === 0) {
        newPoints.push([lng, lat]);
      } else {
        const lastPoint = newPoints[newPoints.length - 1];
        const dx = lng - lastPoint[0];
        const dy = lat - lastPoint[1];
        
        if (Math.abs(dx) > Math.abs(dy)) {
          newPoints.push([lng, lastPoint[1]]);
        } else {
          newPoints.push([lastPoint[0], lat]);
        }
      }
      
      setAnmDrawPoints(newPoints);
    }
  };

  const handleMapDoubleClick = (lat: number, lng: number) => {
    if (isDrawingAnm && queryType === "anm" && anmDrawPoints.length >= 2) {
      const closedCoords = [...anmDrawPoints];
      const first = closedCoords[0];
      const last = closedCoords[closedCoords.length - 1];
      
      if (last[0] !== first[0] && last[1] !== first[1]) {
        const dx = first[0] - last[0];
        const dy = first[1] - last[1];
        if (Math.abs(dx) > Math.abs(dy)) {
          closedCoords.push([first[0], last[1]]);
        } else {
          closedCoords.push([last[0], first[1]]);
        }
      }
      closedCoords.push([...first]);
      
      const polygon: Feature<Polygon> = {
        type: "Feature",
        geometry: {
          type: "Polygon",
          coordinates: [closedCoords],
        },
        properties: {
          name: "Requerimento ANM",
          source: "drawn",
        },
      };
      
      setAnmPolygon(polygon);
      setIsDrawingAnm(false);
    }
  };

  const handleStartDrawingAnm = () => {
    setIsDrawingAnm(true);
    setAnmDrawPoints([]);
    setAnmPolygon(null);
  };

  const handleStopDrawingAnm = () => {
    setIsDrawingAnm(false);
  };

  const handleAnmPolygonChange = (polygon: Feature<Polygon> | null) => {
    setAnmPolygon(polygon);
    if (polygon) {
      setAnmDrawPoints(polygon.geometry.coordinates[0].slice(0, -1) as Array<[number, number]>);
      
      try {
        const coords = polygon.geometry.coordinates[0];
        if (coords && coords.length > 0) {
          let sumLng = 0, sumLat = 0;
          for (const [lng, lat] of coords) {
            sumLng += lng;
            sumLat += lat;
          }
          const centerLat = sumLat / coords.length;
          const centerLng = sumLng / coords.length;
          setMapCenter([centerLat, centerLng]);
          setMapZoom(14);
        }
      } catch (error) {
        console.warn("Error centering map on ANM polygon:", error);
      }
    } else {
      setAnmDrawPoints([]);
    }
  };

  const handleANMQueryResult = (processes: ANMProcess[]) => {
    setAnmQueryResults(processes);
    
    if (processes.length > 0 && processes[0].geometry) {
      try {
        const coords = processes[0].geometry.geometry.coordinates[0];
        if (coords && coords.length > 0) {
          let sumLng = 0, sumLat = 0;
          for (const coord of coords) {
            sumLng += coord[0];
            sumLat += coord[1];
          }
          const centerLat = sumLat / coords.length;
          const centerLng = sumLng / coords.length;
          setMapCenter([centerLat, centerLng]);
          setMapZoom(14);
        }
      } catch (error) {
        console.warn("Error centering map on ANM query result:", error);
      }
    }
  };

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background">
      <QuerySidebar
        queryType={queryType}
        onQueryTypeChange={setQueryType}
        onQueryResult={handleQueryResult}
        onAnalysisResult={handleAnalysisResult}
        selectedLayers={selectedLayers}
        onLayersChange={setSelectedLayers}
        anmPolygon={anmPolygon}
        onAnmPolygonChange={handleAnmPolygonChange}
        isDrawingAnm={isDrawingAnm}
        onStartDrawingAnm={handleStartDrawingAnm}
        onStopDrawingAnm={handleStopDrawingAnm}
        onANMQueryResult={handleANMQueryResult}
      />

      <div className="flex flex-1 flex-col overflow-hidden">
        <div className="relative flex-1">
          <MapView
            center={mapCenter}
            zoom={mapZoom}
            queryResult={queryResult}
            analysisResult={analysisResult}
            mapBiomasAlerts={mapBiomasAlerts}
            selectedLayers={selectedLayers}
            queryType={queryType}
            onMapClick={handleMapClick}
            onMapDoubleClick={handleMapDoubleClick}
            anmPolygon={anmPolygon}
            anmDrawPoints={anmDrawPoints}
            isDrawingAnm={isDrawingAnm}
            anmQueryResults={anmQueryResults}
          />
        </div>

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
