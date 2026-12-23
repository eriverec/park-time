import { History, MapPin, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  formatDurationHuman,
  formatEcuadorDate,
  formatEcuadorTime,
  formatUSD,
} from "@/lib/ecuador-time";
import type { ParkingHistoryItem } from "@/lib/parking";

interface HistoryPanelProps {
  history: ParkingHistoryItem[];
  onDeleteItem: (id: string) => void;
  onClearAll: () => void;
}

export function HistoryPanel({
  history,
  onDeleteItem,
  onClearAll,
}: HistoryPanelProps) {
  const totalSpent = history.reduce((acc, item) => acc + item.totalCost, 0);

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <History className="size-4 text-muted-foreground" />
              Historial de parqueos
            </CardTitle>
            <CardDescription className="mt-1">
              Sincronizado con tu cuenta en Neon ({history.length}{" "}
              {history.length === 1 ? "registro" : "registros"}).
            </CardDescription>
          </div>
          {history.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClearAll}
              className="text-xs text-muted-foreground hover:text-destructive"
            >
              Limpiar
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {history.length > 0 && (
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-lg border border-border bg-muted/35 p-3">
              <div className="text-[11px] text-muted-foreground">
                Total acumulado
              </div>
              <div className="font-mono text-lg font-bold tabular-nums mt-0.5">
                {formatUSD(totalSpent)}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-muted/35 p-3">
              <div className="text-[11px] text-muted-foreground">
                Parqueos gratis
              </div>
              <div className="font-mono text-lg font-bold tabular-nums mt-0.5">
                {history.filter((i) => i.totalCost === 0).length} /{" "}
                {history.length}
              </div>
            </div>
          </div>
        )}

        {history.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border py-10 px-4 text-center space-y-1.5">
            <p className="text-sm font-medium text-foreground">
              Aún no hay parqueos finalizados
            </p>
            <p className="text-xs text-muted-foreground">
              Cuando termines un conteo y pulses &ldquo;Finalizar y guardar&rdquo;,
              aparecerá aquí con la hora de Ecuador y el monto pagado.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {history.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-border bg-card p-3.5 flex items-start justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-muted-foreground">
                      {formatEcuadorDate(item.startTimeMs)}
                    </span>
                    <span className="font-mono text-xs text-foreground">
                      {formatEcuadorTime(item.startTimeMs)} →{" "}
                      {formatEcuadorTime(item.endTimeMs)} EC
                    </span>
                  </div>

                  <div className="text-sm font-medium truncate">
                    {item.presetName}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span>Duración: {formatDurationHuman(item.durationMs)}</span>
                    {item.note && (
                      <span className="inline-flex items-center gap-1 text-foreground/80">
                        <MapPin className="size-3" />
                        {item.note}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-col items-end gap-2 shrink-0">
                  {item.totalCost === 0 ? (
                    <Badge variant="success" className="font-mono">
                      $0.00
                    </Badge>
                  ) : (
                    <Badge variant="secondary" className="font-mono font-semibold">
                      {formatUSD(item.totalCost)}
                    </Badge>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-7 text-muted-foreground hover:text-destructive"
                    onClick={() => onDeleteItem(item.id)}
                    aria-label="Eliminar registro"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
