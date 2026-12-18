import { Heart } from "lucide-react";

export function HostessCard({ name }: { name: string }) {
  return (
    <div className="professional-card">
      <img
        className="professional-photo"
        src="/images/anfitriona.webp"
        alt={`Retrato de ${name}, tu anfitriona`}
        width={80}
        height={96}
        loading="lazy"
      />
      <div>
        <small>TU ANFITRIONA</small>
        <strong>{name}</strong>
        <p>Con cariño y atención a cada detalle.</p>
      </div>
      <Heart size={19} aria-hidden="true" />
    </div>
  );
}
