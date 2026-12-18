export type HomeScreenDevice = "android" | "iphone";

export function homeScreenDevice(
  userAgent: string,
  maxTouchPoints = 0,
): HomeScreenDevice {
  // Modern iPads can identify as desktop Macs; touch points distinguish them.
  return /iPhone|iPad|iPod/i.test(userAgent) ||
    (/Macintosh|MacIntel/i.test(userAgent) && maxTouchPoints > 1)
    ? "iphone"
    : "android";
}

export const homeScreenGuides: Record<
  HomeScreenDevice,
  { browser: string; steps: { title: string; description: string }[] }
> = {
  android: {
    browser: "Chrome",
    steps: [
      {
        title: "1. Abre en Chrome",
        description: "Usa el navegador de tu teléfono.",
      },
      {
        title: "2. Toca el menú ⋮",
        description: "Elige Instalar o Agregar a pantalla de inicio.",
      },
      {
        title: "3. Confirma y listo",
        description: "Toca Instalar o Agregar. Tendrás el icono en tu inicio.",
      },
    ],
  },
  iphone: {
    browser: "Safari",
    steps: [
      {
        title: "1. Abre en Safari",
        description: "Usa el navegador de tu iPhone.",
      },
      {
        title: "2. Toca Compartir",
        description: "Busca la flecha hacia arriba en el menú de página.",
      },
      {
        title: "3. Agrega a Inicio",
        description:
          "Elige Agregar a Inicio. Activa Abrir como app web si aparece y confirma.",
      },
    ],
  },
};

export const sharedHomeScreenHint =
  "Guárdala en la pantalla de inicio para reservar más fácil.\nAndroid: abre el enlace en Chrome → ⋮ → Instalar o Agregar a pantalla de inicio.\niPhone: ábrelo en Safari → Compartir → Agregar a Inicio. Activa Abrir como app web si aparece.";
