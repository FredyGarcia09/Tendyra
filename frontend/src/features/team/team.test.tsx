import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MotionConfig } from "motion/react";
import { AppLayout } from "@/app/AppLayout";
import * as authLib from "@/lib/auth";
import TeamPage from "./index";

const sampleStaff: authLib.StaffUser[] = [
  {
    id: "u-owner",
    email: "dueno@mitienda.mx",
    full_name: "Elena Rojas",
    role: "owner",
    is_active: true,
    last_login_at: "2026-12-10T12:00:00Z",
    created_at: "2026-12-01T10:00:00Z",
  },
  {
    id: "u-cashier",
    email: "caja@mitienda.mx",
    full_name: "Mateo Silva",
    role: "cashier",
    is_active: true,
    last_login_at: null,
    created_at: "2026-12-05T10:00:00Z",
  },
];

function renderWithProviders(ui: React.ReactNode, meUser: authLib.User) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  qc.setQueryData(authLib.authKeys.me, meUser);
  return render(
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={qc}>
        <MemoryRouter>{ui}</MemoryRouter>
      </QueryClientProvider>
    </MotionConfig>,
  );
}

describe("TeamPage y permisos por rol", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("muestra mensaje claro de solo lectura cuando el rol es manager", async () => {
    vi.spyOn(authLib, "fetchUsers").mockResolvedValue({ data: sampleStaff });

    renderWithProviders(<TeamPage />, {
      id: "u-manager",
      tenant_id: "t-1",
      email: "gerente@mitienda.mx",
      full_name: "Sofía Luna",
      role: "manager",
    });

    expect(await screen.findByText(/Vista de solo lectura para Gerente/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Agregar empleado/i })).not.toBeInTheDocument();
    expect(await screen.findByText("Mateo Silva")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Desactivar/i })).not.toBeInTheDocument();
  });

  it("permite al owner crear empleado y alternar acceso", async () => {
    const user = userEvent.setup();
    vi.spyOn(authLib, "fetchUsers").mockResolvedValue({ data: sampleStaff });
    const createSpy = vi.spyOn(authLib, "createUser").mockResolvedValue({
      id: "u-new",
      email: "nuevo@mitienda.mx",
      full_name: "Carlos Ruiz",
      role: "manager",
      is_active: true,
      last_login_at: null,
      created_at: "2026-12-12T10:00:00Z",
    });
    const updateSpy = vi.spyOn(authLib, "updateUser").mockResolvedValue({
      id: "u-cashier",
      email: "caja@mitienda.mx",
      full_name: "Mateo Silva",
      role: "cashier",
      is_active: false,
      last_login_at: null,
      created_at: "2026-12-05T10:00:00Z",
    });

    renderWithProviders(<TeamPage />, {
      id: "u-owner",
      tenant_id: "t-1",
      email: "dueno@mitienda.mx",
      full_name: "Elena Rojas",
      role: "owner",
    });

    expect(await screen.findByText("Mateo Silva")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Agregar empleado/i }));
    await user.type(screen.getByLabelText("Nombre completo"), "Carlos Ruiz");
    await user.type(screen.getByLabelText("Correo electrónico"), "nuevo@mitienda.mx");
    await user.type(screen.getByLabelText("Contraseña temporal"), "claveSegura123");
    await user.selectOptions(screen.getByLabelText("Rol operativo"), "manager");
    await user.click(screen.getByRole("button", { name: /Crear empleado/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith({
        full_name: "Carlos Ruiz",
        email: "nuevo@mitienda.mx",
        password: "claveSegura123",
        role: "manager",
      });
    });

    await user.click(screen.getByRole("button", { name: /Desactivar/i }));
    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith("u-cashier", { is_active: false });
    });
  });

  it("oculta Equipo, Configuración e Inventario en AppLayout cuando el rol es cashier", async () => {
    renderWithProviders(<AppLayout />, {
      id: "u-cashier",
      tenant_id: "t-1",
      email: "caja@mitienda.mx",
      full_name: "Mateo Silva",
      role: "cashier",
      tenant: {
        id: "t-1",
        slug: "cafe-signal",
        name: "Café Signal",
        business_type: "food",
        currency: "MXN",
      },
    });

    expect(screen.getAllByText("Caja POS").length).toBeGreaterThan(0);
    expect(screen.queryByText("Inventario")).not.toBeInTheDocument();
    expect(screen.queryByText("Equipo")).not.toBeInTheDocument();
    expect(screen.queryByText("Configuración")).not.toBeInTheDocument();
  });
});
