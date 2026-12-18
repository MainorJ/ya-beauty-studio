import type { Metadata, Viewport } from "next";
import { Provider } from "@/components/provider";
import { Shell } from "@/components/ui";
import "./mobile.css";
import "./tablet.css";
export const metadata: Metadata = {
  title: {
    default: "YA Beauty Studio · Tu momento de belleza",
    template: "%s · YA Beauty Studio",
  },
  description:
    "Reserva tu cita de pestañas y cuidado de labios en YA Beauty Studio, Batán, Limón. Elige tu servicio y encuentra un horario para ti.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/images/logo.webp", apple: "/icons/icon-192.png" },
  appleWebApp: { capable: true, statusBarStyle: "default", title: "YA Beauty" },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#6c3f59",
  viewportFit: "cover",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es-CR">
      <body>
        <a className="skip-link" href="#contenido">
          Ir al contenido
        </a>
        <Provider>
          <Shell>{children}</Shell>
        </Provider>
      </body>
    </html>
  );
}
