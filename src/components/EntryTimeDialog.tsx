import { useState } from "react";
import { Clock, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  formatDurationHuman,
  formatEcuadorTime,
  getEcuadorDateParts,
  parseEcuadorDateTime,
} from "@/lib/ecuador-time";

interface EntryTimeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialMs: number;
  nowMs: number;
  mode: "start" | "edit";
  onConfirm: (startTimeMs: number) => void;
}

const QUICK_OFFSETS = [
  { label: "Ahora", minutes: 0 },
  { label: "-5 min", minutes: 5 },
  { label: "-15 min", minutes: 15 },
  { label: "-30 min", minutes: 30 },
  { label: "-1 hora", minutes: 60 },
  { label: "-2 horas", minutes: 120 },
];

function EntryTimeForm({
  initialMs,
  nowMs,
  mode,
  onClose,
  onConfirm,
}: {
  initialMs: number;
  nowMs: number;
  mode: "start" | "edit";
  onClose: () => void;
  onConfirm: (startTimeMs: number) => void;
}) {
  const initialParts = getEcuadorDateParts(initialMs);
  const [dateStr, setDateStr] = useState(initialParts.date);
  const [timeStr, setTimeStr] = useState(initialParts.time);
  const [error, setError] = useState<string | null>(null);

  const applyOffset = (minutesAgo: number) => {
    const targetMs = Date.now() - minutesAgo * 60_000;
    const parts = getEcuadorDateParts(targetMs);
    setDateStr(parts.date);
    setTimeStr(parts.time);
    setError(null);
  };

  const parsedMs = parseEcuadorDateTime(dateStr, timeStr);
  const previewElapsedMs =
    parsedMs !== null ? Math.max(0, nowMs - parsedMs) : null;

  const handleSave = () => {
    const currentNow = Date.now();
    if (parsedMs === null) {
      setError("Ingresa una fecha y hora válidas.");
      return;
    }
    if (parsedMs > currentNow + 60_000) {
      setError("La hora de entrada no puede estar en el futuro.");
      return;
    }
    onConfirm(Math.min(parsedMs, currentNow));
    onClose();
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <Clock className="size-4 text-muted-foreground" />
          {mode === "start"
            ? "Registrar hora de entrada"
            : "Editar hora de entrada"}
        </DialogTitle>
        <DialogDescription>
          Hora exacta en zona horaria de Ecuador (UTC-5 · America/Guayaquil).
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-4">
        <div className="space-y-2">
          <Label className="text-muted-foreground">Atajos rápidos</Label>
          <div className="grid grid-cols-3 gap-1.5">
            {QUICK_OFFSETS.map((item) => (
              <Button
                key={item.label}
                type="button"
                variant="outline"
                size="sm"
                onClick={() => applyOffset(item.minutes)}
                className="font-mono text-xs"
              >
                {item.label}
              </Button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="entry-date">Fecha (EC)</Label>
            <Input
              id="entry-date"
              type="date"
              value={dateStr}
              onChange={(e) => {
                setDateStr(e.target.value);
                setError(null);
              }}
              className="font-mono"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="entry-time">Hora (EC)</Label>
            <Input
              id="entry-time"
              type="time"
              value={timeStr}
              onChange={(e) => {
                setTimeStr(e.target.value);
                setError(null);
              }}
              className="font-mono"
            />
          </div>
        </div>

        {parsedMs !== null && !error && (
          <div className="rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-xs text-muted-foreground flex items-center justify-between">
            <span>
              Entrada:{" "}
              <strong className="font-mono text-foreground">
                {formatEcuadorTime(parsedMs)} EC
              </strong>
            </span>
            <span>
              Transcurrido:{" "}
              <strong className="font-mono text-foreground">
                {previewElapsedMs !== null
                  ? formatDurationHuman(previewElapsedMs)
                  : "—"}
              </strong>
            </span>
          </div>
        )}

        {error && (
          <p className="text-xs font-medium text-destructive">{error}</p>
        )}
      </div>

      <DialogFooter className="pt-1">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => applyOffset(0)}
          className="sm:mr-auto text-muted-foreground"
        >
          <RotateCcw className="size-3.5" />
          Usar ahora
        </Button>
        <Button type="button" variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="button" onClick={handleSave}>
          {mode === "start" ? "Iniciar contador" : "Guardar hora"}
        </Button>
      </DialogFooter>
    </>
  );
}

export function EntryTimeDialog({
  open,
  onOpenChange,
  initialMs,
  nowMs,
  mode,
  onConfirm,
}: EntryTimeDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {open && (
          <EntryTimeForm
            key={`${mode}-${initialMs}`}
            initialMs={initialMs}
            nowMs={nowMs}
            mode={mode}
            onClose={() => onOpenChange(false)}
            onConfirm={onConfirm}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
