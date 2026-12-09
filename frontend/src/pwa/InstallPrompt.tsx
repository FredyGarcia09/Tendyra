import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import { Button } from "@/design/components/ui";
import { cn } from "@/design/cn";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export interface InstallPromptProps {
  className?: string;
}

/** Ofrece instalar la PWA cuando el navegador dispara `beforeinstallprompt`. */
export function InstallPrompt({ className }: InstallPromptProps) {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setDeferred(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!deferred || dismissed) return null;

  const handleInstall = async () => {
    await deferred.prompt();
    const choice = await deferred.userChoice;
    if (choice.outcome === "accepted") {
      setDeferred(null);
    }
  };

  return (
    <div
      role="region"
      aria-label="Instalar aplicación"
      className={cn("inline-flex items-center gap-1.5 rounded-md border border-line bg-surface-2 px-2 py-1", className)}
    >
      <Button variant="ghost" size="md" onClick={handleInstall} className="min-h-9 px-2.5 text-xs">
        <Download className="size-3.5 text-accent" aria-hidden />
        <span>Instalar app</span>
      </Button>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Ocultar aviso de instalación"
        className="inline-flex size-8 items-center justify-center rounded text-muted transition-colors hover:text-fg"
      >
        <X className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}
