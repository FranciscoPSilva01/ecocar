import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { MetricCards } from "@/components/MetricCards";
import { DataTable } from "@/components/DataTable";
import { X, Download } from "lucide-react";
import type { CARQueryResult, PolygonAnalysisResult } from "@shared/schema";

interface ResultsPanelProps {
  queryResult: CARQueryResult | null;
  analysisResult: PolygonAnalysisResult | null;
  onClose: () => void;
}

export function ResultsPanel({ queryResult, analysisResult, onClose }: ResultsPanelProps) {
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
      </div>
    </div>
  );
}
