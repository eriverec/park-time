import { useState } from "react";
import { Calculator, Clock3 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import {
  formatDurationHuman,
  formatEcuadorTime,
  formatUSD,
} from "@/lib/ecuador-time";
import {
  buildCostProjections,
  calculateParkingStatus,
  type ParkingRatePreset,
} from "@/lib/parking";

interface CostSimulatorProps {
  baseStartTimeMs: number;
  isLiveSession: boolean;
  rate: ParkingRatePreset;
}

export function CostSimulator({
  baseStartTimeMs,
  isLiveSession,
  rate,
}: CostSimulatorProps) {
  const [simHours, setSimHours] = useState(3);
  const [simMinutes, setSimMinutes] = useState(15);

  const projections = buildCostProjections(baseStartTimeMs, rate);

  const simDurationMs = Math.max(0, (simHours * 60 + simMinutes) * 60_000);
  const simExitMs = baseStartTimeMs + simDurationMs;
  const simResult = calculateParkingStatus(baseStartTimeMs, simExitMs, rate);

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center gap-2">
          <Calculator className="size-4 text-muted-foreground" />
          Proyección y simulador
        </CardTitle>
        <CardDescription>
          {isLiveSession
            ? `Calculado desde tu entrada a las ${formatEcuadorTime(baseStartTimeMs)} EC.`
            : `Referencia si entraras ahora (${formatEcuadorTime(baseStartTimeMs)} EC).`}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* Simulador interactivo de duración */}
        <div className="rounded-xl border border-border bg-muted/35 p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-foreground">
              ¿Cuánto pagaré si me quedo...?
            </span>
            <span className="font-mono text-xs text-muted-foreground flex items-center gap-1">
              <Clock3 className="size-3" />
              Salida ~{formatEcuadorTime(simExitMs)} EC
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="sim-hours" className="text-[11px] text-muted-foreground">
                Horas
              </Label>
              <Input
                id="sim-hours"
                type="number"
                min={0}
                max={48}
                value={simHours}
                onChange={(e) =>
                  setSimHours(Math.max(0, parseInt(e.target.value, 10) || 0))
                }
                className="font-mono bg-background"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="sim-mins" className="text-[11px] text-muted-foreground">
                Minutos
              </Label>
              <Input
                id="sim-mins"
                type="number"
                min={0}
                max={59}
                step={5}
                value={simMinutes}
                onChange={(e) =>
                  setSimMinutes(
                    Math.max(0, Math.min(59, parseInt(e.target.value, 10) || 0))
                  )
                }
                className="font-mono bg-background"
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg bg-background border border-border/80 px-3 py-2.5">
            <div className="text-xs text-muted-foreground">
              Total estimado ({formatDurationHuman(simDurationMs)})
            </div>
            <div className="font-mono text-lg font-bold tabular-nums">
              {formatUSD(simResult.currentCost)}
            </div>
          </div>
        </div>

        <Separator />

        {/* Tabla de saltos de tarifa */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
            <span>Tramo / Hora límite (EC)</span>
            <span>Tarifa</span>
          </div>

          <div className="divide-y divide-border rounded-xl border border-border overflow-hidden">
            {projections.map((step) => (
              <div
                key={step.label}
                className="flex items-center justify-between px-3.5 py-2.5 bg-card hover:bg-muted/30 transition-colors"
              >
                <div className="flex flex-col">
                  <span className="text-sm font-medium">{step.label}</span>
                  <span className="font-mono text-xs text-muted-foreground">
                    Hasta las {formatEcuadorTime(step.exitTimeMs)} EC
                  </span>
                </div>
                {step.isFree ? (
                  <Badge variant="success" className="font-mono">
                    GRATIS
                  </Badge>
                ) : (
                  <span className="font-mono text-sm font-semibold tabular-nums">
                    {formatUSD(step.cost)}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
