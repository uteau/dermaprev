const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

/** "Hoy, 10:42", "Ayer, 18:02" o "12 oct 2026, 09:15". */
export function formatDate(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const time = d.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" });
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(d, now)) return `Hoy, ${time}`;
  if (sameDay(d, yesterday)) return `Ayer, ${time}`;
  const day = d.toLocaleDateString("es-CL", { day: "numeric", month: "short", year: "numeric" });
  return `${day}, ${time}`;
}

/** Corto, para la lista: la hora si es de hoy, si no el día. */
export function formatShort(iso: string, now = new Date()): string {
  const d = new Date(iso);
  if (sameDay(d, now)) return d.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" });
  return d.toLocaleDateString("es-CL", { day: "numeric", month: "short" });
}
