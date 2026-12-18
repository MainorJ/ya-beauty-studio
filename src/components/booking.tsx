"use client";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  Flower2,
  Heart,
  LoaderCircle,
  MapPin,
} from "lucide-react";
import { api, command, useSalon } from "./provider";
import { Alert, DataBoundary, Title, scrollAppToTop } from "./ui";
import { SessionPicker, SessionDates } from "./session-picker";
import { CouponInput } from "./coupon-input";
import {
  dateLabel,
  timeLabel,
  duration,
  money,
  normalizePhone,
  localDay,
} from "@/lib/format";
import type { Appointment, CouponQuote } from "@/lib/types";
export function Booking() {
  const { data } = useSalon();
  const params = useSearchParams();
  const [step, setStep] = useState(0);
  const [serviceId, setServiceId] = useState("");
  const [times, setTimes] = useState<string[]>([]);
  const time = times[0] || "";
  const [quote, setQuote] = useState<CouponQuote | null>(null);
  const [packageConsent, setPackageConsent] = useState(false);
  const [reservedSessions, setReservedSessions] = useState<Appointment[]>([]);
  const requestKey = useRef<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Appointment | null>(null);
  const initializedService = useRef<string | null>(null);
  useEffect(() => {
    scrollAppToTop();
  }, [step]);
  useEffect(() => {
    const id = params.get("servicio");
    if (
      id &&
      initializedService.current !== id &&
      data?.services.some((s) => s.id === id)
    ) {
      setServiceId(id!);
      setStep(1);
      initializedService.current = id;
    }
  }, [params, data]);
  useEffect(() => {
    try {
      const saved = localStorage.getItem("ya-phone");
      if (saved) setPhone(saved.replace(/^506/, ""));
    } catch {}
  }, []);
  const service = data?.services.find((s) => s.id === serviceId);
  const sessionCount = service?.session_count || 1;
  const total = quote?.total ?? service?.price ?? 0;
  useEffect(() => {
    setQuote(null);
    setTimes([]);
    setPackageConsent(false);
    requestKey.current = null;
  }, [serviceId]);
  function nextDetails(e: React.FormEvent) {
    e.preventDefault();
    try {
      normalizePhone(phone);
      setError("");
      setStep(3);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function reserve() {
    if (!service) return;
    setBusy(true);
    setError("");
    try {
      const p = normalizePhone(phone);
      requestKey.current ||= crypto.randomUUID();
      const r = await command<{
        id: string;
        booking_id: string;
        total: number;
        appointment_ids?: string[];
      }>("book", {
        service_id: service.id,
        starts_at: time,
        starts_at_list: times,
        request_key: requestKey.current,
        expected_sessions: sessionCount,
        coupon_code: quote?.code || "",
        expected_total: total,
        package_consent: packageConsent,
        expected_policy: service.session_policy || "",
        expected_interval: service.min_interval_days ?? 15,
        expected_free_hours: service.reschedule_free_hours ?? 48,
        expected_late_fee: service.late_reschedule_fee ?? 5000,
        name,
        phone: p,
        email,
        consent,
        expected_price: service.price,
        expected_duration: service.duration_minutes,
      });
      try {
        if (remember) localStorage.setItem("ya-phone", p);
        else localStorage.removeItem("ya-phone");
      } catch {}
      // A successful booking remains successful even if the history request fails.
      const appointments = await api<Appointment[]>("phone", {
        phone: p,
      }).catch(() => []);
      const confirmationSessions: Appointment[] = times.map(
        (starts_at, index) => ({
          id:
            r.appointment_ids?.[index] ||
            (index === 0 ? r.id : `${r.id}-${index}`),
          booking_id: r.booking_id,
          session_number: index + 1,
          session_count: sessionCount,
          service_id: service.id,
          service_name: service.name,
          price: r.total ?? total,
          duration_minutes: service.duration_minutes,
          starts_at,
          ends_at: new Date(
            +new Date(starts_at) + service.duration_minutes * 60000,
          ).toISOString(),
          status: "confirmed",
        }),
      );
      const first = appointments.find((a) => a.id === r.id);
      setReservedSessions(
        first?.booking_id
          ? appointments
              .filter((a) => a.booking_id === first.booking_id)
              .sort((a, b) => (a.session_number || 1) - (b.session_number || 1))
          : confirmationSessions,
      );
      setResult(
        appointments.find((a) => a.id === r.id) || {
          id: r.id,
          service_id: service.id,
          service_name: service.name,
          price: r.total ?? total,
          duration_minutes: service.duration_minutes,
          starts_at: time,
          ends_at: new Date(
            new Date(time).getTime() + service.duration_minutes * 60000,
          ).toISOString(),
          status: "confirmed",
        },
      );
      setStep(4);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (result && step === 4)
    return (
      <DataBoundary>
        <div className="success-page">
          <span className="success-icon">
            <CheckCircle2 size={46} />
          </span>
          <p className="eyebrow">YA TIENES UN MOMENTO PARA TI</p>
          <h1>
            ¡Tu {sessionCount > 1 ? "paquete está" : "cita está"}{" "}
            <em>{sessionCount > 1 ? "confirmado" : "confirmada"}!</em>
          </h1>
          <p>Te esperamos con mucho cariño.</p>
          <div className="confirmation-card">
            <Flower2 size={30} />
            <h2>{result.service_name}</h2>
            {reservedSessions.length > 1 && (
              <SessionDates dates={reservedSessions.map((a) => a.starts_at)} />
            )}
            <p>
              <CalendarDays size={19} />
              {dateLabel(result.starts_at)}
            </p>
            <p>
              <Clock3 size={19} />
              {timeLabel(result.starts_at)} ·{" "}
              {duration(result.duration_minutes)}
            </p>
            <p>
              <MapPin size={19} />
              {data?.salon.name}
            </p>
            <div className="confirmation-total">
              <span>
                {sessionCount > 1
                  ? "Total de todo el paquete"
                  : "Total del servicio"}
              </span>
              <strong>{money(result.price)}</strong>
            </div>
            <small>
              Reserva {result.id.slice(0, 8).toUpperCase()} · Pago en el salón
            </small>
          </div>
          <Link href="/mis-citas" className="btn btn-lg">
            Ver mis citas
          </Link>
          <Link href="/" className="text-link">
            Volver al inicio
          </Link>
        </div>
      </DataBoundary>
    );
  return (
    <DataBoundary>
      <div className="content-page booking-page">
        <Title
          eyebrow="REGÁLATE UN RATITO PARA TI"
          title="Reserva tu momento"
          description="Un paso a la vez. Elige tu momento."
        />
        <ol className="steps">
          {["Servicio", "Día y hora", "Tus datos", "Confirmación"].map(
            (label, i) => (
              <li
                className={step === i ? "current" : step > i ? "done" : ""}
                aria-current={step === i ? "step" : undefined}
                key={label}
              >
                <span>{step > i ? <Check size={16} /> : i + 1}</span>
                {label}
              </li>
            ),
          )}
        </ol>
        <div className="booking-layout">
          <section className="panel booking-panel">
            <Alert message={error} />
            {step === 0 && (
              <>
                <h2>¿Cómo te gustaría consentirte?</h2>
                <p className="muted">Elige un servicio para empezar.</p>
                <div className="booking-services">
                  {data?.services.map((s) => (
                    <button
                      className={
                        serviceId === s.id
                          ? "booking-service chosen"
                          : "booking-service"
                      }
                      key={s.id}
                      onClick={() => {
                        setServiceId(s.id);
                        setTimes([]);
                        setStep(1);
                      }}
                    >
                      <span className="service-small-icon">
                        <Flower2 size={24} />
                      </span>
                      <span>
                        <strong>{s.name}</strong>
                        <small>
                          {(s.session_count || 1) > 1
                            ? `${s.session_count} sesiones · `
                            : ""}
                          {duration(s.duration_minutes)}
                          {(s.session_count || 1) > 1 ? " cada una" : ""}
                        </small>
                      </span>
                      <strong>{money(s.price)}</strong>
                    </button>
                  ))}
                </div>
              </>
            )}
            {step === 1 && service && (
              <>
                <SessionPicker
                  key={service.id}
                  service={service}
                  value={times}
                  onChange={(v) => {
                    setTimes(v);
                    requestKey.current = null;
                  }}
                />
                <div className="form-actions">
                  <button className="text-link" onClick={() => setStep(0)}>
                    Cambiar servicio
                  </button>
                  <button
                    className="btn"
                    disabled={times.filter(Boolean).length !== sessionCount}
                    onClick={() => setStep(2)}
                  >
                    Continuar
                  </button>
                </div>
              </>
            )}
            {step === 2 && (
              <form onSubmit={nextDetails}>
                <h2>Queremos conocerte</h2>
                <p className="muted">
                  Solo necesitamos unos datos para tu reserva.
                </p>
                <label className="field">
                  Tu nombre
                  <input
                    autoComplete="name"
                    required
                    minLength={2}
                    maxLength={100}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="¿Cómo te llamas?"
                  />
                </label>
                <label className="field">
                  Teléfono
                  <div className="phone-input">
                    <span>🇨🇷 +506</span>
                    <input
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel-national"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="8888 8888"
                    />
                  </div>
                  <small>
                    Usarás este número para consultar y gestionar tus citas.
                  </small>
                </label>
                <details className="optional-email">
                  <summary>
                    Agregar correo electrónico <span>Opcional</span>
                  </summary>
                  <label className="field">
                    Correo electrónico
                    <input
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="tu@correo.com"
                    />
                  </label>
                </details>
                <label className="check-field">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                  />
                  Recordar mi teléfono en este dispositivo
                </label>
                <label className="check-field">
                  <input
                    type="checkbox"
                    checked={consent}
                    required
                    onChange={(e) => setConsent(e.target.checked)}
                  />
                  <span>
                    Acepto las{" "}
                    <Link href="/privacidad" target="_blank">
                      políticas de reserva y privacidad
                    </Link>
                    .
                  </span>
                </label>
                <div className="form-actions">
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => setStep(1)}
                  >
                    Volver al horario
                  </button>
                  <button className="btn" type="submit">
                    Revisar mi cita
                  </button>
                </div>
              </form>
            )}
            {step === 3 && service && (
              <>
                <span className="review-heart">
                  <Heart size={30} />
                </span>
                <h2>Todo listo para tu visita</h2>
                <p className="muted">Revisa los detalles antes de confirmar.</p>
                <dl className="review-details">
                  <div>
                    <dt>Servicio</dt>
                    <dd>{service.name}</dd>
                  </div>
                  <div>
                    <dt>Día</dt>
                    <dd>{dateLabel(time)}</dd>
                  </div>
                  <div>
                    <dt>Hora</dt>
                    <dd>{timeLabel(time)}</dd>
                  </div>
                  <div>
                    <dt>Nombre</dt>
                    <dd>{name}</dd>
                  </div>
                  <div>
                    <dt>Teléfono</dt>
                    <dd>{phone}</dd>
                  </div>
                  <div>
                    <dt>Total</dt>
                    <dd>
                      {money(total)}
                      {sessionCount > 1 && " · paquete completo"}
                    </dd>
                  </div>
                </dl>
                {sessionCount > 1 && <SessionDates dates={times} />}
                <CouponInput
                  key={service.id}
                  serviceId={service.id}
                  quote={quote}
                  onChange={(v) => {
                    setQuote(v);
                    requestKey.current = null;
                  }}
                />
                {quote && (
                  <p>
                    Precio: {money(quote.subtotal)} · Descuento: −
                    {money(quote.discount)}
                    <br />
                    <strong>Total a pagar: {money(quote.total)}</strong>
                  </p>
                )}
                {sessionCount > 1 && (
                  <>
                    <details className="package-policy">
                      <summary>Condiciones de tu paquete</summary>
                      <p>
                        {service.session_policy ||
                          "Consulta con el salón las condiciones de este paquete."}
                      </p>
                      <p>
                        Reprogramar es gratis con{" "}
                        {service.reschedule_free_hours ?? 48} horas de
                        anticipación. Con menos anticipación:{" "}
                        {money(service.late_reschedule_fee ?? 5000)}. Una
                        ausencia consume la sesión.
                      </p>
                    </details>
                    <label className="check-field">
                      <input
                        type="checkbox"
                        checked={packageConsent}
                        onChange={(e) => setPackageConsent(e.target.checked)}
                      />
                      He leído y acepto las condiciones del paquete y sus cargos
                      de reprogramación.
                    </label>
                  </>
                )}
                <p className="policy-note">
                  Puedes cancelar
                  {sessionCount > 1 ? " hasta " : " o reprogramar hasta "}
                  {data?.settings.cancellation_hours}{" "}
                  {data?.settings.cancellation_hours === 1 ? "hora" : "horas"}{" "}
                  antes de tu cita. El pago se realiza en el salón.
                </p>
                <div className="form-actions">
                  <button
                    disabled={busy}
                    className="text-link"
                    onClick={() => setStep(2)}
                  >
                    Editar datos
                  </button>
                  <button
                    disabled={busy || (sessionCount > 1 && !packageConsent)}
                    className="btn"
                    onClick={() => void reserve()}
                  >
                    {busy ? (
                      <>
                        <LoaderCircle className="spin" size={18} /> Reservando…
                      </>
                    ) : (
                      "Confirmar mi cita"
                    )}
                  </button>
                </div>
              </>
            )}
          </section>
          {service && (
            <aside className="booking-summary">
              <div className="summary-photo">
                <img
                  src={service?.image_url || "/images/trabajo-1.webp"}
                  alt={service?.name || "Trabajo del salón"}
                />
              </div>
              <div className="summary-body">
                <p className="eyebrow">TU MOMENTO EN YA</p>
                <h3>{service?.name || "Elige tu servicio favorito"}</h3>
                {service && (
                  <>
                    <p>
                      <Clock3 size={16} />
                      {duration(service.duration_minutes)} de atención
                    </p>
                    {time && (
                      <p>
                        <CalendarDays size={16} />
                        {dateLabel(time, {
                          day: "numeric",
                          month: "short",
                        })}{" "}
                        · {timeLabel(time)}
                      </p>
                    )}
                    <div className="summary-total">
                      <span>
                        {sessionCount > 1
                          ? `Total · ${sessionCount} sesiones`
                          : "Total"}
                      </span>
                      <strong>{money(total)}</strong>
                    </div>
                  </>
                )}
                <p className="summary-love">
                  <Heart size={16} /> Un espacio reservado solo para ti.
                </p>
              </div>
            </aside>
          )}
        </div>
      </div>
    </DataBoundary>
  );
}
