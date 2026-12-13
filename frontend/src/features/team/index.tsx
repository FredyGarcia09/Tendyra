import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, ShieldAlert, UserCheck, UserPlus, UserX } from "lucide-react";
import { Badge, Button, Card, Dialog, Input, Select, Skeleton, toast } from "@/design/components/ui";
import { ApiError } from "@/lib/api";
import {
  createUser,
  fetchUsers,
  updateUser,
  useMe,
  usersKeys,
  type CreateUserPayload,
  type StaffUser,
  type UserRole,
} from "@/lib/auth";
import { formatDateTime } from "@/lib/date";

const ROLE_LABELS: Record<UserRole, string> = {
  owner: "Propietario",
  admin: "Administrador",
  manager: "Gerente",
  cashier: "Cajero",
};

const ASSIGNABLE_ROLES: { value: Exclude<UserRole, "owner">; label: string }[] = [
  { value: "cashier", label: "Cajero" },
  { value: "manager", label: "Gerente" },
  { value: "admin", label: "Administrador" },
];

const createUserSchema = z.object({
  full_name: z.string().trim().min(2, "Escribe el nombre completo (mín. 2 caracteres).").max(80),
  email: z.string().trim().min(1, "Ingresa un correo electrónico.").email("Correo electrónico inválido."),
  password: z.string().min(10, "La contraseña debe tener al menos 10 caracteres."),
  role: z.enum(["admin", "manager", "cashier"]),
});

type CreateUserValues = z.infer<typeof createUserSchema>;

const resetPasswordSchema = z.object({
  password: z.string().min(10, "La nueva contraseña debe tener al menos 10 caracteres."),
});

type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;

function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "EQ"
  );
}

