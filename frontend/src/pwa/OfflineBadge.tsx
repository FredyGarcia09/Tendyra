import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { AlertTriangle, RefreshCw, Wifi, WifiOff } from "lucide-react";
import { Badge } from "@/design/components/ui";
import { cn } from "@/design/cn";
import { db } from "@/lib/db";
import { syncNow } from "@/lib/sync";
import { useOnlineStatus } from "./useOnlineStatus";

export interface OfflineBadgeProps {
  className?: string;
}

/** Indicador compacto de conectividad y estado de la cola local (outbox). */
export function OfflineBadge({ className }: OfflineBadgeProps) {
  const online = useOnlineStatus();
  const [syncing, setSyncing] = useState(false);

  const counts = useLiveQuery(
    async () => {
      const [pending, failed] = await Promise.all([
        db.outbox.where("status").equals("pending").count(),
        db.outbox.where("status").equals("failed").count(),
      ]);
      return { pending, failed };
    },
    [],
    { pending: 0, failed: 0 },
  );

  const handleSync = async () => {
    if (!online || syncing) return;
    setSyncing(true);
    try {
      await syncNow();
    } finally {
      setSyncing(false);
    }
  };

  if (!online) {
    return (
      <Badge tone="accent" className={cn("min-h-7 gap-1.5", className)} role="status" aria-live="polite">
        <WifiOff className="size-3.5" aria-hidden />
        <span>Sin conexión</span>
        {counts.pending > 0 ? <span className="num">· {counts.pending} en cola</span> : null}
      </Badge>
    );
  }

  if (counts.failed > 0) {
    return (
      <Badge tone="accent" className={cn("min-h-7 gap-1.5", className)} role="status" aria-live="polite">
        <AlertTriangle className="size-3.5" aria-hidden />
        <span className="num">{counts.failed}</span>
        <span>error al sincronizar</span>
      </Badge>
    );
  }

  if (counts.pending > 0) {
    return (
      <button
        type="button"
        onClick={handleSync}
        disabled={syncing}
        aria-label={`Sincronizar ${counts.pending} operaciones pendientes`}
        className={cn(
          "inline-flex min-h-8 items-center gap-1.5 rounded-full border border-line bg-surface-2 px-3 py-1 text-xs font-medium text-fg transition-colors hover:border-accent disabled:opacity-60",
          className,
        )}
      >
        <RefreshCw className={cn("size-3.5 text-accent", syncing && "animate-spin")} aria-hidden />
        <span className="num">{counts.pending}</span>
        <span>{syncing ? "sincronizando…" : "pendientes"}</span>
      </button>
    );
  }

  return (
    <Badge tone="neutral" className={cn("min-h-7 gap-1.5", className)} role="status" aria-live="polite">
      <Wifi className="size-3.5 text-fg" aria-hidden />
      <span>En línea</span>
    </Badge>
  );
}
