import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { ApiError, api, refreshSession } from "./api";

export type UserRole = "owner" | "admin" | "manager" | "cashier";

export type BusinessType = "food" | "retail" | "apparel" | "services" | "other";

export const BUSINESS_TYPE_OPTIONS: readonly { value: BusinessType; label: string }[] = [
  { value: "food", label: "Comida" },
  { value: "retail", label: "Retail / Objetos" },
  { value: "apparel", label: "Ropa / Boutique" },
  { value: "services", label: "Servicios" },
  { value: "other", label: "Otro" },
];

export const BUSINESS_TYPE_LABELS: Record<string, string> = {
  food: "Comida",
  retail: "Retail / Objetos",
  apparel: "Ropa / Boutique",
  services: "Servicios",
  other: "Otro",
};

export interface TenantSettings {
  short_name?: string;
  tagline?: string;
  description?: string;
  address?: string;
  phone?: string;
  hours?: string;
  monogram?: string;
  highlights?: string[];
  menu_lead?: string;
  prep_base_minutes?: number;
  prep_minutes_per_order?: number;
  delivery_enabled?: boolean;
  pickup_enabled?: boolean;
  delivery_fee_cents?: number;
  free_delivery_threshold_cents?: number;
}

export interface Tenant {
  id: string;
  slug: string;
  name: string;
  business_type: BusinessType | string;
  currency: string;
  is_listed?: boolean;
  is_open?: boolean;
  settings?: TenantSettings;
}

export type TenantDto = Tenant;

export interface User {
  id: string;
  tenant_id: string;
  email: string;
  full_name: string;
  role: UserRole;
  is_active?: boolean;
  tenant?: Tenant;
}

export interface StaffUser {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  tenant_name: string;
  business_type: BusinessType;
  slug?: string;
  full_name: string;
  email: string;
  password: string;
  tagline?: string;
  phone?: string;
  address?: string;
  hours?: string;
}

export interface UpdateTenantPayload {
  name?: string;
  business_type?: BusinessType;
  is_listed?: boolean;
  is_open?: boolean;
  settings?: Partial<TenantSettings>;
}

export interface CreateUserPayload {
  full_name: string;
  email: string;
  password: string;
  role: UserRole;
}

export interface UpdateUserPayload {
  full_name?: string;
  role?: UserRole;
  is_active?: boolean;
  password?: string;
}

export const authKeys = {
  me: ["auth", "me"] as const,
};

export const tenantKeys = {
  detail: ["tenant", "detail"] as const,
};

export const usersKeys = {
  list: ["users", "list"] as const,
};

/** Obtiene el usuario actual; intenta una rotación de refresh si el access token expiró. */
export async function fetchMe(signal?: AbortSignal): Promise<User | null> {
  try {
    return await api.get<User>("/auth/me", undefined, signal);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      const ok = await refreshSession();
      if (ok) {
        try {
          return await api.get<User>("/auth/me", undefined, signal);
        } catch (retryErr) {
          if (retryErr instanceof ApiError && retryErr.status === 401) return null;
          throw retryErr;
        }
      }
      return null;
    }
    throw e;
  }
}

export function useMe(): UseQueryResult<User | null> {
  return useQuery({
    queryKey: authKeys.me,
    queryFn: ({ signal }) => fetchMe(signal),
    retry: false,
    staleTime: 5 * 60_000,
  });
}

export function loginRequest(payload: LoginPayload): Promise<User> {
  return api.post<User>("/auth/login", payload, { skipRefresh: true });
}

export function registerRequest(payload: RegisterPayload): Promise<User> {
  return api.post<User>("/auth/register", payload, { skipRefresh: true });
}

export function logoutRequest(): Promise<void> {
  return api.post<void>("/auth/logout", undefined, { skipRefresh: true });
}

export function fetchTenant(signal?: AbortSignal): Promise<TenantDto> {
  return api.get<TenantDto>("/tenant", undefined, signal);
}

export function updateTenant(payload: UpdateTenantPayload): Promise<TenantDto> {
  return api.patch<TenantDto>("/tenant", payload);
}

export function fetchUsers(signal?: AbortSignal): Promise<{ data: StaffUser[] }> {
  return api.get<{ data: StaffUser[] }>("/users", undefined, signal);
}

export function createUser(payload: CreateUserPayload): Promise<StaffUser> {
  return api.post<StaffUser>("/users", payload);
}

export function updateUser(id: string, payload: UpdateUserPayload): Promise<StaffUser> {
  return api.patch<StaffUser>(`/users/${id}`, payload);
}