export default function TeamPage() {
  const { data: currentUser } = useMe();
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [resetTarget, setResetTarget] = useState<StaffUser | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);

  const canManage = currentUser?.role === "owner" || currentUser?.role === "admin";
  const isManager = currentUser?.role === "manager";

  const usersQuery = useQuery({
    queryKey: usersKeys.list,
    queryFn: ({ signal }) => fetchUsers(signal),
    retry: 1,
  });

  const createForm = useForm<CreateUserValues>({
    resolver: zodResolver(createUserSchema),
    defaultValues: { full_name: "", email: "", password: "", role: "cashier" },
  });

  const resetForm = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: "" },
  });

  const createMutation = useMutation({
    mutationFn: (payload: CreateUserPayload) => createUser(payload),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: usersKeys.list });
      toast.success(`Empleado agregado: ${created.full_name}.`);
      createForm.reset();
      setCreateError(null);
      setCreateOpen(false);
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        if (err.status === 409) {
          setCreateError(err.problem.detail ?? "Ya existe un usuario con ese correo electrónico.");
          return;
        }
        setCreateError(err.problem.detail ?? err.problem.title ?? "No se pudo registrar al empleado.");
        return;
      }
      setCreateError("Error de conexión al registrar al empleado.");
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Parameters<typeof updateUser>[1] }) =>
      updateUser(id, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: usersKeys.list });
    },
    onError: (err) => {
      const msg =
        err instanceof ApiError
          ? (err.problem.detail ?? err.problem.title ?? "No se pudo actualizar el usuario.")
          : "No fue posible guardar el cambio.";
      toast.error(msg);
    },
  });

  const handleRoleChange = (staff: StaffUser, nextRole: UserRole) => {
    if (staff.role === nextRole) return;
    updateMutation.mutate(
      { id: staff.id, payload: { role: nextRole } },
      {
        onSuccess: () => toast.success(`Rol de ${staff.full_name} actualizado a ${ROLE_LABELS[nextRole]}.`),
      },
    );
  };

  const handleToggleActive = (staff: StaffUser) => {
    const nextActive = !staff.is_active;
    updateMutation.mutate(
      { id: staff.id, payload: { is_active: nextActive } },
      {
        onSuccess: () =>
          toast.success(
            nextActive ? `Acceso reactivado para ${staff.full_name}.` : `Acceso suspendido para ${staff.full_name}.`,
          ),
      },
    );
  };

  const handleResetSubmit = resetForm.handleSubmit(async (values) => {
    if (!resetTarget) return;
    setResetError(null);
    try {
      await updateUser(resetTarget.id, { password: values.password });
      toast.success(`Contraseña actualizada para ${resetTarget.full_name}.`);
      resetForm.reset();
      setResetTarget(null);
    } catch (err) {
      if (err instanceof ApiError) {
        setResetError(err.problem.detail ?? err.problem.title ?? "No se pudo cambiar la contraseña.");
        return;
      }
      setResetError("Error de conexión al actualizar la contraseña.");
    }
  });

  const members = usersQuery.data?.data ?? [];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="flex flex-col gap-4 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="font-mono text-[10px] uppercase tracking-widest text-accent">Administración</p>
          <h1 className="font-display text-3xl leading-tight sm:text-4xl">Equipo y accesos</h1>
          <p className="text-sm text-muted">
            Administra los colaboradores de tu tienda, sus roles operativos y el estado de su acceso.
          </p>
        </div>

        {canManage ? (
          <Button
            variant="primary"
            size="md"
            onClick={() => {
              setCreateError(null);
              createForm.reset({ full_name: "", email: "", password: "", role: "cashier" });
              setCreateOpen(true);
            }}
          >
            <UserPlus className="size-4" aria-hidden />
            <span>Agregar empleado</span>
          </Button>
        ) : null}
      </header>

      {isManager ? (
        <Card spotlight={false} className="border-line bg-surface-2/60 p-4">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden />
            <div className="space-y-1 text-sm">
              <p className="font-medium text-fg">Vista de solo lectura para Gerente</p>
              <p className="text-muted">
                Solo el Propietario o un Administrador puede dar de alta empleados, cambiar roles, suspender accesos o
                restablecer contraseñas.
              </p>
            </div>
          </div>
        </Card>
      ) : null}

      {usersQuery.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
      ) : usersQuery.isError ? (
        <Card spotlight={false} className="border-accent-strong/50">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted">No fue posible cargar la lista del equipo.</p>
            <Button variant="secondary" size="md" onClick={() => void usersQuery.refetch()}>
              Reintentar
            </Button>
          </div>
        </Card>
      ) : members.length === 0 ? (
        <Card spotlight={false} className="p-8 text-center">
          <p className="text-sm text-muted">Aún no hay otros miembros registrados en este comercio.</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {members.map((staff) => {
            const isSelf = staff.id === currentUser?.id;
            const isOwnerRow = staff.role === "owner";
            const rowLocked = !canManage || isSelf || (isOwnerRow && currentUser?.role !== "owner");

            return (
              <Card key={staff.id} spotlight={false} className="p-4 sm:p-5">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-line bg-surface-2 font-mono text-xs text-fg">
                      {initials(staff.full_name)}
                    </span>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-base font-medium text-fg">{staff.full_name}</p>
                        {isSelf ? <Badge tone="accent">Tú</Badge> : null}
                        <Badge tone={staff.is_active ? "success" : "neutral"}>
                          {staff.is_active ? "Activo" : "Suspendido"}
                        </Badge>
                        {!canManage || rowLocked ? (
                          <Badge tone="info">{ROLE_LABELS[staff.role]}</Badge>
                        ) : null}
                      </div>
                      <p className="truncate font-mono text-xs text-muted">{staff.email}</p>
                      <p className="text-xs text-muted">
                        {staff.last_login_at
                          ? `Último acceso: ${formatDateTime(staff.last_login_at)}`
                          : `Alta: ${formatDateTime(staff.created_at)}`}
                      </p>
                    </div>
                  </div>

                  {canManage ? (
                    <div className="flex flex-wrap items-center gap-2">
                      {!rowLocked ? (
                        <div className="w-40">
                          <Select
                            aria-label={`Rol de ${staff.full_name}`}
                            value={staff.role}
                            disabled={updateMutation.isPending}
                            onChange={(e) => handleRoleChange(staff, e.target.value as UserRole)}
                          >
                            {ASSIGNABLE_ROLES.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </Select>
                        </div>
                      ) : null}

                      {!isSelf && !(isOwnerRow && currentUser?.role !== "owner") ? (
                        <>
                          <Button
                            variant="secondary"
                            size="md"
                            disabled={updateMutation.isPending}
                            onClick={() => {
                              setResetError(null);
                              resetForm.reset({ password: "" });
                              setResetTarget(staff);
                            }}
                          >
                            <KeyRound className="size-4 text-accent" aria-hidden />
                            <span>Resetear clave</span>
                          </Button>

                          <Button
                            variant={staff.is_active ? "danger" : "secondary"}
                            size="md"
                            disabled={updateMutation.isPending}
                            onClick={() => handleToggleActive(staff)}
                          >
                            {staff.is_active ? (
                              <>
                                <UserX className="size-4" aria-hidden />
                                <span>Desactivar</span>
                              </>
                            ) : (
                              <>
                                <UserCheck className="size-4 text-accent" aria-hidden />
                                <span>Activar</span>
                              </>
                            )}
                          </Button>
                        </>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Agregar empleado"
        description="El colaborador podrá entrar al panel según los permisos de su rol."
      >
        <form
          onSubmit={createForm.handleSubmit((values) => {
            setCreateError(null);
            createMutation.mutate(values);
          })}
          noValidate
          className="space-y-4"
        >
          {createError ? (
            <div role="alert" className="rounded-md border border-accent-strong bg-surface-2 px-3 py-2 text-sm text-accent">
              {createError}
            </div>
          ) : null}

          <Input
            label="Nombre completo"
            placeholder="Carlos Méndez"
            error={createForm.formState.errors.full_name?.message}
            {...createForm.register("full_name")}
          />

          <Input
            label="Correo electrónico"
            type="email"
            placeholder="carlos@mitienda.mx"
            error={createForm.formState.errors.email?.message}
            {...createForm.register("email")}
          />

          <Input
            label="Contraseña temporal"
            type="password"
            placeholder="Mínimo 10 caracteres"
            hint="Mínimo 10 caracteres."
            error={createForm.formState.errors.password?.message}
            {...createForm.register("password")}
          />

          <Select
            label="Rol operativo"
            error={createForm.formState.errors.role?.message}
            {...createForm.register("role")}
          >
            {ASSIGNABLE_ROLES.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" size="md" onClick={() => setCreateOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" size="md" loading={createMutation.isPending}>
              Crear empleado
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title="Restablecer contraseña"
        description={resetTarget ? `Define una nueva contraseña para ${resetTarget.full_name}.` : undefined}
      >
        <form onSubmit={handleResetSubmit} noValidate className="space-y-4">
          {resetError ? (
            <div role="alert" className="rounded-md border border-accent-strong bg-surface-2 px-3 py-2 text-sm text-accent">
              {resetError}
            </div>
          ) : null}

          <Input
            label="Nueva contraseña"
            type="password"
            placeholder="Mínimo 10 caracteres"
            hint="Al guardar se cerrarán sesiones anteriores del colaborador si aplica."
            error={resetForm.formState.errors.password?.message}
            {...resetForm.register("password")}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" size="md" onClick={() => setResetTarget(null)}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" size="md" loading={resetForm.formState.isSubmitting}>
              Guardar contraseña
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
