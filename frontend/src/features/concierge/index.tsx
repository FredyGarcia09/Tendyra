import { ConciergeChat } from "./ConciergeChat";
import { SignalWave } from "./SignalWave";

export default function ConciergePage() {
  return (
    <section className="mx-auto max-w-4xl space-y-6 py-4 sm:py-6">
      <header className="space-y-3 border-b border-line pb-5">
        <div className="flex items-center gap-3">
          <SignalWave size="md" />
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-accent">Concierge IA</p>
            <h1 className="font-display text-3xl text-fg sm:text-4xl">Asistente operativo</h1>
          </div>
        </div>
        <div className="relative h-px w-full overflow-hidden bg-line">
          <span aria-hidden className="animate-signal block h-full w-1/3 bg-accent" />
        </div>
        <p className="text-sm text-muted">
          Consulta el catálogo de tu negocio, existencias y dudas operativas en tiempo real.
        </p>
      </header>

      <ConciergeChat scope={{ kind: "staff" }} />
    </section>
  );
}
