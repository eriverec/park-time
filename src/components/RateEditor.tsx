import { Plus, RotateCcw, SlidersHorizontal, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import {
  summarizeRate,
  type BillingMode,
  type ParkingRatePreset,
} from "@/lib/parking";

interface RateEditorProps {
  presets: ParkingRatePreset[];
  activePreset: ParkingRatePreset;
  onSelectPreset: (id: string) => void;
  onUpdatePreset: (updated: ParkingRatePreset) => void;
  onCreatePreset: () => void;
  onDeletePreset: (id: string) => void;
  onResetDefaults: () => void;
}

const FREE_QUICK_OPTIONS = [
  { label: "0 min", minutes: 0 },
  { label: "30 min", minutes: 30 },
  { label: "1 h", minutes: 60 },
  { label: "2 h", minutes: 120 },
  { label: "3 h", minutes: 180 },
];

const RATE_QUICK_OPTIONS = [0.25, 0.5, 0.75, 1.0, 1.5, 2.0];
const BLOCK_QUICK_OPTIONS = [15, 30, 60];

export function RateEditor({
  presets,
  activePreset,
  onSelectPreset,
  onUpdatePreset,
  onCreatePreset,
  onDeletePreset,
  onResetDefaults,
}: RateEditorProps) {
  const freeHours = Math.floor(activePreset.freeMinutes / 60);
  const freeRemainderMinutes = activePreset.freeMinutes % 60;

  const patch = (partial: Partial<ParkingRatePreset>) => {
    onUpdatePreset({ ...activePreset, ...partial });
  };

  const handleFreeTimeChange = (hours: number, minutes: number) => {
    const safeHours = Math.max(0, Math.min(24, Number.isFinite(hours) ? hours : 0));
    const safeMins = Math.max(0, Math.min(59, Number.isFinite(minutes) ? minutes : 0));
    patch({ freeMinutes: safeHours * 60 + safeMins });
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <SlidersHorizontal className="size-4 text-muted-foreground" />
              Tarifas y tiempos editables
            </CardTitle>
            <CardDescription className="mt-1">
              Los cambios se guardan en tu navegador y recalculan el cobro al
              instante.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onResetDefaults}
            title="Restaurar tarifas predeterminadas"
            className="text-xs text-muted-foreground"
          >
            <RotateCcw className="size-3.5" />
            Restaurar
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* Selector de perfil + crear/eliminar */}
        <div className="space-y-2">
          <Label htmlFor="preset-select">Perfil de parqueadero</Label>
          <div className="flex items-center gap-2">
            <Select value={activePreset.id} onValueChange={onSelectPreset}>
              <SelectTrigger id="preset-select" className="flex-1">
                <SelectValue placeholder="Elige una tarifa" />
              </SelectTrigger>
              <SelectContent>
                {presets.map((preset) => (
                  <SelectItem key={preset.id} value={preset.id}>
                    {preset.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={onCreatePreset}
              title="Crear nueva tarifa"
              aria-label="Crear nueva tarifa"
            >
              <Plus className="size-4" />
            </Button>
            {presets.length > 1 && (
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => onDeletePreset(activePreset.id)}
                title="Eliminar esta tarifa"
                aria-label="Eliminar esta tarifa"
                className="text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="size-4" />
              </Button>
            )}
          </div>
        </div>

        {/* Nombre del perfil */}
        <div className="space-y-1.5">
          <Label htmlFor="preset-name">Nombre</Label>
          <Input
            id="preset-name"
            value={activePreset.name}
            onChange={(e) => patch({ name: e.target.value })}
            placeholder="Ej. Mall del Sol, Quicentro, Oficina..."
          />
        </div>

        <Separator />

        {/* Tiempo gratis editable */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <Label>Tiempo gratis inicial</Label>
            <span className="font-mono text-xs text-muted-foreground">
              {activePreset.freeMinutes} min totales
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="free-hours" className="text-[11px] text-muted-foreground">
                Horas
              </Label>
              <Input
                id="free-hours"
                type="number"
                min={0}
                max={24}
                step={1}
                value={freeHours}
                onChange={(e) =>
                  handleFreeTimeChange(Number(e.target.value), freeRemainderMinutes)
                }
                className="font-mono"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="free-mins" className="text-[11px] text-muted-foreground">
                Minutos
              </Label>
              <Input
                id="free-mins"
                type="number"
                min={0}
                max={59}
                step={5}
                value={freeRemainderMinutes}
                onChange={(e) =>
                  handleFreeTimeChange(freeHours, Number(e.target.value))
                }
                className="font-mono"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {FREE_QUICK_OPTIONS.map((opt) => (
              <Button
                key={opt.minutes}
                type="button"
                size="sm"
                variant={
                  activePreset.freeMinutes === opt.minutes
                    ? "default"
                    : "outline"
                }
                onClick={() => patch({ freeMinutes: opt.minutes })}
                className="h-7 px-2.5 font-mono text-xs"
              >
                {opt.label}
              </Button>
            ))}
          </div>
        </div>

        <Separator />

        {/* Tarifa por bloque y duración del bloque */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="rate-usd">Cobro luego del tiempo gratis (USD)</Label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm text-muted-foreground">
                $
              </span>
              <Input
                id="rate-usd"
                type="number"
                min={0}
                max={100}
                step={0.05}
                value={activePreset.ratePerBlock}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  patch({
                    ratePerBlock: Number.isFinite(val) && val >= 0 ? val : 0,
                  });
                }}
                className="pl-7 font-mono"
              />
            </div>
            <div className="flex flex-wrap gap-1">
              {RATE_QUICK_OPTIONS.map((amount) => (
                <Button
                  key={amount}
                  type="button"
                  size="sm"
                  variant={
                    activePreset.ratePerBlock === amount ? "default" : "outline"
                  }
                  onClick={() => patch({ ratePerBlock: amount })}
                  className="h-7 px-2 font-mono text-[11px]"
                >
                  ${amount.toFixed(2)}
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="block-mins">Cada cuántos minutos cobra</Label>
            <div className="relative">
              <Input
                id="block-mins"
                type="number"
                min={1}
                max={1440}
                step={5}
                value={activePreset.blockMinutes}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  patch({
                    blockMinutes: Number.isFinite(val) && val >= 1 ? val : 60,
                  });
                }}
                className="pr-12 font-mono"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                min
              </span>
            </div>
            <div className="flex flex-wrap gap-1">
              {BLOCK_QUICK_OPTIONS.map((mins) => (
                <Button
                  key={mins}
                  type="button"
                  size="sm"
                  variant={
                    activePreset.blockMinutes === mins ? "default" : "outline"
                  }
                  onClick={() => patch({ blockMinutes: mins })}
                  className="h-7 px-2.5 font-mono text-[11px]"
                >
                  {mins === 60 ? "1 hora" : `${mins} min`}
                </Button>
              ))}
            </div>
          </div>
        </div>

        {/* Modo de cobro y alerta */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="billing-mode">Regla de redondeo</Label>
            <Select
              value={activePreset.billingMode}
              onValueChange={(value) =>
                patch({ billingMode: value as BillingMode })
              }
            >
              <SelectTrigger id="billing-mode">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ceil">
                  Hora / fracción iniciada (estándar EC)
                </SelectItem>
                <SelectItem value="proportional">
                  Proporcional por minuto exacto
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="alert-mins">Aviso antes de cobrar (min)</Label>
            <Input
              id="alert-mins"
              type="number"
              min={0}
              max={120}
              step={5}
              value={activePreset.alertBeforeFreeEndsMinutes}
              onChange={(e) => {
                const val = parseInt(e.target.value, 10);
                patch({
                  alertBeforeFreeEndsMinutes:
                    Number.isFinite(val) && val >= 0 ? val : 0,
                });
              }}
              className="font-mono"
            />
          </div>
        </div>

        {/* Tope máximo diario opcional */}
        <div className="rounded-lg border border-border/80 bg-muted/30 p-3 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="space-y-0.5">
              <Label htmlFor="cap-toggle" className="cursor-pointer">
                Tope máximo diario
              </Label>
              <p className="text-xs text-muted-foreground">
                Limita el costo total aunque permanezcas muchas horas.
              </p>
            </div>
            <Switch
              id="cap-toggle"
              checked={activePreset.maxDailyFee !== null}
              onCheckedChange={(checked) =>
                patch({ maxDailyFee: checked ? 5.0 : null })
              }
            />
          </div>

          {activePreset.maxDailyFee !== null && (
            <div className="relative max-w-[180px]">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm text-muted-foreground">
                $
              </span>
              <Input
                type="number"
                min={0}
                max={200}
                step={0.5}
                value={activePreset.maxDailyFee}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  patch({
                    maxDailyFee: Number.isFinite(val) && val >= 0 ? val : 0,
                  });
                }}
                className="pl-7 font-mono"
              />
            </div>
          )}
        </div>

        {/* Resumen vivo */}
        <div className="rounded-lg border border-border bg-secondary/40 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">Regla activa</span>
          <Badge variant="outline" className="font-normal text-xs py-1">
            {summarizeRate(activePreset)}
          </Badge>
        </div>
      </CardContent>
    </Card>
  );
}
