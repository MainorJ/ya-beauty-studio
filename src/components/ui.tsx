"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  CalendarDays,
  Home,
  LayoutGrid,
  MoreHorizontal,
  Plus,
  X,
  LoaderCircle,
  Flower2,
  ChevronLeft,
  Share2,
  Copy,
  MessageCircle,
  Check,
  ChevronRight,
  Smartphone,
  Globe,
  Compass,
  EllipsisVertical,
  Share,
  SquarePlus,
} from "lucide-react";
import { useSalon } from "./provider";
import {
  copyStudioLink,
  nativeStudioShare,
  showFloatingShare,
  studioShareData,
  studioWhatsAppUrl,
  type StudioShareData,
} from "@/lib/share";
import {
  homeScreenDevice,
  homeScreenGuides,
  type HomeScreenDevice,
} from "@/lib/install";

export function scrollAppToTop() {
  document
    .querySelector(".app-frame")
    ?.scrollTo({ top: 0, behavior: "instant" });
  window.scrollTo({ top: 0, behavior: "instant" });
}
export function Loading() {
  return (
    <div className="loading" role="status">
      <LoaderCircle className="spin" size={26} />
      <span>Preparando tu espacio…</span>
    </div>
  );
}
export function DataBoundary({ children }: { children: ReactNode }) {
  const { data, error, refresh } = useSalon();
  if (error)
    return (
      <div className="empty panel">
        <Flower2 size={38} />
        <h2>Estamos preparando la agenda</h2>
        <p>{error}</p>
        <button className="btn" onClick={() => void refresh()}>
          Volver a intentar
        </button>
      </div>
    );
  if (!data) return <Loading />;
  return children;
}
export function Title({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <div className="page-title">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {description && <p className="muted">{description}</p>}
      </div>
      {children}
    </div>
  );
}
export function Alert({ message }: { message: string }) {
  return message ? (
    <div className="alert" role="alert">
      {message}
    </div>
  ) : null;
}
export function Empty({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty panel">
      <Flower2 size={36} />
      <h3>{title}</h3>
      <p>{description}</p>
      {children}
    </div>
  );
}
export function Modal({
  title,
  onClose,
  children,
  className = "",
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    const frame = document.querySelector<HTMLElement>(".app-frame");
    const previous = frame?.style.overflowY;
    dialog?.showModal();
    if (frame) frame.style.overflowY = "hidden";
    return () => {
      dialog?.close();
      if (frame) frame.style.overflowY = previous || "";
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={`modal ${className}`}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="sheet-handle" aria-hidden="true" />
      <div className="modal-top">
        <h2 id={titleId}>{title}</h2>
        <button
          type="button"
          className="icon-btn"
          aria-label="Cerrar"
          onClick={onClose}
        >
          <X size={21} />
        </button>
      </div>
      <div className="sheet-content">{children}</div>
    </dialog>
  );
}
export function ShareStudy({
  variant = "floating",
}: {
  variant?: "floating" | "menu";
}) {
  const { data } = useSalon();
  const [payload, setPayload] = useState<StudioShareData | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [nativeAvailable, setNativeAvailable] = useState(false);
  const [device, setDevice] = useState<HomeScreenDevice>("android");
  const linkId = useId();
  if (!data) return null;
  function openShare() {
    setBusy(false);
    setCopied(false);
    setError("");
    setNativeAvailable(typeof navigator.share === "function");
    setDevice(homeScreenDevice(navigator.userAgent, navigator.maxTouchPoints));
    const content = studioShareData(data!.salon.name, window.location.origin);
    setPayload(content);
  }
  async function shareNative() {
    if (!payload || busy) return;
    setBusy(true);
    try {
      // Call within the button's activation; no network or timers precede it.
      if ((await nativeStudioShare(navigator, payload)) === "fallback")
        setNativeAvailable(false);
    } finally {
      setBusy(false);
    }
  }
  const button = (
    <button
      type="button"
      className={variant === "menu" ? "menu-item share-menu" : "share-fab"}
      aria-label="Añadir a inicio y compartir"
      aria-haspopup="dialog"
      aria-expanded={!!payload}
      onClick={openShare}
    >
      {variant === "menu" ? (
        <>
          <span className="menu-icon">
            <Smartphone size={22} strokeWidth={1.6} />
          </span>
          <span>
            <strong>Añadir y compartir</strong>
            <small>Guarda la app o envía el enlace</small>
          </span>
          <ChevronRight size={18} />
        </>
      ) : (
        <>
          <Smartphone size={18} />
          <span>Añadir a inicio</span>
        </>
      )}
    </button>
  );
  return (
    <>
      {variant === "floating" ? (
        <div className="share-fab-anchor">{button}</div>
      ) : (
        button
      )}
      {payload && (
        <Modal
          title="Añadir a inicio"
          className="install-sheet"
          onClose={() => {
            setPayload(null);
            setBusy(false);
          }}
        >
          <p className="install-intro">Tu próxima cita, a un toque.</p>
          <section
            className="home-screen-help"
            aria-label="Cómo guardar la app en tu inicio"
          >
            <div
              className="home-screen-devices"
              role="group"
              aria-label="Tipo de teléfono"
            >
              <button
                type="button"
                className={device === "android" ? "selected" : ""}
                aria-pressed={device === "android"}
                onClick={() => setDevice("android")}
              >
                Android
              </button>
              <button
                type="button"
                className={device === "iphone" ? "selected" : ""}
                aria-pressed={device === "iphone"}
                onClick={() => setDevice("iphone")}
              >
                iPhone
              </button>
            </div>
            <ol className="home-screen-steps">
              {homeScreenGuides[device].steps.map((step, index) => {
                const StepIcon =
                  index === 0
                    ? device === "android"
                      ? Globe
                      : Compass
                    : index === 1
                      ? device === "android"
                        ? EllipsisVertical
                        : Share
                      : SquarePlus;
                return (
                  <li key={`${device}-${index}`}>
                    <span className="home-screen-step-icon" aria-hidden="true">
                      <StepIcon size={22} strokeWidth={1.7} />
                    </span>
                    <span>
                      <strong>{step.title}</strong>
                      <span>{step.description}</span>
                    </span>
                  </li>
                );
              })}
            </ol>
            <details className="home-screen-more">
              <summary>
                ¿No ves la opción? <ChevronRight size={16} aria-hidden="true" />
              </summary>
              <p>
                Abre el enlace en {homeScreenGuides[device].browser}, fuera de
                WhatsApp u otra app.{" "}
                {device === "iphone"
                  ? "Si aparece Abrir como app web, actívalo antes de confirmar."
                  : "También puede aparecer en Instalar y crear acceso directo."}{" "}
                Cada persona lo añade en su propio celular.
              </p>
            </details>
          </section>
          <section className="install-share" aria-label="Compartir la app">
            <h3>Comparte la app</h3>
            <div
              className={`share-options${nativeAvailable ? "" : " without-native"}`}
            >
              {nativeAvailable && (
                <button
                  type="button"
                  className="share-action"
                  aria-label="Compartir enlace"
                  disabled={busy}
                  onClick={() => void shareNative()}
                >
                  <Share2 size={20} aria-hidden="true" /> Enviar
                </button>
              )}
              <a
                className="share-action"
                aria-label="Compartir por WhatsApp"
                href={studioWhatsAppUrl(payload)}
                target="_blank"
                rel="noreferrer"
              >
                <MessageCircle size={20} aria-hidden="true" /> WhatsApp
              </a>
              <button
                type="button"
                className="share-action"
                aria-label={copied ? "Enlace copiado" : "Copiar enlace"}
                onClick={async () => {
                  const success = await copyStudioLink(
                    payload.url,
                    navigator.clipboard,
                  );
                  setCopied(success);
                  setError(
                    success
                      ? ""
                      : "Mantén presionado el enlace de abajo para copiarlo.",
                  );
                }}
              >
                {copied ? (
                  <Check size={20} aria-hidden="true" />
                ) : (
                  <Copy size={20} aria-hidden="true" />
                )}
                {copied ? "Copiado" : "Copiar"}
              </button>
            </div>
          </section>
          {copied && (
            <p className="share-copied" role="status">
              Enlace copiado. Listo para compartir.
            </p>
          )}
          <Alert message={error} />
          {error && (
            <label htmlFor={linkId} className="field share-link-field">
              Enlace del estudio
              <input
                id={linkId}
                type="url"
                readOnly
                value={payload.url}
                onFocus={(event) => event.currentTarget.select()}
              />
            </label>
          )}
        </Modal>
      )}
    </>
  );
}

const nav = [
  { href: "/", name: "Inicio", icon: Home },
  { href: "/servicios", name: "Servicios", icon: LayoutGrid },
  { href: "/reservar", name: "Reservar", icon: Plus },
  { href: "/mis-citas", name: "Mis citas", icon: CalendarDays },
  { href: "/mas", name: "Más", icon: MoreHorizontal },
];
export function Shell({ children }: { children: ReactNode }) {
  const { data } = useSalon();
  const pathname = usePathname();
  const isAdmin = pathname.startsWith("/admin");
  const floatingShare = showFloatingShare(pathname);
  const nested = [
    "/studio",
    "/portafolio",
    "/opiniones",
    "/privacidad",
  ].includes(pathname);
  const titles: Record<string, string> = {
    "/studio": "Conoce el estudio",
    "/portafolio": "Nuestros trabajos",
    "/opiniones": "Sus experiencias",
    "/privacidad": "Información para tu visita",
  };
  useEffect(() => {
    scrollAppToTop();
  }, [pathname, !!data]);
  return (
    <div
      className={`app-frame ${isAdmin ? "admin-frame" : ""}${floatingShare ? " has-share" : ""}`}
    >
      <header className="app-header">
        {nested ? (
          <>
            <Link href="/mas" aria-label="Volver a Más" className="icon-btn">
              <ChevronLeft size={23} />
            </Link>
            <span className="header-screen-title">{titles[pathname]}</span>
            <Flower2 size={22} className="header-flower" />
          </>
        ) : (
          <>
            <Link href="/" className="brand">
              <img
                src={data?.salon.logo_url || "/images/logo.webp"}
                alt=""
                width={42}
                height={42}
              />
              <span>
                {data?.salon.name || "YA Beauty Studio"}
                <small>
                  {isAdmin ? "MI ESTUDIO · ANFITRIONA" : "UN MOMENTO PARA TI"}
                </small>
              </span>
            </Link>
            {isAdmin ? (
              <Link
                href="/"
                className="icon-btn header-flower"
                aria-label="Ver mi salón"
              >
                <Home size={22} />
              </Link>
            ) : (
              <span className="header-flower" aria-hidden="true">
                <Flower2 size={27} strokeWidth={1.5} />
              </span>
            )}
          </>
        )}
      </header>
      {data?.demo && (
        <div className="demo-strip">
          <span /> Demo · reservas de prueba
        </div>
      )}
      <main id="contenido" className={isAdmin ? "admin-main" : "main"}>
        {children}
      </main>
      {floatingShare && <ShareStudy />}
      {!isAdmin && (
        <nav className="bottom-nav" aria-label="Navegación principal">
          {nav.map((n) => {
            const active = pathname === n.href || (n.href === "/mas" && nested);
            return (
              <Link
                key={n.href}
                href={n.href}
                className={`${active ? "active " : ""}${n.href === "/reservar" ? "nav-book" : ""}`}
                aria-current={active ? "page" : undefined}
                onClick={() => {
                  if (active) scrollAppToTop();
                }}
              >
                <span className="nav-icon">
                  <n.icon size={22} strokeWidth={active ? 2 : 1.7} />
                </span>
                <span>{n.name}</span>
              </Link>
            );
          })}
        </nav>
      )}
    </div>
  );
}
