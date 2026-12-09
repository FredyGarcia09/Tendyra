import { registerSW as registerVirtualSW } from "virtual:pwa-register";
import { toast } from "@/design/components/ui";

let registered = false;

/** Registra el Service Worker de VitePWA una sola vez en producción. */
export function initSW(): void {
  if (registered || typeof window === "undefined") return;
  registered = true;

  const updateSW = registerVirtualSW({
    immediate: true,
    onNeedRefresh() {
      toast.info("Hay una nueva versión disponible. Actualizando…");
      void updateSW(true);
    },
    onOfflineReady() {
      toast.success("Tendyra está lista para operar sin conexión.");
    },
  });
}
