import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { driversApi, tripsApi } from "../../services/api";
import { ws } from "../../services/websocket";
import { useDriverTrip } from "../../hooks/useTrip";
import CreditBalance from "../credits/CreditBalance";
import type { WsEvent } from "../../types";

function TripRequestBanner({ event, onAccept, onDismiss, accepting }: {
  event: WsEvent & { event: "trip_request" };
  onAccept: () => void;
  onDismiss: () => void;
  accepting: boolean;
}) {
  const [seconds, setSeconds] = useState(30);

  useEffect(() => {
    const t = setInterval(() => setSeconds((s) => {
      if (s <= 1) { clearInterval(t); onDismiss(); return 0; }
      return s - 1;
    }), 1000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="card" style={{
      borderLeft: "5px solid var(--ntb-green)",
      animation: "none",
      background: "#f0fdf4",
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: "1.1rem", color: "var(--ntb-green)" }}>
            🚨 New Trip Request!
          </div>
          <div style={{ marginTop: "0.5rem", fontSize: "0.9rem" }}>
            <strong>Passenger:</strong> {event.passenger_name}
          </div>
          {event.origin_address && (
            <div style={{ fontSize: "0.9rem" }}>
              <strong>From:</strong> {event.origin_address}
            </div>
          )}
          {event.dest_address && (
            <div style={{ fontSize: "0.9rem" }}>
              <strong>To:</strong> {event.dest_address}
            </div>
          )}
          <div style={{ marginTop: "0.25rem", fontSize: "0.9rem" }}>
            <strong>Estimated fare:</strong> ◎ {event.estimated_fare.toFixed(4)}
          </div>
        </div>
        <div style={{
          width: 44, height: 44, borderRadius: "50%",
          border: "3px solid var(--ntb-green)",
          display: "flex", alignItems: "center", justifyContent: "center",
          fontWeight: 800, color: "var(--ntb-green)", fontSize: "1rem",
        }}>
          {seconds}
        </div>
      </div>
      <div style={{ display: "flex", gap: "0.75rem", marginTop: "1rem" }}>
        <button
          className="btn btn-green"
          style={{ flex: 1 }}
          disabled={accepting}
          onClick={onAccept}
        >
          {accepting ? <span className="spinner" style={{ width: 18, height: 18 }} /> : "✅ Accept"}
        </button>
        <button className="btn btn-ghost" onClick={onDismiss}>Decline</button>
      </div>
    </div>
  );
}

function ActiveTripControl() {
  const { activeTrip, startMutation, completeMutation } = useDriverTrip();
  const qc = useQueryClient();

  if (!activeTrip) return null;

  const statusSteps: Record<string, { label: string; next: string; nextLabel: string; action: () => void } | null> = {
    matched: {
      label: "Driving to passenger",
      next: "start",
      nextLabel: "✅ Passenger on board",
      action: () => startMutation.mutate(activeTrip.id),
    },
    picked_up: {
      label: "Trip in progress",
      next: "complete",
      nextLabel: "🏁 Complete Trip",
      action: () => completeMutation.mutate(activeTrip.id),
    },
  };

  const step = statusSteps[activeTrip.status];
  const isBusy = startMutation.isPending || completeMutation.isPending;

  return (
    <div className="card" style={{ borderLeft: "5px solid var(--ntb-navy)" }}>
      <div style={{ fontWeight: 700, color: "var(--ntb-navy)", marginBottom: "0.75rem" }}>
        🚖 Active Trip
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem", marginBottom: "1rem", fontSize: "0.9rem" }}>
        <div>
          <span style={{ color: "var(--ntb-muted)", fontSize: "0.78rem" }}>FROM</span>
          <div>{activeTrip.origin_address || `${activeTrip.origin_lat?.toFixed(4)}, ${activeTrip.origin_lng?.toFixed(4)}`}</div>
        </div>
        <div>
          <span style={{ color: "var(--ntb-muted)", fontSize: "0.78rem" }}>TO</span>
          <div>{activeTrip.dest_address || `${activeTrip.dest_lat?.toFixed(4)}, ${activeTrip.dest_lng?.toFixed(4)}`}</div>
        </div>
      </div>
      {step && (
        <>
          <div style={{ marginBottom: "0.75rem", color: "var(--ntb-muted)", fontSize: "0.9rem" }}>
            Status: <strong>{step.label}</strong>
          </div>
          <button
            className="btn btn-green w-full"
            disabled={isBusy}
            onClick={step.action}
          >
            {isBusy ? <span className="spinner" style={{ width: 18, height: 18 }} /> : step.nextLabel}
          </button>
        </>
      )}
    </div>
  );
}

export default function DriverDashboard() {
  const { pendingRequest, dismissRequest, acceptMutation, activeTrip } = useDriverTrip();
  const qc = useQueryClient();
  const [view, setView] = useState<"dashboard" | "credits">("dashboard");

  const { data: profile, refetch: refetchProfile } = useQuery({
    queryKey: ["driver-profile"],
    queryFn: driversApi.getMyProfile,
    retry: false,
  });

  const availabilityMutation = useMutation({
    mutationFn: (is_available: boolean) => driversApi.setAvailability(is_available),
    onSuccess: () => refetchProfile(),
  });

  // Broadcast location every 10s when available
  useEffect(() => {
    if (!profile?.is_available) return;
    const tick = () => {
      navigator.geolocation?.getCurrentPosition((pos) => {
        driversApi.updateLocation(pos.coords.latitude, pos.coords.longitude);
        if (activeTrip?.id) {
          ws.sendLocationUpdate(activeTrip.id, pos.coords.latitude, pos.coords.longitude);
        }
      });
    };
    tick();
    const id = setInterval(tick, 10_000);
    return () => clearInterval(id);
  }, [profile?.is_available, activeTrip?.id]);

  return (
    <div>
      <h2 style={{ fontWeight: 800, fontSize: "1.4rem", color: "var(--ntb-navy)", marginBottom: "1.25rem" }}>
        🚖 Driver Dashboard
      </h2>

      {/* Tabs */}
      <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1.5rem" }}>
        {(["dashboard", "credits"] as const).map((v) => (
          <button key={v} className={`btn ${view === v ? "btn-primary" : "btn-ghost"}`}
            style={{ fontSize: "0.85rem" }} onClick={() => setView(v)}>
            {v === "dashboard" ? "🚦 Dashboard" : "◎ Credits"}
          </button>
        ))}
      </div>

      {view === "credits" && <CreditBalance />}

      {view === "dashboard" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.25rem" }}>
          {/* Left column */}
          <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
            {/* Incoming request banner */}
            {pendingRequest && pendingRequest.event === "trip_request" && (
              <TripRequestBanner
                event={pendingRequest}
                accepting={acceptMutation.isPending}
                onAccept={() => acceptMutation.mutate((pendingRequest as any).trip_id)}
                onDismiss={dismissRequest}
              />
            )}

            {/* Active trip */}
            <ActiveTripControl />

            {/* Status card */}
            {profile && (
              <div className="card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
                  <h3 style={{ fontWeight: 700, color: "var(--ntb-navy)" }}>My Status</h3>
                  <span className={`badge ${profile.is_available ? "badge-available" : "badge-offline"}`}>
                    {profile.is_available ? "Online" : "Offline"}
                  </span>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem", marginBottom: "1rem" }}>
                  <StatBox label="Total Trips" value={String(profile.total_trips)} />
                  <StatBox label="Rating" value={`⭐ ${profile.rating.toFixed(1)}`} />
                  <StatBox label="Total Earned" value={`◎ ${Number(profile.total_earnings_credits).toFixed(2)}`} />
                  <StatBox label="On Trip" value={profile.is_on_trip ? "Yes" : "No"} />
                </div>
                <button
                  className={`btn w-full ${profile.is_available ? "btn-danger" : "btn-green"}`}
                  disabled={availabilityMutation.isPending || profile.is_on_trip}
                  onClick={() => availabilityMutation.mutate(!profile.is_available)}
                >
                  {availabilityMutation.isPending
                    ? <span className="spinner" style={{ width: 18, height: 18 }} />
                    : profile.is_available ? "Go Offline" : "Go Online"}
                </button>
              </div>
            )}

            {!profile && (
              <div className="card">
                <p style={{ color: "var(--ntb-muted)", marginBottom: "1rem" }}>
                  You haven't set up your driver profile yet.
                </p>
                <DriverRegisterForm onDone={() => refetchProfile()} />
              </div>
            )}
          </div>

          {/* Right column: history */}
          <TripHistoryCard />
        </div>
      )}
    </div>
  );
}

function StatBox({ label, value }: { label: string; value: string }) {
  return (
    <div style={{
      background: "var(--ntb-grey)",
      borderRadius: "8px",
      padding: "0.65rem 0.9rem",
      textAlign: "center",
    }}>
      <div style={{ fontSize: "0.75rem", color: "var(--ntb-muted)", fontWeight: 600, textTransform: "uppercase" }}>{label}</div>
      <div style={{ fontWeight: 700, fontSize: "1rem", marginTop: "0.2rem" }}>{value}</div>
    </div>
  );
}

function TripHistoryCard() {
  const { data: trips = [], isLoading } = useQuery({
    queryKey: ["driver-trip-history"],
    queryFn: () => tripsApi.getHistory(),
  });

  return (
    <div className="card">
      <h3 style={{ fontWeight: 700, color: "var(--ntb-navy)", marginBottom: "1rem" }}>Trip History</h3>
      {isLoading && <span className="spinner" />}
      {trips.length === 0 && !isLoading && (
        <p style={{ color: "var(--ntb-muted)", fontSize: "0.9rem" }}>No trips yet.</p>
      )}
      {trips.map((t) => (
        <div key={t.id} style={{
          padding: "0.65rem 0",
          borderBottom: "1px solid var(--ntb-grey2)",
          display: "flex",
          justifyContent: "space-between",
        }}>
          <div>
            <span className={`badge badge-${t.status}`}>{t.status}</span>
            <div style={{ fontSize: "0.8rem", color: "var(--ntb-muted)", marginTop: "0.25rem" }}>
              {new Date(t.requested_at).toLocaleDateString()}
            </div>
          </div>
          <div style={{ fontWeight: 700, fontSize: "0.95rem", color: "var(--ntb-green)" }}>
            {t.actual_fare_credits ? `+◎${Number(t.actual_fare_credits).toFixed(4)}` : "—"}
          </div>
        </div>
      ))}
    </div>
  );
}

function DriverRegisterForm({ onDone }: { onDone: () => void }) {
  const [form, setForm] = useState({
    license_number: "", plate_number: "", make: "", model: "", year: "", color: "", capacity: "4",
  });
  const mut = useMutation({
    mutationFn: () => driversApi.registerProfile({
      ...form,
      year: form.year ? parseInt(form.year) : undefined,
      capacity: parseInt(form.capacity),
    }),
    onSuccess: onDone,
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
      <h4 style={{ fontWeight: 700, color: "var(--ntb-navy)" }}>Register Driver Profile</h4>
      {["license_number","plate_number","make","model","year","color"].map((f) => (
        <div className="form-group" key={f}>
          <label>{f.replace("_"," ").replace(/\b\w/g, (c) => c.toUpperCase())}</label>
          <input className="input" value={(form as any)[f]}
            onChange={(e) => setForm((p) => ({ ...p, [f]: e.target.value }))}
            required={["license_number","plate_number","make","model"].includes(f)} />
        </div>
      ))}
      {mut.isError && (
        <div className="error-box">{(mut.error as any)?.response?.data?.detail || "Registration failed"}</div>
      )}
      <button className="btn btn-primary" disabled={mut.isPending} onClick={() => mut.mutate()}>
        {mut.isPending ? <span className="spinner" style={{ width: 18, height: 18 }} /> : "Register"}
      </button>
    </div>
  );
}
