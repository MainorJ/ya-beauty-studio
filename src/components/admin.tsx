"use client";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  CreditCard,
  Flower2,
  Images,
  LayoutDashboard,
  LoaderCircle,
  LockKeyhole,
  LogOut,
  MessageCircle,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Star,
  Users,
  X,
  MoreHorizontal,
  Ticket,
} from "lucide-react";
import { api, command, useSalon } from "./provider";
import { Alert, Empty, Loading, Modal, Title, scrollAppToTop } from "./ui";
import { SlotPicker } from "./slots";
import {
  addDays,
  dateLabel,
  duration,
  localDay,
  money,
  statusLabel,
  timeLabel,
  whatsapp,
  normalizePhone,
  withDateTimeSeconds,
} from "@/lib/format";
import type {
  AdminData,
  Appointment,
  Customer,
  Portfolio,
  Service,
  CouponQuote,
} from "@/lib/types";
import { prepareImageUpload } from "@/lib/image-upload";
import {
  PackageFields,
  Promotions,
  Charges,
  WeekOverview,
} from "./admin-extras";
import { SessionPicker } from "./session-picker";
import { uniquePayments } from "@/lib/packages";
import { mondayOfWeek } from "@/lib/agenda";
import { CouponInput } from "./coupon-input";
import { AppointmentCoupon } from "./appointment-coupon";

type Section =
  | "overview"
  | "calendar"
  | "customers"
  | "payments"
  | "services"
  | "promotions"
  | "portfolio"
  | "reviews"
  | "settings";
type AdminSection = Section | "more";
const sections: { id: Section; name: string; icon: typeof CalendarDays }[] = [
  { id: "overview", name: "Mi día", icon: LayoutDashboard },
  { id: "calendar", name: "Agenda", icon: CalendarDays },
  { id: "customers", name: "Clientas", icon: Users },
  { id: "payments", name: "Pagos", icon: CreditCard },
  { id: "services", name: "Servicios", icon: Sparkles },
  { id: "promotions", name: "Promociones", icon: Ticket },
  { id: "portfolio", name: "Galería", icon: Images },
  { id: "reviews", name: "Reseñas", icon: Star },
  { id: "settings", name: "Configuración", icon: Settings },
];
const values = (e: FormEvent<HTMLFormElement>) =>
  Object.fromEntries(new FormData(e.currentTarget));
