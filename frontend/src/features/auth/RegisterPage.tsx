import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Store } from "lucide-react";
import { Button, Card, Input, toast } from "@/design/components/ui";
import { ApiError, NetworkError } from "@/lib/api";
import { authKeys, BUSINESS_TYPE_OPTIONS, registerRequest } from "@/lib/auth";

const registerSchema = z.object({
  tenant_name: z.string().trim().min(2, "Escribe el nombre de tu tienda (mín. 2 caracteres).").max(80),
  business_type: z.enum(["food", "retail", "apparel", "services", "other"]),
  slug: z
    .string()
    .trim()
    .refine((val) => val === "" || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(val), {
      message: "Usa solo minúsculas, números y guiones (ej. cafe-roma).",
    }),
  tagline: z.string().trim().max(140, "Máximo 140 caracteres."),
  phone: z.string().trim().max(30, "Máximo 30 caracteres."),
  address: z.string().trim().max(180, "Máximo 180 caracteres."),
  hours: z.string().trim().max(100, "Máximo 100 caracteres."),
  full_name: z.string().trim().min(2, "Escribe tu nombre completo.").max(80),
  email: z.string().trim().min(1, "Ingresa un correo electrónico.").email("Correo electrónico inválido."),
  password: z.string().min(10, "La contraseña debe tener al menos 10 caracteres."),
});

type RegisterValues = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    setError,
    control,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      tenant_name: "",
      business_type: "food",
      slug: "",
      tagline: "",
      phone: "",
      address: "",
      hours: "",
      full_name: "",
      email: "",
      password: "",
    },
  });

  const activeType = useWatch({ control, name: "business_type" });

  const onSubmit = async (values: RegisterValues) => {
    setServerError(null);
    try {
      const payload = {
        tenant_name: values.tenant_name,
        business_type: values.business_type,
        ...(values.slug ? { slug: values.slug } : {}),
        ...(values.tagline ? { tagline: values.tagline } : {}),
        ...(values.phone ? { phone: values.phone } : {}),
        ...(values.address ? { address: values.address } : {}),
        ...(values.hours ? { hours: values.hours } : {}),
        full_name: values.full_name,
        email: values.email,
        password: values.password,
      };
      const user = await registerRequest(payload);
      queryClient.setQueryData(authKeys.me, user);
      toast.success("Tienda creada. Bienvenido a Tendyra.");
      navigate("/app", { replace: true, viewTransition: true });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.problem.errors) {
          for (const [field, messages] of Object.entries(err.problem.errors)) {
            const msg = messages[0];
            if (msg && field in values) {
              setError(field as keyof RegisterValues, { message: msg });
            }
          }
        }
        if (err.status === 409) {
          setServerError(err.problem.detail ?? "Ese correo o identificador de tienda ya está registrado.");
          return;
        }
        setServerError(err.problem.detail ?? err.problem.title ?? "Revisa los datos capturados.");
        return;
      }
      if (err instanceof NetworkError) {
        setServerError("Necesitas conexión a internet para crear tu cuenta.");
        return;
      }
      setServerError("No fue posible completar el registro.");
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
          to="/#negocios"
          viewTransition
          className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted transition-colors hover:text-fg"
        >
          <Store className="size-4 text-accent" aria-hidden />
          <span>Ver tiendas</span>
        </Link>
      </header>

      <section className="mx-auto my-8 w-full max-w-xl">
        <Card className="p-6 sm:p-8">
          <div className="mb-6 space-y-2 border-b border-line pb-5">
            <p className="font-mono text-xs uppercase tracking-widest text-accent">Alta de comercio</p>
            <h1 className="font-display text-3xl leading-tight sm:text-4xl">
              Abre <span className="italic text-accent">tu tienda</span> en minutos
            </h1>
            <p className="text-sm text-muted">
              Configura tu catálogo público, caja offline y Concierge en una sola cuenta.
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

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Nombre de la tienda"
                placeholder="Café Signal"
                error={errors.tenant_name?.message}
                {...register("tenant_name")}
              />
              <Input
                label="Slug público (opcional)"
                placeholder="cafe-signal"
                hint="URL: /s/tu-slug"
                error={errors.slug?.message}
                {...register("slug")}
              />
            </div>

            <div className="space-y-2">
              <p id="business-type-label" className="text-sm text-muted">
                Giro del negocio
              </p>
              <input type="hidden" {...register("business_type")} />
              <div className="flex flex-wrap gap-2" role="group" aria-labelledby="business-type-label">
                {BUSINESS_TYPE_OPTIONS.map((option) => {
                  const selected = activeType === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setValue("business_type", option.value, { shouldValidate: true })}
                      className={`min-h-10 rounded-full border px-3.5 text-xs transition-colors ${
                        selected
                          ? "border-accent bg-accent font-medium text-on-accent"
                          : "border-line bg-surface-2 text-muted hover:border-muted hover:text-fg"
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
              {errors.business_type?.message ? (
                <p className="text-xs text-accent">{errors.business_type.message}</p>
              ) : null}
            </div>

            <div className="space-y-3 rounded-lg border border-line bg-surface-2/40 p-4">
              <p className="font-mono text-[10px] uppercase tracking-widest text-muted">
                Perfil inicial de tu tienda (opcional)
              </p>
              <Input
                label="Frase o especialidad (tagline)"
                placeholder="Café de especialidad y panadería de masa madre"
                error={errors.tagline?.message}
                {...register("tagline")}
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="Teléfono de contacto"
                  type="tel"
                  placeholder="55 1234 5678"
                  error={errors.phone?.message}
                  {...register("phone")}
                />
                <Input
                  label="Horario de atención"
                  placeholder="Lun–Dom · 08:00–21:00"
                  error={errors.hours?.message}
                  {...register("hours")}
                />
              </div>
              <Input
                label="Dirección"
                placeholder="Colima 148, Roma Norte, CDMX"
                error={errors.address?.message}
                {...register("address")}
              />
            </div>

            <Input
              label="Tu nombre completo"
              autoComplete="name"
              placeholder="Ana Sofía Mendoza"
              error={errors.full_name?.message}
              {...register("full_name")}
            />

            <Input
              label="Correo electrónico"
              type="email"
              autoComplete="email"
              placeholder="ana@cafesignal.mx"
              error={errors.email?.message}
              {...register("email")}
            />

            <Input
              label="Contraseña"
              type="password"
              autoComplete="new-password"
              placeholder="Mínimo 10 caracteres"
              hint="Usa al menos 10 caracteres."
              error={errors.password?.message}
              {...register("password")}
            />

            <Button type="submit" size="lg" loading={isSubmitting} className="w-full">
              <span>Crear tienda y entrar</span>
              <ArrowRight className="size-4" aria-hidden />
            </Button>
          </form>

          <div className="mt-6 flex flex-col gap-3 border-t border-line pt-5 text-sm text-muted">
            <p>
              ¿Ya tienes tienda?{" "}
              <Link
                to="/login"
                viewTransition
                className="font-medium text-fg underline decoration-accent underline-offset-4 hover:text-accent"
              >
                Inicia sesión
              </Link>
            </p>
            <p>
              ¿Quieres ver tiendas activas primero?{" "}
              <Link
                to="/#negocios"
                viewTransition
                className="text-fg underline decoration-line underline-offset-4 hover:decoration-accent"
              >
                Explorar directorio público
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
