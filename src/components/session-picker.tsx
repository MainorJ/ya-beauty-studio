"use client";
import { useState } from "react";
import { SlotPicker } from "./slots";
import { useSalon } from "./provider";
import { addDays, dateLabel, localDay, timeLabel } from "@/lib/format";
import type { Service } from "@/lib/types";

export function SessionPicker({
  service,
  value,
  onChange,
}: {
  service: Service;
  value: string[];
  onChange: (dates: string[]) => void;
}) {
  const { data } = useSalon();
  const [index, setIndex] = useState(0);
  const count = service.session_count || 1;
  const interval = service.min_interval_days || 15;
  const today = localDay();
  const min =
    index > 0 && value[index - 1]
      ? addDays(localDay(new Date(value[index - 1])), interval)
      : today;
  const planning =
    count > 1
      ? service.package_horizon_days || 180
      : data?.settings.horizon_days || 60;
  const limit = planning - (count - index - 1) * interval;
  const max = addDays(
    today,
    index === 0 ? Math.min(data?.settings.horizon_days || 60, limit) : limit,
  );
  return (
    <>
      {count > 1 && (
        <div className="session-selector">
          <h3>
            Sesión {index + 1} de {count}
          </h3>
          <p className="field-hint">
            Elige todas tus fechas. Mínimo {interval} días entre sesiones.
          </p>
          <div className="session-chips">
            {Array.from({ length: count }, (_, i) => (
              <button
                key={i}
                type="button"
                className={`chip ${i === index ? "selected" : ""}`}
                disabled={i > 0 && !value[i - 1]}
                aria-pressed={i === index}
                onClick={() => setIndex(i)}
              >
                {i + 1}
                {value[i] ? " ✓" : ""}
              </button>
            ))}
          </div>
        </div>
      )}
      {min <= max ? (
        <SlotPicker
          key={`${service.id}-${index}-${min}-${max}`}
          serviceId={service.id}
          value={value[index] || ""}
          onChange={(v) => onChange([...value.slice(0, index), v])}
          initialDay={value[index] ? localDay(new Date(value[index])) : min}
          minDay={min}
          maxDay={max}
        />
      ) : (
        <p role="alert" className="alert">
          No quedan fechas dentro del plazo del paquete. Adelanta una sesión
          anterior o consulta al salón.
        </p>
      )}
      {count > 1 && (
        <>
          <div className="button-row">
            {index > 0 && (
              <button
                type="button"
                className="text-link"
                onClick={() => setIndex(index - 1)}
              >
                Sesión anterior
              </button>
            )}
            {index < count - 1 && (
              <button
                type="button"
                className="btn btn-soft"
                disabled={!value[index]}
                onClick={() => setIndex(index + 1)}
              >
                Elegir sesión {index + 2}
              </button>
            )}
          </div>
          <SessionDates dates={value} />
          <p className="field-hint">
            Si cambias una fecha, vuelve a elegir las siguientes para respetar
            el intervalo.
          </p>
        </>
      )}
    </>
  );
}
export function SessionDates({ dates }: { dates: string[] }) {
  return (
    <ol className="session-dates">
      {dates.map((date, i) =>
        date ? (
          <li key={i}>
            <strong>Sesión {i + 1}</strong>
            <span>
              {dateLabel(date, {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}{" "}
              · {timeLabel(date)}
            </span>
          </li>
        ) : null,
      )}
    </ol>
  );
}
