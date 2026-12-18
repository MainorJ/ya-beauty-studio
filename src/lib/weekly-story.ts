import { dateLabel } from "./format";
import { availabilityLabels } from "./agenda";
import type { WeekAvailability } from "./types";

const escapeXml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&apos;",
      })[c]!,
  );
const titleLines = (title: string) => {
  const lines: string[] = [];
  for (const word of title.split(/\s+/)) {
    const last = lines.length - 1;
    if (last >= 0 && `${lines[last]} ${word}`.length <= 35)
      lines[last] += ` ${word}`;
    else lines.push(word);
  }
  return lines
    .slice(0, 3)
    .map((line) => (line.length > 40 ? line.slice(0, 39) + "…" : line));
};
export function buildWeekStory({
  salonName,
  days,
  publicUrl,
}: {
  salonName: string;
  days: WeekAvailability[];
  publicUrl: string;
}) {
  if (days.length !== 7)
    throw new Error("Actualiza la disponibilidad antes de guardar la tarjeta.");
  const url = new URL(publicUrl);
  if (!["https:", "http:"].includes(url.protocol))
    throw new Error("Dirección de la app no válida.");
  const colors = {
    available: { fill: "#e5efe7", ink: "#31583f", label: "#eaf3ec" },
    full: { fill: "#f7e4e9", ink: "#8b3c53", label: "#faedf1" },
    closed: { fill: "#eee9ed", ink: "#74646f", label: "#f3eff2" },
    past: { fill: "#eee9ed", ink: "#74646f", label: "#f3eff2" },
  };
  const name = titleLines(salonName);
  const rows = days
    .map((day, index) => {
      const color = colors[day.status],
        y = 435 + index * 149;
      const label = dateLabel(`${day.date}T12:00:00-06:00`, {
        weekday: "long",
        day: "numeric",
        month: "short",
      });
      return `<g transform="translate(78 ${y})"><rect width="924" height="130" rx="32" fill="#fffdfd" stroke="#eadee5" stroke-width="2"/><circle cx="48" cy="65" r="10" fill="${color.ink}"/><text x="79" y="78" font-size="42" fill="#382b36">${escapeXml(label.charAt(0).toUpperCase() + label.slice(1))}</text><rect x="602" y="32" width="294" height="66" rx="33" fill="${color.fill}"/><text x="749" y="75" text-anchor="middle" font-size="38" font-weight="600" fill="${color.ink}">${availabilityLabels[day.status]}</text></g>`;
    })
    .join("");
  const dateRange = `${dateLabel(`${days[0].date}T12:00:00-06:00`, { day: "numeric", month: "short" })} – ${dateLabel(`${days[6].date}T12:00:00-06:00`, { day: "numeric", month: "short", year: "numeric" })}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920"><rect width="1080" height="1920" fill="#fcf8fa"/><circle cx="1070" cy="75" r="245" fill="#f1dce6" opacity=".55"/><circle cx="-80" cy="1730" r="260" fill="#ece5f1" opacity=".6"/><g font-family="Segoe UI,Arial,sans-serif"><text x="540" y="104" text-anchor="middle" font-size="22" letter-spacing="5" fill="#796775">UN MOMENTO PARA TI</text>${name.map((line, i) => `<text x="540" y="${172 + i * 49}" text-anchor="middle" font-family="Georgia,serif" font-size="44" fill="#6c3f59">${escapeXml(line)}</text>`).join("")}<text x="540" y="330" text-anchor="middle" font-family="Georgia,serif" font-size="66" fill="#382b36">Agenda de la semana</text><text x="540" y="388" text-anchor="middle" font-size="38" fill="#796775">${escapeXml(dateRange)}</text>${rows}<text x="540" y="1600" text-anchor="middle" font-family="Georgia,serif" font-size="55" fill="#6c3f59">Tu próximo momento te espera.</text><rect x="286" y="1653" width="508" height="90" rx="45" fill="#6c3f59"/><text x="540" y="1710" text-anchor="middle" font-size="40" font-weight="600" fill="#fffdfd">Reserva en nuestra app</text><text x="540" y="1800" text-anchor="middle" font-size="${url.host.length > 40 ? 22 : 29}" fill="#6c3f59">${escapeXml(url.host)}</text><text x="540" y="1859" text-anchor="middle" font-size="22" fill="#796775">Los horarios varían según el servicio. Disponibilidad sujeta a cambios.</text></g></svg>`;
}
