import Link from "next/link";
export default function NotFound() {
  return (
    <div className="empty content-page">
      <h1>Este espacio todavía no existe</h1>
      <p>Vuelve al inicio para encontrar tu próximo momento de belleza.</p>
      <Link href="/" className="btn">
        Volver al inicio
      </Link>
    </div>
  );
}
