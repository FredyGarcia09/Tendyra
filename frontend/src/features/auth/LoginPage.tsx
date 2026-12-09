import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useLocation, useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Store } from "lucide-react";
import { Button, Card, Input, toast } from "@/design/components/ui";
import { ApiError, NetworkError } from "@/lib/api";
import { authKeys, loginRequest } from "@/lib/auth";

const loginSchema = z.object({
  email: z.string().trim().min(1, "Ingresa tu correo electrónico.").email("Correo electrónico inválido."),
  password: z.string().min(1, "Ingresa tu contraseña."),
});

type LoginValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [serverError, setServerError] = useState<string | null>(null);

  const fromState = location.state as { from?: string } | null;
  const redirectTo = fromState?.from && fromState.from.startsWith("/app") ? fromState.from : "/app";

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = async (values: LoginValues) => {
    setServerError(null);
    try {
      const user = await loginRequest(values);
      queryClient.setQueryData(authKeys.me, user);
      toast.success(`Bienvenido, ${user.full_name}.`);
      navigate(redirectTo, { replace: true, viewTransition: true });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 429) {
          setServerError("Demasiados intentos seguidos. Espera un minuto e inténtalo de nuevo.");
          return;
        }
        setServerError(err.problem.detail ?? err.problem.title ?? "Credenciales incorrectas.");
        return;
      }
      if (err instanceof NetworkError) {
        setServerError("Sin conexión al servidor. Verifica tu red para iniciar sesión.");
        return;
      }
      setServerError("No fue posible iniciar sesión.");
    }
  };

  return (
    <main className="grain grid-lines relative flex min-h-dvh flex-col justify-between bg-bg px-4 py-8 text-fg sm:px-6">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between">
        <Link to="/" viewTransition className="inline-flex min-h-11 items-center gap-2 font-display text-2xl tracking-tight">
          <span className="size-2 rounded-full bg-accent" aria-hidden />
          <span>Tendyra</span>
        </Link>
        <Link
          to="/s/demo"
          viewTransition
          className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted transition-colors hover:text-fg"
        >
          <Store className="size-4 text-accent" aria-hidden />
          <span>Tienda demo</span>
        </Link>
      </header>

      <section className="mx-auto my-8 w-full max-w-md">
        <Card className="p-6 sm:p-8">
          <div className="mb-6 space-y-2 border-b border-line pb-5">
            <p className="font-mono text-xs uppercase tracking-widest text-accent">Acceso a caja</p>
            <h1 className="font-display text-3xl leading-tight sm:text-4xl">
              Inicia sesión en <span className="italic text-accent">tu tienda</span>
            </h1>
            <p className="text-sm text-muted">
              Opera tu punto de venta, inventario y Concierge desde cualquier dispositivo.
            </p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
            {serverError ? (
              <div
                role="alert"
                className="rounded-md border border-accent-strong bg-surface-2 px-3.5 py-2.5 text-sm text-accent"
              >
                {serverError}
              </div>
            ) : null}

            <Input
              label="Correo electrónico"
              type="email"
              autoComplete="email"
              placeholder="dueno@mitienda.mx"
              error={errors.email?.message}
              {...register("email")}
            />

            <Input
              label="Contraseña"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••••"
              error={errors.password?.message}
              {...register("password")}
            />

            <Button type="submit" size="lg" loading={isSubmitting} className="w-full">
              <span>Entrar al panel</span>
              <ArrowRight className="size-4" aria-hidden />
            </Button>
          </form>

          <div className="mt-6 flex flex-col gap-3 border-t border-line pt-5 text-sm text-muted">
            <p>
              ¿Aún no tienes cuenta?{" "}
              <Link to="/register" viewTransition className="font-medium text-fg underline decoration-accent underline-offset-4 hover:text-accent">
                Abre tu tienda gratis
              </Link>
            </p>
            <p>
              ¿Solo quieres explorar como cliente?{" "}
              <Link to="/s/demo" viewTransition className="text-fg underline decoration-line underline-offset-4 hover:decoration-accent">
                Ir al catálogo /s/demo
              </Link>
            </p>
          </div>
        </Card>
      </section>

      <footer className="mx-auto flex w-full max-w-5xl items-center justify-between text-xs text-muted">
        <span>Tendyra · Noir Signal</span>
        <span className="font-mono">es-MX</span>
      </footer>
    </main>
  );
}
