import { formatDurationHuman, formatUSD } from "./ecuador-time";

export type BillingMode = "ceil" | "proportional";

export interface ParkingRatePreset {
  id: string;
  name: string;
  freeMinutes: number;
  ratePerBlock: number;
  blockMinutes: number;
  billingMode: BillingMode;
  maxDailyFee: number | null;
  alertBeforeFreeEndsMinutes: number;
}

export interface ActiveParkingSession {
  startTimeMs: number;
  presetId: string;
  note: string;
}

export interface ParkingHistoryItem {
  id: string;
  startTimeMs: number;
  endTimeMs: number;
  durationMs: number;
  totalCost: number;
  presetName: string;
  rateSummary: string;
  note: string;
}

export type ParkingPhase = "free" | "warning" | "billing";

export interface ParkingCalculation {
  phase: ParkingPhase;
  elapsedMs: number;
  freeMs: number;
  remainingFreeMs: number;
  freeProgressPercent: number;
  billableMs: number;
  freeEndsAtMs: number;
  currentCost: number;
  billedBlocks: number;
  isCapped: boolean;
  nextChargeAtMs: number | null;
  msUntilNextCharge: number | null;
  nextChargeCost: number | null;
}

export interface ProjectionStep {
  label: string;
  exitTimeMs: number;
  durationMs: number;
  cost: number;
  isFree: boolean;
}

export const DEFAULT_PRESETS: ParkingRatePreset[] = [
  {
    id: "mall-estandar",
    name: "Centro Comercial (2h gratis)",
    freeMinutes: 120,
    ratePerBlock: 0.5,
    blockMinutes: 60,
    billingMode: "ceil",
    maxDailyFee: null,
    alertBeforeFreeEndsMinutes: 15,
  },
  {
    id: "tarifa-hora",
    name: "Parqueadero Privado ($1/h)",
    freeMinutes: 0,
    ratePerBlock: 1.0,
    blockMinutes: 60,
    billingMode: "ceil",
    maxDailyFee: 6.0,
    alertBeforeFreeEndsMinutes: 10,
  },
  {
    id: "visita-rapida",
    name: "Fracción 30 min (30m gratis)",
    freeMinutes: 30,
    ratePerBlock: 0.5,
    blockMinutes: 30,
    billingMode: "ceil",
    maxDailyFee: null,
    alertBeforeFreeEndsMinutes: 10,
  },
];

export function summarizeRate(rate: ParkingRatePreset): string {
  const freeLabel =
    rate.freeMinutes > 0
      ? `${formatDurationHuman(rate.freeMinutes * 60_000)} gratis`
      : "Sin tiempo gratis";

  const blockLabel =
    rate.blockMinutes === 60
      ? "hora"
      : rate.blockMinutes === 30
        ? "30 min"
        : `${rate.blockMinutes} min`;

  const modeLabel = rate.billingMode === "ceil" ? "o fracción" : "proporcional";
  const capLabel =
    rate.maxDailyFee !== null ? ` · tope ${formatUSD(rate.maxDailyFee)}` : "";

  return `${freeLabel} · luego ${formatUSD(rate.ratePerBlock)}/${blockLabel} (${modeLabel})${capLabel}`;
}

