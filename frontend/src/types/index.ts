export type UserRole = "passenger" | "driver" | "coordinator" | "admin";
export type TripStatus = "pending" | "matched" | "en_route" | "picked_up" | "completed" | "cancelled";
export type PaymentProvider = "mpesa" | "ecocash" | "cpay";
export type PaymentStatus = "pending" | "success" | "failed" | "cancelled";

export interface User {
  id: string;
  phone: string;
  name: string;
  email?: string;
  role: UserRole;
  credits: number;
  is_active: boolean;
  is_verified: boolean;
  created_at: string;
}

export interface AuthState {
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  isAuthenticated: boolean;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  role: UserRole;
  user_id: string;
}

export interface DriverProfile {
  id: string;
  user_id: string;
  license_number: string;
  is_available: boolean;
  is_on_trip: boolean;
  current_lat?: number;
  current_lng?: number;
  rating: number;
  total_trips: number;
  total_earnings_credits: number;
}

export interface NearbyDriver {
  driver_id: string;
  user_id: string;
  name: string;
  phone: string;
  lat: number;
  lng: number;
  distance_km: number;
  rating: number;
  vehicle?: {
    plate_number: string;
    make: string;
    model: string;
    color?: string;
    capacity: number;
  };
}

export interface Trip {
  id: string;
  passenger_id: string;
  driver_id?: string;
  status: TripStatus;
  origin_lat: number;
  origin_lng: number;
  origin_address?: string;
  dest_lat: number;
  dest_lng: number;
  dest_address?: string;
  estimated_fare_credits?: number;
  actual_fare_credits?: number;
  requested_at: string;
  matched_at?: string;
  picked_up_at?: string;
  completed_at?: string;
}

export interface CreditLedgerEntry {
  id: string;
  tx_type: string;
  amount: number;
  balance_after: number;
  reference_id?: string;
  description?: string;
  created_at: string;
}

export interface Payment {
  id: string;
  provider: PaymentProvider;
  amount_lsl: number;
  credits_to_add: number;
  status: PaymentStatus;
  internal_reference: string;
  created_at: string;
}

export interface AdminStats {
  total_users: number;
  total_drivers: number;
  total_passengers: number;
  active_drivers: number;
  total_trips: number;
  active_trips: number;
  total_credits_in_system: number;
  total_platform_revenue: number;
}

export interface SwapRequest {
  id: string;
  requester_id: string;
  target_driver_id?: string;
  coordinator_id?: string;
  status: string;
  notes?: string;
  created_at: string;
}

// WebSocket event types
export type WsEvent =
  | { event: "trip_request"; trip_id: string; passenger_name: string; origin_lat: number; origin_lng: number; origin_address?: string; dest_address?: string; estimated_fare: number }
  | { event: "trip_matched"; trip_id: string; driver_name: string; driver_phone: string; driver_lat?: number; driver_lng?: number; vehicle?: object }
  | { event: "trip_started"; trip_id: string }
  | { event: "trip_completed"; trip_id: string; fare_credits: number }
  | { event: "trip_cancelled"; trip_id: string; reason?: string }
  | { event: "location_ack"; received: boolean };
