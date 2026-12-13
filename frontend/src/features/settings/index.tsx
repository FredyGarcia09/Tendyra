import { useEffect, useState } from "react";
import { Link } from "react-router";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Save, Store } from "lucide-react";
import {
  Badge,
  Button,
  buttonStyles,
  Card,
  Input,
  Select,
  Skeleton,
  Textarea,
  toast,
} from "@/design/components/ui";
import { StoreMark } from "@/features/shared/StoreMark";
import { ApiError } from "@/lib/api";
import {
  authKeys,
  BUSINESS_TYPE_OPTIONS,
  fetchTenant,
  tenantKeys,
  updateTenant,
  type BusinessType,
  type TenantDto,
  type UpdateTenantPayload,
} from "@/lib/auth";
import { parseMoneyToCents } from "@/lib/money";

const settingsSchema = z.object({
  name: z.string().trim().min(2, "El nombre comercial es obligatorio (mín. 2 caracteres).").max(80),
  business_type: z.enum(["food", "retail", "apparel", "services", "other"]),
  is_open: z.boolean(),
  is_listed: z.boolean(),
  short_name: z.string().trim().max(40, "Máximo 40 caracteres."),
  monogram: z.string().trim().max(3, "Máximo 3 letras."),
  tagline: z.string().trim().max(140, "Máximo 140 caracteres."),
  description: z.string().trim().max(500, "Máximo 500 caracteres."),
  menu_lead: z.string().trim().max(160, "Máximo 160 caracteres."),
  highlights_text: z.string().trim().max(240),
  phone: z.string().trim().max(30),
  address: z.string().trim().max(180),
  hours: z.string().trim().max(100),
  pickup_enabled: z.boolean(),
  delivery_enabled: z.boolean(),
  delivery_fee: z
    .string()
    .trim()
    .refine((v) => v === "" || (parseMoneyToCents(v) !== null && (parseMoneyToCents(v) ?? 0) >= 0), {
      message: "Ingresa un monto válido (ej. 35.00).",
    }),
  free_delivery_threshold: z
    .string()
    .trim()
    .refine((v) => v === "" || (parseMoneyToCents(v) !== null && (parseMoneyToCents(v) ?? 0) >= 0), {
      message: "Ingresa un monto válido (ej. 350.00).",
    }),
  prep_base_minutes: z
    .string()
    .trim()
    .refine((v) => /^\d+$/.test(v) && Number(v) >= 0 && Number(v) <= 240, {
      message: "Ingresa minutos entre 0 y 240.",
    }),
  prep_minutes_per_order: z
    .string()
    .trim()
    .refine((v) => /^\d+$/.test(v) && Number(v) >= 0 && Number(v) <= 60, {
      message: "Ingresa minutos entre 0 y 60.",
    }),
});

type SettingsValues = z.infer<typeof settingsSchema>;

function centsToInput(cents?: number | null): string {
  if (typeof cents !== "number" || cents <= 0) return "0.00";
  return (cents / 100).toFixed(2);
}

