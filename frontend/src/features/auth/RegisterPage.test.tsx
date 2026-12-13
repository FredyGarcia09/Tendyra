import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MotionConfig } from "motion/react";
import * as authLib from "@/lib/auth";
import RegisterPage from "./RegisterPage";

function renderRegister() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <RegisterPage />
        </MemoryRouter>
      </QueryClientProvider>
    </MotionConfig>,
  );
}

describe("RegisterPage", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("envía business_type normalizado (apparel) y campos opcionales de perfil", async () => {
    const user = userEvent.setup();
    const spy = vi.spyOn(authLib, "registerRequest").mockResolvedValue({
      id: "u-1",
      tenant_id: "t-1",
      email: "ana@atelier.mx",
      full_name: "Ana Mendoza",
      role: "owner",
    });

    renderRegister();

    await user.type(screen.getByLabelText("Nombre de la tienda"), "Atelier Nube");
    await user.click(screen.getByRole("button", { name: "Ropa / Boutique" }));
    await user.type(screen.getByLabelText("Frase o especialidad (tagline)"), "Prendas de lino");
    await user.type(screen.getByLabelText("Teléfono de contacto"), "5512345678");
    await user.type(screen.getByLabelText("Horario de atención"), "Lun-Sab 10-20");
    await user.type(screen.getByLabelText("Dirección"), "Colima 120, CDMX");
    await user.type(screen.getByLabelText("Tu nombre completo"), "Ana Mendoza");
    await user.type(screen.getByLabelText("Correo electrónico"), "ana@atelier.mx");
    await user.type(screen.getByLabelText("Contraseña"), "claveSegura123");

    await user.click(screen.getByRole("button", { name: /Crear tienda y entrar/i }));

    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith({
        tenant_name: "Atelier Nube",
        business_type: "apparel",
        tagline: "Prendas de lino",
        phone: "5512345678",
        hours: "Lun-Sab 10-20",
        address: "Colima 120, CDMX",
        full_name: "Ana Mendoza",
        email: "ana@atelier.mx",
        password: "claveSegura123",
      });
    });
  });

  it("envía business_type food por defecto y omite opcionales vacíos", async () => {
    const user = userEvent.setup();
    const spy = vi.spyOn(authLib, "registerRequest").mockResolvedValue({
      id: "u-2",
      tenant_id: "t-2",
      email: "luis@tacos.mx",
      full_name: "Luis Pérez",
      role: "owner",
    });

    renderRegister();

    await user.type(screen.getByLabelText("Nombre de la tienda"), "Tacos Signal");
    await user.type(screen.getByLabelText("Tu nombre completo"), "Luis Pérez");
    await user.type(screen.getByLabelText("Correo electrónico"), "luis@tacos.mx");
    await user.type(screen.getByLabelText("Contraseña"), "passwordLarga10");

    await user.click(screen.getByRole("button", { name: /Crear tienda y entrar/i }));

    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith({
        tenant_name: "Tacos Signal",
        business_type: "food",
        full_name: "Luis Pérez",
        email: "luis@tacos.mx",
        password: "passwordLarga10",
      });
    });
  });
});
