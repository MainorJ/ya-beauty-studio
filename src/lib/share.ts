import { sharedHomeScreenHint } from "./install";
export type StudioShareData = { title: string; text: string; url: string };
type ShareNavigator = { share?: (data: StudioShareData) => Promise<void> };
type ShareClipboard = { writeText: (text: string) => Promise<void> };

export const showFloatingShare = (pathname: string) =>
  ["/", "/servicios", "/portafolio"].includes(pathname);

export function studioShareData(
  name: string,
  pageUrl: string,
): StudioShareData {
  const page = new URL(pageUrl);
  if (!["https:", "http:"].includes(page.protocol))
    throw new Error("Enlace no válido.");
  const title = name.trim() || "YA Beauty Studio";
  return {
    title,
    text: `Conoce ${title} 💕 Encuentra tu servicio favorito y reserva tu cita.\n\n${sharedHomeScreenHint}`,
    // Share only the public homepage, never a history/appointment path, query,
    // phone number or fragment from the current screen.
    url: new URL("/", page.origin).href,
  };
}

export async function nativeStudioShare(
  navigator: ShareNavigator,
  data: StudioShareData,
) {
  if (typeof navigator.share !== "function") return "fallback" as const;
  try {
    await navigator.share(data);
    return "shared" as const;
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "name" in error &&
      error.name === "AbortError"
    )
      return "cancelled" as const;
    return "fallback" as const;
  }
}

export function studioWhatsAppUrl(data: StudioShareData) {
  return `https://wa.me/?text=${encodeURIComponent(`${data.text}\n\n${data.url}`)}`;
}

export async function copyStudioLink(url: string, clipboard?: ShareClipboard) {
  if (!clipboard) return false;
  try {
    await clipboard.writeText(url);
    return true;
  } catch {
    return false;
  }
}
