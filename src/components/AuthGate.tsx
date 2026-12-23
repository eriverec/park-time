import { useState } from "react";
import {
  AlertCircle,
  Car,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogIn,
  UserPlus,
  Users,
} from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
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
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ApiError,
  loginWithEmail,
  registerWithEmail,
  type AuthUser,
  type RegistrationQuota,
} from "@/lib/api";
import { formatEcuadorTime } from "@/lib/ecuador-time";
import type { ThemeMode } from "@/lib/storage";

interface AuthGateProps {
  quota?: RegistrationQuota;
  apiWarning?: string | null;
  nowMs: number;
  theme: ThemeMode;
  onToggleTheme: (buttonEl?: HTMLButtonElement) => void;
  onAuthenticated: (user: AuthUser, quota: RegistrationQuota) => void;
  onQuotaUpdate: (quota: RegistrationQuota) => void;
}

const DEFAULT_QUOTA: RegistrationQuota = {
  used: 0,
  limit: 20,
  remaining: 20,
  open: true,
};

export function AuthGate({
  quota = DEFAULT_QUOTA,
  apiWarning = null,
  nowMs,
  theme,
  onToggleTheme,
  onAuthenticated,
  onQuotaUpdate,
}: AuthGateProps) {
  const safeQuota = quota ?? DEFAULT_QUOTA;
  const [tab, setTab] = useState<string>("login");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Login fields
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Register fields
  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [showRegPassword, setShowRegPassword] = useState(false);

  const quotaPercent = Math.min(
    100,
    (safeQuota.used / Math.max(1, safeQuota.limit)) * 100
  );

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await loginWithEmail({
        email: loginEmail,
        password: loginPassword,
      });
      onAuthenticated(res.user, res.quota);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo iniciar sesión."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await registerWithEmail({
        name: regName,
        email: regEmail,
        password: regPassword,
      });
      onAuthenticated(res.user, res.quota);
    } catch (err) {
      if (err instanceof ApiError && err.quota) {
        onQuotaUpdate(err.quota);
      }
      setError(
        err instanceof Error ? err.message : "No se pudo crear la cuenta."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-center">
      <div className="mx-auto flex w-full max-w-md flex-col gap-5 px-4 py-8">
        {/* Header */}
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
            <div className="flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 font-mono text-xs tabular-nums">
              <span className="size-1.5 rounded-full bg-emerald-500" />
              <span className="text-muted-foreground">EC</span>
              <span className="font-semibold">
                {formatEcuadorTime(nowMs, true)}
              </span>
            </div>
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          </div>
        </header>

        {apiWarning && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-700 dark:text-amber-300 flex items-start gap-2.5">
            <AlertCircle className="size-4 shrink-0 mt-0.5" />
            <span>{apiWarning}</span>
          </div>
        )}

        {/* Tarjeta de cupo máximo de 20 usuarios */}
        <div className="rounded-xl border border-border bg-card px-4 py-3 space-y-2 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium flex items-center gap-1.5 text-foreground">
              <Users className="size-3.5 text-muted-foreground" />
              Capacidad de registros
            </span>
            {safeQuota.open ? (
              <Badge variant="success" className="font-mono text-[11px]">
                {safeQuota.used} / {safeQuota.limit} usuarios
              </Badge>
            ) : (
              <Badge variant="billing" className="font-mono text-[11px]">
                Cupo lleno ({safeQuota.used} / {safeQuota.limit})
              </Badge>
            )}
          </div>
          <Progress
            value={quotaPercent}
            indicatorClassName={
              safeQuota.open
                ? safeQuota.remaining <= 3
                  ? "bg-amber-500"
                  : "bg-emerald-500"
                : "bg-rose-500"
            }
          />
          <p className="text-[11px] text-muted-foreground">
            {safeQuota.open
              ? `Quedan ${safeQuota.remaining} ${
                  safeQuota.remaining === 1 ? "cupo disponible" : "cupos disponibles"
                } con sincronización en Neon PostgreSQL.`
              : "Se alcanzó el límite de 20 usuarios registrados. Solo los usuarios existentes pueden iniciar sesión."}
          </p>
        </div>

        {/* Tarjeta Login / Registro */}
        <Card className="shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg">Accede a tu cuenta</CardTitle>
            <CardDescription>
              Sincroniza tus tarifas, parqueo activo e historial entre tu
              celular y computadora.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            <Tabs
              value={tab}
              onValueChange={(val) => {
                setTab(val);
                setError(null);
              }}
            >
              <TabsList>
                <TabsTrigger value="login">
                  <LogIn className="size-3.5" />
                  Iniciar sesión
                </TabsTrigger>
                <TabsTrigger value="register">
                  <UserPlus className="size-3.5" />
                  Registrarse
                </TabsTrigger>
              </TabsList>

              <TabsContent value="login" className="pt-2">
                <form onSubmit={handleLogin} className="space-y-3.5">
                  <div className="space-y-1.5">
                    <Label htmlFor="login-email">Correo electrónico</Label>
                    <Input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="tu@correo.com"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="login-password">Contraseña</Label>
                    <div className="relative">
                      <Input
                        id="login-password"
                        type={showLoginPassword ? "text" : "password"}
                        autoComplete="current-password"
                        required
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="••••••••"
                        className="pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPassword((prev) => !prev)}
                        aria-label={
                          showLoginPassword
                            ? "Ocultar contraseña"
                            : "Mostrar contraseña"
                        }
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                      >
                        {showLoginPassword ? (
                          <EyeOff className="size-4" />
                        ) : (
                          <Eye className="size-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {error && (
                    <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive flex items-start gap-2">
                      <AlertCircle className="size-4 shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  <Button
                    type="submit"
                    size="lg"
                    disabled={loading}
                    className="w-full font-semibold"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="size-4 animate-spin" />
                        Ingresando...
                      </>
                    ) : (
                      "Iniciar sesión"
                    )}
                  </Button>
                </form>
              </TabsContent>

              <TabsContent value="register" className="pt-2">
                {!safeQuota.open ? (
                  <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-center space-y-2">
                    <Lock className="size-5 text-destructive mx-auto" />
                    <p className="text-sm font-semibold text-foreground">
                      Registro cerrado ({safeQuota.used}/{safeQuota.limit})
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Esta instancia alcanzó el límite máximo de {safeQuota.limit}{" "}
                      cuentas permitidas en Neon. Si ya tienes cuenta, usa la
                      pestaña Iniciar sesión.
                    </p>
                  </div>
                ) : (
                  <form onSubmit={handleRegister} className="space-y-3.5">
                    <div className="space-y-1.5">
                      <Label htmlFor="reg-name">Nombre</Label>
                      <Input
                        id="reg-name"
                        type="text"
                        autoComplete="name"
                        required
                        minLength={2}
                        value={regName}
                        onChange={(e) => setRegName(e.target.value)}
                        placeholder="Ej. Carlos Mendoza"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="reg-email">Correo electrónico</Label>
                      <Input
                        id="reg-email"
                        type="email"
                        autoComplete="email"
                        required
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="tu@correo.com"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="reg-password">
                        Contraseña (mínimo 8 caracteres)
                      </Label>
                      <div className="relative">
                        <Input
                          id="reg-password"
                          type={showRegPassword ? "text" : "password"}
                          autoComplete="new-password"
                          required
                          minLength={8}
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder="••••••••"
                          className="pr-10"
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegPassword((prev) => !prev)}
                          aria-label={
                            showRegPassword
                              ? "Ocultar contraseña"
                              : "Mostrar contraseña"
                          }
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                        >
                          {showRegPassword ? (
                            <EyeOff className="size-4" />
                          ) : (
                            <Eye className="size-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    {error && (
                      <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive flex items-start gap-2">
                        <AlertCircle className="size-4 shrink-0 mt-0.5" />
                        <span>{error}</span>
                      </div>
                    )}

                    <Button
                      type="submit"
                      size="lg"
                      disabled={loading}
                      className="w-full font-semibold"
                    >
                      {loading ? (
                        <>
                          <Loader2 className="size-4 animate-spin" />
                          Creando cuenta...
                        </>
                      ) : (
                        "Crear cuenta"
                      )}
                    </Button>
                  </form>
                )}
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        <footer className="text-center text-[11px] text-muted-foreground">
          Autenticado con Neon Auth · Base de datos Neon PostgreSQL · Ecuador (UTC-5)
        </footer>
      </div>
    </div>
  );
}
