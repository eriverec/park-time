import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Bell,
  BellOff,
  Calculator,
  Car,
  CheckCircle2,
  Clock,
  Cloud,
  CloudOff,
  History,
  Loader2,
  LogOut,
  MapPin,
  Pencil,
  Play,
  SlidersHorizontal,
  Square,
  User,
  X,
} from "lucide-react";
import { AuthGate } from "@/components/AuthGate";
import { CostSimulator } from "@/components/CostSimulator";
import { EntryTimeDialog } from "@/components/EntryTimeDialog";
import { HistoryPanel } from "@/components/HistoryPanel";
import { RateEditor } from "@/components/RateEditor";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  clearParkingHistory,
  createParkingHistory,
  deleteParkingHistoryItem,
  fetchParkingState,
  fetchSession,
  logoutSession,
  saveParkingState,
  type AuthUser,
  type RegistrationQuota,
} from "@/lib/api";
import {
  formatDurationHMS,
  formatDurationHuman,
  formatEcuadorDateTime,
  formatEcuadorTime,
  formatUSD,
} from "@/lib/ecuador-time";
import {
  calculateParkingStatus,
  DEFAULT_PRESETS,
  summarizeRate,
  type ActiveParkingSession,
  type ParkingHistoryItem,
  type ParkingPhase,
  type ParkingRatePreset,
} from "@/lib/parking";
import {
  loadActiveSession,
  loadHistory,
  loadPresets,
  loadSelectedPresetId,
  loadSoundAlert,
  loadTheme,
  saveActiveSession,
  saveHistory,
  savePresets,
  saveSelectedPresetId,
  saveSoundAlert,
  saveTheme,
  type ThemeMode,
} from "@/lib/storage";
import { animateThemeToggle } from "@/lib/theme-transition";

function playChime(type: "warning" | "billing") {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = type === "warning" ? [587.33, 783.99] : [659.25, 523.25, 440];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.08, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.24);
    });
  } catch {
    // Web Audio puede estar bloqueado hasta interacción del usuario
  }
}

type SyncState = "idle" | "syncing" | "synced" | "offline";

