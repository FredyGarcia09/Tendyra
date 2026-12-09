import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { RefreshCw, Wifi, WifiOff, AlertTriangle, RotateCcw, Trash2 } from "lucide-react";
import { Badge, Button, Dialog, toast } from "@/design/components/ui";
import { db } from "@/lib/db";
import { discardItem, retryFailed } from "@/lib/outbox";
import { syncNow } from "@/lib/sync";

export interface SyncStatusBarProps {
  online: boolean;
  onSyncComplete?: () => Promise<void> | void;
}

export function SyncStatusBar({ online, onSyncComplete }: SyncStatusBarProps) {
  const [syncing, setSyncing] = useState(false);
  const [failedModalOpen, setFailedModalOpen] = useState(false);

  const pending = useLiveQuery(() => db.outbox.where("status").equals("pending").count(), [], 0);
  const failedList = useLiveQuery(() => db.outbox.where("status").equals("failed").toArray(), [], []);
  const failed = failedList.length;

  async function handleSync() {
    if (syncing) return;
    setSyncing(true);
    try {
      await syncNow();
      await onSyncComplete?.();
      toast.success("Sincronización completada");
    } finally {
      setSyncing(false);
    }
  }

  async function handleRetry(id: string) {
    await retryFailed(id);
    if (online) {
      await handleSync();
    } else {
      toast.info("Operación reencolada; se enviará al reconectar");
    }
  }

  async function handleDiscard(id: string) {
    await discardItem(id);
    toast.info("Operación descartada del outbox");
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-surface px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={online ? "success" : "accent"}>
            {online ? <Wifi className="size-3.5" aria-hidden /> : <WifiOff className="size-3.5" aria-hidden />}
            {online ? "En línea" : "Sin conexión"}
          </Badge>

          <Badge tone={pending > 0 ? "warning" : "neutral"}>
            <span className="num">{pending}</span> pendiente{pending === 1 ? "" : "s"}
          </Badge>

          {failed > 0 ? (
            <button
              type="button"
              onClick={() => setFailedModalOpen(true)}
              className="inline-flex min-h-8 items-center gap-1 rounded-full border border-accent-strong bg-surface-2 px-2.5 py-0.5 text-xs font-medium text-accent transition-opacity hover:opacity-90"
            >
              <AlertTriangle className="size-3.5" aria-hidden />
              <span className="num">{failed}</span> fallida{failed === 1 ? "" : "s"}
            </button>
          ) : null}
        </div>

        <Button
          variant="secondary"
          size="md"
          loading={syncing}
          disabled={!online}
          onClick={handleSync}
          className="min-h-11"
        >
          <RefreshCw className="size-4" aria-hidden />
          Sincronizar
        </Button>
      </div>

      <Dialog
        open={failedModalOpen}
        onClose={() => setFailedModalOpen(false)}
        title="Operaciones fallidas en outbox"
        description="El servidor rechazó estas ventas locales (error 4xx). Puedes reintentarlas o descartarlas."
        footer={
          <Button variant="secondary" onClick={() => setFailedModalOpen(false)}>
            Cerrar
          </Button>
        }
      >
        {failedList.length === 0 ? (
          <p className="text-sm text-muted">No hay operaciones fallidas.</p>
        ) : (
          <ul className="space-y-3">
            {failedList.map((item) => (
              <li key={item.id} className="rounded-md border border-line bg-surface-2 p-3 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-xs text-muted">
                      {new Date(item.createdAt).toLocaleString("es-MX")}
                    </p>
                    <p className="mt-1 font-medium text-accent">
                      {item.lastError ?? "Error de validación"}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <Button
                      variant="secondary"
                      size="icon"
                      aria-label="Reintentar operación"
                      onClick={() => handleRetry(item.id)}
                    >
                      <RotateCcw className="size-4" aria-hidden />
                    </Button>
                    <Button
                      variant="danger"
                      size="icon"
                      aria-label="Descartar operación"
                      onClick={() => handleDiscard(item.id)}
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Dialog>
    </>
  );
}
