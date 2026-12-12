import { Link } from "react-router";
import { ArrowLeft, Store } from "lucide-react";
import { buttonStyles, Card } from "@/design/components/ui";

export function NotFoundPage() {
  return (
    <main className="grain grid-lines flex min-h-dvh items-center justify-center bg-bg px-4 py-16 text-fg">
      <Card className="w-full max-w-lg p-8 text-center">
        <p className="font-mono text-xs uppercase tracking-widest text-accent">Señal extraviada</p>
        <h1 className="mt-3 font-display text-5xl leading-none text-fg">Esta página no existe.</h1>
        <p className="mx-auto mt-4 max-w-sm text-sm text-muted">
          Puede que el enlace haya cambiado. Vuelve al inicio o entra a una de las tiendas para
          seguir explorando.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-2">
          <Link to="/" className={buttonStyles("primary", "md")}>
            <ArrowLeft className="size-4" aria-hidden />
            Volver al inicio
          </Link>
          <Link to="/acceso" className={buttonStyles("secondary", "md")}>
            <Store className="size-4 text-accent" aria-hidden />
            Elegir un negocio
          </Link>
        </div>
      </Card>
    </main>
  );
}
