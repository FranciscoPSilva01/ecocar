import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Upload, FileJson, X, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import type { PolygonAnalysisResult } from "@shared/schema";

interface FileUploaderProps {
  onAnalysisResult: (result: PolygonAnalysisResult) => void;
}

export function FileUploader({ onAnalysisResult }: FileUploaderProps) {
  const { toast } = useToast();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append("file", file);
      
      const response = await fetch("/api/analyze/polygon", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error("Upload failed");
      }

      return response.json() as Promise<PolygonAnalysisResult>;
    },
    onSuccess: (data) => {
      onAnalysisResult(data);
      toast({
        title: "Análise concluída",
        description: `${data.summary.totalIntersectedProperties} imóvel(is) intersectado(s)`,
      });
      setSelectedFile(null);
    },
    onError: () => {
      toast({
        title: "Erro no upload",
        description: "Não foi possível processar o arquivo. Verifique o formato.",
        variant: "destructive",
      });
    },
  });

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      validateAndSetFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    
    const file = e.dataTransfer.files[0];
    if (file) {
      validateAndSetFile(file);
    }
  };

  const validateAndSetFile = (file: File) => {
    const validExtensions = [".geojson", ".json", ".kml", ".zip"];
    const extension = file.name.toLowerCase().slice(file.name.lastIndexOf("."));
    
    if (!validExtensions.includes(extension)) {
      toast({
        title: "Formato inválido",
        description: "Por favor, envie um arquivo GeoJSON, KML ou Shapefile (ZIP)",
        variant: "destructive",
      });
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      toast({
        title: "Arquivo muito grande",
        description: "O arquivo deve ter no máximo 10MB",
        variant: "destructive",
      });
      return;
    }

    setSelectedFile(file);
  };

  const handleUpload = () => {
    if (selectedFile) {
      uploadMutation.mutate(selectedFile);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  return (
    <div className="space-y-4">
      {/* Drop Zone */}
      <Card
        className={`border-2 border-dashed p-8 text-center transition-colors ${
          isDragging ? "border-primary bg-accent" : "border-border"
        }`}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
      >
        <div className="flex flex-col items-center gap-4">
          <div className="rounded-full bg-accent p-4">
            <Upload className="w-8 h-8 text-primary" />
          </div>
          
          <div className="space-y-2">
            <p className="text-sm font-medium">
              Arraste e solte seu arquivo aqui
            </p>
            <p className="text-xs text-muted-foreground">
              ou
            </p>
            <label htmlFor="file-upload">
              <Button type="button" variant="outline" size="sm" asChild>
                <span>
                  Selecionar Arquivo
                  <input
                    id="file-upload"
                    type="file"
                    className="hidden"
                    accept=".geojson,.json,.kml,.zip"
                    onChange={handleFileSelect}
                    data-testid="input-file-upload"
                  />
                </span>
              </Button>
            </label>
          </div>

          <p className="text-xs text-muted-foreground">
            GeoJSON, KML ou Shapefile (ZIP) - Máx. 10MB
          </p>
        </div>
      </Card>

      {/* Selected File */}
      {selectedFile && (
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <FileJson className="w-5 h-5 text-primary" />
              <div>
                <p className="text-sm font-medium">{selectedFile.name}</p>
                <p className="text-xs text-muted-foreground">
                  {(selectedFile.size / 1024).toFixed(2)} KB
                </p>
              </div>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSelectedFile(null)}
              disabled={uploadMutation.isPending}
            >
              <X className="w-4 h-4" />
            </Button>
          </div>
        </Card>
      )}

      {/* Upload Button */}
      {selectedFile && (
        <Button
          className="w-full"
          onClick={handleUpload}
          disabled={uploadMutation.isPending}
          data-testid="button-upload-analyze"
        >
          {uploadMutation.isPending ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              Analisando...
            </>
          ) : (
            <>
              <Upload className="w-4 h-4 mr-2" />
              Fazer Upload e Analisar
            </>
          )}
        </Button>
      )}
    </div>
  );
}