export function App() {
  const [authLoading, setAuthLoading] = useState(true);
  const [apiWarning, setApiWarning] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [quota, setQuota] = useState<RegistrationQuota>({
    used: 0,
    limit: 20,
    remaining: 20,
    open: true,
  });
  const [syncState, setSyncState] = useState<SyncState>("idle");
  const [cloudReady, setCloudReady] = useState(false);

  const [presets, setPresets] = useState<ParkingRatePreset[]>(() => loadPresets());
  const [selectedPresetId, setSelectedPresetId] = useState<string>(() =>
    loadSelectedPresetId(loadPresets())
  );
  const [session, setSession] = useState<ActiveParkingSession | null>(() =>
    loadActiveSession()
  );
  const [history, setHistory] = useState<ParkingHistoryItem[]>(() => loadHistory());
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [soundAlert, setSoundAlert] = useState<boolean>(() => loadSoundAlert());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [activeTab, setActiveTab] = useState<string>("rates");

  const [entryDialogOpen, setEntryDialogOpen] = useState(false);
  const [entryDialogMode, setEntryDialogMode] = useState<"start" | "edit">("start");

  const prevPhaseRef = useRef<ParkingPhase | null>(null);
  const skipNextCloudSaveRef = useRef<boolean>(false);

  // Reloj en tiempo real (cada segundo)
  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  // Aplicar tema dark/light
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    saveTheme(theme);
  }, [theme]);

  // Cargar datos del usuario desde Neon PostgreSQL
  const hydrateFromCloud = useCallback(async () => {
    setSyncState("syncing");
    try {
      const remote = await fetchParkingState();
      const hydratedPresets =
        remote.presets && remote.presets.length > 0
          ? remote.presets
          : DEFAULT_PRESETS;
      const hydratedSelected = hydratedPresets.some(
        (p) => p.id === remote.selectedPresetId
      )
        ? remote.selectedPresetId
        : hydratedPresets[0].id;

      skipNextCloudSaveRef.current = true;
      setPresets(hydratedPresets);
      setSelectedPresetId(hydratedSelected);
      setSession(remote.activeSession ?? null);
      setSoundAlert(remote.soundAlert);
      setHistory(remote.history ?? []);
      setCloudReady(true);
      setSyncState("synced");

      // Si era usuario nuevo sin presets guardados aún, guardar presets iniciales en DB
      if (!remote.presets || remote.presets.length === 0) {
        await saveParkingState({
          presets: hydratedPresets,
          selectedPresetId: hydratedSelected,
          activeSession: null,
          soundAlert: true,
        });
      }
    } catch {
      setCloudReady(true);
      setSyncState("offline");
    }
  }, []);

  // Verificar sesión al iniciar la app
  useEffect(() => {
    let active = true;
    fetchSession()
      .then(async (res) => {
        if (!active) return;
        setApiWarning(null);
        if (res.quota) setQuota(res.quota);
        if (res.authenticated && res.user) {
          setUser(res.user);
          await hydrateFromCloud();
        }
      })
      .catch((err) => {
        if (!active) return;
        setApiWarning(
          err instanceof Error
            ? err.message
            : "No se pudo conectar con la API de Neon."
        );
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });
    return () => {
      active = false;
    };
  }, [hydrateFromCloud]);

  // Caché local para funcionamiento rápido / offline
  useEffect(() => savePresets(presets), [presets]);
  useEffect(() => saveSelectedPresetId(selectedPresetId), [selectedPresetId]);
  useEffect(() => saveActiveSession(session), [session]);
  useEffect(() => saveHistory(history), [history]);
  useEffect(() => saveSoundAlert(soundAlert), [soundAlert]);

  // Sincronizar cambios hacia Neon PostgreSQL (debounce 450ms)
  useEffect(() => {
    if (!user || !cloudReady) return;
    if (skipNextCloudSaveRef.current) {
      skipNextCloudSaveRef.current = false;
      return;
    }

    setSyncState("syncing");
    const timer = window.setTimeout(() => {
      saveParkingState({
        presets,
        selectedPresetId,
        activeSession: session,
        soundAlert,
      })
        .then(() => setSyncState("synced"))
        .catch(() => setSyncState("offline"));
    }, 450);

    return () => window.clearTimeout(timer);
  }, [user, cloudReady, presets, selectedPresetId, session, soundAlert]);

  const activePreset = useMemo(() => {
    const targetId = session?.presetId ?? selectedPresetId;
    return presets.find((p) => p.id === targetId) ?? presets[0] ?? DEFAULT_PRESETS[0];
  }, [presets, selectedPresetId, session?.presetId]);

  const calculation = useMemo(() => {
    if (!session) return null;
    return calculateParkingStatus(session.startTimeMs, nowMs, activePreset);
  }, [session, nowMs, activePreset]);

  // Actualizar título de pestaña cuando hay parqueo activo
  useEffect(() => {
    if (user && session && calculation) {
      document.title = `${formatUSD(calculation.currentCost)} · ${formatDurationHMS(calculation.elapsedMs)} · ParkTime EC`;
    } else {
      document.title = "ParkTime EC · Control de Parqueo";
    }
  }, [user, session, calculation]);

  // Alerta sonora al cambiar de fase (gratis -> por vencer / cobro)
  useEffect(() => {
    if (!user || !calculation) {
      prevPhaseRef.current = null;
      return;
    }
    const prev = prevPhaseRef.current;
    if (prev && prev !== calculation.phase && soundAlert) {
      if (calculation.phase === "warning") {
        playChime("warning");
      } else if (calculation.phase === "billing") {
        playChime("billing");
      }
    }
    prevPhaseRef.current = calculation.phase;
  }, [user, calculation, soundAlert]);

  const handleAuthenticated = async (
    nextUser: AuthUser,
    nextQuota: RegistrationQuota
  ) => {
    setUser(nextUser);
    setQuota(nextQuota);
    setCloudReady(false);
    await hydrateFromCloud();
  };

  const handleLogout = async () => {
    await logoutSession().catch(() => {});
    setUser(null);
    setCloudReady(false);
    setSyncState("idle");
    setSession(null);
    setHistory([]);
    fetchSession()
      .then((res) => setQuota(res.quota))
      .catch(() => {});
  };

  const handleSelectPreset = (id: string) => {
    setSelectedPresetId(id);
    if (session) {
      setSession({ ...session, presetId: id });
    }
  };

  const handleStartNow = () => {
    const now = Date.now();
    setNowMs(now);
    setSession({
      startTimeMs: now,
      presetId: activePreset.id,
      note: "",
    });
  };

  const handleOpenStartCustom = () => {
    setEntryDialogMode("start");
    setEntryDialogOpen(true);
  };

  const handleOpenEditEntry = () => {
    setEntryDialogMode("edit");
    setEntryDialogOpen(true);
  };

  const handleConfirmEntryTime = (startTimeMs: number) => {
    setNowMs(Date.now());
    if (entryDialogMode === "start" || !session) {
      setSession({
        startTimeMs,
        presetId: activePreset.id,
        note: session?.note ?? "",
      });
    } else {
      setSession({
        ...session,
        startTimeMs,
      });
    }
  };

  const handleFinishSession = () => {
    if (!session || !calculation) return;
    const endTimeMs = Date.now();
    const finalCalc = calculateParkingStatus(
      session.startTimeMs,
      endTimeMs,
      activePreset
    );

    const entry: ParkingHistoryItem = {
      id: `${endTimeMs}-${Math.random().toString(36).slice(2, 7)}`,
      startTimeMs: session.startTimeMs,
      endTimeMs,
      durationMs: finalCalc.elapsedMs,
      totalCost: finalCalc.currentCost,
      presetName: activePreset.name || "Tarifa personalizada",
      rateSummary: summarizeRate(activePreset),
      note: session.note.trim(),
    };

    setHistory((prev) => [entry, ...prev].slice(0, 100));
    setSession(null);
    setActiveTab("history");

    if (user) {
      setSyncState("syncing");
      createParkingHistory(entry)
        .then(() => setSyncState("synced"))
        .catch(() => setSyncState("offline"));
    }
  };

  const handleDiscardSession = () => {
    setSession(null);
  };

  const handleDeleteHistoryItem = (id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
    if (user) {
      deleteParkingHistoryItem(id).catch(() => setSyncState("offline"));
    }
  };

  const handleClearHistory = () => {
    setHistory([]);
    if (user) {
      clearParkingHistory().catch(() => setSyncState("offline"));
    }
  };

  const handleUpdatePreset = (updated: ParkingRatePreset) => {
    setPresets((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
  };

  const handleCreatePreset = () => {
    const newPreset: ParkingRatePreset = {
      id: `tarifa-${Date.now()}`,
      name: `Tarifa ${presets.length + 1}`,
      freeMinutes: 60,
      ratePerBlock: 0.5,
      blockMinutes: 60,
      billingMode: "ceil",
      maxDailyFee: null,
      alertBeforeFreeEndsMinutes: 15,
    };
    setPresets((prev) => [...prev, newPreset]);
    handleSelectPreset(newPreset.id);
  };

  const handleDeletePreset = (id: string) => {
    if (presets.length <= 1) return;
    const remaining = presets.filter((p) => p.id !== id);
    setPresets(remaining);
    const fallbackId = remaining[0].id;
    setSelectedPresetId(fallbackId);
    if (session?.presetId === id) {
      setSession({ ...session, presetId: fallbackId });
    }
  };

  const handleResetDefaults = () => {
    setPresets(DEFAULT_PRESETS);
    const firstId = DEFAULT_PRESETS[0].id;
    setSelectedPresetId(firstId);
    if (session) {
      setSession({ ...session, presetId: firstId });
    }
  };

  const handleToggleTheme = useCallback(
    (sourceEl?: HTMLButtonElement) => {
      const nextTheme: ThemeMode = theme === "dark" ? "light" : "dark";
      animateThemeToggle(nextTheme, () => setTheme(nextTheme), sourceEl);
    },
    [theme]
  );

  if (authLoading) {
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <Loader2 className="size-6 animate-spin text-foreground" />
          <p className="text-xs">Conectando con Neon...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthGate
        quota={quota}
        apiWarning={apiWarning}
        nowMs={nowMs}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onAuthenticated={handleAuthenticated}
        onQuotaUpdate={setQuota}
      />
    );
  }

  const statusBadge = (() => {
    if (!calculation) {
      return <Badge variant="secondary">Sin iniciar</Badge>;
    }
    if (calculation.phase === "free") {
      return (
        <Badge variant="success">
          <CheckCircle2 className="size-3" />
          Tiempo gratis
        </Badge>
      );
    }
    if (calculation.phase === "warning") {
      return (
        <Badge variant="warning">
          <AlertTriangle className="size-3" />
          Gratis por vencer
        </Badge>
      );
    }
    return (
      <Badge variant="billing">
        <Clock className="size-3" />
        En cobro
      </Badge>
    );
  })();

  const progressColor =
    calculation?.phase === "warning"
      ? "bg-amber-500"
      : calculation?.phase === "billing"
        ? "bg-rose-500"
        : "bg-emerald-500";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-5 pb-12 sm:py-8">
        {/* Header compacto con reloj oficial de Ecuador */}
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
              <Car className="size-4.5" />
            </div>
            <div>
              <h1 className="text-base font-bold leading-tight tracking-tight">
                ParkTime EC
              </h1>
              <p className="text-[11px] text-muted-foreground">
                Control de parqueo · UTC-5
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <div
              className="hidden sm:flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 font-mono text-xs tabular-nums shadow-2xs"
              title="Hora actual en Ecuador (America/Guayaquil)"
            >
              <span className="size-1.5 rounded-full bg-emerald-500" />
              <span className="text-muted-foreground">EC</span>
              <span className="font-semibold">
                {formatEcuadorTime(nowMs, true)}
              </span>
            </div>

            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => setSoundAlert((prev) => !prev)}
              title={
                soundAlert
                  ? "Desactivar aviso sonoro"
                  : "Activar aviso sonoro"
              }
              aria-label="Alternar aviso sonoro"
            >
              {soundAlert ? (
                <Bell className="size-4" />
              ) : (
                <BellOff className="size-4 text-muted-foreground" />
              )}
            </Button>

            <ThemeToggle theme={theme} onToggle={handleToggleTheme} />

            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={handleLogout}
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
            >
              <LogOut className="size-4" />
            </Button>
          </div>
        </header>

        {/* Barra de cuenta + estado de sincronización Neon */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/80 bg-card px-3 py-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <User className="size-3.5 text-muted-foreground shrink-0" />
            <span className="font-medium truncate">
              {user.name || user.email}
            </span>
            <span className="hidden sm:inline text-muted-foreground truncate">
              ({user.email})
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono text-[11px] text-muted-foreground">
              {quota.used}/{quota.limit} usuarios
            </span>
            {syncState === "syncing" ? (
              <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                <Loader2 className="size-3 animate-spin" />
                Guardando
              </span>
            ) : syncState === "offline" ? (
              <span className="inline-flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400">
                <CloudOff className="size-3" />
                Local
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400">
                <Cloud className="size-3" />
                Neon
              </span>
            )}
          </div>
        </div>

        {/* Reloj EC en móvil */}
        <div className="flex sm:hidden items-center justify-between rounded-lg border border-border bg-card px-3 py-2 text-xs">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span className="size-1.5 rounded-full bg-emerald-500" />
            Hora Ecuador (America/Guayaquil)
          </span>
          <span className="font-mono font-semibold tabular-nums">
            {formatEcuadorTime(nowMs, true)}
          </span>
        </div>

        {/* Tarjeta principal del parquímetro */}
        <Card className="overflow-hidden border-border shadow-sm">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex-1 min-w-0 max-w-[260px]">
                <Select
                  value={activePreset.id}
                  onValueChange={handleSelectPreset}
                >
                  <SelectTrigger className="h-8 text-xs font-medium bg-muted/40 border-border/70">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {presets.map((preset) => (
                      <SelectItem key={preset.id} value={preset.id}>
                        {preset.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {statusBadge}
            </div>
          </CardHeader>

          <CardContent className="space-y-5">
            {!session || !calculation ? (
              <div className="space-y-5 pt-1">
                <div className="rounded-xl border border-dashed border-border bg-muted/25 px-4 py-6 text-center space-y-2">
                  <div className="font-mono text-4xl font-bold tracking-tight tabular-nums text-muted-foreground/50">
                    00:00:00
                  </div>
                  <p className="text-xs text-muted-foreground max-w-xs mx-auto">
                    {summarizeRate(activePreset)}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <Button
                    type="button"
                    size="lg"
                    onClick={handleStartNow}
                    className="w-full font-semibold"
                  >
                    <Play className="size-4 fill-current" />
                    Iniciar parqueo ahora
                  </Button>
                  <Button
                    type="button"
                    size="lg"
                    variant="outline"
                    onClick={handleOpenStartCustom}
                    className="w-full"
                  >
                    <Clock className="size-4" />
                    Ya entré antes
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-[1.35fr_1fr] gap-3">
                  <div className="rounded-xl border border-border/80 bg-muted/30 p-4 flex flex-col justify-between gap-2">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>Tiempo transcurrido</span>
                      <button
                        type="button"
                        onClick={handleOpenEditEntry}
                        className="inline-flex items-center gap-1 text-foreground/80 hover:text-foreground underline-offset-2 hover:underline cursor-pointer"
                      >
                        <Pencil className="size-3" />
                        Editar entrada
                      </button>
                    </div>
                    <div className="font-mono text-4xl sm:text-[2.6rem] font-bold leading-none tracking-tight tabular-nums">
                      {formatDurationHMS(calculation.elapsedMs)}
                    </div>
                    <div className="text-xs text-muted-foreground font-mono">
                      Entrada: {formatEcuadorDateTime(session.startTimeMs)} EC
                    </div>
                  </div>

                  <div className="rounded-xl border border-border/80 bg-card p-4 flex flex-col justify-between gap-2">
                    <span className="text-xs text-muted-foreground">
                      Monto a pagar
                    </span>
                    <div className="font-mono text-4xl font-bold leading-none tracking-tight tabular-nums">
                      {formatUSD(calculation.currentCost)}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {calculation.currentCost === 0
                        ? "Dentro del tiempo gratis"
                        : calculation.isCapped
                          ? "Tope máximo aplicado"
                          : activePreset.billingMode === "ceil"
                            ? `${calculation.billedBlocks} ${
                                calculation.billedBlocks === 1
                                  ? "bloque"
                                  : "bloques"
                              } de ${activePreset.blockMinutes} min`
                            : "Cobro proporcional activo"}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-border/80 bg-muted/20 p-3.5 space-y-2.5">
                  {calculation.phase !== "billing" ? (
                    <>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">
                          Tiempo gratis restante
                        </span>
                        <span className="font-mono font-semibold tabular-nums">
                          {formatDurationHMS(calculation.remainingFreeMs)}
                        </span>
                      </div>
                      <Progress
                        value={calculation.freeProgressPercent}
                        indicatorClassName={progressColor}
                      />
                      <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-muted-foreground">
                        <span>
                          Cobro inicia a las{" "}
                          <strong className="font-mono text-foreground">
                            {formatEcuadorTime(calculation.freeEndsAtMs)} EC
                          </strong>
                        </span>
                        <span>
                          Luego {formatUSD(activePreset.ratePerBlock)}/
                          {activePreset.blockMinutes === 60
                            ? "h"
                            : `${activePreset.blockMinutes}m`}
                        </span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">
                          {calculation.isCapped
                            ? "Tope máximo diario alcanzado"
                            : calculation.msUntilNextCharge !== null
                              ? `Próximo cobro (${formatUSD(
                                  calculation.nextChargeCost ??
                                    calculation.currentCost
                                )})`
                              : "Tiempo facturable"}
                        </span>
                        <span className="font-mono font-semibold tabular-nums">
                          {calculation.msUntilNextCharge !== null
                            ? `en ${formatDurationHMS(calculation.msUntilNextCharge)}`
                            : formatDurationHuman(calculation.billableMs)}
                        </span>
                      </div>
                      <Progress value={100} indicatorClassName={progressColor} />
                      <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-muted-foreground">
                        <span>
                          Tiempo excedido:{" "}
                          <strong className="font-mono text-foreground">
                            {formatDurationHuman(calculation.billableMs)}
                          </strong>
                        </span>
                        {calculation.nextChargeAtMs !== null &&
                          !calculation.isCapped && (
                            <span>
                              Sube a las{" "}
                              <strong className="font-mono text-foreground">
                                {formatEcuadorTime(calculation.nextChargeAtMs)} EC
                              </strong>
                            </span>
                          )}
                      </div>
                    </>
                  )}
                </div>

                <div className="relative">
                  <MapPin className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                  <Input
                    value={session.note}
                    onChange={(e) =>
                      setSession({ ...session, note: e.target.value })
                    }
                    placeholder="Nota rápida: Ej. Subsuelo 2, Columna B4..."
                    className="pl-9 text-sm"
                  />
                </div>

                <Separator />

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="lg"
                    onClick={handleFinishSession}
                    className="flex-1 font-semibold"
                  >
                    <Square className="size-3.5 fill-current" />
                    Finalizar y guardar
                  </Button>
                  <Button
                    type="button"
                    size="lg"
                    variant="outline"
                    onClick={handleOpenEditEntry}
                    title="Editar hora de entrada"
                  >
                    <Pencil className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    size="lg"
                    variant="ghost"
                    onClick={handleDiscardSession}
                    title="Descartar sin guardar"
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <X className="size-4" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Tabs secundarios: Tarifas editables, Proyección, Historial */}
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList>
            <TabsTrigger value="rates">
              <SlidersHorizontal className="size-3.5" />
              Tarifas
            </TabsTrigger>
            <TabsTrigger value="simulator">
              <Calculator className="size-3.5" />
              Proyección
            </TabsTrigger>
            <TabsTrigger value="history">
              <History className="size-3.5" />
              Historial
              {history.length > 0 && (
                <span className="ml-0.5 rounded-full bg-primary/12 px-1.5 py-0.2 text-[10px] font-mono">
                  {history.length}
                </span>
              )}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="rates">
            <RateEditor
              presets={presets}
              activePreset={activePreset}
              onSelectPreset={handleSelectPreset}
              onUpdatePreset={handleUpdatePreset}
              onCreatePreset={handleCreatePreset}
              onDeletePreset={handleDeletePreset}
              onResetDefaults={handleResetDefaults}
            />
          </TabsContent>

          <TabsContent value="simulator">
            <CostSimulator
              baseStartTimeMs={session?.startTimeMs ?? nowMs}
              isLiveSession={Boolean(session)}
              rate={activePreset}
            />
          </TabsContent>

          <TabsContent value="history">
            <HistoryPanel
              history={history}
              onDeleteItem={handleDeleteHistoryItem}
              onClearAll={handleClearHistory}
            />
          </TabsContent>
        </Tabs>

        <footer className="text-center text-[11px] text-muted-foreground pt-2">
          Sincronizado con Neon PostgreSQL · Zona horaria Ecuador (America/Guayaquil)
        </footer>
      </div>

      <EntryTimeDialog
        open={entryDialogOpen}
        onOpenChange={setEntryDialogOpen}
        initialMs={session?.startTimeMs ?? nowMs}
        nowMs={nowMs}
        mode={entryDialogMode}
        onConfirm={handleConfirmEntryTime}
      />
    </div>
  );
}

export default App;
