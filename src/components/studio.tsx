"use client";
import Link from "next/link";
import {
  Flower2,
  Heart,
  Images,
  MapPin,
  MessageCircle,
  Camera,
  Clock3,
  LockKeyhole,
  CalendarDays,
  Star,
  FileText,
  ChevronRight,
} from "lucide-react";
import { useSalon } from "./provider";
import { HostessCard } from "./studio-profile";
import { DataBoundary, Empty, Title, ShareStudy } from "./ui";
import { timeLabel, whatsapp, dateLabel } from "@/lib/format";
const menu = [
  {
    href: "/studio",
    title: "Conoce el estudio",
    description: "Nuestra esencia, horarios y ubicación",
    icon: Flower2,
  },
  {
    href: "/portafolio",
    title: "Nuestros trabajos",
    description: "Inspiración para tu próxima visita",
    icon: Images,
  },
  {
    href: "/opiniones",
    title: "Opiniones",
    description: "Experiencias de nuestras clientas",
    icon: Star,
  },
  {
    href: "/privacidad",
    title: "Tu visita, con tranquilidad",
    description: "Políticas de reserva y privacidad",
    icon: FileText,
  },
];
export function MorePage() {
  const { data } = useSalon();
  return (
    <DataBoundary>
      <div className="content-page more-screen">
        <Title
          eyebrow="SIEMPRE CERCA DE TI"
          title="Un poquito más"
          description="Todo lo que necesitas para sentirte en casa."
        />
        <Link href="/studio" className="more-studio-card">
          <img src={data?.salon.logo_url} alt="" />
          <div>
            <h2>{data?.salon.name}</h2>
            <p>Belleza que resalta tu esencia.</p>
          </div>
          <Flower2 size={25} />
        </Link>
        <div className="menu-list">
          {menu.map((m) => (
            <Link href={m.href} className="menu-item" key={m.href}>
              <span className="menu-icon">
                <m.icon size={22} strokeWidth={1.6} />
              </span>
              <span>
                <strong>{m.title}</strong>
                <small>{m.description}</small>
              </span>
              <ChevronRight size={18} />
            </Link>
          ))}
          <ShareStudy variant="menu" />
        </div>
        <h2 className="small-section-title">Conversemos</h2>
        <div className="menu-list">
          <a
            className="menu-item"
            href={whatsapp(
              data?.salon.phone || "",
              `Hola, quisiera información sobre ${data?.salon.name}.`,
            )}
            target="_blank"
            rel="noreferrer"
          >
            <span className="menu-icon green">
              <MessageCircle size={22} />
            </span>
            <span>
              <strong>Escríbenos por WhatsApp</strong>
              <small>Te ayudamos con tu visita</small>
            </span>
            <ChevronRight size={18} />
          </a>
          <a
            className="menu-item"
            href={data?.salon.instagram}
            target="_blank"
            rel="noreferrer"
          >
            <span className="menu-icon">
              <Camera size={22} />
            </span>
            <span>
              <strong>Síguenos en Instagram</strong>
              <small>Más detalles de nuestro trabajo</small>
            </span>
            <ChevronRight size={18} />
          </a>
        </div>
        <Link className="admin-entry" href="/admin">
          <LockKeyhole size={17} /> Soy la anfitriona
        </Link>
      </div>
    </DataBoundary>
  );
}
export function StudioPage() {
  const { data } = useSalon();
  if (!data) return <DataBoundary>{null}</DataBoundary>;
  return (
    <DataBoundary>
      <div className="content-page studio-screen">
        <div className="studio-cover">
          <img
            src={data.salon.hero_url}
            alt={`Imagen del estudio ${data.salon.name}`}
          />
          <div>
            <img src={data.salon.logo_url} alt="Logo del salón" />
            <span>
              Un espacio para <em>florecer.</em>
            </span>
          </div>
        </div>
        <Title
          eyebrow="BIENVENIDA A TU ESPACIO"
          title="Aquí, el detalle eres tú."
        />
        <p className="studio-brief">{data.salon.description}</p>
        <HostessCard name={data.staff.name} />
        <details className="studio-details">
          <summary>
            Ver más sobre el estudio <ChevronRight size={20} />
          </summary>
          <div className="studio-details-content">
            <div className="about-story">
              <p>{data.salon.description}</p>
              <p>
                Ofrecemos extensiones de pestañas pelo a pelo, pestañas de
                punto, lifting de pestañas, Hydra Lips y BB Lips. Cada servicio
                está pensado para realzar tu mirada, mejorar la apariencia de
                tus labios y brindarte un resultado delicado y armonioso.
              </p>
              <p>
                Trabajamos con dedicación, cuidado y atención a cada detalle
                para ofrecerte una experiencia agradable y personalizada.
              </p>
              <p>
                Reserva tu cita y regálate un momento para ti. Belleza que
                resalta tu esencia.
              </p>
            </div>
            <section className="panel studio-info">
              <h2>
                <Clock3 size={20} /> Un espacio en tu día
              </h2>
              <div className="hours-summary">
                {data.hours.map((h) => (
                  <p key={h.id}>
                    <span>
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
                    </span>
                    <strong>
                      {h.active
                        ? `${timeLabel(`2000-01-01T${h.opens}-06:00`)} – ${timeLabel(`2000-01-01T${h.closes}-06:00`)}`
                        : "Cerrado"}
                    </strong>
                  </p>
                ))}
              </div>
            </section>
            <section className="panel studio-info">
              <h2>
                <MapPin size={20} /> Nos vemos en el estudio
              </h2>
              <p>{data.salon.address}</p>
              <a
                className="btn btn-outline full"
                href={data.salon.map_url}
                target="_blank"
                rel="noreferrer"
              >
                Cómo llegar
              </a>
              <a
                className="btn btn-soft full"
                href={whatsapp(
                  data.salon.phone,
                  "Hola, quisiera consultar sobre una visita al salón.",
                )}
                target="_blank"
                rel="noreferrer"
              >
                <MessageCircle size={18} /> Consultar por WhatsApp
              </a>
            </section>
          </div>
        </details>
        <Link className="btn full" href="/reservar">
          <CalendarDays size={19} /> Reservar mi momento
        </Link>
      </div>
    </DataBoundary>
  );
}
export function ReviewsPage() {
  const { data } = useSalon();
  return (
    <DataBoundary>
      <div className="content-page">
        <Title
          eyebrow="EXPERIENCIAS QUE NOS ALEGRAN"
          title="Así se sintieron"
          description="Cada visita tiene su propia historia."
        />
        {data?.reviews.length ? (
          <div className="reviews-grid">
            {data.reviews.map((r) => (
              <article className="review-card" key={r.id}>
                <div
                  className="stars"
                  aria-label={`${r.rating} de 5 estrellas`}
                >
                  {Array.from({ length: 5 }, (_, i) => (
                    <Star
                      key={i}
                      size={18}
                      fill={i < r.rating ? "currentColor" : "none"}
                    />
                  ))}
                </div>
                <p>{r.comment || "Gracias por compartir tu experiencia."}</p>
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
        ) : (
          <Empty
            title="Tu experiencia puede ser la primera"
            description="Después de tu cita podrás dejar tu calificación desde Mis citas."
          >
            <Link href="/mis-citas" className="btn">
              Ir a mis citas
            </Link>
          </Empty>
        )}
      </div>
    </DataBoundary>
  );
}