export function calculateParkingStatus(
  startTimeMs: number,
  nowMs: number,
  rate: ParkingRatePreset
): ParkingCalculation {
  const elapsedMs = Math.max(0, nowMs - startTimeMs);
  const freeMs = Math.max(0, rate.freeMinutes) * 60_000;
  const blockMs = Math.max(1, rate.blockMinutes) * 60_000;
  const alertWindowMs = Math.max(0, rate.alertBeforeFreeEndsMinutes) * 60_000;
  const freeEndsAtMs = startTimeMs + freeMs;
  const remainingFreeMs = Math.max(0, freeMs - elapsedMs);
  const billableMs = Math.max(0, elapsedMs - freeMs);

  const freeProgressPercent =
    freeMs > 0 ? Math.min(100, (elapsedMs / freeMs) * 100) : 100;

  let phase: ParkingPhase;
  if (freeMs > 0 && elapsedMs < freeMs) {
    phase = remainingFreeMs <= alertWindowMs ? "warning" : "free";
  } else {
    phase = "billing";
  }

  let billedBlocks = 0;
  let rawCost = 0;

  if (billableMs > 0) {
    if (rate.billingMode === "ceil") {
      billedBlocks = Math.ceil(billableMs / blockMs);
      rawCost = billedBlocks * rate.ratePerBlock;
    } else {
      billedBlocks = billableMs / blockMs;
      rawCost = billedBlocks * rate.ratePerBlock;
    }
  }

  const hasCap = rate.maxDailyFee !== null && rate.maxDailyFee >= 0;
  const isCapped = hasCap && rawCost >= (rate.maxDailyFee as number);
  const cappedCost = hasCap
    ? Math.min(rawCost, rate.maxDailyFee as number)
    : rawCost;
  const currentCost = Math.round(cappedCost * 100) / 100;

  let nextChargeAtMs: number | null = null;
  let msUntilNextCharge: number | null = null;
  let nextChargeCost: number | null = null;

  if (!isCapped && rate.ratePerBlock > 0) {
    if (freeMs > 0 && elapsedMs < freeMs) {
      nextChargeAtMs = freeEndsAtMs;
      msUntilNextCharge = Math.max(0, freeEndsAtMs - nowMs);
      const upcomingRaw =
        rate.billingMode === "ceil" ? rate.ratePerBlock : 0;
      nextChargeCost = hasCap
        ? Math.min(upcomingRaw, rate.maxDailyFee as number)
        : upcomingRaw;
    } else if (rate.billingMode === "ceil") {
      const nextBlockIndex = billedBlocks + 1;
      nextChargeAtMs = freeEndsAtMs + billedBlocks * blockMs;
      // Si acaba de entrar en billableMs === 0 (ej. freeMinutes === 0 y elapsed === 0)
      if (billableMs === 0) {
        nextChargeAtMs = startTimeMs;
      }
      msUntilNextCharge = Math.max(0, nextChargeAtMs - nowMs);
      const upcomingRaw = nextBlockIndex * rate.ratePerBlock;
      nextChargeCost =
        Math.round(
          (hasCap ? Math.min(upcomingRaw, rate.maxDailyFee as number) : upcomingRaw) *
            100
        ) / 100;
    }
  }

  return {
    phase,
    elapsedMs,
    freeMs,
    remainingFreeMs,
    freeProgressPercent,
    billableMs,
    freeEndsAtMs,
    currentCost,
    billedBlocks,
    isCapped,
    nextChargeAtMs,
    msUntilNextCharge,
    nextChargeCost,
  };
}

export function buildCostProjections(
  startTimeMs: number,
  rate: ParkingRatePreset
): ProjectionStep[] {
  const freeMs = Math.max(0, rate.freeMinutes) * 60_000;
  const blockMs = Math.max(1, rate.blockMinutes) * 60_000;
  const steps: ProjectionStep[] = [];

  if (freeMs > 0) {
    steps.push({
      label: "Límite gratis",
      exitTimeMs: startTimeMs + freeMs,
      durationMs: freeMs,
      cost: 0,
      isFree: true,
    });
  }

  for (let i = 1; i <= 5; i++) {
    const durationMs = freeMs + i * blockMs;
    const calc = calculateParkingStatus(
      startTimeMs,
      startTimeMs + durationMs - 1000, // último segundo dentro del bloque i
      rate
    );
    steps.push({
      label: `Hasta ${formatDurationHuman(durationMs)}`,
      exitTimeMs: startTimeMs + durationMs,
      durationMs,
      cost: calc.currentCost,
      isFree: calc.currentCost === 0,
    });
  }

  return steps;
}
