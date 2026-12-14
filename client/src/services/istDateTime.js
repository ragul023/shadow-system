const IST_OFFSET_MINUTES = 330;

export function toIstDateTimeInput(date = new Date()) {
  return new Date(date.getTime() + IST_OFFSET_MINUTES * 60_000).toISOString().slice(0, 16);
}

export function istDateTimeInputToIso(value) {
  if (!value) return null;
  const parsed = new Date(`${value}:00+05:30`);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}
