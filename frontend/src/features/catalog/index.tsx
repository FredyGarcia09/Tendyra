import { Link, useParams } from "react-router";

export default function CatalogPage() {
  const { slug } = useParams();
  return (
    <main className="min-h-dvh bg-bg px-6 py-16 text-fg">
      <div className="mx-auto max-w-3xl space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest text-accent">Catálogo público</p>
        <h1 className="font-display text-4xl">Tienda {slug ?? "demo"}</h1>
        <p className="text-sm text-muted">
          Escaparate público en preparación para pedidos en línea y atención con Concierge.
        </p>
        <Link
          to="/"
          viewTransition
          className="inline-flex min-h-11 items-center rounded-md border border-line px-4 text-sm text-fg transition-colors hover:border-accent"
        >
          Volver al inicio
        </Link>
      </div>
    </main>
  );
}
