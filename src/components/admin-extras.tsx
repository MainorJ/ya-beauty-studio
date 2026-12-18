"use client";
import { useState } from "react";
import { ChevronRight, Plus, Ticket, Images } from "lucide-react";
import type { AdminData, Coupon, Service } from "@/lib/types";
import {
  addDays,
  dateLabel,
  localDay,
  money,
  timeLabel,
  withDateTimeSeconds,
} from "@/lib/format";
import { availabilityLabels } from "@/lib/agenda";
import { WeekStory } from "./week-story";
import { HYDRA_POLICY } from "@/lib/packages";
import { Modal, Empty } from "./ui";
type Save = (action: string, body: unknown) => Promise<boolean>;

export function PackageFields({ item }: { item: Partial<Service> }) {
  const [count, setCount] = useState(item.session_count || 1);
  const [policy, setPolicy] = useState(item.session_policy || "");
  return (
    <fieldset className="package-fields">
      <legend>Sesiones del servicio</legend>
      <label className="field">
        Cantidad de sesiones
        <input
          name="session_count"
          type="number"
          min={1}
          max={12}
          step={1}
          required
          value={count}
          onChange={(e) => setCount(Number(e.target.value))}
        />
        <small>
          1 para una cita individual. El precio corresponde al paquete completo.
        </small>
      </label>
      {count > 1 && (
        <>
          <div className="form-grid">
            <label className="field">
              Mínimo de días entre sesiones
              <input
                name="min_interval_days"
                type="number"
                min={1}
                max={365}
                required
                defaultValue={item.min_interval_days ?? 15}
              />
            </label>
            <label className="field">
              Planificar hasta (días desde hoy)
              <input
                name="package_horizon_days"
                type="number"
                min={1}
                max={365}
                required
                defaultValue={item.package_horizon_days ?? 180}
              />
            </label>
          </div>
          <p className="field-hint">
            La primera sesión respeta el plazo general del salón. Las siguientes
            pueden agendarse dentro de este plazo ampliado. La duración y
            preparación son iguales en todas las sesiones.
          </p>
          <div className="form-grid">
            <label className="field">
              Reprogramación gratuita hasta (horas antes)
              <input
                name="reschedule_free_hours"
                type="number"
                min={0}
                max={720}
                required
                defaultValue={item.reschedule_free_hours ?? 48}
              />
            </label>
            <label className="field">
              Cargo por cambio tardío (₡)
              <input
                name="late_reschedule_fee"
                type="number"
                min={0}
                max={10000000}
                required
                defaultValue={item.late_reschedule_fee ?? 5000}
              />
            </label>
          </div>
          <label className="field">
            Políticas del paquete
            <textarea
              name="session_policy"
              required
              maxLength={5000}
              rows={6}
              value={policy}
              onChange={(e) => setPolicy(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="text-link"
            onClick={() => setPolicy(HYDRA_POLICY)}
          >
            Usar texto de políticas Hydra Lips
          </button>
          <p className="field-hint">
            Revisa que los números configurados coincidan con el texto. Una
            ausencia consume la sesión. La cancelación usa el plazo general y
            conserva los pagos. Las condiciones se guardan con cada nueva
            reserva.
          </p>
        </>
      )}
    </fieldset>
  );
}

export function WeekOverview({
  day,
  data,
  onSelect,
}: {
  day: string;
  data: AdminData;
  onSelect: (day: string) => void;
}) {
  const days = data.week_availability || [];
  const [story, setStory] = useState(false);
  return (
    <>
      <section
        className="panel week-overview"
        aria-label="Disponibilidad de esta semana"
      >
        <div className="panel-heading">
          <div>
            <h2>Esta semana</h2>
            {days.length === 7 && (
              <p className="field-hint">
                {dateLabel(`${days[0].date}T12:00:00-06:00`, {
                  day: "numeric",
                  month: "short",
                })}{" "}
                –{" "}
                {dateLabel(`${days[6].date}T12:00:00-06:00`, {
                  day: "numeric",
                  month: "short",
                })}
              </p>
            )}
          </div>
        </div>
        {days.length !== 7 && <p role="status">Actualizando disponibilidad…</p>}
        <div className="week-overview-grid">
          {days.map((d) => (
            <button
              key={d.date}
              type="button"
              aria-pressed={day === d.date}
              className={`week-tile availability-${d.status} ${day === d.date ? "selected" : ""}`}
              onClick={() => onSelect(d.date)}
              aria-label={`${dateLabel(`${d.date}T12:00:00-06:00`)}: ${availabilityLabels[d.status]}`}
            >
              <span>
                {dateLabel(`${d.date}T12:00:00-06:00`, { weekday: "short" })}
                {d.date === localDay() ? " · hoy" : ""}
              </span>
              <strong>{Number(d.date.slice(-2))}</strong>
              <small>{availabilityLabels[d.status]}</small>
            </button>
          ))}
        </div>
        <p className="field-hint">
          De un vistazo, los días que aún aceptan reservas. Los horarios varían
          según el servicio.
        </p>
        <button
          type="button"
          className="btn btn-soft full"
          disabled={days.length !== 7}
          onClick={() => setStory(true)}
        >
          <Images size={18} />
          Ver tarjeta para compartir
        </button>
        {data.availability_updated_at && (
          <p className="availability-updated">
            Actualizado a las {timeLabel(data.availability_updated_at)}. Puedes
            actualizar antes de compartir.
          </p>
        )}
      </section>
      {story && (
        <WeekStory
          salonName={data.salon.name}
          days={days}
          onClose={() => setStory(false)}
        />
      )}
    </>
  );
}

export function Promotions({
  data,
  busy,
  save,
}: {
  data: AdminData;
  busy: boolean;
  save: Save;
}) {
  const [editing, setEditing] = useState<Partial<Coupon> | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const open = (coupon: Partial<Coupon>) => {
    setEditing(coupon);
    setSelected(coupon.service_ids || []);
    setError("");
  };
  const localInput = (iso?: string, end = false) =>
    iso
      ? new Date(+new Date(iso) - 6 * 3600000).toISOString().slice(0, 16)
      : `${addDays(localDay(), end ? 30 : 0)}T${end ? "23:59" : "00:00"}`;
  return (
    <>
      <div className="panel-heading">
        <h2>Cupones promocionales</h2>
        <button
          type="button"
          className="btn"
          onClick={() =>
            open({ active: true, discount_type: "percent", value: 10 })
          }
        >
          <Plus size={18} />
          Crear cupón
        </button>
      </div>
      <p className="field-hint">
        Selecciona exactamente los servicios permitidos. Cada cupón se aplica
        una vez al total de la reserva, sin límite por teléfono.
      </p>
      {(data.coupons || []).length === 0 ? (
        <Empty
          title="Tu primera promoción"
          description="Crea un código y elige los servicios donde puede usarse."
        />
      ) : (
        (data.coupons || []).map((c) => (
          <button
            key={c.id}
            type="button"
            className="promotion-card panel"
            onClick={() => open(c)}
          >
            <Ticket size={24} />
            <span>
              <strong>{c.code}</strong>
              <small>
                {c.discount_type === "percent" ? `${c.value}%` : money(c.value)}{" "}
                de descuento · {c.service_ids.length} servicios
              </small>
              <small>
                {c.active ? "Activo" : "Inactivo"} · {c.used_count}
                {c.max_uses ? `/${c.max_uses}` : ""} usos · Hasta{" "}
                {dateLabel(c.ends_at)}
              </small>
            </span>
            <ChevronRight size={18} />
          </button>
        ))
      )}
      {editing && (
        <Modal
          title={editing.id ? "Editar cupón" : "Nuevo cupón"}
          onClose={() => !busy && setEditing(null)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setError("");
              const v = Object.fromEntries(new FormData(e.currentTarget));
              if (!selected.length) {
                setError("Selecciona al menos un servicio.");
                return;
              }
              const okay = await save("coupon", {
                id: editing.id || "",
                code: v.code,
                discount_type: v.discount_type,
                value: Number(v.value),
                starts_at: withDateTimeSeconds(`${v.starts_at}-06:00`),
                ends_at: withDateTimeSeconds(`${v.ends_at}-06:00`),
                max_uses: v.max_uses ? Number(v.max_uses) : null,
                active: v.active === "on",
                service_ids: selected,
              });
              if (okay) setEditing(null);
              else
                setError(
                  "No se guardó. Revisa los datos y el aviso del panel. El código debe ser único; el porcentaje no puede superar 100.",
                );
            }}
          >
            {error && (
              <p className="alert" role="alert">
                {error}
              </p>
            )}
            <label className="field">
              Código
              <input
                name="code"
                required
                pattern="[A-Za-z0-9_-]{3,30}"
                minLength={3}
                maxLength={30}
                defaultValue={editing.code}
                autoCapitalize="characters"
              />
              <small>3–30 letras, números, guion o guion bajo.</small>
            </label>
            <div className="form-grid">
              <label className="field">
                Descuento
                <select
                  name="discount_type"
                  defaultValue={editing.discount_type}
                >
                  <option value="percent">Porcentaje</option>
                  <option value="fixed">Monto en colones</option>
                </select>
              </label>
              <label className="field">
                Valor
                <input
                  name="value"
                  type="number"
                  min={1}
                  max={10000000}
                  required
                  defaultValue={editing.value}
                />
              </label>
            </div>
            <label className="field">
              Inicia (Costa Rica)
              <input
                name="starts_at"
                type="datetime-local"
                required
                defaultValue={localInput(editing.starts_at)}
              />
            </label>
            <label className="field">
              Vence (Costa Rica)
              <input
                name="ends_at"
                type="datetime-local"
                required
                defaultValue={localInput(editing.ends_at, true)}
              />
            </label>
            <label className="field">
              Máximo de usos totales (opcional)
              <input
                name="max_uses"
                type="number"
                min={1}
                defaultValue={editing.max_uses ?? ""}
              />
              <small>
                Vacío: sin límite. Cancelar no devuelve un uso consumido.
              </small>
            </label>
            <fieldset className="coupon-services">
              <legend>Servicios donde aplica</legend>
              {data.services.map((s) => (
                <label className="check-field" key={s.id}>
                  <input
                    type="checkbox"
                    checked={selected.includes(s.id)}
                    onChange={(e) =>
                      setSelected(
                        e.target.checked
                          ? [...selected, s.id]
                          : selected.filter((id) => id !== s.id),
                      )
                    }
                  />
                  {s.name}
                  {!s.active && " (inactivo)"}
                </label>
              ))}
            </fieldset>
            <label className="check-field">
              <input
                type="checkbox"
                name="active"
                defaultChecked={editing.active}
              />
              Cupón activo
            </label>
            <button className="btn full" disabled={busy}>
              Guardar cupón
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}

export function Charges({
  data,
  busy,
  save,
}: {
  data: AdminData;
  busy: boolean;
  save: Save;
}) {
  return (
    <section className="panel charge-list">
      <h2>Cargos por reprogramación</h2>
      <p className="field-hint">
        Independientes del pago del paquete. Los cambios hechos por la
        anfitriona no generan un cargo automático.
      </p>
      {!(data.charges || []).length ? (
        <p className="muted">No hay cargos registrados.</p>
      ) : (
        data.charges!.map((c) => (
          <form
            key={`${c.id}-${c.status}`}
            className="charge-card"
            onSubmit={async (e) => {
              e.preventDefault();
              const v = Object.fromEntries(new FormData(e.currentTarget));
              await save("charge_payment", {
                id: c.id,
                status: v.status,
                method: v.method,
              });
            }}
          >
            <strong>
              {c.customer_name} · {money(c.amount)}
            </strong>
            <p>
              {c.service_name} · Sesión {c.session_number}
            </p>
            <div className="form-grid">
              <label className="field">
                Estado
                <select name="status" defaultValue={c.status}>
                  <option value="pending">Pendiente</option>
                  <option value="paid">Pagado</option>
                </select>
              </label>
              <label className="field">
                Método
                <input name="method" maxLength={80} defaultValue={c.method} />
              </label>
            </div>
            <button className="btn btn-soft" disabled={busy}>
              Guardar cargo
            </button>
          </form>
        ))
      )}
    </section>
  );
}
