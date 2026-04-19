import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useActiveTrip } from "../../hooks/useTrip";
import { driversApi, tripsApi } from "../../services/api";
import CreditBalance from "../credits/CreditBalance";
import type { NearbyDriver } from "../../types";

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: string }> = {
  pending:    { label: "Finding driver…",  color: "#d97706", icon: "🔍" },
  matched:    { label: "Driver en route",  color: "#2563eb", icon: "🚗" },
  en_route:   { label: "Driver en route",  color: "#2563eb", icon: "🚗" },
  picked_up:  { label: "On the way!",      color: "var(--ntb-green)", icon: "✅" },
  completed:  { label: "Trip completed",   color: "var(--ntb-green)", icon: "🎉" },
  cancelled:  { label: "Cancelled",        color: "var(--ntb-danger)", icon: "❌" },
};

function HailForm({ onHailed }: { onHailed: () => void }) {
  const { hailMutation } = useActiveTrip();
  const [form, setForm] = useState({
    origin_lat: "", origin_lng: "", origin_address: "",
    dest_lat: "", dest_lng: "", dest_address: "",
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    hailMutation.mutate({
      origin_lat: parseFloat(form.origin_lat),
      origin_lng: parseFloat(form.origin_lng),
      origin_address: form.origin_address,
      dest_lat: parseFloat(form.dest_lat),
      dest_lng: parseFloat(form.dest_lng),
      dest_address: form.dest_address,
    }, { onSuccess: onHailed });
  };

  const useGPS = (field: "origin" | "dest") => {
    navigator.geolocation?.getCurrentPosition((pos) => {
      setForm((f) => ({
        ...f,
        [`${field}_lat`]: String(pos.coords.latitude),
        [`${field}_lng`]: String(pos.coords.longitude),
      }));
    });
  };

  return (
    <div className="card">
      <h3 style={{ fontWeight: 700, fontSize: "1.1rem", color: "var(--ntb-navy)", marginBottom: "1.25rem" }}>
        🚖 Hail a Taxi
      </h3>

      {hailMutation.isError && (
        <div className="error-box" style={{ marginBottom: "1rem" }}>
          {(hailMutation.error as any)?.response?.data?.detail || "Failed to hail taxi"}
        </div>
      )}

      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
        {/* Origin */}
        <div style={{ background: "var(--ntb-grey)", borderRadius: "8px", padding: "1rem" }}>
          <div style={{ fontWeight: 600, marginBottom: "0.75rem", color: "var(--ntb-navy)" }}>
            📍 Pickup Location
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem" }}>
            <div className="form-group">
              <label>Latitude</label>
              <input className="input" placeholder="-29.318" value={form.origin_lat}
                onChange={(e) => setForm((f) => ({ ...f, origin_lat: e.target.value }))} required />
            </div>
            <div className="form-group">
              <label>Longitude</label>
              <input className="input" placeholder="27.483" value={form.origin_lng}
                onChange={(e) => setForm((f) => ({ ...f, origin_lng: e.target.value }))} required />
            </div>
          </div>
          <div className="form-group" style={{ marginTop: "0.5rem" }}>
            <label>Address (optional)</label>
            <input className="input" placeholder="Maseru CBD, Kingsway" value={form.origin_address}
              onChange={(e) => setForm((f) => ({ ...f, origin_address: e.target.value }))} />
          </div>
          <button type="button" className="btn btn-ghost" style={{ marginTop: "0.5rem", fontSize: "0.82rem" }}
            onClick={() => useGPS("origin")}>
            📡 Use my GPS location
          </button>
        </div>

        {/* Destination */}
        <div style={{ background: "var(--ntb-grey)", borderRadius: "8px", padding: "1rem" }}>
          <div style={{ fontWeight: 600, marginBottom: "0.75rem", color: "var(--ntb-navy)" }}>
            🏁 Destination
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem" }}>
            <div className="form-group">
              <label>Latitude</label>
              <input className="input" placeholder="-29.290" value={form.dest_lat}
                onChange={(e) => setForm((f) => ({ ...f, dest_lat: e.target.value }))} required />
            </div>
            <div className="form-group">
              <label>Longitude</label>
              <input className="input" placeholder="27.467" value={form.dest_lng}
                onChange={(e) => setForm((f) => ({ ...f, dest_lng: e.target.value }))} required />
            </div>
          </div>
          <div className="form-group" style={{ marginTop: "0.5rem" }}>
            <label>Address (optional)</label>
            <input className="input" placeholder="Pioneer Mall, Maseru" value={form.dest_address}
              onChange={(e) => setForm((f) => ({ ...f, dest_address: e.target.value }))} />
          </div>
        </div>

        <div style={{
          background: "#fef3c7", borderRadius: "8px", padding: "0.65rem 0.9rem",
          fontSize: "0.85rem", color: "#92400e",
        }}>
          ◎ <strong>0.5 credits</strong> will be deducted when you hail + <strong>trip fare</strong> on completion.
        </div>

        <button type="submit" className="btn btn-green w-full" disabled={hailMutation.isPending}>
          {hailMutation.isPending
            ? <><span className="spinner" style={{ width: 18, height: 18 }} /> Finding drivers…</>
            : "🚖 Hail Taxi Now"}
        </button>
      </form>
    </div>
  );
}

function ActiveTripCard() {
  const { trip, cancelMutation } = useActiveTrip();
  if (!trip) return null;

  const cfg = STATUS_CONFIG[trip.status] || STATUS_CONFIG.pending;

  return (
    <div className="card" style={{
      borderLeft: `5px solid ${cfg.color}`,
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
        <div>
          <div style={{ fontSize: "1.5rem" }}>{cfg.icon}</div>
          <div style={{ fontWeight: 700, color: cfg.color, marginTop: "0.25rem" }}>{cfg.label}</div>
        </div>
        <div style={{
          background: "#f0fdf4", borderRadius: "8px", padding: "0.5rem 0.9rem",
          fontSize: "0.85rem", fontWeight: 600, color: "var(--ntb-green)",
        }}>
          Est. ◎ {Number(trip.estimated_fare_credits || 0).toFixed(4)}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem", marginBottom: "1rem" }}>
        <div>
          <div style={{ fontSize: "0.78rem", color: "var(--ntb-muted)", fontWeight: 600 }}>FROM</div>
          <div style={{ fontSize: "0.9rem" }}>
            {trip.origin_address || `${trip.origin_lat.toFixed(4)}, ${trip.origin_lng.toFixed(4)}`}
          </div>
        </div>
        <div>
          <div style={{ fontSize: "0.78rem", color: "var(--ntb-muted)", fontWeight: 600 }}>TO</div>
          <div style={{ fontSize: "0.9rem" }}>
            {trip.dest_address || `${trip.dest_lat.toFixed(4)}, ${trip.dest_lng.toFixed(4)}`}
          </div>
        </div>
      </div>

      {["pending", "matched", "en_route"].includes(trip.status) && (
        <button
          className="btn btn-danger w-full"
          disabled={cancelMutation.isPending}
          onClick={() => cancelMutation.mutate({ tripId: trip.id, reason: "Passenger cancelled" })}
        >
          Cancel Trip
        </button>
      )}
    </div>
  );
}

function NearbyDriversList() {
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);

  const { data: drivers, refetch, isFetching } = useQuery({
    queryKey: ["nearby", coords?.lat, coords?.lng],
    queryFn: () => driversApi.getNearby(coords!.lat, coords!.lng),
    enabled: !!coords,
  });

  const locate = () => {
    navigator.geolocation?.getCurrentPosition((pos) => {
      setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
    }, () => alert("Location access denied"));
  };

  return (
    <div className="card">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
        <h3 style={{ fontWeight: 700, color: "var(--ntb-navy)" }}>Nearby Drivers</h3>
        <button className="btn btn-outline" style={{ fontSize: "0.82rem", padding: "0.4rem 0.8rem" }}
          onClick={locate}>
          {isFetching ? <span className="spinner" style={{ width: 16, height: 16 }} /> : "📡 Find"}
        </button>
      </div>

      {!coords && (
        <p style={{ color: "var(--ntb-muted)", fontSize: "0.9rem" }}>
          Click "Find" to see available drivers near you.
        </p>
      )}

      {drivers?.length === 0 && (
        <p style={{ color: "var(--ntb-muted)", fontSize: "0.9rem" }}>No drivers available nearby right now.</p>
      )}

      {drivers?.map((d: NearbyDriver) => (
        <div key={d.driver_id} style={{
          padding: "0.75rem 0",
          borderBottom: "1px solid var(--ntb-grey2)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}>
          <div>
            <div style={{ fontWeight: 600 }}>{d.name}</div>
            <div style={{ fontSize: "0.82rem", color: "var(--ntb-muted)" }}>
              {d.vehicle ? `${d.vehicle.make} ${d.vehicle.model} · ${d.vehicle.plate_number}` : "—"}
            </div>
            <div style={{ fontSize: "0.8rem", color: "var(--ntb-muted)", marginTop: "0.15rem" }}>
              ⭐ {d.rating.toFixed(1)} · {d.distance_km.toFixed(2)} km away
            </div>
          </div>
          <span className="badge badge-available">Available</span>
        </div>
      ))}
    </div>
  );
}

export default function PassengerDashboard() {
  const { trip } = useActiveTrip();
  const [view, setView] = useState<"hail" | "history" | "credits">("hail");

  return (
    <div>
      <h2 style={{ fontWeight: 800, fontSize: "1.4rem", color: "var(--ntb-navy)", marginBottom: "1.25rem" }}>
        👋 Passenger Dashboard
      </h2>

      {/* Tabs */}
      <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1.5rem" }}>
        {(["hail", "credits"] as const).map((v) => (
          <button
            key={v}
            className={`btn ${view === v ? "btn-primary" : "btn-ghost"}`}
            style={{ fontSize: "0.85rem" }}
            onClick={() => setView(v)}
          >
            {v === "hail" ? "🚖 Hail" : "◎ Credits"}
          </button>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.25rem" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
          {trip && ["pending","matched","en_route","picked_up"].includes(trip.status) && (
            <ActiveTripCard />
          )}
          {view === "hail" && <HailForm onHailed={() => {}} />}
          {view === "credits" && <CreditBalance />}
        </div>
        <div>
          <NearbyDriversList />
        </div>
      </div>
    </div>
  );
}
