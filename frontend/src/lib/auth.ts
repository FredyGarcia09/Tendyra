import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { ApiError, api, refreshSession } from "./api";

export type UserRole = "owner" | "admin" | "manager" | "cashier";

export interface Tenant {
  id: string;
  slug: string;
  name: string;
  business_type: string;
  currency: string;
}

export interface User {
  id: string;
  tenant_id: string;
  email: string;
  full_name: string;
  role: UserRole;
  tenant?: Tenant;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  tenant_name: string;
  business_type: string;
  slug?: string;
  full_name: string;
  email: string;
  password: string;
}

export const authKeys = {
  me: ["auth", "me"] as const,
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
