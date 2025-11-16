import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import type { CARQueryResult, PolygonAnalysisResult } from "@shared/schema";

interface DataTableProps {
  queryResult?: CARQueryResult;
  analysisResult?: PolygonAnalysisResult;
}

export function DataTable({ queryResult, analysisResult }: DataTableProps) {
  if (queryResult) {
    return (
      <div className="rounded-lg border border-border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Código CAR</TableHead>
              <TableHead>Município</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead className="text-right">Área (ha)</TableHead>
              <TableHead className="text-right">RL (ha)</TableHead>
              <TableHead className="text-right">APP (ha)</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {!Array.isArray(queryResult.properties) || queryResult.properties.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                  Nenhum imóvel encontrado
                </TableCell>
              </TableRow>
            ) : (
              queryResult.properties.map((property) => {
                const legalReserves = Array.isArray(queryResult.legalReserves) ? queryResult.legalReserves : [];
                const allApps = Array.isArray(queryResult.apps) ? queryResult.apps : [];
                const rl = legalReserves.find(r => r.propertyId === property.id);
                const apps = allApps.filter(a => a.propertyId === property.id);
                const totalAppArea = apps.reduce((sum, app) => sum + app.area, 0);

                return (
                  <TableRow key={property.id} data-testid={`table-row-${property.id}`}>
                    <TableCell className="font-mono text-sm">{property.carCode}</TableCell>
                    <TableCell>{property.municipality}</TableCell>
                    <TableCell>{property.state}</TableCell>
                    <TableCell className="text-right">{property.area.toFixed(2)}</TableCell>
                    <TableCell className="text-right">{rl ? rl.area.toFixed(2) : "-"}</TableCell>
                    <TableCell className="text-right">{totalAppArea > 0 ? totalAppArea.toFixed(2) : "-"}</TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          property.status === "active"
                            ? "default"
                            : property.status === "pending"
                            ? "secondary"
                            : "destructive"
                        }
                      >
                        {property.status === "active" ? "Ativo" : property.status === "pending" ? "Pendente" : "Cancelado"}
                      </Badge>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    );
  }

  if (analysisResult) {
    return (
      <div className="rounded-lg border border-border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Código CAR</TableHead>
              <TableHead>Município</TableHead>
              <TableHead className="text-right">Sobreposição (ha)</TableHead>
              <TableHead className="text-right">% Sobreposição</TableHead>
              <TableHead className="text-right">RL Afetada (ha)</TableHead>
              <TableHead className="text-right">APP Afetada (ha)</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {!Array.isArray(analysisResult.intersections) || analysisResult.intersections.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                  Nenhuma interseção encontrada
                </TableCell>
              </TableRow>
            ) : (
              analysisResult.intersections.map((intersection) => (
                <TableRow key={intersection.property.id} data-testid={`table-row-${intersection.property.id}`}>
                  <TableCell className="font-mono text-sm">{intersection.property.carCode}</TableCell>
                  <TableCell>{intersection.property.municipality}</TableCell>
                  <TableCell className="text-right">{intersection.overlapArea.toFixed(2)}</TableCell>
                  <TableCell className="text-right">{intersection.percentageOverlap.toFixed(1)}%</TableCell>
                  <TableCell className="text-right">{intersection.rlAffected.toFixed(2)}</TableCell>
                  <TableCell className="text-right">{intersection.appAffected.toFixed(2)}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    );
  }

  return null;
}
