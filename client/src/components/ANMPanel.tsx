import { useState, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Pencil, Upload, Download, Trash2, RotateCcw } from "lucide-react";
import type { Feature, Polygon } from "geojson";

interface ANMPanelProps {
  onPolygonDrawn: (polygon: Feature<Polygon>) => void;
  drawnPolygon: Feature<Polygon> | null;
  onClearPolygon: () => void;
  isDrawing: boolean;
  onStartDrawing: () => void;
  onStopDrawing: () => void;
}

export function ANMPanel({
  onPolygonDrawn,
  drawnPolygon,
  onClearPolygon,
  isDrawing,
  onStartDrawing,
  onStopDrawing,
}: ANMPanelProps) {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [vertices, setVertices] = useState<Array<{ lat: number; lng: number }>>([]);

  const adjustToOrthogonal = (coords: Array<[number, number]>): Array<[number, number]> => {
    if (coords.length < 3) return coords;
    
    const inputCoords = coords[0][0] === coords[coords.length - 1][0] && 
                        coords[0][1] === coords[coords.length - 1][1]
      ? coords.slice(0, -1)
      : coords;
    
    const first: [number, number] = [inputCoords[0][0], inputCoords[0][1]];
    const adjusted: Array<[number, number]> = [first];
    
    for (let i = 1; i < inputCoords.length; i++) {
      const prev = adjusted[adjusted.length - 1];
      const curr = inputCoords[i];
      
      const dx = curr[0] - prev[0];
      const dy = curr[1] - prev[1];
      
      let newPoint: [number, number];
      if (Math.abs(dx) > Math.abs(dy)) {
        newPoint = [curr[0], prev[1]];
      } else {
        newPoint = [prev[0], curr[1]];
      }
      
      adjusted.push(newPoint);
    }
    
    const last = adjusted[adjusted.length - 1];
    
    if (last[0] !== first[0] || last[1] !== first[1]) {
      if (last[0] !== first[0] && last[1] !== first[1]) {
        const dx = first[0] - last[0];
        const dy = first[1] - last[1];
        if (Math.abs(dx) > Math.abs(dy)) {
          adjusted.push([first[0], last[1]]);
        } else {
          adjusted.push([last[0], first[1]]);
        }
      }
      adjusted.push([first[0], first[1]]);
    }
    
    return adjusted;
  };

  const handleKMLUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const parser = new DOMParser();
      const kml = parser.parseFromString(text, "text/xml");
      
      const coordinates = kml.querySelector("coordinates");
      if (!coordinates) {
        toast({
          title: "Erro",
          description: "Arquivo KML não contém coordenadas válidas",
          variant: "destructive",
        });
        return;
      }

      const coordText = coordinates.textContent?.trim() || "";
      const points = coordText.split(/\s+/).filter(Boolean);
      
      const coords: Array<[number, number]> = points.map(point => {
        const parts = point.split(",").map(parseFloat);
        return [parts[0], parts[1]] as [number, number];
      }).filter(coord => !isNaN(coord[0]) && !isNaN(coord[1]));

      if (coords.length < 3) {
        toast({
          title: "Erro",
          description: "Polígono precisa ter pelo menos 3 vértices",
          variant: "destructive",
        });
        return;
      }

      const adjustedCoords = adjustToOrthogonal(coords);
      
      const polygon: Feature<Polygon> = {
        type: "Feature",
        geometry: {
          type: "Polygon",
          coordinates: [adjustedCoords],
        },
        properties: {
          name: file.name.replace(/\.kml$/i, ""),
          source: "kml_adjusted",
        },
      };

      onPolygonDrawn(polygon);
      setVertices(adjustedCoords.map(([lng, lat]) => ({ lat, lng })));
      
      toast({
        title: "Sucesso",
        description: `Polígono ajustado para padrão ANM (${adjustedCoords.length - 1} vértices)`,
      });
    } catch (error) {
      toast({
        title: "Erro",
        description: "Erro ao processar arquivo KML",
        variant: "destructive",
      });
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const decimalToDMS = (decimal: number, isLat: boolean): string => {
    const absolute = Math.abs(decimal);
    const degrees = Math.floor(absolute);
    const minutesDecimal = (absolute - degrees) * 60;
    const minutes = Math.floor(minutesDecimal);
    const seconds = ((minutesDecimal - minutes) * 60).toFixed(2);
    
    const direction = isLat 
      ? (decimal >= 0 ? "N" : "S")
      : (decimal >= 0 ? "E" : "W");
    
    return `${degrees}°${minutes}'${seconds}"${direction}`;
  };

  const decimalToANMFormat = (decimal: number): string => {
    const sign = decimal < 0 ? "-" : "+";
    const absDecimal = Math.abs(decimal);
    const degrees = Math.floor(absDecimal);
    const minutesFloat = (absDecimal - degrees) * 60;
    const minutes = Math.floor(minutesFloat);
    const secondsFloat = (minutesFloat - minutes) * 60;
    const secondsInt = Math.floor(secondsFloat);
    const milliseconds = Math.round((secondsFloat - secondsInt) * 1000);
    
    const degStr = degrees.toString().padStart(3, "0");
    const minStr = minutes.toString().padStart(2, "0");
    const secStr = secondsInt.toString().padStart(2, "0");
    const msStr = milliseconds.toString().padStart(3, "0");
    
    return `${sign};${degStr};${minStr};${secStr};${msStr}`;
  };

  const exportToCSV = () => {
    if (!drawnPolygon) {
      toast({
        title: "Erro",
        description: "Nenhum polígono para exportar",
        variant: "destructive",
      });
      return;
    }

    const coords = drawnPolygon.geometry.coordinates[0];
    
    let csv = "";
    
    for (let i = 0; i < coords.length - 1; i++) {
      const [lng, lat] = coords[i];
      const latANM = decimalToANMFormat(lat);
      const lngANM = decimalToANMFormat(lng);
      csv += `${latANM};${lngANM}\n`;
    }
    
    const [firstLng, firstLat] = coords[0];
    const firstLatANM = decimalToANMFormat(firstLat);
    const firstLngANM = decimalToANMFormat(firstLng);
    csv += `${firstLatANM};${firstLngANM}\n`;

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "coordenadas_anm.csv";
    link.click();
    URL.revokeObjectURL(link.href);

    toast({
      title: "Sucesso",
      description: "Coordenadas exportadas no padrão ANM",
    });
  };

  const handleDrawClick = () => {
    if (isDrawing) {
      onStopDrawing();
    } else {
      onStartDrawing();
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Pencil className="h-4 w-4" />
            Desenhar Requerimento ANM
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Desenhe polígonos ortogonais (90°) seguindo o padrão ANM com lados Norte-Sul e Leste-Oeste.
          </p>

          <div className="flex flex-col gap-2">
            <Button
              onClick={handleDrawClick}
              variant={isDrawing ? "destructive" : "default"}
              className="w-full"
              data-testid="button-draw-anm"
            >
              <Pencil className="h-4 w-4 mr-2" />
              {isDrawing ? "Parar Desenho" : "Iniciar Desenho Ortogonal"}
            </Button>

            {isDrawing && (
              <p className="text-xs text-muted-foreground text-center">
                Clique no mapa para adicionar vértices. Os lados serão automaticamente ajustados para 90°.
              </p>
            )}
          </div>

          <div className="border-t pt-4">
            <Label className="text-sm font-medium">Importar KML</Label>
            <p className="text-xs text-muted-foreground mb-2">
              Faça upload de um KML e o sistema ajustará os vértices para 90°
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".kml"
              onChange={handleKMLUpload}
              className="hidden"
              data-testid="input-kml-upload"
            />
            <Button
              variant="outline"
              className="w-full"
              onClick={() => fileInputRef.current?.click()}
              data-testid="button-upload-kml"
            >
              <Upload className="h-4 w-4 mr-2" />
              Carregar KML
            </Button>
          </div>

          {drawnPolygon && (
            <div className="border-t pt-4 space-y-3">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-medium">Polígono Atual</Label>
                <span className="text-xs text-muted-foreground">
                  {drawnPolygon.geometry.coordinates[0].length - 1} vértices
                </span>
              </div>

              <div className="max-h-32 overflow-y-auto border rounded p-2 bg-muted/50">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-muted-foreground">
                      <th className="text-left">V</th>
                      <th className="text-right">Lat</th>
                      <th className="text-right">Lng</th>
                    </tr>
                  </thead>
                  <tbody>
                    {drawnPolygon.geometry.coordinates[0].slice(0, -1).map((coord, i) => (
                      <tr key={i}>
                        <td>{i + 1}</td>
                        <td className="text-right">{coord[1].toFixed(5)}</td>
                        <td className="text-right">{coord[0].toFixed(5)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  onClick={exportToCSV}
                  data-testid="button-export-csv"
                >
                  <Download className="h-4 w-4 mr-1" />
                  Exportar CSV
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onClearPolygon}
                  data-testid="button-clear-polygon"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
