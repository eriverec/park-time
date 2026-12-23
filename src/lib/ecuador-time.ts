export const ECUADOR_TIMEZONE = "America/Guayaquil";

// Ecuador continental es UTC-5 fijo todo el año (sin horario de verano).
const ECUADOR_UTC_OFFSET_MS = 5 * 60 * 60 * 1000;

const timeFormatter = new Intl.DateTimeFormat("es-EC", {
  timeZone: ECUADOR_TIMEZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const timeWithSecondsFormatter = new Intl.DateTimeFormat("es-EC", {
  timeZone: ECUADOR_TIMEZONE,
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

const dateFormatter = new Intl.DateTimeFormat("es-EC", {
  timeZone: ECUADOR_TIMEZONE,
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const shortDateFormatter = new Intl.DateTimeFormat("es-EC", {
  timeZone: ECUADOR_TIMEZONE,
  day: "2-digit",
  month: "short",
});

const partsFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: ECUADOR_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

export function formatEcuadorTime(ms: number, withSeconds = false): string {
  return withSeconds
    ? timeWithSecondsFormatter.format(ms)
    : timeFormatter.format(ms);
}

export function formatEcuadorDate(ms: number): string {
  return dateFormatter.format(ms);
}

export function formatEcuadorDateTime(ms: number): string {
  return `${shortDateFormatter.format(ms)}, ${timeFormatter.format(ms)}`;
}

export function getEcuadorDateParts(ms: number): {
  date: string;
  time: string;
} {
  const parts = partsFormatter.formatToParts(ms);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "00";

  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    time: `${get("hour")}:${get("minute")}`,
  };
}

/**
 * Convierte una fecha (YYYY-MM-DD) y hora (HH:MM) interpretadas estrictamente
 * en zona horaria de Ecuador (America/Guayaquil, UTC-5) a timestamp Unix (ms).
 */
export function parseEcuadorDateTime(
  dateStr: string,
  timeStr: string
): number | null {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  const timeMatch = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(timeStr.trim());
  if (!dateMatch || !timeMatch) return null;

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);
  const second = timeMatch[3] ? Number(timeMatch[3]) : 0;

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null;
  }

  return Date.UTC(year, month - 1, day, hour, minute, second) + ECUADOR_UTC_OFFSET_MS;
}

export function formatDurationHMS(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return [hours, minutes, seconds]
    .map((unit) => String(unit).padStart(2, "0"))
    .join(":");
}

export function formatDurationHuman(ms: number): string {
  const totalMinutes = Math.max(0, Math.floor(ms / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours === 0 && minutes === 0) return "< 1 min";
  if (hours === 0) return `${minutes} min`;
  if (minutes === 0) return `${hours} h`;
  return `${hours} h ${minutes} min`;
}

export function formatUSD(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}
