import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MapPin, Maximize2, Trees, Droplets } from "lucide-react";

interface MetricCardsProps {
  totalProperties: number;
  totalArea: number;
  totalRLArea: number;
  totalAPPArea: number;
  isAnalysis?: boolean;
}

export function MetricCards({
  totalProperties,
  totalArea,
  totalRLArea,
  totalAPPArea,
  isAnalysis = false,
}: MetricCardsProps) {
  const metrics = [
    {
      title: isAnalysis ? "Imóveis Intersectados" : "Imóveis Encontrados",
      value: totalProperties.toString(),
      icon: MapPin,
      color: "text-blue-600",
    },
    {
      title: isAnalysis ? "Área de Sobreposição" : "Área Total",
      value: `${totalArea.toFixed(2)} ha`,
      icon: Maximize2,
      color: "text-purple-600",
    },
    {
      title: isAnalysis ? "RL Afetada" : "Área de RL",
      value: `${totalRLArea.toFixed(2)} ha`,
      icon: Trees,
      color: "text-green-600",
    },
    {
      title: isAnalysis ? "APP Afetada" : "Área de APP",
      value: `${totalAPPArea.toFixed(2)} ha`,
      icon: Droplets,
      color: "text-cyan-600",
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" data-testid="metric-cards">
      {metrics.map((metric, index) => (
        <Card key={index} className="hover-elevate">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {metric.title}
            </CardTitle>
            <metric.icon className={`h-4 w-4 ${metric.color}`} />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-medium" data-testid={`metric-value-${index}`}>
              {metric.value}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