export function Admin() {
  const { data: publicData, refresh } = useSalon();
  const [data, setData] = useState<AdminData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pin, setPin] = useState("");
  const [section, setSection] = useState<AdminSection>("overview");
  useEffect(() => {
    scrollAppToTop();
  }, [section]);
  const [day, setDay] = useState(localDay());
  const [view, setView] = useState<"day" | "week" | "month">("day");
  const [query, setQuery] = useState("");
  const [detail, setDetail] = useState<Appointment | null>(null);
  const [editingService, setEditingService] = useState<Partial<Service> | null>(
    null,
  );
  const [editingImage, setEditingImage] = useState<Partial<Portfolio> | null>(
    null,
  );
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [manual, setManual] = useState(false);
  const [block, setBlock] = useState(false);
  const [editingHero, setEditingHero] = useState(false);
  const [reschedule, setReschedule] = useState<Appointment | null>(null);
  const [newTime, setNewTime] = useState("");
  const [cancelConfirm, setCancelConfirm] = useState<Appointment | null>(null);
  const reload = useCallback(async () => {
    try {
      const d = await api<AdminData>("admin");
      setData(d);
      return d;
    } catch (e) {
      if (!(e as Error).message.includes("Acceso privado"))
        setError((e as Error).message);
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);
  useEffect(() => {
    if (
      !data ||
      !["overview", "calendar", "payments", "customers", "reviews"].includes(
        section,
      ) ||
      detail ||
      manual ||
      block ||
      reschedule ||
      cancelConfirm ||
      customer
    )
      return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void reload();
    }, 15000);
    return () => clearInterval(timer);
  }, [
    !!data,
    section,
    detail,
    manual,
    block,
    reschedule,
    cancelConfirm,
    customer,
    reload,
  ]);
  async function authenticate(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("login", { pin });
      setPin("");
      await reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function logout() {
    await api("logout", {});
    setData(null);
    setPin("");
    setError("");
  }
  async function save(action: string, body: unknown) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await command(action, body);
      await reload();
      await refresh();
      setNotice("Los cambios se guardaron.");
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  const today = localDay();
  const todayAppointments =
    data?.appointments.filter(
      (a) => localDay(new Date(a.starts_at)) === today,
    ) || [];
  const upcoming = (data?.appointments || [])
    .filter(
      (a) => a.status === "confirmed" && a.starts_at > new Date().toISOString(),
    )
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const pending = uniquePayments(
    data?.appointments.filter(
      (a) =>
        a.payment_status === "pending" &&
        (a.status !== "cancelled" || a.booking_has_active_sessions),
    ) || [],
  );
  const paid = uniquePayments(
    data?.appointments.filter((a) => a.payment_status === "paid") || [],
  );
  const pendingTotal =
    pending.reduce((s, a) => s + (a.payment_amount ?? a.price), 0) +
    (data?.charges || [])
      .filter((c) => c.status === "pending")
      .reduce((s, c) => s + c.amount, 0);
  const paidTotal =
    paid.reduce((s, a) => s + (a.payment_amount ?? a.price), 0) +
    (data?.charges || [])
      .filter((c) => c.status === "paid")
      .reduce((s, c) => s + c.amount, 0);
  const filteredCustomers =
    data?.customers.filter((c) =>
      `${c.name} ${c.phone}`.toLowerCase().includes(query.toLowerCase()),
    ) || [];
  const dates = useMemo(() => {
    if (view === "day") return [day];
    if (view === "week")
      return Array.from({ length: 7 }, (_, i) => addDays(mondayOfWeek(day), i));
    const first = day.slice(0, 8) + "01";
    const weekday = new Date(`${first}T12:00:00-06:00`).getUTCDay();
    return Array.from({ length: 42 }, (_, i) => addDays(first, i - weekday));
  }, [day, view]);
  const openDetail = (a: Appointment) => {
    setDetail(a);
    setError("");
  };
  function appointmentRow(a: Appointment, showDate = false) {
    return (
      <button
        className="admin-appointment"
        key={a.id}
        onClick={() => openDetail(a)}
      >
        <div className="admin-time">
          {showDate && (
            <small>
              {dateLabel(a.starts_at, { day: "numeric", month: "short" })}
            </small>
          )}
          <strong>{timeLabel(a.starts_at)}</strong>
          <span>{duration(a.duration_minutes)}</span>
          {!!a.buffer_minutes && <small>+ {a.buffer_minutes} min</small>}
        </div>
        <span className={`appointment-mark ${a.status}`} />
        <div className="admin-person">
          <strong>{a.customer_name}</strong>
          <span>{a.service_name}</span>
          {(a.session_count || 1) > 1 && (
            <small>
              Sesión {a.session_number} de {a.session_count} · total del paquete
            </small>
          )}
        </div>
        <div className="admin-amount">
          <strong>{money(a.price)}</strong>
          <span className={`badge ${a.payment_status}`}>
            {statusLabel[a.payment_status || "pending"]}
          </span>
        </div>
        <span className={`badge status-desktop ${a.status}`}>
          {statusLabel[a.status]}
        </span>
      </button>
    );
  }
  if (loading) return <Loading />;
  if (!data)
    return (
      <div className="admin-login panel">
        <span className="phone-card-icon">
          <LockKeyhole size={30} />
        </span>
        <p className="eyebrow">SOLO PARA LA ANFITRIONA</p>
        <h1>
          Hola, Yacjzeel <HeartIcon />
        </h1>
        <p className="muted">Tu estudio, en un solo lugar.</p>
        <form onSubmit={authenticate}>
          <Alert message={error} />
          <label className="field">
            Tu código de acceso
            <input
              autoFocus
              type="password"
              inputMode="numeric"
              pattern="[0-9]{8,20}"
              autoComplete="current-password"
              minLength={8}
              maxLength={20}
              required
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="Ingresa tu código"
            />
          </label>
          <button disabled={busy} className="btn full">
            {busy ? "Ingresando…" : "Entrar a mi panel"}
          </button>
        </form>
        {publicData?.demo && (
          <p className="demo-pin">
            Demo local · código de prueba: <strong>48271635</strong>
          </p>
        )}
      </div>
    );
  return (
    <div className="admin-layout">
      <nav className="bottom-nav admin-bottom-nav" aria-label="Administración">
        {(
          [
            { id: "overview", name: "Inicio", icon: LayoutDashboard },
            { id: "calendar", name: "Agenda", icon: CalendarDays },
            { id: "customers", name: "Clientas", icon: Users },
            { id: "payments", name: "Pagos", icon: CreditCard },
            { id: "more", name: "Más", icon: MoreHorizontal },
          ] as const
        ).map((s) => {
          const active =
            s.id === "more"
              ? [
                  "more",
                  "services",
                  "portfolio",
                  "reviews",
                  "settings",
                ].includes(section)
              : section === s.id;
          return (
            <button
              key={s.id}
              className={active ? "active" : ""}
              aria-current={active ? "page" : undefined}
              onClick={() => {
                setSection(s.id);
                setError("");
                setNotice("");
                setQuery("");
              }}
            >
              <span className="nav-icon">
                <s.icon size={23} strokeWidth={active ? 2 : 1.7} />
                {s.id === "payments" && pending.length > 0 && (
                  <span className="nav-count">{pending.length}</span>
                )}
              </span>
              <span>{s.name}</span>
            </button>
          );
        })}
      </nav>
      <div className="admin-content">
        <div className="admin-topline">
          {[
            "services",
            "promotions",
            "portfolio",
            "reviews",
            "settings",
          ].includes(section) ? (
            <button className="text-link" onClick={() => setSection("more")}>
              <ChevronLeft size={17} /> Volver a Más
            </button>
          ) : (
            <span>
              <span className="admin-dot" /> Tu agenda está al día
            </span>
          )}
          <button
            className="text-link"
            disabled={busy}
            onClick={() => void reload()}
          >
            Actualizar
          </button>
        </div>
        <Alert message={error} />
        {notice && (
          <p className="success-notice" role="status">
            <Check size={17} />
            {notice}
          </p>
        )}
        {section === "more" && (
          <>
            <Title
              eyebrow="TODO EN TU ESTUDIO"
              title="A tu manera"
              description="Tus servicios, tus detalles y tu forma de cuidar."
            />
            <button
              className="cover-shortcut"
              onClick={() => setEditingHero(true)}
            >
              <img src={data.salon.hero_url} alt="" />
              <span>
                <strong>Foto de Inicio</strong>
                <small>Cambia la imagen principal de la app</small>
              </span>
              <ChevronRight size={20} />
            </button>
            <div className="admin-menu">
              {sections
                .filter(
                  (s) =>
                    !["overview", "calendar", "customers", "payments"].includes(
                      s.id,
                    ),
                )
                .map((s) => (
                  <button
                    key={s.id}
                    className="menu-item"
                    onClick={() => {
                      setSection(s.id);
                      setError("");
                      setNotice("");
                    }}
                  >
                    <span className="menu-icon">
                      <s.icon size={24} />
                    </span>
                    <span>
                      <strong>
                        {s.name === "Mi día" ? "Resumen del día" : s.name}
                      </strong>
                      <small>
                        {
                          {
                            overview: "Citas, visitas y pagos de hoy",
                            services: "Servicios, precios y categorías",
                            promotions: "Cupones y servicios permitidos",
                            portfolio: "Tus trabajos y fotografías",
                            reviews: "Lo que cuentan tus clientas",
                            settings: "Información, horarios y código privado",
                          }[
                            s.id as
                              | "overview"
                              | "services"
                              | "portfolio"
                              | "reviews"
                              | "settings"
                          ]
                        }
                      </small>
                    </span>
                    <ChevronRight size={18} />
                  </button>
                ))}
            </div>
            <button className="logout" onClick={() => void logout()}>
              <LogOut size={18} /> Cerrar sesión
            </button>
          </>
        )}
        {section === "overview" && (
          <>
            <Title
              eyebrow={dateLabel(new Date().toISOString(), {
                weekday: "long",
                day: "numeric",
                month: "long",
              }).toUpperCase()}
              title="Tu estudio, hoy"
              description={`Bienvenida, ${data.staff.name.split(" ")[0]}. Este es tu estudio hoy.`}
            >
              <button className="btn" onClick={() => setManual(true)}>
                <Plus size={18} /> Nueva cita
              </button>
            </Title>
            <div className="stats-grid">
              <Stat
                title="Citas de hoy"
                value={String(
                  todayAppointments.filter((a) => a.status === "confirmed")
                    .length,
                )}
                icon={<CalendarDays />}
              />
              <Stat
                title="Próximas citas"
                value={String(upcoming.length)}
                icon={<Clock3 />}
              />
              <Stat
                title="Por cobrar"
                value={money(pendingTotal)}
                icon={<CreditCard />}
              />
              <Stat
                title="Pagos registrados"
                value={money(paidTotal)}
                icon={<Check />}
              />
            </div>
            <button
              className="cover-shortcut"
              onClick={() => setEditingHero(true)}
            >
              <img src={data.salon.hero_url} alt="" />
              <span>
                <strong>Cambiar foto de Inicio</strong>
                <small>Personaliza la primera imagen de tu estudio</small>
              </span>
              <ChevronRight size={20} />
            </button>
            <div className="admin-overview-grid">
              <section className="panel">
                <div className="panel-heading">
                  <h2>La agenda de hoy</h2>
                  <button
                    className="text-link"
                    onClick={() => {
                      setSection("calendar");
                      setDay(today);
                      setView("day");
                    }}
                  >
                    Ver agenda
                  </button>
                </div>
                {todayAppointments.length ? (
                  todayAppointments.map((a) => appointmentRow(a))
                ) : (
                  <Empty
                    title="Hoy tienes espacio para ti"
                    description="Las citas que reserven tus clientas aparecerán aquí."
                  />
                )}
              </section>
              <section className="panel">
                <div className="panel-heading">
                  <h2>Próximas visitas</h2>
                  <span className="badge">{upcoming.length}</span>
                </div>
                {upcoming.length ? (
                  upcoming.slice(0, 5).map((a) => appointmentRow(a, true))
                ) : (
                  <Empty
                    title="La próxima visita llegará pronto"
                    description="Las nuevas reservas aparecerán aquí con su fecha y hora."
                  />
                )}
                {upcoming.length > 5 && (
                  <button
                    className="btn btn-soft full"
                    onClick={() => setSection("calendar")}
                  >
                    Ver toda la agenda
                  </button>
                )}
              </section>
              <aside className="panel day-note">
                <Flower2 size={38} strokeWidth={1} />
                <h3>Cada detalle cuenta.</h3>
                <p>Una atención cercana hace que quieran volver.</p>
                <hr />
                <div>
                  <span>Completadas hoy</span>
                  <strong>
                    {
                      todayAppointments.filter((a) => a.status === "completed")
                        .length
                    }
                  </strong>
                </div>
                <div>
                  <span>Canceladas</span>
                  <strong>
                    {
                      data.appointments.filter((a) => a.status === "cancelled")
                        .length
                    }
                  </strong>
                </div>
                <div>
                  <span>No asistieron</span>
                  <strong>
                    {
                      data.appointments.filter((a) => a.status === "no_show")
                        .length
                    }
                  </strong>
                </div>
                <div>
                  <span>Pagos registrados</span>
                  <strong>{paid.length}</strong>
                </div>
              </aside>
            </div>
          </>
        )}
        {section === "calendar" && (
          <>
            <Title eyebrow="CADA VISITA, EN SU LUGAR" title="Tu agenda">
              <div className="button-row">
                <button
                  className="btn btn-outline"
                  onClick={() => {
                    setError("");
                    setBlock(true);
                  }}
                >
                  <SlidersHorizontal size={17} /> Bloquear horario
                </button>
                <button className="btn" onClick={() => setManual(true)}>
                  <Plus size={17} /> Nueva cita
                </button>
              </div>
            </Title>
            <WeekOverview
              day={day}
              data={data}
              onSelect={(d) => {
                setDay(d);
                setView("day");
              }}
            />
            <section className="panel">
              <div className="calendar-toolbar">
                <div className="button-row">
                  <button
                    aria-label="Periodo anterior"
                    className="icon-btn"
                    onClick={() =>
                      setDay(
                        addDays(
                          day,
                          view === "month" ? -28 : view === "week" ? -7 : -1,
                        ),
                      )
                    }
                  >
                    <ChevronLeft size={19} />
                  </button>
                  <input
                    aria-label="Día de la agenda"
                    type="date"
                    value={day}
                    onChange={(e) => setDay(e.target.value || today)}
                  />
                  <button
                    aria-label="Periodo siguiente"
                    className="icon-btn"
                    onClick={() =>
                      setDay(
                        addDays(
                          day,
                          view === "month" ? 28 : view === "week" ? 7 : 1,
                        ),
                      )
                    }
                  >
                    <ChevronRight size={19} />
                  </button>
                  <button className="text-link" onClick={() => setDay(today)}>
                    Hoy
                  </button>
                </div>
                <div className="segmented">
                  {(["day", "week", "month"] as const).map((v) => (
                    <button
                      className={view === v ? "active" : ""}
                      key={v}
                      onClick={() => setView(v)}
                    >
                      {{ day: "Día", week: "Semana", month: "Mes" }[v]}
                    </button>
                  ))}
                </div>
              </div>
              {view === "month" ? (
                <div className="month-grid">
                  {["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"].map(
                    (d) => (
                      <strong key={d} className="month-label">
                        {d}
                      </strong>
                    ),
                  )}
                  {dates.map((d) => {
                    const a = data.appointments.filter(
                      (a) =>
                        localDay(new Date(a.starts_at)) === d &&
                        a.status !== "cancelled",
                    );
                    return (
                      <button
                        className={`month-day ${d === today ? "today" : ""} ${d.slice(5, 7) !== day.slice(5, 7) ? "outside" : ""}`}
                        key={d}
                        aria-label={`${dateLabel(`${d}T12:00:00-06:00`, { weekday: "long", day: "numeric", month: "long" })}, ${a.length} ${a.length === 1 ? "cita" : "citas"}`}
                        onClick={() => {
                          setDay(d);
                          setView("day");
                        }}
                      >
                        <span>{Number(d.slice(-2))}</span>
                        {a.length > 0 && (
                          <small>
                            {a.length} {a.length === 1 ? "cita" : "citas"}
                          </small>
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : view === "week" ? (
                <div className="week-grid">
                  {dates.map((d) => (
                    <div className="week-column" key={d}>
                      <button
                        className="week-column-title"
                        onClick={() => {
                          setDay(d);
                          setView("day");
                        }}
                      >
                        {dateLabel(`${d}T12:00:00-06:00`, {
                          weekday: "short",
                          day: "numeric",
                        })}
                      </button>
                      {data.appointments
                        .filter(
                          (a) =>
                            localDay(new Date(a.starts_at)) === d &&
                            a.status !== "cancelled",
                        )
                        .map((a) => (
                          <button
                            className={`week-event ${a.status}`}
                            key={a.id}
                            onClick={() => openDetail(a)}
                          >
                            <strong>{timeLabel(a.starts_at)}</strong>
                            <span>{a.customer_name}</span>
                            <small>{a.service_name}</small>
                          </button>
                        ))}
                    </div>
                  ))}
                </div>
              ) : (
                <div>
                  <div className="panel-heading">
                    <h3>{dateLabel(`${day}T12:00:00-06:00`)}</h3>
                    <span className="muted">Hora de Costa Rica</span>
                  </div>
                  {data.appointments
                    .filter((a) => localDay(new Date(a.starts_at)) === day)
                    .map((a) => appointmentRow(a))}
                  {!data.appointments.some(
                    (a) => localDay(new Date(a.starts_at)) === day,
                  ) && (
                    <Empty
                      title="Un día con posibilidades"
                      description="No hay citas registradas para esta fecha."
                    />
                  )}
                </div>
              )}
            </section>
            <section className="panel block-list">
              <div className="panel-heading">
                <h2>Descansos y bloqueos</h2>
              </div>
              {data.blocks.length ? (
                data.blocks.map((b) => (
                  <div className="list-row" key={b.id}>
                    <div>
                      <strong>{b.reason}</strong>
                      <p>
                        {dateLabel(b.starts_at, {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}{" "}
                        · {timeLabel(b.starts_at)} —{" "}
                        {dateLabel(b.ends_at, {
                          day: "numeric",
                          month: "short",
                        })}{" "}
                        {timeLabel(b.ends_at)}
                      </p>
                    </div>
                    <button
                      className="btn btn-outline"
                      disabled={busy}
                      onClick={() => void save("unblock", { id: b.id })}
                    >
                      Quitar bloqueo
                    </button>
                  </div>
                ))
              ) : (
                <p className="muted">No hay bloqueos registrados.</p>
              )}
            </section>
          </>
        )}
        {section === "customers" && (
          <>
            <Title
              eyebrow="CADA CLIENTA TIENE SU HISTORIA"
              title="Tus clientas"
              description="Visitas, próximas citas y notas de atención en un solo lugar."
            />
            <label className="search admin-search">
              <Search size={18} />
              <input
                aria-label="Buscar clienta"
                placeholder="Buscar por nombre o teléfono"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <div className="panel">
              {filteredCustomers.map((c) => (
                <button
                  className="customer-row"
                  key={c.id}
                  onClick={() => {
                    setCustomer(c);
                    setError("");
                  }}
                >
                  <span className="avatar">{c.name[0]}</span>
                  <div>
                    <strong>{c.name}</strong>
                    <span>+{c.phone}</span>
                  </div>
                  <span>
                    {
                      data.appointments.filter(
                        (a) =>
                          a.customer_id === c.id && a.status === "completed",
                      ).length
                    }{" "}
                    visitas
                  </span>
                </button>
              ))}
              {!filteredCustomers.length && (
                <Empty
                  title="Las relaciones bonitas empiezan aquí"
                  description="Las clientas aparecerán cuando hagan su primera reserva."
                />
              )}
            </div>
          </>
        )}
        {section === "payments" && (
          <>
            <Title
              eyebrow="TODO CLARO, TODO EN ORDEN"
              title="Control de pagos"
              description="Registro manual de pagos recibidos en el salón."
            />
            <div className="stats-grid">
              <Stat
                title="Por cobrar"
                value={money(pendingTotal)}
                icon={<CreditCard />}
              />
              <Stat
                title="Pagos registrados"
                value={money(paidTotal)}
                icon={<Check />}
              />
              <Stat
                title="Reservas pendientes de pago"
                value={String(pending.length)}
                icon={<Clock3 />}
              />
            </div>
            <div className="panel">
              <div className="panel-heading">
                <h2>Pendientes</h2>
              </div>
              {pending.length ? (
                pending.map((a) => appointmentRow(a))
              ) : (
                <Empty
                  title="Todo al día"
                  description="No hay pagos pendientes."
                />
              )}
              <div className="panel-heading">
                <h2>Pagos registrados</h2>
              </div>
              {paid.map((a) => appointmentRow(a))}
            </div>
            <Charges data={data} busy={busy} save={save} />
          </>
        )}
        {section === "promotions" && (
          <Promotions data={data} busy={busy} save={save} />
        )}
        {section === "services" && (
          <>
            <Title
              eyebrow="TU CARTA DE BELLEZA"
              title="Servicios y categorías"
              description="Los cambios se reflejan en el catálogo. Las citas conservan el precio y duración acordados."
            >
              <button
                className="btn"
                onClick={() => {
                  setEditingService({
                    active: true,
                    category_id: data.categories[0]?.id,
                    price: 0,
                    duration_minutes: 60,
                    buffer_minutes: 0,
                  });
                  setError("");
                }}
              >
                <Plus size={17} /> Agregar servicio
              </button>
            </Title>
            <div className="panel category-editor">
              <h3>Categorías</h3>
              <div className="chips">
                {data.categories.map((c) => (
                  <form
                    className="category-edit"
                    key={c.id}
                    onSubmit={(e) => {
                      e.preventDefault();
                      const v = values(e);
                      void save("category", { id: c.id, name: v.name });
                    }}
                  >
                    <input
                      aria-label={`Categoría ${c.name}`}
                      name="name"
                      defaultValue={c.name}
                      required
                      minLength={2}
                    />
                    <button
                      className="icon-btn"
                      aria-label={`Guardar categoría ${c.name}`}
                      disabled={busy}
                    >
                      <Check size={16} />
                    </button>
                  </form>
                ))}
              </div>
              <form
                className="inline-form"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const v = values(e);
                  if (await save("category", { id: "", name: v.name }))
                    form.reset();
                }}
              >
                <input
                  aria-label="Nueva categoría"
                  name="name"
                  placeholder="Nueva categoría"
                  required
                  minLength={2}
                />
                <button className="btn btn-soft" disabled={busy}>
                  Agregar
                </button>
              </form>
            </div>
            <div className="panel">
              {data.services.map((s) => (
                <div className="list-row" key={s.id}>
                  <div>
                    <strong>{s.name}</strong>
                    <p>
                      {money(s.price)} · {duration(s.duration_minutes)} ·{" "}
                      {
                        data.categories.find((c) => c.id === s.category_id)
                          ?.name
                      }{" "}
                      {!s.active && (
                        <span className="badge cancelled">Inactivo</span>
                      )}
                    </p>
                    {!!s.buffer_minutes && (
                      <small className="muted">
                        + {s.buffer_minutes} min de preparación o descanso
                      </small>
                    )}
                  </div>
                  <button
                    className="btn btn-outline"
                    onClick={() => {
                      setEditingService(s);
                      setError("");
                    }}
                  >
                    Editar
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
        {section === "portfolio" && (
          <>
            <Title
              eyebrow="INSPIRACIÓN QUE PUEDES COMPARTIR"
              title="Tu galería"
            >
              <button
                className="btn"
                onClick={() => {
                  setEditingImage({
                    active: true,
                    featured: false,
                    consent_confirmed: false,
                  });
                  setError("");
                }}
              >
                <Plus size={17} /> Agregar fotografía
              </button>
            </Title>
            <div className="admin-gallery">
              {data.portfolio.map((p) => (
                <article className="panel" key={p.id}>
                  <img src={p.url} alt={p.title} loading="lazy" />
                  <div>
                    <h3>{p.title}</h3>
                    <p>
                      {!p.active
                        ? "Oculta"
                        : p.consent_confirmed
                          ? "Publicada"
                          : "Autorización pendiente"}
                      {p.featured ? " · Destacada" : ""}
                    </p>
                    <button
                      className="btn btn-outline"
                      onClick={() => {
                        setEditingImage(p);
                        setError("");
                      }}
                    >
                      Editar fotografía
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
        {section === "reviews" && (
          <>
            <Title
              eyebrow="ESCUCHAR TAMBIÉN ES CUIDAR"
              title="Reseñas de tus clientas"
              description="Opiniones públicas asociadas a citas completadas."
            />
            <div className="reviews-grid">
              {data.reviews.map((r) => (
                <article className="review-card" key={r.id}>
                  <div className="stars">
                    {Array.from({ length: r.rating }, (_, i) => (
                      <Star key={i} size={17} fill="currentColor" />
                    ))}
                  </div>
                  <p>{r.comment || "Sin comentario"}</p>
                  <strong>{r.public_name}</strong>
                  <small>
                    {r.service_name} ·{" "}
                    {dateLabel(r.created_at, {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </small>
                </article>
              ))}
            </div>
            {!data.reviews.length && (
              <Empty
                title="Pronto vas a conocer sus experiencias"
                description="Al completar una cita, la clienta podrá calificar su visita desde Mis citas."
              />
            )}
          </>
        )}
        {section === "settings" && (
          <>
            <Title eyebrow="A TU MANERA" title="Configuración del estudio" />
            <SettingsForms
              key={JSON.stringify([data.salon, data.settings])}
              data={data}
              busy={busy}
              save={save}
            />
            <details className="settings-group">
              <summary>Horarios de atención</summary>
              <section className="panel settings-panel">
                <p className="muted">
                  El servicio y su preparación deben terminar dentro de este
                  horario.
                </p>
                {data.hours.map((h) => (
                  <form
                    key={h.id}
                    className="hours-row"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const v = values(e);
                      void save("hours", {
                        weekday: h.weekday,
                        opens: v.opens,
                        closes: v.closes,
                        active: v.active === "on",
                      });
                    }}
                  >
                    <label className="check-field">
                      <input
                        name="active"
                        type="checkbox"
                        defaultChecked={h.active}
                      />
                      {
                        [
                          "Domingo",
                          "Lunes",
                          "Martes",
                          "Miércoles",
                          "Jueves",
                          "Viernes",
                          "Sábado",
                        ][h.weekday]
                      }
                    </label>
                    <input
                      aria-label={`Apertura ${h.weekday}`}
                      name="opens"
                      type="time"
                      defaultValue={h.opens.slice(0, 5)}
                      required
                    />
                    <span>a</span>
                    <input
                      aria-label={`Cierre ${h.weekday}`}
                      name="closes"
                      type="time"
                      defaultValue={h.closes.slice(0, 5)}
                      required
                    />
                    <button className="btn btn-soft" disabled={busy}>
                      Guardar
                    </button>
                  </form>
                ))}
              </section>
            </details>
            <details className="settings-group">
              <summary>Tu código privado</summary>
              <section className="panel settings-panel">
                <p className="muted">
                  Al cambiarlo se cerrarán las sesiones existentes.
                </p>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const v = values(e);
                    setBusy(true);
                    try {
                      if (v.next !== v.confirm)
                        throw new Error("Los códigos nuevos no coinciden.");
                      await api("change-pin", {
                        current: v.current,
                        next: v.next,
                      });
                      setData(null);
                      setPin("");
                      setNotice("");
                      setError("");
                    } catch (e) {
                      setError((e as Error).message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <div className="form-grid">
                    {[
                      ["current", "Código actual"],
                      ["next", "Nuevo código"],
                      ["confirm", "Confirmar nuevo código"],
                    ].map(([n, label]) => (
                      <label className="field" key={n}>
                        {label}
                        <input
                          type="password"
                          inputMode="numeric"
                          name={n}
                          pattern="[0-9]{8,20}"
                          minLength={8}
                          maxLength={20}
                          required
                          autoComplete={
                            n === "current"
                              ? "current-password"
                              : "new-password"
                          }
                        />
                      </label>
                    ))}
                  </div>
                  <button className="btn" disabled={busy}>
                    Cambiar mi código
                  </button>
                </form>
              </section>
            </details>
          </>
        )}
      </div>
      {detail && (
        <Modal
          title="Detalle de la cita"
          onClose={() => {
            if (!busy) {
              setDetail(null);
              setError("");
            }
          }}
        >
          <Alert message={error} />
          <p className={`badge ${detail.status}`}>
            {statusLabel[detail.status]}
          </p>
          <h3 className="detail-name">{detail.customer_name}</h3>
          <p>{detail.service_name}</p>
          {(detail.session_count || 1) > 1 && (
            <p className="badge confirmed">
              Sesión {detail.session_number} de {detail.session_count} · Total
              del paquete: {money(detail.package_total ?? detail.price)}
            </p>
          )}
          {detail.coupon_code && (
            <p className="field-hint">
              Cupón {detail.coupon_code} · descuento{" "}
              {money(detail.discount || 0)}
            </p>
          )}
          {detail.coupon_eligible && (
            <details className="coupon-input">
              <summary>Aplicar cupón a esta cita</summary>
              <AppointmentCoupon
                key={detail.id}
                item={detail}
                onBusyChange={setBusy}
                onSaved={async () => {
                  await reload();
                  setNotice(
                    "Cupón aplicado. El total y el pago pendiente están actualizados.",
                  );
                  setDetail(null);
                }}
              />
            </details>
          )}
          {detail.package_policy && (
            <details className="package-policy">
              <summary>Condiciones acordadas</summary>
              <p>{detail.package_policy}</p>
            </details>
          )}
          <p>
            {dateLabel(detail.starts_at)} · {timeLabel(detail.starts_at)} ·{" "}
            {duration(detail.duration_minutes)}
          </p>
          {!!detail.buffer_minutes && detail.occupied_until && (
            <p className="field-hint">
              Preparación o descanso: {detail.buffer_minutes} min después del
              servicio. Fin previsto: {timeLabel(detail.occupied_until)}.
            </p>
          )}
          <p>
            <strong>{money(detail.price)}</strong> · +{detail.phone}
          </p>
          <a
            className="btn btn-outline full"
            href={whatsapp(
              detail.phone!,
              `Hola ${detail.customer_name}, te recordamos tu cita de ${detail.service_name} en ${data.salon.name}, el ${dateLabel(detail.starts_at)} a las ${timeLabel(detail.starts_at)}. ¡Te esperamos!`,
            )}
            target="_blank"
            rel="noreferrer"
          >
            <MessageCircle size={17} /> Abrir recordatorio en WhatsApp
          </a>
          <p className="field-hint">
            Revisa el texto y envía el mensaje desde WhatsApp.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const v = values(e);
              if (
                await save("payment", {
                  id: detail.id,
                  status: v.status,
                  method: v.method,
                })
              )
                setDetail(null);
            }}
            className="detail-payment"
          >
            <h3>Registro de pago</h3>
            {(detail.session_count || 1) > 1 && (
              <p className="field-hint">
                Un solo pago por todo el paquete. Cambiarlo aquí actualiza el
                estado de todas sus sesiones.
              </p>
            )}
            <div className="form-grid">
              <label className="field">
                Estado
                <select name="status" defaultValue={detail.payment_status}>
                  <option value="pending">Pendiente</option>
                  <option value="paid">Pagado</option>
                </select>
              </label>
              <label className="field">
                Método
                <select
                  name="method"
                  defaultValue={detail.payment_method || ""}
                >
                  <option value="">Sin especificar</option>
                  <option>Efectivo</option>
                  <option>SINPE Móvil</option>
                  <option>Transferencia</option>
                  <option>Tarjeta</option>
                  <option>Otro</option>
                </select>
              </label>
            </div>
            {detail.paid_at && (
              <p className="field-hint">
                Registrado:{" "}
                {dateLabel(detail.paid_at, {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}{" "}
                · {timeLabel(detail.paid_at)}
              </p>
            )}
            <button className="btn btn-soft" disabled={busy}>
              Guardar pago
            </button>
          </form>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const v = values(e);
              if (await save("notes", { id: detail.id, notes: v.notes }))
                setDetail(null);
            }}
          >
            <label className="field">
              Observaciones internas
              <textarea
                name="notes"
                maxLength={2000}
                defaultValue={detail.notes}
                rows={3}
              />
            </label>
            <button className="btn btn-outline" disabled={busy}>
              Guardar observaciones
            </button>
          </form>
          {detail.status === "confirmed" && (
            <div className="detail-actions">
              <button
                className="btn"
                disabled={busy}
                onClick={async () => {
                  if (
                    await save("status", { id: detail.id, status: "completed" })
                  )
                    setDetail(null);
                }}
              >
                Marcar completada
              </button>
              <button
                className="btn btn-outline"
                disabled={busy}
                onClick={() => {
                  setReschedule(detail);
                  setNewTime("");
                  setDetail(null);
                }}
              >
                Reprogramar
              </button>
              <button
                className="text-link"
                disabled={busy}
                onClick={async () => {
                  if (
                    await save("status", { id: detail.id, status: "no_show" })
                  )
                    setDetail(null);
                }}
              >
                No asistió
              </button>
              <button
                className="text-link danger"
                disabled={busy}
                onClick={() => {
                  setCancelConfirm(detail);
                  setDetail(null);
                }}
              >
                Cancelar cita
              </button>
            </div>
          )}
          <details className="audit-details">
            <summary>Historial de modificaciones</summary>
            {data.history
              .filter((h) => h.appointment_id === detail.id)
              .map((h) => (
                <p key={h.id}>
                  {(h.action === "coupon_applied"
                    ? "Cupón aplicado"
                    : statusLabel[h.action]) || h.action}{" "}
                  · {h.actor === "admin" ? "Anfitriona" : "Por teléfono"} ·{" "}
                  {dateLabel(h.created_at, { day: "numeric", month: "short" })}{" "}
                  {timeLabel(h.created_at)}
                  {h.details?.coupon_code && (
                    <small>
                      {h.details.coupon_code} · de{" "}
                      {money(h.details.old_total ?? 0)} a{" "}
                      {money(h.details.total ?? 0)}
                    </small>
                  )}
                  {h.new_starts_at && (
                    <small>
                      Horario:{" "}
                      {dateLabel(h.new_starts_at, {
                        day: "numeric",
                        month: "short",
                      })}{" "}
                      {timeLabel(h.new_starts_at)}
                    </small>
                  )}
                </p>
              ))}
          </details>
        </Modal>
      )}
      {editingHero && (
        <Modal
          title="Foto de Inicio"
          onClose={() => !busy && setEditingHero(false)}
        >
          <Alert message={error} />
          <HeroForm
            data={data}
            busy={busy}
            save={save}
            done={() => setEditingHero(false)}
          />
        </Modal>
      )}
      {cancelConfirm && (
        <Modal
          title="¿Cancelar esta cita?"
          onClose={() => {
            if (!busy) setCancelConfirm(null);
          }}
        >
          <Alert message={error} />
          <p>
            {cancelConfirm.customer_name} · {cancelConfirm.service_name}
          </p>
          <p>
            El registro de pago se conservará. Contacta a la clienta para
            informarle el cambio.
          </p>
          <div className="form-actions">
            <button
              className="text-link"
              onClick={() => setCancelConfirm(null)}
            >
              Volver
            </button>
            <button
              className="btn btn-danger"
              disabled={busy}
              onClick={async () => {
                if (await save("cancel", { id: cancelConfirm.id }))
                  setCancelConfirm(null);
              }}
            >
              Confirmar cancelación
            </button>
          </div>
        </Modal>
      )}
      {reschedule && (
        <Modal
          title="Reprogramar cita"
          onClose={() => {
            if (!busy) setReschedule(null);
          }}
        >
          <Alert message={error} />
          <p>
            {reschedule.customer_name} · {reschedule.service_name}
          </p>
          <SlotPicker
            serviceId={reschedule.service_id}
            value={newTime}
            onChange={setNewTime}
            exclude={reschedule.id}
            initialDay={localDay(new Date(reschedule.starts_at))}
            maxDay={
              reschedule.horizon_days
                ? addDays(localDay(), reschedule.horizon_days)
                : undefined
            }
          />
          <button
            className="btn full"
            disabled={!newTime || busy}
            onClick={async () => {
              if (
                await save("reschedule", {
                  id: reschedule.id,
                  starts_at: newTime,
                })
              )
                setReschedule(null);
            }}
          >
            Guardar nuevo horario
          </button>
        </Modal>
      )}
      {manual && (
        <Modal
          title="Registrar una cita"
          onClose={() => {
            if (!busy) setManual(false);
          }}
        >
          <Alert message={error} />
          <ManualBooking
            data={data}
            busy={busy}
            save={save}
            done={() => setManual(false)}
          />
        </Modal>
      )}
      {block && (
        <Modal
          title="Reserva un espacio para ti"
          onClose={() => {
            if (!busy) setBlock(false);
          }}
        >
          <Alert message={error} />
          <p className="muted">
            Usa un bloqueo para descansos, feriados o vacaciones.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const v = values(e);
              if (
                await save("block", {
                  starts_at: `${withDateTimeSeconds(String(v.start))}-06:00`,
                  ends_at: `${withDateTimeSeconds(String(v.end))}-06:00`,
                  reason: v.reason,
                })
              )
                setBlock(false);
            }}
          >
            <label className="field">
              Desde
              <input
                name="start"
                type="datetime-local"
                defaultValue={`${day}T18:00`}
                required
              />
            </label>
            <label className="field">
              Hasta
              <input
                name="end"
                type="datetime-local"
                defaultValue={`${day}T19:00`}
                required
              />
            </label>
            <label className="field">
              Motivo
              <input
                name="reason"
                minLength={2}
                maxLength={200}
                placeholder="Descanso, vacaciones…"
                required
              />
            </label>
            <p className="field-hint">
              Si hay citas en este periodo, recibirás una alerta. Puedes
              buscarlas en la agenda y abrir WhatsApp para acordar una
              cancelación o reprogramación.
            </p>
            <button className="btn full" disabled={busy}>
              Bloquear horario
            </button>
          </form>
        </Modal>
      )}
      {editingService && (
        <Modal
          title={editingService.id ? "Editar servicio" : "Nuevo servicio"}
          onClose={() => {
            if (!busy) setEditingService(null);
          }}
        >
          <Alert message={error} />
          <ServiceForm
            item={editingService}
            data={data}
            busy={busy}
            save={save}
            done={() => setEditingService(null)}
          />
        </Modal>
      )}
      {editingImage && (
        <Modal
          title={editingImage.id ? "Editar fotografía" : "Nueva fotografía"}
          onClose={() => {
            if (!busy) setEditingImage(null);
          }}
        >
          <Alert message={error} />
          <ImageForm
            item={editingImage}
            data={data}
            busy={busy}
            save={save}
            done={() => setEditingImage(null)}
          />
        </Modal>
      )}
      {customer && (
        <Modal
          title="Ficha de clienta"
          onClose={() => {
            if (!busy) setCustomer(null);
          }}
        >
          <Alert message={error} />
          <p>+{customer.phone}</p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const v = values(e);
              if (
                await save("customer", {
                  id: customer.id,
                  name: v.name,
                  email: v.email,
                  notes: v.notes,
                })
              )
                setCustomer(null);
            }}
          >
            <label className="field">
              Nombre
              <input
                name="name"
                defaultValue={customer.name}
                required
                minLength={2}
              />
            </label>
            <label className="field">
              Correo
              <input
                type="email"
                name="email"
                defaultValue={customer.email || ""}
              />
            </label>
            <label className="field">
              Observaciones de atención
              <textarea
                name="notes"
                defaultValue={customer.notes}
                maxLength={2000}
                rows={3}
              />
            </label>
            <p className="field-hint">
              Registra únicamente observaciones necesarias y autorizadas para la
              atención.
            </p>
            <button className="btn" disabled={busy}>
              Guardar ficha
            </button>
          </form>
          <h3 className="subsection-title">Historial y próximas citas</h3>
          {data.appointments
            .filter((a) => a.customer_id === customer.id)
            .sort((a, b) => b.starts_at.localeCompare(a.starts_at))
            .map((a) => (
              <button
                className="customer-visit"
                key={a.id}
                onClick={() => {
                  setCustomer(null);
                  openDetail(a);
                }}
              >
                <strong>{a.service_name}</strong>
                <span>
                  {dateLabel(a.starts_at, {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}{" "}
                  · {statusLabel[a.status]} ·{" "}
                  {statusLabel[a.payment_status || "pending"]}
                </span>
              </button>
            ))}
        </Modal>
      )}
    </div>
  );
}
function HeartIcon() {
  return <Flower2 size={25} strokeWidth={1.2} />;
}
function Stat({
  title,
  value,
  icon,
}: {
  title: string;
  value: string;
  icon: ReactNode;
}) {
  return (
    <div className="stat panel">
      <span className="stat-icon">{icon}</span>
      <span>{title}</span>
      <strong>{value}</strong>
    </div>
  );
}
type Save = (action: string, body: unknown) => Promise<boolean>;
function ManualBooking({
  data,
  busy,
  save,
  done,
}: {
  data: AdminData;
  busy: boolean;
  save: Save;
  done: () => void;
}) {
  const [service, setService] = useState(
    data.services.find((s) => s.active)?.id || "",
  );
  const [times, setTimes] = useState<string[]>([]);
  const [quote, setQuote] = useState<CouponQuote | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const requestKey = useRef<string | null>(null);
  const selectedService = data.services.find((s) => s.id === service);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const v = values(e);
        requestKey.current ||= crypto.randomUUID();
        if (
          await save("book", {
            service_id: service,
            starts_at: times[0],
            starts_at_list: times,
            request_key: requestKey.current,
            name: v.name,
            phone: v.phone,
            email: v.email,
            consent: true,
            coupon_code: quote?.code || "",
            expected_total: quote?.total,
          })
        )
          done();
      }}
    >
      <label className="field">
        Servicio
        <select
          disabled={busy || couponBusy}
          value={service}
          onChange={(e) => {
            setService(e.target.value);
            setTimes([]);
            setQuote(null);
            requestKey.current = null;
          }}
        >
          {data.services
            .filter((s) => s.active)
            .map((s) => (
              <option value={s.id} key={s.id}>
                {s.name} · {money(s.price)}
              </option>
            ))}
        </select>
      </label>
      {selectedService && (
        <SessionPicker
          key={service}
          service={selectedService}
          value={times}
          onChange={setTimes}
        />
      )}
      <label className="field">
        Nombre de la clienta
        <input name="name" required minLength={2} />
      </label>
      <label className="field">
        Teléfono
        <input type="tel" name="phone" required placeholder="8888 8888" />
      </label>
      <label className="field">
        Correo opcional
        <input type="email" name="email" />
      </label>
      {selectedService && (
        <>
          <CouponInput
            key={service}
            serviceId={service}
            quote={quote}
            onBusyChange={setCouponBusy}
            onChange={(v) => {
              setQuote(v);
              requestKey.current = null;
            }}
          />
          <div className="package-summary" aria-live="polite">
            {quote && (
              <p>
                Descuento: −{money(quote.discount)} · Cupón {quote.code}
              </p>
            )}
            <strong>
              {(selectedService.session_count || 1) > 1
                ? "Total del paquete"
                : "Total a pagar"}
              : {money(quote?.total ?? selectedService.price)}
            </strong>
          </div>
        </>
      )}
      <button
        className="btn full"
        disabled={
          times.filter(Boolean).length !==
            (selectedService?.session_count || 1) ||
          busy ||
          couponBusy
        }
      >
        Registrar cita
      </button>
    </form>
  );
}
function ServiceForm({
  item,
  data,
  busy,
  save,
  done,
}: {
  item: Partial<Service>;
  data: AdminData;
  busy: boolean;
  save: Save;
  done: () => void;
}) {
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const v = values(e);
        if (
          await save("service", {
            id: item.id || "",
            category_id: v.category_id,
            name: v.name,
            description: v.description,
            price: Number(v.price),
            duration_minutes: Number(v.duration_minutes),
            buffer_minutes: Number(v.buffer_minutes),
            session_count: Number(v.session_count),
            min_interval_days: Number(
              v.min_interval_days ?? item.min_interval_days ?? 15,
            ),
            package_horizon_days: Number(
              v.package_horizon_days ?? item.package_horizon_days ?? 180,
            ),
            reschedule_free_hours: Number(
              v.reschedule_free_hours ?? item.reschedule_free_hours ?? 48,
            ),
            late_reschedule_fee: Number(
              v.late_reschedule_fee ?? item.late_reschedule_fee ?? 5000,
            ),
            session_policy: v.session_policy ?? item.session_policy ?? "",
            image_url: v.image_url,
            active: v.active === "on",
          })
        )
          done();
      }}
    >
      <label className="field">
        Nombre
        <input
          name="name"
          defaultValue={item.name}
          required
          minLength={2}
          maxLength={150}
        />
      </label>
      <label className="field">
        Categoría
        <select name="category_id" defaultValue={item.category_id} required>
          {data.categories.map((c) => (
            <option value={c.id} key={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <details className="optional-section">
        <summary>Descripción del servicio</summary>
        <label className="field">
          Descripción
          <textarea
            name="description"
            defaultValue={item.description}
            maxLength={2000}
            rows={3}
          />
        </label>
      </details>
      <div className="form-grid service-numbers">
        <label className="field">
          Precio total en colones (una sesión o paquete completo)
          <input
            name="price"
            type="number"
            defaultValue={item.price}
            min={0}
            max={10000000}
            required
          />
        </label>
        <label className="field">
          Duración del servicio en minutos
          <input
            name="duration_minutes"
            type="number"
            defaultValue={item.duration_minutes}
            min={5}
            max={720}
            required
          />
        </label>
      </div>
      <label className="field">
        Preparación o descanso después del servicio (minutos)
        <input
          name="buffer_minutes"
          type="number"
          inputMode="numeric"
          defaultValue={item.buffer_minutes ?? 0}
          min={0}
          max={720}
          step={1}
          required
          aria-describedby="service-buffer-help"
        />
        <small id="service-buffer-help" className="muted">
          Se suma al tiempo de atención y bloquea la agenda al terminar. Usa 0
          si no necesitas tiempo adicional. Se aplica a las nuevas reservas.
        </small>
      </label>
      <PackageFields item={item} />
      <details className="optional-section">
        <summary>Fotografía del servicio</summary>
        <ImageUpload name="image_url" initial={item.image_url || ""} />
      </details>
      <label className="check-field">
        <input type="checkbox" name="active" defaultChecked={item.active} />
        Servicio activo y disponible para reservar
      </label>
      <button className="btn full" disabled={busy}>
        Guardar servicio
      </button>
    </form>
  );
}
function ImageUpload({
  name,
  initial,
  label = "Imagen",
  required = false,
  onUploadingChange,
}: {
  name: string;
  initial: string;
  label?: string;
  required?: boolean;
  onUploadingChange?: (busy: boolean) => void;
}) {
  const [url, setUrl] = useState(initial);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  return (
    <div className="image-upload">
      <label className="field">
        {label}
        <input
          name={name}
          required={required}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="URL HTTPS o sube una fotografía"
        />
      </label>
      {url && <img src={url} alt="Vista previa" />}
      <label className="btn btn-outline upload-label">
        {uploading ? (
          <>
            <LoaderCircle size={17} className="spin" /> Subiendo…
          </>
        ) : (
          "Subir fotografía"
        )}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={uploading}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            setUploading(true);
            onUploadingChange?.(true);
            setError("");
            try {
              const file = await prepareImageUpload(f);
              const form = new FormData();
              form.set("file", file);
              const r = await fetch("/api/upload", {
                method: "POST",
                body: form,
              });
              const b = await r.json();
              if (!r.ok) throw new Error(b.error);
              setUrl(b.url);
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setUploading(false);
              onUploadingChange?.(false);
            }
          }}
        />
      </label>
      <Alert message={error} />
      <p className="field-hint">
        JPG, PNG o WebP. La imagen se optimiza para celulares.
      </p>
    </div>
  );
}
function ImageForm({
  item,
  data,
  busy,
  save,
  done,
}: {
  item: Partial<Portfolio>;
  data: AdminData;
  busy: boolean;
  save: Save;
  done: () => void;
}) {
  const [remove, setRemove] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const v = values(e);
        if (
          await save("portfolio", {
            id: item.id || "",
            url: v.url,
            title: v.title,
            description: v.description,
            category_id: v.category_id,
            service_id: v.service_id,
            active: v.active === "on",
            featured: v.featured === "on",
            consent_confirmed: v.consent_confirmed === "on",
          })
        )
          done();
      }}
    >
      <ImageUpload name="url" initial={item.url || ""} />
      <label className="field">
        Título
        <input
          name="title"
          defaultValue={item.title}
          minLength={2}
          maxLength={100}
          required
        />
      </label>
      <label className="field">
        Descripción
        <textarea
          name="description"
          defaultValue={item.description}
          maxLength={1500}
        />
      </label>
      <label className="field">
        Categoría
        <select name="category_id" defaultValue={item.category_id || ""}>
          <option value="">Sin categoría</option>
          {data.categories.map((c) => (
            <option value={c.id} key={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        Servicio relacionado
        <select name="service_id" defaultValue={item.service_id || ""}>
          <option value="">Sin servicio específico</option>
          {data.services.map((s) => (
            <option value={s.id} key={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <label className="check-field">
        <input name="active" type="checkbox" defaultChecked={item.active} />
        Visible en la galería
      </label>
      <label className="check-field">
        <input name="featured" type="checkbox" defaultChecked={item.featured} />
        Destacar este trabajo
      </label>
      <label className="check-field">
        <input
          name="consent_confirmed"
          type="checkbox"
          defaultChecked={item.consent_confirmed}
        />
        Confirmo que tengo autorización para publicar esta fotografía
      </label>
      <button className="btn full" disabled={busy}>
        Guardar fotografía
      </button>
      {item.id && (
        <div className="delete-zone">
          {remove ? (
            <>
              <p>¿Eliminar la fotografía de la galería?</p>
              <button
                type="button"
                className="btn btn-danger"
                disabled={busy}
                onClick={async () => {
                  if (await save("delete_image", { id: item.id })) done();
                }}
              >
                Sí, eliminar
              </button>
              <button
                type="button"
                className="text-link"
                onClick={() => setRemove(false)}
              >
                Conservar
              </button>
            </>
          ) : (
            <button
              type="button"
              className="text-link danger"
              onClick={() => setRemove(true)}
            >
              Eliminar de la galería
            </button>
          )}
        </div>
      )}
    </form>
  );
}
function SettingsForms({
  data,
  busy,
  save,
}: {
  data: AdminData;
  busy: boolean;
  save: Save;
}) {
  return (
    <form
      className="settings-main"
      onInvalidCapture={(e) => {
        let group = (e.target as HTMLElement).closest("details");
        while (group) {
          group.open = true;
          group = group.parentElement?.closest("details") || null;
        }
      }}
      onSubmit={(e) => {
        e.preventDefault();
        const v = values(e);
        void save("settings", {
          ...v,
          min_notice_hours: Number(v.min_notice_hours),
          horizon_days: Number(v.horizon_days),
          slot_minutes: Number(v.slot_minutes),
          cancellation_hours: Number(v.cancellation_hours),
        });
      }}
    >
      <details className="settings-group">
        <summary>Información del salón</summary>
        <div className="settings-inner">
          <div className="form-grid">
            <label className="field">
              Nombre del negocio
              <input name="name" defaultValue={data.salon.name} required />
            </label>
            <label className="field">
              Teléfono y WhatsApp
              <input
                name="phone"
                type="tel"
                defaultValue={data.salon.phone}
                required
              />
            </label>
          </div>
          <label className="field">
            Descripción
            <textarea
              name="description"
              defaultValue={data.salon.description}
              maxLength={2000}
              rows={3}
            />
          </label>
          <label className="field">
            Dirección
            <input name="address" defaultValue={data.salon.address} required />
          </label>
          <div className="form-grid">
            <label className="field">
              Instagram
              <input
                name="instagram"
                type="url"
                defaultValue={data.salon.instagram}
              />
            </label>
            <label className="field">
              Enlace del mapa
              <input
                name="map_url"
                type="url"
                defaultValue={data.salon.map_url}
              />
            </label>
          </div>
          <div className="form-grid">
            <ImageUpload
              name="logo_url"
              initial={data.salon.logo_url}
              label="Logotipo del salón"
            />
            <ImageUpload
              name="hero_url"
              initial={data.salon.hero_url}
              label="Foto principal de Inicio"
            />
          </div>
        </div>
      </details>
      <details className="settings-group">
        <summary>Reglas de reserva</summary>
        <div className="settings-inner">
          <div className="form-grid">
            <label className="field">
              Anticipación mínima (horas)
              <input
                name="min_notice_hours"
                type="number"
                min={0}
                max={168}
                required
                defaultValue={data.settings.min_notice_hours}
              />
            </label>
            <label className="field">
              Reservar hasta (días)
              <input
                name="horizon_days"
                type="number"
                min={1}
                max={365}
                required
                defaultValue={data.settings.horizon_days}
              />
            </label>
            <label className="field">
              Ofrecer inicios cada (minutos)
              <select
                name="slot_minutes"
                defaultValue={data.settings.slot_minutes}
              >
                {[5, 10, 15, 20, 30, 60].map((n) => (
                  <option key={n} value={n}>
                    {n} minutos
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Cambios hasta (horas antes)
              <input
                name="cancellation_hours"
                type="number"
                min={0}
                max={168}
                required
                defaultValue={data.settings.cancellation_hours}
              />
            </label>
          </div>
          <label className="field">
            Política visible de reservas
            <textarea
              name="policy"
              defaultValue={data.settings.policy}
              maxLength={1500}
              rows={3}
            />
          </label>
        </div>
      </details>
      <button className="btn full" disabled={busy}>
        {busy ? "Guardando…" : "Guardar configuración"}
      </button>
    </form>
  );
}

function HeroForm({
  data,
  busy,
  save,
  done,
}: {
  data: AdminData;
  busy: boolean;
  save: Save;
  done: () => void;
}) {
  const [uploading, setUploading] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const v = values(e);
        if (uploading || busy) return;
        if (
          await save("settings", {
            ...data.salon,
            ...data.settings,
            hero_url: v.hero_url,
          })
        )
          done();
      }}
    >
      <p className="muted">
        Esta foto aparece en la tarjeta principal de Inicio y en la presentación
        del estudio. Elige una imagen con el detalle principal centrado.
      </p>
      <ImageUpload
        name="hero_url"
        initial={data.salon.hero_url}
        label="Foto principal"
        required
        onUploadingChange={setUploading}
      />
      <button className="btn full" disabled={busy || uploading}>
        {uploading
          ? "Subiendo fotografía…"
          : busy
            ? "Guardando…"
            : "Guardar foto de Inicio"}
      </button>
    </form>
  );
}
