export default function PosPage() {
  return (
    <section className="mx-auto max-w-4xl space-y-3 py-6">
      <p className="font-mono text-xs uppercase tracking-widest text-accent">Caja POS</p>
      <h1 className="font-display text-3xl text-fg">Punto de venta local-first</h1>
      <p className="text-sm text-muted">
        Módulo de cobro rápido en preparación. Las órdenes locales se encolan en IndexedDB.
      </p>
    </section>
  );
}