function tenantToFormValues(tenant: TenantDto): SettingsValues {
  const s = tenant.settings ?? {};
  const validType: BusinessType =
    tenant.business_type === "food" ||
    tenant.business_type === "retail" ||
    tenant.business_type === "apparel" ||
    tenant.business_type === "services" ||
    tenant.business_type === "other"
      ? tenant.business_type
      : "other";

  return {
    name: tenant.name,
    business_type: validType,
    is_open: tenant.is_open ?? true,
    is_listed: tenant.is_listed ?? true,
    short_name: s.short_name ?? "",
    monogram: s.monogram ?? "",
    tagline: s.tagline ?? "",
    description: s.description ?? "",
    menu_lead: s.menu_lead ?? "",
    highlights_text: (s.highlights ?? []).join(", "),
    phone: s.phone ?? "",
    address: s.address ?? "",
    hours: s.hours ?? "",
    pickup_enabled: s.pickup_enabled ?? true,
    delivery_enabled: s.delivery_enabled ?? false,
    delivery_fee: centsToInput(s.delivery_fee_cents),
    free_delivery_threshold: s.free_delivery_threshold_cents ? centsToInput(s.free_delivery_threshold_cents) : "",
    prep_base_minutes: String(s.prep_base_minutes ?? 15),
    prep_minutes_per_order: String(s.prep_minutes_per_order ?? 4),
  };
}

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const [serverError, setServerError] = useState<string | null>(null);

  const tenantQuery = useQuery({
    queryKey: tenantKeys.detail,
    queryFn: ({ signal }) => fetchTenant(signal),
    retry: 1,
  });

  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors, isDirty },
  } = useForm<SettingsValues>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      name: "",
      business_type: "food",
      is_open: true,
      is_listed: true,
      short_name: "",
      monogram: "",
      tagline: "",
      description: "",
      menu_lead: "",
      highlights_text: "",
      phone: "",
      address: "",
      hours: "",
      pickup_enabled: true,
      delivery_enabled: false,
      delivery_fee: "0.00",
      free_delivery_threshold: "",
      prep_base_minutes: "15",
      prep_minutes_per_order: "4",
    },
  });

  useEffect(() => {
    if (tenantQuery.data) {
      reset(tenantToFormValues(tenantQuery.data));
    }
  }, [tenantQuery.data, reset]);

  const previewName = useWatch({ control, name: "name" });
  const previewType = useWatch({ control, name: "business_type" });
  const previewMonogram = useWatch({ control, name: "monogram" });
  const previewOpen = useWatch({ control, name: "is_open" });
  const previewListed = useWatch({ control, name: "is_listed" });
  const deliveryEnabled = useWatch({ control, name: "delivery_enabled" });

  const saveMutation = useMutation({
    mutationFn: (payload: UpdateTenantPayload) => updateTenant(payload),
    onSuccess: (updated) => {
      queryClient.setQueryData(tenantKeys.detail, updated);
      void queryClient.invalidateQueries({ queryKey: authKeys.me });
      reset(tenantToFormValues(updated));
      setServerError(null);
      toast.success("Configuración del negocio guardada.");
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        setServerError(err.problem.detail ?? err.problem.title ?? "No se pudieron guardar los cambios.");
        return;
      }
      setServerError("Error de conexión al guardar la configuración.");
    },
  });

  const onSubmit = handleSubmit((values) => {
    setServerError(null);
    const highlights = values.highlights_text
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

    const deliveryFeeCents = values.delivery_fee ? (parseMoneyToCents(values.delivery_fee) ?? 0) : 0;
    const freeThresholdCents = values.free_delivery_threshold
      ? (parseMoneyToCents(values.free_delivery_threshold) ?? 0)
      : 0;

    saveMutation.mutate({
      name: values.name,
      business_type: values.business_type,
      is_open: values.is_open,
      is_listed: values.is_listed,
      settings: {
        short_name: values.short_name || undefined,
        monogram: values.monogram ? values.monogram.toUpperCase() : undefined,
        tagline: values.tagline || undefined,
        description: values.description || undefined,
        menu_lead: values.menu_lead || undefined,
        highlights,
        phone: values.phone || undefined,
        address: values.address || undefined,
        hours: values.hours || undefined,
        pickup_enabled: values.pickup_enabled,
        delivery_enabled: values.delivery_enabled,
        delivery_fee_cents: deliveryFeeCents,
        free_delivery_threshold_cents: freeThresholdCents,
        prep_base_minutes: Number(values.prep_base_minutes),
        prep_minutes_per_order: Number(values.prep_minutes_per_order),
      },
    });
  });

  if (tenantQuery.isLoading) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <Skeleton className="h-14 w-2/3" />
        <Skeleton className="h-48" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (tenantQuery.isError || !tenantQuery.data) {
    return (
      <div className="mx-auto max-w-4xl">
        <Card spotlight={false} className="border-accent-strong/50">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted">No fue posible cargar la configuración del negocio.</p>
            <Button variant="secondary" size="md" onClick={() => void tenantQuery.refetch()}>
              Reintentar
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const tenant = tenantQuery.data;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-center gap-4">
          <StoreMark
            size="md"
            businessType={previewType}
            monogram={previewMonogram}
            name={previewName || tenant.name}
          />
          <div className="space-y-1">
            <p className="font-mono text-[10px] uppercase tracking-widest text-accent">Configuración</p>
            <h1 className="font-display text-3xl leading-tight sm:text-4xl">{previewName || tenant.name}</h1>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={previewOpen ? "success" : "neutral"}>{previewOpen ? "Abierto" : "Cerrado"}</Badge>
              <Badge tone={previewListed ? "info" : "neutral"}>
                {previewListed ? "En directorio público" : "Oculto del directorio"}
              </Badge>
            </div>
          </div>
        </div>

        <Link to={`/s/${tenant.slug}`} viewTransition className={buttonStyles("secondary", "md")}>
          <Store className="size-4 text-accent" aria-hidden />
          <span>Ver tienda</span>
          <ArrowUpRight className="size-4 text-muted" aria-hidden />
        </Link>
      </header>

      <form onSubmit={onSubmit} noValidate className="space-y-6">
        {serverError ? (
          <div role="alert" className="rounded-md border border-accent-strong bg-surface-2 px-4 py-3 text-sm text-accent">
            {serverError}
          </div>
        ) : null}

        <Card spotlight={false} className="space-y-4 p-5 sm:p-6">
          <div className="border-b border-line pb-3">
            <h2 className="text-base font-medium text-fg">Estado y visibilidad</h2>
            <p className="text-xs text-muted">Controla si tu tienda acepta pedidos en línea y aparece en el inicio.</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md border border-line bg-surface-2/40 p-3.5">
              <input type="checkbox" className="mt-1 size-4 accent-accent" {...register("is_open")} />
              <span className="space-y-0.5">
                <span className="block text-sm font-medium text-fg">Tienda abierta</span>
                <span className="block text-xs text-muted">
                  Permite nuevos pedidos en tu catálogo público y Concierge.
                </span>
              </span>
            </label>

            <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md border border-line bg-surface-2/40 p-3.5">
              <input type="checkbox" className="mt-1 size-4 accent-accent" {...register("is_listed")} />
              <span className="space-y-0.5">
                <span className="block text-sm font-medium text-fg">Listado en directorio público</span>
                <span className="block text-xs text-muted">Muestra tu comercio en la página principal de Tendyra.</span>
              </span>
            </label>
          </div>
        </Card>

        <Card spotlight={false} className="space-y-4 p-5 sm:p-6">
          <div className="border-b border-line pb-3">
            <h2 className="text-base font-medium text-fg">Identidad del negocio</h2>
            <p className="text-xs text-muted">Información visible en el escaparate público y cabecera del panel.</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Nombre comercial"
              error={errors.name?.message}
              {...register("name")}
            />
            <Select
              label="Giro del negocio"
              error={errors.business_type?.message}
              {...register("business_type")}
            >
              {BUSINESS_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Nombre corto (opcional)"
              placeholder="Café Signal"
              error={errors.short_name?.message}
              {...register("short_name")}
            />
            <Input
              label="Monograma (2–3 letras)"
              placeholder="CS"
              maxLength={3}
              hint="Se muestra en el emblema del negocio."
              error={errors.monogram?.message}
              {...register("monogram")}
            />
          </div>

          <Input
            label="Frase corta (tagline)"
            placeholder="Espresso de especialidad y panadería artesanal"
            error={errors.tagline?.message}
            {...register("tagline")}
          />

          <Textarea
            label="Descripción"
            rows={3}
            placeholder="Cuenta brevemente qué hace especial a tu tienda."
            error={errors.description?.message}
            {...register("description")}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Encabezado del catálogo (menu_lead)"
              placeholder="Recién horneado cada mañana"
              error={errors.menu_lead?.message}
              {...register("menu_lead")}
            />
            <Input
              label="Destacados (separados por coma)"
              placeholder="Envío local, Masa madre, Tostado propio"
              error={errors.highlights_text?.message}
              {...register("highlights_text")}
            />
          </div>
        </Card>

        <Card spotlight={false} className="space-y-4 p-5 sm:p-6">
          <div className="border-b border-line pb-3">
            <h2 className="text-base font-medium text-fg">Contacto y horarios</h2>
            <p className="text-xs text-muted">Datos que ve el cliente al consultar tu catálogo o pedir soporte.</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Teléfono"
              type="tel"
              placeholder="55 1234 5678"
              error={errors.phone?.message}
              {...register("phone")}
            />
            <Input
              label="Horarios"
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
        </Card>

        <Card spotlight={false} className="space-y-4 p-5 sm:p-6">
          <div className="border-b border-line pb-3">
            <h2 className="text-base font-medium text-fg">Entrega, recolección y preparación</h2>
            <p className="text-xs text-muted">
              Las tarifas y tiempos de espera se validan y calculan siempre desde el servidor.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md border border-line bg-surface-2/40 p-3.5">
              <input type="checkbox" className="mt-1 size-4 accent-accent" {...register("pickup_enabled")} />
              <span className="space-y-0.5">
                <span className="block text-sm font-medium text-fg">Recoger en tienda</span>
                <span className="block text-xs text-muted">El cliente pasa por su pedido al mostrador.</span>
              </span>
            </label>

            <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md border border-line bg-surface-2/40 p-3.5">
              <input type="checkbox" className="mt-1 size-4 accent-accent" {...register("delivery_enabled")} />
              <span className="space-y-0.5">
                <span className="block text-sm font-medium text-fg">Envío a domicilio</span>
                <span className="block text-xs text-muted">Solicita dirección de entrega al confirmar el pedido.</span>
              </span>
            </label>
          </div>

          {deliveryEnabled ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Tarifa de envío (MXN)"
                inputMode="decimal"
                placeholder="35.00"
                error={errors.delivery_fee?.message}
                {...register("delivery_fee")}
              />
              <Input
                label="Envío gratis desde (MXN, opcional)"
                inputMode="decimal"
                placeholder="350.00"
                hint="Déjalo en 0 o vacío si no aplica."
                error={errors.free_delivery_threshold?.message}
                {...register("free_delivery_threshold")}
              />
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Tiempo base de preparación (min)"
              type="number"
              min={0}
              max={240}
              error={errors.prep_base_minutes?.message}
              {...register("prep_base_minutes")}
            />
            <Input
              label="Minutos adicionales por pedido activo"
              type="number"
              min={0}
              max={60}
              hint="Se suma por cada orden pendiente o en preparación."
              error={errors.prep_minutes_per_order?.message}
              {...register("prep_minutes_per_order")}
            />
          </div>
        </Card>

        <div className="flex items-center justify-end gap-3">
          <Button
            type="button"
            variant="ghost"
            size="md"
            disabled={!isDirty || saveMutation.isPending}
            onClick={() => reset(tenantToFormValues(tenant))}
          >
            Descartar
          </Button>
          <Button type="submit" variant="primary" size="lg" loading={saveMutation.isPending}>
            <Save className="size-4" aria-hidden />
            <span>Guardar cambios</span>
          </Button>
        </div>
      </form>
    </div>
  );
}
