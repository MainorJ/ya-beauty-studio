"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Clock3,
  Heart,
  Search,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useSalon } from "./provider";
import { DataBoundary, Title, Empty, Modal } from "./ui";
import { duration, money } from "@/lib/format";
import type { Service } from "@/lib/types";
export function ServiceCard({
  service,
  compact = false,
}: {
  service: Service;
  compact?: boolean;
}) {
  const { data } = useSalon();
  const category = data?.categories.find(
    (c) => c.id === service.category_id,
  )?.name;
  const [details, setDetails] = useState(false);
  const [imageOpen, setImageOpen] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const photoViewport = useRef<HTMLDivElement>(null);
  const photoButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (details) {
      if (imageOpen) photoViewport.current?.focus();
      else photoButton.current?.focus();
    }
  }, [details, imageOpen]);
  return (
    <>
      <article className={`service-card ${compact ? "compact" : ""}`}>
        <button
          className="service-open"
          aria-label={`Ver detalles de ${service.name}`}
          onClick={() => setDetails(true)}
        >
          <span className="service-visual">
            {service.image_url ? (
              <img src={service.image_url} alt={service.name} loading="lazy" />
            ) : (
              <span className="photo-placeholder">
                <Sparkles size={40} />
              </span>
            )}
          </span>
          <span className="service-body">
            <span className="category-label">{category}</span>
            <span className="service-name">{service.name}</span>
            <span className="service-description">{service.description}</span>
            <span className="service-time">
              <Clock3 size={15} />
              {duration(service.duration_minutes)}
              {(service.session_count || 1) > 1 &&
                ` por sesión · ${service.session_count} sesiones`}
            </span>
          </span>
        </button>
        <div className="service-bottom">
          <strong>{money(service.price)}</strong>
          <Link
            href={`/reservar?servicio=${service.id}`}
            className="btn btn-soft"
          >
            Reservar
          </Link>
        </div>
      </article>
      {details && (
        <Modal
          title={imageOpen ? "Imagen de referencia" : service.name}
          className={imageOpen ? "service-photo-modal" : ""}
          onClose={() => (imageOpen ? setImageOpen(false) : setDetails(false))}
        >
          {imageOpen && service.image_url ? (
            <>
              <div
                ref={photoViewport}
                className={`service-photo-viewport${zoomed ? " zoomed" : ""}`}
                role="region"
                aria-label={`Imagen ampliada de ${service.name}`}
                tabIndex={0}
              >
                <img
                  src={service.image_url}
                  alt={service.name}
                  draggable={false}
                />
              </div>
              <div className="service-photo-actions">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setImageOpen(false)}
                >
                  <ArrowLeft size={18} aria-hidden="true" /> Volver
                </button>
                <button
                  type="button"
                  className="btn btn-soft"
                  aria-pressed={zoomed}
                  onClick={() => setZoomed((value) => !value)}
                >
                  {zoomed ? (
                    <ZoomOut size={18} aria-hidden="true" />
                  ) : (
                    <ZoomIn size={18} aria-hidden="true" />
                  )}
                  {zoomed ? "Alejar" : "Acercar"}
                </button>
              </div>
              <p className="service-photo-hint">
                {zoomed
                  ? "Desliza la imagen para ver los detalles."
                  : service.name}
              </p>
            </>
          ) : (
            <>
              {service.image_url && (
                <button
                  ref={photoButton}
                  type="button"
                  className="service-photo-open"
                  aria-label={`Ampliar imagen de ${service.name}`}
                  onClick={() => {
                    setZoomed(false);
                    setImageOpen(true);
                  }}
                >
                  <img
                    className="service-detail-image"
                    src={service.image_url}
                    alt={service.name}
                  />
                  <span>
                    <ZoomIn size={18} aria-hidden="true" /> Ver imagen
                  </span>
                </button>
              )}
              <span className="badge confirmed">{category}</span>
              {(service.session_count || 1) > 1 && (
                <p className="package-summary">
                  <strong>Paquete de {service.session_count} sesiones</strong>
                  <br />
                  Mínimo {service.min_interval_days} días entre sesiones.
                  <br />
                  El precio es por todo el paquete.
                </p>
              )}
              <p className="service-detail-copy">{service.description}</p>
              <div className="service-detail-meta">
                <span>
                  <Clock3 size={18} />
                  {duration(service.duration_minutes)}
                </span>
                <strong>{money(service.price)}</strong>
              </div>
              <p className="field-hint">
                La duración corresponde a tu atención. El pago se realiza en el
                salón.
              </p>
              {(service.session_count || 1) > 1 && (
                <details className="package-policy">
                  <summary>Políticas del paquete</summary>
                  <p>{service.session_policy}</p>
                  <p>
                    Reprogramación gratis con {service.reschedule_free_hours}{" "}
                    horas de anticipación. Cambio tardío:{" "}
                    {money(service.late_reschedule_fee || 0)}. Si no asistes,
                    pierdes esa sesión.
                  </p>
                </details>
              )}
              <Link
                href={`/reservar?servicio=${service.id}`}
                className="btn full"
              >
                Reservar este servicio
              </Link>
            </>
          )}
        </Modal>
      )}
    </>
  );
}
export function Catalog() {
  const { data } = useSalon();
  const [category, setCategory] = useState("all");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("categoria");
    if (data?.categories.some((c) => c.id === id)) setCategory(id!);
  }, [data]);
  const services =
    data?.services.filter(
      (s) =>
        (category === "all" || s.category_id === category) &&
        s.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
    ) || [];
  return (
    <DataBoundary>
      <div className="content-page">
        <Title
          eyebrow="TU PRÓXIMO MOMENTO FAVORITO"
          title="Elige tu servicio"
          description="Un detalle para tu mirada, tus labios y para ti."
        />
        <div className="filter-row">
          <div className="chips">
            <button
              className={category === "all" ? "chip selected" : "chip"}
              onClick={() => setCategory("all")}
            >
              Todos los servicios
            </button>
            {data?.categories.map((c) => (
              <button
                key={c.id}
                className={category === c.id ? "chip selected" : "chip"}
                onClick={() => setCategory(c.id)}
              >
                {c.name}
              </button>
            ))}
          </div>
          <label className="search">
            <Search size={18} />
            <input
              aria-label="Buscar servicio"
              placeholder="Busca un servicio"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
        </div>
        <div className="service-grid">
          {services.map((s) => (
            <ServiceCard key={s.id} service={s} />
          ))}
        </div>
        {!services.length && (
          <Empty
            title="Prueba con otra búsqueda"
            description="No encontramos servicios con esos filtros."
          />
        )}
        <div className="help-banner">
          <Sparkles size={25} />
          <div>
            <strong>¿No sabes cuál elegir?</strong>
            <p>Escríbenos y te ayudamos a encontrar tu servicio.</p>
          </div>
          <a
            className="btn btn-outline"
            href={`https://wa.me/${data?.salon.phone}`}
            target="_blank"
            rel="noreferrer"
          >
            Consultar por WhatsApp
          </a>
        </div>
      </div>
    </DataBoundary>
  );
}
