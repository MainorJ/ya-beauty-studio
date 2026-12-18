"use client";
import { useState } from "react";
import Link from "next/link";
import { Flower2 } from "lucide-react";
import { useSalon } from "./provider";
import { DataBoundary, Empty, Modal, Title } from "./ui";
import type { Portfolio } from "@/lib/types";
export function PortfolioPage() {
  const { data } = useSalon();
  const [category, setCategory] = useState("all");
  const [selected, setSelected] = useState<Portfolio | null>(null);
  const images =
    data?.portfolio.filter(
      (p) => category === "all" || p.category_id === category,
    ) || [];
  return (
    <DataBoundary>
      <div className="content-page">
        <Title
          eyebrow="HECHO CON DEDICACIÓN"
          title="Detalles que enamoran"
          description="Un poquito de inspiración para tu próxima visita."
        />
        <div className="chips portfolio-filters">
          <button
            className={category === "all" ? "chip selected" : "chip"}
            onClick={() => setCategory("all")}
          >
            Todos los trabajos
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
        <div className="gallery-grid">
          {images.map((p, i) => (
            <button
              className={`gallery-item gallery-${i % 3}`}
              key={p.id}
              onClick={() => setSelected(p)}
            >
              <img src={p.url} alt={p.title} loading="lazy" />
              <span>
                <strong>{p.title}</strong>
                <small>Ver este trabajo</small>
              </span>
            </button>
          ))}
        </div>
        {!images.length && (
          <Empty
            title="Pronto, más inspiración"
            description="Estamos preparando trabajos para esta categoría."
          />
        )}
        <div className="help-banner">
          <Flower2 size={32} />
          <div>
            <strong>¿Ya encontraste tu inspiración?</strong>
            <p>Reserva un momento para ti.</p>
          </div>
          <Link className="btn" href="/reservar">
            Elegir mi servicio
          </Link>
        </div>
        {selected && (
          <Modal title={selected.title} onClose={() => setSelected(null)}>
            <img
              className="gallery-detail"
              src={selected.url}
              alt={selected.title}
            />
            <p>{selected.description}</p>
            <Link
              className="btn full"
              href={
                selected.service_id
                  ? `/reservar?servicio=${selected.service_id}`
                  : "/reservar"
              }
            >
              Reservar una cita
            </Link>
          </Modal>
        )}
      </div>
    </DataBoundary>
  );
}
