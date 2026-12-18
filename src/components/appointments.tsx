"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  CheckCircle2,
  Clock3,
  Heart,
  LoaderCircle,
  Phone,
  Star,
} from "lucide-react";
import type { Appointment } from "@/lib/types";
import { api, command, useSalon } from "./provider";
import { Alert, DataBoundary, Empty, Modal, Title } from "./ui";
import { SlotPicker } from "./slots";
import { AppointmentCoupon } from "./appointment-coupon";
import { lateFee } from "@/lib/packages";
import {
  dateLabel,
  timeLabel,
  money,
  normalizePhone,
  statusLabel,
  whatsapp,
  duration,
  addDays,
  localDay,
} from "@/lib/format";
export function MyAppointments() {
  const { data, refresh } = useSalon();
  const [phone, setPhone] = useState("");
  const [identity, setIdentity] = useState("");
  const [remember, setRemember] = useState(true);
  const [items, setItems] = useState<Appointment[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("upcoming");
  const [modal, setModal] = useState<{
    type: "cancel" | "reschedule" | "review";
    item: Appointment;
  } | null>(null);
  const [time, setTime] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [publicName, setPublicName] = useState("");
  const [notice, setNotice] = useState("");
  const [acceptFee, setAcceptFee] = useState(false);
  const [couponAppointment, setCouponAppointment] =
    useState<Appointment | null>(null);
  const fee = modal?.type === "reschedule" ? lateFee(modal.item) : 0;
  async function load(v: string) {
    setBusy(true);
    setError("");
    try {
      const p = normalizePhone(v);
      setItems(await api<Appointment[]>("phone", { phone: p }));
      setIdentity(p);
      setPhone(p.slice(3));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    try {
      const p = localStorage.getItem("ya-phone");
      if (p) void load(p);
    } catch {}
  }, []);
  async function search(e: React.FormEvent) {
    e.preventDefault();
    try {
      const p = normalizePhone(phone);
      try {
        if (remember) localStorage.setItem("ya-phone", p);
        else localStorage.removeItem("ya-phone");
      } catch {}
      await load(p);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function changePhone() {
    setIdentity("");
    setItems([]);
    setPhone("");
    setNotice("");
    try {
      localStorage.removeItem("ya-phone");
    } catch {}
  }
  function open(type: "cancel" | "reschedule" | "review", item: Appointment) {
    setAcceptFee(false);
    setModal({ type, item });
    setError("");
    setTime("");
    setRating(5);
    setComment("");
    setPublicName("");
  }
  async function act() {
    if (!modal) return;
    setBusy(true);
    setError("");
    try {
      await command(modal.type, {
        id: modal.item.id,
        phone: identity,
        ...(modal.type === "reschedule"
          ? { starts_at: time, accept_late_fee: acceptFee }
          : modal.type === "review"
            ? { rating, comment, public_name: publicName }
            : {}),
      });
      setNotice(
        modal.type === "cancel"
          ? "Tu cita fue cancelada. Esperamos verte pronto."
          : modal.type === "reschedule"
            ? "¡Listo! Tu cita tiene un nuevo horario."
            : "¡Gracias por compartir tu experiencia!",
      );
      setModal(null);
      await load(identity);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const visible = items
    .filter((a) =>
      tab === "upcoming"
        ? a.status === "confirmed" && new Date(a.ends_at) >= new Date()
        : a.status !== "confirmed" || new Date(a.ends_at) < new Date(),
    )
    .sort((a, b) =>
      tab === "upcoming"
        ? new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime()
        : new Date(b.starts_at).getTime() - new Date(a.starts_at).getTime(),
    );
  return (
    <DataBoundary>
      <div className="content-page appointments-page">
        <Title
          eyebrow="TU ESPACIO PERSONAL"
          title="Mis citas"
          description="Tus próximos momentos de belleza y los que ya disfrutaste."
        />
        {!modal && <Alert message={error} />}{" "}
        {!identity ? (
          <form onSubmit={search} className="phone-card panel">
            <span className="phone-card-icon">
              <Phone size={29} />
            </span>
            <h2>Encuentra tus citas</h2>
            <p>Ingresa el teléfono que usaste para reservar.</p>
            <label className="field">
              Tu teléfono
              <div className="phone-input">
                <span>🇨🇷 +506</span>
                <input
                  type="tel"
                  inputMode="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="8888 8888"
                  autoComplete="tel-national"
                />
              </div>
            </label>
            <label className="check-field">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
              />
              Recordar en este dispositivo
            </label>
            <button className="btn full" disabled={busy}>
              {busy ? (
                <LoaderCircle className="spin" size={18} />
              ) : (
                "Ver mis citas"
              )}
            </button>
            <p className="field-hint">Sin cuentas ni contraseñas.</p>
          </form>
        ) : (
          <>
            <div className="identity-bar">
              <span>
                <Phone size={17} /> +506 {identity.slice(3)}
              </span>
              <button className="text-link" onClick={changePhone}>
                Cambiar número
              </button>
            </div>
            {notice && (
              <p className="success-notice" role="status">
                <CheckCircle2 size={19} />
                {notice}
              </p>
            )}
            <div className="tabs">
              <button
                className={tab === "upcoming" ? "active" : ""}
                onClick={() => setTab("upcoming")}
              >
                Próximas citas
              </button>
              <button
                className={tab === "history" ? "active" : ""}
                onClick={() => setTab("history")}
              >
                Mi historial
              </button>
              <button
                className="refresh-link"
                disabled={busy}
                onClick={() => void load(identity)}
              >
                Actualizar
              </button>
            </div>
            {[
              ...new Set(
                visible
                  .filter((a) => (a.session_count || 1) > 1)
                  .map((a) => a.booking_id),
              ),
            ].map((id) => {
              const sessions = items
                .filter((a) => a.booking_id === id)
                .sort(
                  (a, b) => (a.session_number || 1) - (b.session_number || 1),
                );
              const first = sessions[0];
              return (
                <details className="panel package-overview" key={id}>
                  <summary>
                    <strong>
                      {first.service_name} · {first.session_count} sesiones
                    </strong>
                    <span>
                      Total del paquete:{" "}
                      {money(first.package_total ?? first.price)}
                    </span>
                  </summary>
                  <p>
                    {sessions.filter((a) => a.status === "completed").length}{" "}
                    completadas ·{" "}
                    {sessions.filter((a) => a.status === "no_show").length}{" "}
                    perdidas por ausencia
                  </p>
                  {first.coupon_code && (
                    <p>
                      Cupón {first.coupon_code} · ahorro{" "}
                      {money(first.discount || 0)}
                    </p>
                  )}
                  <ol className="session-dates">
                    {sessions.map((a) => (
                      <li key={a.id}>
                        <strong>Sesión {a.session_number}</strong>
                        <span>
                          {dateLabel(a.starts_at)} · {timeLabel(a.starts_at)} ·{" "}
                          {a.status === "no_show"
                            ? "Perdida"
                            : statusLabel[a.status]}
                        </span>
                      </li>
                    ))}
                  </ol>
                  {first.package_policy && (
                    <p className="saved-package-policy">
                      {first.package_policy}
                    </p>
                  )}
                </details>
              );
            })}
            {busy && !items.length ? (
              <div className="loading">
                <LoaderCircle className="spin" />
                Buscando tus citas…
              </div>
            ) : !visible.length ? (
              <Empty
                title={
                  tab === "upcoming"
                    ? "Tu próximo momento te espera"
                    : "Tu historia empieza con una visita"
                }
                description={
                  tab === "upcoming"
                    ? "Todavía no tienes citas próximas. Elige tu servicio favorito y encuentra un espacio."
                    : "Aquí vas a encontrar tus visitas anteriores, cancelaciones y ausencias."
                }
              >
                <Link href="/reservar" className="btn">
                  Reservar una cita
                </Link>
              </Empty>
            ) : (
              <div className="appointments-list">
                {visible.map((a) => {
                  const canChange =
                    a.status === "confirmed" &&
                    new Date(a.starts_at).getTime() - Date.now() >=
                      (data?.settings.cancellation_hours || 0) * 3600000;
                  const canReschedule =
                    (a.session_count || 1) > 1
                      ? a.status === "confirmed" &&
                        +new Date(a.starts_at) > Date.now()
                      : canChange;
                  return (
                    <article className="appointment-card panel" key={a.id}>
                      <div className="appointment-date">
                        <strong>
                          {dateLabel(a.starts_at, { day: "2-digit" })}
                        </strong>
                        <span>
                          {dateLabel(a.starts_at, { month: "short" })}
                        </span>
                      </div>
                      <div className="appointment-main">
                        <span className={`badge ${a.status}`}>
                          {statusLabel[a.status]}
                        </span>
                        <h3>{a.service_name}</h3>
                        {(a.session_count || 1) > 1 && (
                          <span className="badge confirmed">
                            Sesión {a.session_number} de {a.session_count}
                          </span>
                        )}
                        <p>
                          <CalendarDays size={16} />
                          {dateLabel(a.starts_at)}
                        </p>
                        <p>
                          <Clock3 size={16} />
                          {timeLabel(a.starts_at)} ·{" "}
                          {duration(a.duration_minutes)}
                        </p>
                        <strong>
                          {(a.session_count || 1) > 1
                            ? "Incluida en tu paquete"
                            : money(a.price)}
                        </strong>
                        {a.coupon_code && (
                          <p className="field-hint">
                            Cupón {a.coupon_code} · ahorro{" "}
                            {money(a.discount || 0)}
                          </p>
                        )}
                        {!!a.pending_charges && (
                          <p>
                            Cargo de reprogramación pendiente:{" "}
                            {money(a.pending_charges)}
                          </p>
                        )}
                        {a.status === "no_show" &&
                          (a.session_count || 1) > 1 && (
                            <p className="field-hint">
                              Sesión perdida por ausencia. No se puede recuperar
                              ni reprogramar.
                            </p>
                          )}
                        {a.status === "confirmed" && !canChange && (
                          <p className="field-hint">
                            El plazo para cancelar tu cita venció. Escríbenos
                            para consultar.
                          </p>
                        )}
                        <div className="appointment-actions">
                          {a.coupon_eligible && (
                            <button
                              className="btn btn-outline"
                              onClick={() => {
                                setError("");
                                setCouponAppointment(a);
                              }}
                            >
                              Aplicar cupón
                            </button>
                          )}
                          {a.status === "confirmed" &&
                            (canChange || canReschedule ? (
                              <>
                                {canReschedule && (
                                  <button
                                    className="btn btn-soft"
                                    onClick={() => open("reschedule", a)}
                                  >
                                    Reprogramar
                                  </button>
                                )}
                                {canChange && (
                                  <button
                                    className="text-link danger"
                                    onClick={() => open("cancel", a)}
                                  >
                                    Cancelar cita
                                  </button>
                                )}
                                {!canChange && (
                                  <a
                                    className="text-link"
                                    href={whatsapp(
                                      data!.salon.phone,
                                      `Hola, necesito consultar la cancelación de mi cita de ${a.service_name}.`,
                                    )}
                                    target="_blank"
                                    rel="noreferrer"
                                  >
                                    Consultar por WhatsApp
                                  </a>
                                )}
                              </>
                            ) : (
                              <a
                                className="btn btn-soft"
                                target="_blank"
                                rel="noreferrer"
                                href={whatsapp(
                                  data!.salon.phone,
                                  `Hola, necesito consultar sobre mi cita de ${a.service_name}, ${dateLabel(a.starts_at)} a las ${timeLabel(a.starts_at)}.`,
                                )}
                              >
                                Contactar por WhatsApp
                              </a>
                            ))}
                          {a.status === "completed" && !a.reviewed && (
                            <button
                              className="btn btn-soft"
                              onClick={() => open("review", a)}
                            >
                              <Star size={16} /> Calificar mi visita
                            </button>
                          )}
                          {a.reviewed && (
                            <small className="muted">
                              <Heart size={14} /> Gracias por tu reseña
                            </small>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}
        {couponAppointment && (
          <Modal
            title="Aplicar cupón"
            onClose={() => {
              if (!busy) setCouponAppointment(null);
            }}
          >
            <AppointmentCoupon
              item={couponAppointment}
              phone={identity}
              onBusyChange={setBusy}
              onSaved={async () => {
                await load(identity);
                setNotice(
                  "¡Listo! Aplicamos tu cupón y actualizamos el total a pagar.",
                );
                setCouponAppointment(null);
              }}
            />
          </Modal>
        )}
        {modal && (
          <Modal
            title={
              modal.type === "cancel"
                ? "¿Cancelar tu cita?"
                : modal.type === "reschedule"
                  ? "Busquemos otro momento"
                  : "¿Cómo te sentiste?"
            }
            onClose={() => {
              if (!busy) {
                setModal(null);
                setError("");
              }
            }}
          >
            <Alert message={error} />
            {modal.type === "cancel" ? (
              <>
                <p>
                  Vas a cancelar <strong>{modal.item.service_name}</strong>, el{" "}
                  {dateLabel(modal.item.starts_at)} a las{" "}
                  {timeLabel(modal.item.starts_at)}.
                </p>
                <p className="muted">
                  El horario quedará disponible para otra clienta.
                </p>
                {(modal.item.session_count || 1) > 1 && (
                  <p className="field-hint">
                    Se cancela solo esta sesión. Las demás conservan sus fechas.
                    Los pagos se conservan; para cualquier ajuste económico
                    contacta al salón.
                  </p>
                )}
              </>
            ) : modal.type === "reschedule" ? (
              <>
                {fee > 0 && (
                  <label className="check-field">
                    <input
                      type="checkbox"
                      checked={acceptFee}
                      onChange={(e) => setAcceptFee(e.target.checked)}
                    />
                    Acepto el cargo de {money(fee)} por reprogramar con menos de{" "}
                    {modal.item.reschedule_free_hours} horas. El pago se
                    registra por separado.
                  </label>
                )}
                <SlotPicker
                  serviceId={modal.item.service_id}
                  value={time}
                  onChange={setTime}
                  exclude={modal.item.id}
                  phone={identity}
                  initialDay={localDay(new Date(modal.item.starts_at))}
                  maxDay={
                    modal.item.horizon_days
                      ? addDays(localDay(), modal.item.horizon_days)
                      : undefined
                  }
                />
              </>
            ) : (
              <>
                <p>
                  Tu opinión sobre {modal.item.service_name} nos ayuda a seguir
                  creciendo.
                </p>
                <div className="rating-picker" aria-label="Calificación">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      aria-label={`${n} estrella${n > 1 ? "s" : ""}`}
                      aria-pressed={n === rating}
                      onClick={() => setRating(n)}
                    >
                      <Star
                        size={34}
                        fill={n <= rating ? "currentColor" : "none"}
                      />
                    </button>
                  ))}
                </div>
                <label className="field">
                  Nombre que quieres mostrar
                  <input
                    maxLength={50}
                    value={publicName}
                    onChange={(e) => setPublicName(e.target.value)}
                    placeholder="Tu nombre o apodo"
                  />
                </label>
                <label className="field">
                  Tu comentario <span className="optional">Opcional</span>
                  <textarea
                    maxLength={1500}
                    rows={4}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Cuéntanos cómo fue tu visita"
                  />
                </label>
                <p className="field-hint">
                  Tu calificación, nombre elegido y comentario serán públicos
                  dentro de la app.
                </p>
              </>
            )}
            <div className="form-actions">
              <button
                className="text-link"
                disabled={busy}
                onClick={() => setModal(null)}
              >
                Volver
              </button>
              <button
                className={`btn ${modal.type === "cancel" ? "btn-danger" : ""}`}
                disabled={
                  busy ||
                  (modal.type === "reschedule" && !time) ||
                  (modal.type === "reschedule" && fee > 0 && !acceptFee) ||
                  (modal.type === "review" && !publicName.trim())
                }
                onClick={() => void act()}
              >
                {busy
                  ? "Guardando…"
                  : modal.type === "cancel"
                    ? "Sí, cancelar cita"
                    : modal.type === "reschedule"
                      ? "Confirmar nuevo horario"
                      : "Publicar mi reseña"}
              </button>
            </div>
          </Modal>
        )}
      </div>
    </DataBoundary>
  );
}
