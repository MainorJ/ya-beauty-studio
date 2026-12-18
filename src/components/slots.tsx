"use client";
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Clock3, LoaderCircle } from "lucide-react";
import { addDays, localDay, dateLabel, timeLabel } from "@/lib/format";
import { useSalon } from "./provider";
import { Alert } from "./ui";
export function SlotPicker({
  serviceId,
  value,
  onChange,
  exclude,
  phone,
  initialDay,
  minDay,
  maxDay,
}: {
  serviceId: string;
  value: string;
  onChange: (v: string) => void;
  exclude?: string;
  phone?: string;
  initialDay?: string;
  minDay?: string;
  maxDay?: string;
}) {
  const { data } = useSalon();
  const today = localDay();
  const baseDay = minDay && minDay > today ? minDay : today;
  const [day, setDay] = useState(
    initialDay && initialDay >= baseDay ? initialDay : baseDay,
  );
  const [week, setWeek] = useState(() =>
    initialDay && initialDay > baseDay
      ? Math.floor((+new Date(initialDay) - +new Date(baseDay)) / 604800000) * 7
      : 0,
  );
  const [slots, setSlots] = useState<{ starts_at: string }[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const max = maxDay || addDays(today, data?.settings.horizon_days || 60);
  const horizon = Math.floor((+new Date(max) - +new Date(baseDay)) / 86400000);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setSlots([]);
    const q = new URLSearchParams({ service: serviceId, day });
    if (exclude) q.set("exclude", exclude);
    if (phone) q.set("phone", phone);
    fetch(`/api/availability?${q}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (r) => {
        const b = await r.json();
        if (!r.ok) throw new Error(b.error);
        setSlots(b);
      })
      .catch((e) => {
        if (e.name !== "AbortError") setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [serviceId, day, exclude, phone, retry]);
  function changeDay(v: string) {
    setDay(v);
    onChange("");
  }
  return (
    <div className="slot-picker">
      <div className="date-picker-top">
        <h3>Elige un día</h3>
        <label className="date-input">
          <span className="sr-only">Fecha de la cita</span>
          <input
            aria-label="Fecha de la cita"
            type="date"
            value={day}
            min={baseDay}
            max={max}
            onChange={(e) => {
              if (e.target.value) changeDay(e.target.value);
            }}
          />
        </label>
      </div>
      <div className="week-nav">
        <button
          type="button"
          className="icon-btn"
          aria-label="Semana anterior"
          disabled={week === 0}
          onClick={() => setWeek((v) => Math.max(0, v - 7))}
        >
          <ChevronLeft size={19} />
        </button>
        <div className="day-strip">
          {Array.from({ length: 7 }, (_, i) => addDays(baseDay, week + i))
            .filter((d) => d <= max)
            .map((d) => (
              <button
                type="button"
                key={d}
                className={day === d ? "day selected" : "day"}
                onClick={() => changeDay(d)}
              >
                <span>
                  {dateLabel(`${d}T12:00:00-06:00`, { weekday: "short" })}
                </span>
                <strong>{Number(d.slice(-2))}</strong>
                <small>
                  {dateLabel(`${d}T12:00:00-06:00`, { month: "short" })}
                </small>
              </button>
            ))}
        </div>
        <button
          type="button"
          className="icon-btn"
          aria-label="Semana siguiente"
          disabled={week + 7 > horizon}
          onClick={() => setWeek((v) => v + 7)}
        >
          <ChevronRight size={19} />
        </button>
      </div>
      <div className="time-heading">
        <h3>Horarios disponibles</h3>
        <span>
          <Clock3 size={14} /> Hora de Costa Rica
        </span>
      </div>
      <Alert message={error} />
      {error && (
        <button
          type="button"
          className="btn btn-outline"
          onClick={() => setRetry((v) => v + 1)}
        >
          Volver a cargar
        </button>
      )}
      {loading ? (
        <div className="slot-empty" role="status">
          <LoaderCircle className="spin" size={22} /> Buscando tu espacio…
        </div>
      ) : slots.length ? (
        <div className="time-grid">
          {slots.map((s) => (
            <button
              type="button"
              key={s.starts_at}
              className={
                value === s.starts_at ? "time-slot selected" : "time-slot"
              }
              onClick={() => onChange(s.starts_at)}
            >
              {timeLabel(s.starts_at)}
            </button>
          ))}
        </div>
      ) : (
        !error && (
          <div className="slot-empty">
            <Flower />
            <strong>Este día no tiene espacios disponibles.</strong>
            <span>Prueba con otra fecha para encontrar tu momento.</span>
          </div>
        )
      )}
      <p className="field-hint">
        Mostramos únicamente horarios libres para la duración completa de tu
        servicio.
      </p>
    </div>
  );
}
function Flower() {
  return <Clock3 size={26} />;
}
