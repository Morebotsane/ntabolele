import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { adminApi } from "../../services/api";
import type { AdminStats } from "../../types";

function StatCard({ label, value, icon, color = "var(--ntb-navy)" }: {
  label: string; value: string | number; icon: string; color?: string;
}) {
  return (
    <div className="card" style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
      <div style={{
        width: 52, height: 52,
        borderRadius: "12px",
        background: `${color}18`,
        display: "flex", alignItems: "center", justifyContent: "center",
        fontSize: "1.6rem", flexShrink: 0,
      }}>
        {icon}
      </div>
      <div>
        <div style={{ fontSize: "0.78rem", color: "var(--ntb-muted)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.04em" }}>
          {label}
        </div>
        <div style={{ fontWeight: 800, fontSize: "1.4rem", color }}>{value}</div>
      </div>
    </div>
  );
}

function UsersTable() {
  const qc = useQueryClient();
  const [roleFilter, setRoleFilter] = useState("");
  const [actionId, setActionId] = useState<string | null>(null);

  const { data: users = [], isLoading } = useQuery({
    queryKey: ["admin-users", roleFilter],
    queryFn: () => adminApi.getUsers(roleFilter || undefined),
  });

  const deactivate = useMutation({
    mutationFn: adminApi.deactivateUser,
    onMutate: (id) => setActionId(id),
    onSettled: () => { setActionId(null); qc.invalidateQueries({ queryKey: ["admin-users"] }); },
  });

  const activate = useMutation({
    mutationFn: adminApi.activateUser,
    onMutate: (id) => setActionId(id),
    onSettled: () => { setActionId(null); qc.invalidateQueries({ queryKey: ["admin-users"] }); },
  });

  return (
    <div className="card">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
        <h3 style={{ fontWeight: 700, color: "var(--ntb-navy)" }}>Users</h3>
        <select
          className="input"
          style={{ width: "auto", fontSize: "0.85rem" }}
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
        >
          <option value="">All roles</option>
          <option value="passenger">Passengers</option>
          <option value="driver">Drivers</option>
          <option value="coordinator">Coordinators</option>
          <option value="admin">Admins</option>
        </select>
      </div>

      {isLoading && <div style={{ display: "flex", justifyContent: "center", padding: "2rem" }}><span className="spinner" /></div>}

      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.875rem" }}>
          <thead>
            <tr style={{ borderBottom: "2px solid var(--ntb-grey2)" }}>
              {["Name", "Phone", "Role", "Credits", "Active", "Actions"].map((h) => (
                <th key={h} style={{ textAlign: "left", padding: "0.5rem 0.75rem", color: "var(--ntb-muted)", fontWeight: 600, fontSize: "0.78rem", textTransform: "uppercase" }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {users.map((u: any) => (
              <tr key={u.id} style={{ borderBottom: "1px solid var(--ntb-grey2)" }}>
                <td style={{ padding: "0.6rem 0.75rem", fontWeight: 600 }}>{u.name}</td>
                <td style={{ padding: "0.6rem 0.75rem", color: "var(--ntb-muted)" }}>{u.phone}</td>
                <td style={{ padding: "0.6rem 0.75rem" }}>
                  <span className="badge" style={{ background: "var(--ntb-grey)", color: "var(--ntb-navy)" }}>{u.role}</span>
                </td>
                <td style={{ padding: "0.6rem 0.75rem" }}>◎ {Number(u.credits).toFixed(2)}</td>
                <td style={{ padding: "0.6rem 0.75rem" }}>
                  <span className={`badge ${u.is_active ? "badge-active" : "badge-cancelled"}`}>
                    {u.is_active ? "Active" : "Off"}
                  </span>
                </td>
                <td style={{ padding: "0.6rem 0.75rem" }}>
                  <button
                    className={`btn ${u.is_active ? "btn-ghost" : "btn-green"}`}
                    style={{ fontSize: "0.78rem", padding: "0.25rem 0.6rem" }}
                    disabled={actionId === u.id}
                    onClick={() => u.is_active ? deactivate.mutate(u.id) : activate.mutate(u.id)}
                  >
                    {actionId === u.id ? "…" : u.is_active ? "Deactivate" : "Activate"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TripsTable() {
  const [statusFilter, setStatusFilter] = useState("");
  const { data: trips = [], isLoading } = useQuery({
    queryKey: ["admin-trips", statusFilter],
    queryFn: () => adminApi.getTrips(statusFilter || undefined),
    refetchInterval: 10_000,
  });

  return (
    <div className="card">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
        <h3 style={{ fontWeight: 700, color: "var(--ntb-navy)" }}>Trips</h3>
        <select className="input" style={{ width: "auto", fontSize: "0.85rem" }}
          value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All statuses</option>
          {["pending","matched","picked_up","completed","cancelled"].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {isLoading && <div style={{ display: "flex", justifyContent: "center", padding: "1.5rem" }}><span className="spinner" /></div>}

      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
          <thead>
            <tr style={{ borderBottom: "2px solid var(--ntb-grey2)" }}>
              {["ID", "Status", "Fare", "Requested"].map((h) => (
                <th key={h} style={{ textAlign: "left", padding: "0.5rem 0.75rem", color: "var(--ntb-muted)", fontWeight: 600, fontSize: "0.78rem", textTransform: "uppercase" }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {trips.map((t: any) => (
              <tr key={t.id} style={{ borderBottom: "1px solid var(--ntb-grey2)" }}>
                <td style={{ padding: "0.6rem 0.75rem", fontFamily: "monospace", fontSize: "0.78rem" }}>
                  {t.id.slice(0, 8)}…
                </td>
                <td style={{ padding: "0.6rem 0.75rem" }}>
                  <span className={`badge badge-${t.status}`}>{t.status}</span>
                </td>
                <td style={{ padding: "0.6rem 0.75rem" }}>
                  {t.fare ? `◎ ${Number(t.fare).toFixed(4)}` : "—"}
                </td>
                <td style={{ padding: "0.6rem 0.75rem", color: "var(--ntb-muted)" }}>
                  {new Date(t.requested_at).toLocaleString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function AdminDashboard() {
  const [view, setView] = useState<"overview" | "users" | "trips">("overview");

  const { data: stats, isLoading } = useQuery<AdminStats>({
    queryKey: ["admin-stats"],
    queryFn: adminApi.getStats,
    refetchInterval: 30_000,
  });

  return (
    <div>
      <h2 style={{ fontWeight: 800, fontSize: "1.4rem", color: "var(--ntb-navy)", marginBottom: "1.25rem" }}>
        ⚙️ Admin Dashboard
      </h2>

      {/* Tabs */}
      <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1.5rem" }}>
        {(["overview","users","trips"] as const).map((v) => (
          <button key={v} className={`btn ${view === v ? "btn-primary" : "btn-ghost"}`}
            style={{ fontSize: "0.85rem" }} onClick={() => setView(v)}>
            {v === "overview" ? "📊 Overview" : v === "users" ? "👥 Users" : "🚖 Trips"}
          </button>
        ))}
      </div>

      {view === "overview" && (
        <>
          {isLoading && <div style={{ display: "flex", justifyContent: "center", padding: "2rem" }}><span className="spinner" /></div>}
          {stats && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "1rem", marginBottom: "1.5rem" }}>
              <StatCard icon="👥" label="Total Users"     value={stats.total_users} />
              <StatCard icon="🚖" label="Total Drivers"   value={stats.total_drivers} color="var(--ntb-green)" />
              <StatCard icon="🟢" label="Active Drivers"  value={stats.active_drivers} color="var(--ntb-green)" />
              <StatCard icon="🛣️"  label="Total Trips"    value={stats.total_trips} />
              <StatCard icon="⚡" label="Active Trips"    value={stats.active_trips} color="#d97706" />
              <StatCard icon="◎"  label="Credits in System" value={Number(stats.total_credits_in_system).toFixed(2)} />
              <StatCard icon="💰" label="Platform Revenue" value={`◎ ${Number(stats.total_platform_revenue).toFixed(2)}`} color="var(--ntb-green)" />
              <StatCard icon="🧑" label="Passengers"      value={stats.total_passengers} />
            </div>
          )}
        </>
      )}

      {view === "users" && <UsersTable />}
      {view === "trips" && <TripsTable />}
    </div>
  );
}
