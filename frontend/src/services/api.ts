import axios from "axios";
import type {
  TokenResponse, User, Trip, NearbyDriver, DriverProfile,
  CreditLedgerEntry, Payment, AdminStats, SwapRequest
} from "../types";

const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

export const api = axios.create({
  baseURL: BASE_URL,
  headers: { "Content-Type": "application/json" },
});

// Inject access token on every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("access_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Auto-refresh on 401
api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && !original._retry) {
      original._retry = true;
      const rt = localStorage.getItem("refresh_token");
      if (rt) {
        try {
          const { data } = await axios.post<TokenResponse>(`${BASE_URL}/auth/refresh`, {
            refresh_token: rt,
          });
          localStorage.setItem("access_token", data.access_token);
          localStorage.setItem("refresh_token", data.refresh_token);
          original.headers.Authorization = `Bearer ${data.access_token}`;
          return api(original);
        } catch {
          localStorage.clear();
          window.location.href = "/login";
        }
      }
    }
    return Promise.reject(error);
  }
);

// ─── Auth ─────────────────────────────────────────────────────────────────────
export const authApi = {
  register: (data: { phone: string; name: string; password: string; role?: string }) =>
    api.post<TokenResponse>("/auth/register", data).then((r) => r.data),

  login: (phone: string, password: string) =>
    api.post<TokenResponse>("/auth/login", { phone, password }).then((r) => r.data),

  logout: (refreshToken: string) =>
    api.post("/auth/logout", { refresh_token: refreshToken }),

  me: () => api.get<User>("/auth/me").then((r) => r.data),
};

// ─── Drivers ─────────────────────────────────────────────────────────────────
export const driversApi = {
  registerProfile: (data: {
    license_number: string;
    plate_number: string;
    make: string;
    model: string;
    year?: number;
    color?: string;
    capacity?: number;
  }) => api.post<DriverProfile>("/drivers/register", data).then((r) => r.data),

  getMyProfile: () => api.get<DriverProfile>("/drivers/me").then((r) => r.data),

  updateLocation: (lat: number, lng: number) =>
    api.patch("/drivers/location", { lat, lng }).then((r) => r.data),

  setAvailability: (is_available: boolean) =>
    api.patch("/drivers/availability", { is_available }).then((r) => r.data),

  getNearby: (lat: number, lng: number, radius_km = 5) =>
    api.get<NearbyDriver[]>("/drivers/nearby", { params: { lat, lng, radius_km } }).then((r) => r.data),
};

// ─── Trips ────────────────────────────────────────────────────────────────────
export const tripsApi = {
  hail: (data: {
    origin_lat: number;
    origin_lng: number;
    origin_address?: string;
    dest_lat: number;
    dest_lng: number;
    dest_address?: string;
  }) => api.post<Trip>("/trips/hail", data).then((r) => r.data),

  accept: (tripId: string) =>
    api.post<Trip>(`/trips/${tripId}/accept`).then((r) => r.data),

  start: (tripId: string) =>
    api.post<Trip>(`/trips/${tripId}/start`).then((r) => r.data),

  complete: (tripId: string) =>
    api.post<Trip>(`/trips/${tripId}/complete`).then((r) => r.data),

  cancel: (tripId: string, reason?: string) =>
    api.post<Trip>(`/trips/${tripId}/cancel`, { reason }).then((r) => r.data),

  getActive: () => api.get<Trip>("/trips/active").then((r) => r.data),

  getHistory: (skip = 0, limit = 20) =>
    api.get<Trip[]>("/trips/history", { params: { skip, limit } }).then((r) => r.data),
};

// ─── Credits ─────────────────────────────────────────────────────────────────
export const creditsApi = {
  getBalance: () =>
    api.get<{ user_id: string; credits: number; ledger: CreditLedgerEntry[] }>("/credits/balance").then((r) => r.data),

  getLedger: (skip = 0, limit = 50) =>
    api.get<CreditLedgerEntry[]>("/credits/ledger", { params: { skip, limit } }).then((r) => r.data),
};

// ─── Payments ─────────────────────────────────────────────────────────────────
export const paymentsApi = {
  deposit: (data: { provider: string; amount_lsl: number; phone_number: string }) =>
    api.post<Payment>("/payments/deposit", data).then((r) => r.data),

  getHistory: () =>
    api.get<Payment[]>("/payments/history").then((r) => r.data),
};

// ─── Swaps ────────────────────────────────────────────────────────────────────
export const swapsApi = {
  create: (data: { target_driver_id?: string; notes?: string }) =>
    api.post<SwapRequest>("/swaps/request", data).then((r) => r.data),

  facilitate: (swapId: string) =>
    api.post<SwapRequest>(`/swaps/${swapId}/facilitate`).then((r) => r.data),

  accept: (swapId: string) =>
    api.post<SwapRequest>(`/swaps/${swapId}/accept`).then((r) => r.data),

  getOpen: () =>
    api.get<SwapRequest[]>("/swaps/open").then((r) => r.data),

  getMy: () =>
    api.get<SwapRequest[]>("/swaps/my").then((r) => r.data),
};

// ─── Admin ────────────────────────────────────────────────────────────────────
export const adminApi = {
  getStats: () => api.get<AdminStats>("/admin/stats").then((r) => r.data),

  getUsers: (role?: string) =>
    api.get("/admin/users", { params: role ? { role } : {} }).then((r) => r.data),

  deactivateUser: (id: string) =>
    api.patch(`/admin/users/${id}/deactivate`).then((r) => r.data),

  activateUser: (id: string) =>
    api.patch(`/admin/users/${id}/activate`).then((r) => r.data),

  adjustCredits: (userId: string, amount: number, reason: string) =>
    api.post(`/admin/users/${userId}/adjust-credits`, null, {
      params: { amount, reason },
    }).then((r) => r.data),

  getTrips: (status?: string) =>
    api.get("/admin/trips", { params: status ? { status } : {} }).then((r) => r.data),
};
