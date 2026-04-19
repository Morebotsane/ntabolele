import { Outlet, useNavigate } from "react-router-dom";
import { useAuthStore } from "../store/authStore";
import { authApi } from "../services/api";
import { ws } from "../services/websocket";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import DepositModal from "./payments/DepositModal";

export default function Layout() {
  const { user, logout } = useAuthStore();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [showDeposit, setShowDeposit] = useState(false);

  const handleLogout = () => {
    const rt = useAuthStore.getState().refreshToken;
    if (rt) authApi.logout(rt).catch(() => {});
    ws.disconnect();
    logout();
    qc.clear();
    navigate("/login");
  };

  const roleLabel: Record<string, string> = {
    passenger: "Passenger",
    driver: "Driver",
    coordinator: "Coordinator",
    admin: "Admin",
  };

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      {/* Top Nav */}
      <nav style={{
        background: "var(--ntb-navy)",
        color: "#fff",
        padding: "0.75rem 1.5rem",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        boxShadow: "0 2px 8px rgba(0,0,0,0.2)",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
          <span style={{ fontSize: "1.3rem", fontWeight: 800, letterSpacing: "-0.02em" }}>
            🚖 Ntabolele
          </span>
          {user && (
            <span style={{
              background: "rgba(255,255,255,0.15)",
              borderRadius: "999px",
              padding: "0.2rem 0.7rem",
              fontSize: "0.75rem",
              fontWeight: 600,
              textTransform: "uppercase",
              letterSpacing: "0.05em",
            }}>
              {roleLabel[user.role]}
            </span>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
          {user && (
            <>
              {/* Credit balance pill */}
              <button
                onClick={() => setShowDeposit(true)}
                style={{
                  background: "rgba(0,154,68,0.25)",
                  border: "1px solid rgba(0,154,68,0.5)",
                  color: "#6ee7b7",
                  borderRadius: "999px",
                  padding: "0.3rem 0.9rem",
                  fontWeight: 700,
                  fontSize: "0.9rem",
                  cursor: "pointer",
                  transition: "background 0.15s",
                }}
                title="Click to top up"
              >
                ◎ {Number(user.credits).toFixed(2)} credits
              </button>

              <span style={{ fontSize: "0.9rem", opacity: 0.85 }}>{user.name}</span>

              <button
                onClick={handleLogout}
                style={{
                  background: "rgba(255,255,255,0.12)",
                  border: "none",
                  color: "#fff",
                  borderRadius: "8px",
                  padding: "0.4rem 0.8rem",
                  fontSize: "0.85rem",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Sign out
              </button>
            </>
          )}
        </div>
      </nav>

      {/* Page body */}
      <main style={{ flex: 1, padding: "1.5rem", maxWidth: "1100px", width: "100%", margin: "0 auto" }}>
        <Outlet />
      </main>

      {showDeposit && <DepositModal onClose={() => setShowDeposit(false)} />}
    </div>
  );
}
