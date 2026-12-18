"use client";
import { useState } from "react";
import { Download } from "lucide-react";
import { buildWeekStory } from "@/lib/weekly-story";
import { availabilityLabels } from "@/lib/agenda";
import type { WeekAvailability } from "@/lib/types";
import { Modal, Alert } from "./ui";

export function WeekStory({
  salonName,
  days,
  onClose,
}: {
  salonName: string;
  days: WeekAvailability[];
  onClose: () => void;
}) {
  const [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  const svg = buildWeekStory({
    salonName,
    days,
    publicUrl: window.location.origin,
  });
  async function download() {
    setSaving(true);
    setError("");
    let sourceUrl = "",
      imageUrl = "";
    try {
      sourceUrl = URL.createObjectURL(
        new Blob([svg], { type: "image/svg+xml;charset=utf-8" }),
      );
      const image = new Image();
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error("No se pudo crear la imagen."));
        image.src = sourceUrl;
      });
      const canvas = document.createElement("canvas");
      canvas.width = 1080;
      canvas.height = 1920;
      const ctx = canvas.getContext("2d");
      if (!ctx)
        throw new Error(
          "Tu navegador no permite guardar esta imagen. Puedes tomar una captura de la tarjeta.",
        );
      ctx.drawImage(image, 0, 0);
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (b) =>
            b ? resolve(b) : reject(new Error("No se pudo guardar la imagen.")),
          "image/png",
        ),
      );
      imageUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = imageUrl;
      link.download = `agenda-semanal-${days[0].date}.png`;
      link.click();
      // Let the browser consume the file before releasing its object URL.
      const savedUrl = imageUrl;
      setTimeout(() => URL.revokeObjectURL(savedUrl), 30000);
      imageUrl = "";
    } catch (e) {
      setError((e as Error).message);
    } finally {
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
      if (imageUrl) URL.revokeObjectURL(imageUrl);
      setSaving(false);
    }
  }
  return (
    <Modal
      title="Disponibilidad semanal"
      className="week-story-modal"
      onClose={onClose}
    >
      <img
        className="week-story-image"
        src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`}
        alt={`Disponibilidad semanal de ${salonName}. ${days.map((d) => `${d.date}: ${availabilityLabels[d.status]}`).join(". ")}`}
      />
      <Alert message={error} />
      <button
        type="button"
        className="btn full"
        disabled={saving}
        onClick={() => void download()}
      >
        <Download size={19} />
        {saving ? "Preparando imagen…" : "Guardar imagen"}
      </button>
      <p className="week-story-hint">
        Lista para tu estado de WhatsApp o historia. También puedes tomar una
        captura; no contiene datos de clientas.
      </p>
    </Modal>
  );
}
