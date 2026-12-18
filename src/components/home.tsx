"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  CalendarDays,
  Clock3,
  Flower2,
  Heart,
  Sparkles,
  Star,
  Eye,
} from "lucide-react";
import { api, useSalon } from "./provider";
import { DataBoundary } from "./ui";
import { ServiceCard } from "./catalog";
import { HostessCard } from "./studio-profile";
import { dateLabel, timeLabel } from "@/lib/format";
import type { Appointment } from "@/lib/types";
export function HomePage() {
  const { data } = useSalon();
  const [next, setNext] = useState<Appointment | null>(null);
  useEffect(() => {
    let active = true;
    try {
      const phone = localStorage.getItem("ya-phone");
      if (phone)
        api<Appointment[]>("phone", { phone })
          .then((items) => {
            if (active)
              setNext(
                items
                  .filter(
                    (a) =>
                      a.status === "confirmed" &&
                      new Date(a.ends_at) > new Date(),
                  )
                  .sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0] ||
                  null,
              );
          })
          .catch(() => {});
    } catch {}
    return () => {
      active = false;
    };
  }, []);
  if (!data) return <DataBoundary>{null}</DataBoundary>;
  const favorites = [
    data.services.find((s) => s.name === "Técnica Clásica"),
    data.services.find((s) => s.name.startsWith("Hydra Lips")),
  ].filter((s) => !!s);
  return (
    <DataBoundary>
      <div className="home-screen">
        <div className="home-greeting">
          <p className="eyebrow">QUÉ LINDO TENERTE AQUÍ</p>
          <h1>
            Hoy, un ratito
            <br />
            <em>solo para ti.</em>
            <Sparkles size={27} strokeWidth={1.3} />
          </h1>
        </div>
        {next && (
          <Link href="/mis-citas" className="next-appointment">
            <span className="next-icon">
              <CalendarDays size={24} />
            </span>
            <div>
              <small>TU PRÓXIMA CITA</small>
              <strong>{next.service_name}</strong>
              <span>
                {dateLabel(next.starts_at, { day: "numeric", month: "short" })}{" "}
                · {timeLabel(next.starts_at)}
              </span>
            </div>
            <span className="next-status">Ver cita</span>
          </Link>
        )}
        <section className="moment-card">
          <div className="moment-copy">
            <span className="tiny-pill">
              <Heart size={12} /> Amor propio
            </span>
            <h2>
              Tu belleza.
              <br />
              Tu esencia.
              <br />
              <em>Tu momento.</em>
            </h2>
            <Link href="/reservar" className="btn">
              Reservar mi cita
            </Link>
          </div>
          <div className="moment-image">
            <img
              src={data.salon.hero_url}
              alt={`Imagen principal de ${data.salon.name}`}
              fetchPriority="high"
            />
            <span className="moment-flower">
              <Flower2 size={35} strokeWidth={1.2} />
            </span>
          </div>
        </section>
        <section className="home-section home-categories">
          <div className="section-heading">
            <h2>
              ¿Qué te gustaría <em>hoy?</em>
            </h2>
          </div>
          <div className="category-tiles">
            {data.categories.map((c, i) => {
              const Icon =
                c.name === "Labios"
                  ? Heart
                  : c.name === "Retoques"
                    ? Sparkles
                    : Eye;
              return (
                <Link
                  href={`/servicios?categoria=${c.id}`}
                  className={`category-tile tone-${i % 3}`}
                  key={c.id}
                >
                  <span>
                    <Icon size={26} strokeWidth={1.5} />
                  </span>
                  <strong>{c.name}</strong>
                </Link>
              );
            })}
          </div>
        </section>
        <section className="home-section">
          <div className="section-heading">
            <h2>
              Encuentra tu <em>favorito.</em>
            </h2>
            <Link href="/servicios" className="text-link">
              Ver todos
            </Link>
          </div>
          <div className="service-grid">
            {favorites.map((s) => (
              <ServiceCard key={s.id} service={s} compact />
            ))}
          </div>
        </section>
        <section className="home-section">
          <div className="section-heading">
            <h2>
              Un poquito de <em>inspiración.</em>
            </h2>
            <Link href="/portafolio" className="text-link">
              Ver trabajos
            </Link>
          </div>
          <div className="home-gallery">
            {data.portfolio.slice(0, 3).map((p) => (
              <Link href="/portafolio" key={p.id} aria-label={`Ver ${p.title}`}>
                <img src={p.url} alt={p.title} loading="lazy" />
                {p.featured && (
                  <span>
                    <Sparkles size={13} />
                  </span>
                )}
              </Link>
            ))}
          </div>
          {!data.portfolio.length && (
            <p className="muted">
              Estamos preparando nuevos trabajos para inspirarte.
            </p>
          )}
        </section>
        <section className="home-section studio-preview">
          <div className="section-heading">
            <h2>
              Conoce tu <em>estudio.</em>
            </h2>
            <Flower2 size={25} strokeWidth={1.3} />
          </div>
          <p className="studio-brief">{data.salon.description}</p>
          <HostessCard name={data.staff.name} />
          <Link href="/studio" className="btn btn-outline full">
            Más sobre el estudio
          </Link>
        </section>
        <section className="home-section">
          <div className="section-heading">
            <h2>
              Así se <em>sintieron.</em>
            </h2>
            <Link href="/opiniones" className="text-link">
              Ver opiniones
            </Link>
          </div>
          {data.reviews.length ? (
            <article className="review-card">
              <div className="stars">
                {Array.from({ length: 5 }, (_, i) => (
                  <Star
                    key={i}
                    size={17}
                    fill={i < data.reviews[0].rating ? "currentColor" : "none"}
                  />
                ))}
              </div>
              <p>
                {data.reviews[0].comment ||
                  "Gracias por compartir tu experiencia."}
              </p>
              <strong>{data.reviews[0].public_name}</strong>
              <small>{data.reviews[0].service_name}</small>
            </article>
          ) : (
            <div className="first-review">
              <Heart size={26} />
              <p>
                Tu experiencia también cuenta.
                <span>Después de tu visita, nos encantará leerte.</span>
              </p>
            </div>
          )}
        </section>
        <p className="home-signoff">
          <Flower2 size={17} /> Belleza que resalta tu esencia.
        </p>
      </div>
    </DataBoundary>
  );
}
