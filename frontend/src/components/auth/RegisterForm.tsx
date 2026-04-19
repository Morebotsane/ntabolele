import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import type { UserRole } from "../../types";

const ROLES = [
  { value: "passenger", label: "🧑 Passenger", desc: "Hail taxis and travel" },
  { value: "driver",    label: "🚖 Driver",    desc: "Accept trips and earn" },
  { value: "coordinator", label: "🎯 Coordinator", desc: "Manage taxi ranks" },
];

export default function RegisterForm() {
  const { register } = useAuth();
  const [form, setForm] = useState({
    phone: "", name: "", password: "", confirmPassword: "", role: "passenger" as UserRole,
  });
  const [localError, setLocalError] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError("");
    if (form.password !== form.confirmPassword) {
      setLocalError("Passwords do not match");
      return;
    }
    register.mutate({ phone: form.phone, name: form.name, password: form.password, role: form.role });
  };

  const serverError = (register.error as any)?.response?.data?.detail;

  return (
    <div style={{
      minHeight: "100vh",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      background: "linear-gradient(135deg, var(--ntb-navy) 0%, #004d99 100%)",
      padding: "1rem",
    }}>
      <div style={{ width: "100%", maxWidth: "440px" }}>
        <div style={{ textAlign: "center", marginBottom: "1.5rem", color: "#fff" }}>
          <div style={{ fontSize: "2.5rem" }}>🚖</div>
          <h1 style={{ fontSize: "1.8rem", fontWeight: 800 }}>Ntabolele</h1>
        </div>

        <div className="card">
          <h2 style={{ fontSize: "1.3rem", fontWeight: 700, marginBottom: "1.5rem", color: "var(--ntb-navy)" }}>
            Create account
          </h2>

          {(localError || serverError) && (
            <div className="error-box" style={{ marginBottom: "1rem" }}>
              {localError || serverError}
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            {/* Role selector */}
            <div className="form-group">
              <label>I am a…</label>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "0.5rem" }}>
                {ROLES.map((r) => (
                  <button
                    key={r.value}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, role: r.value as UserRole }))}
                    style={{
                      padding: "0.6rem 0.4rem",
                      borderRadius: "8px",
                      border: form.role === r.value
                        ? "2px solid var(--ntb-navy)"
                        : "2px solid var(--ntb-grey2)",
                      background: form.role === r.value ? "#eef3fa" : "var(--ntb-white)",
                      cursor: "pointer",
                      textAlign: "center",
                      transition: "all 0.15s",
                    }}
                  >
                    <div style={{ fontSize: "1.1rem" }}>{r.label.split(" ")[0]}</div>
                    <div style={{ fontSize: "0.72rem", fontWeight: 600, color: "var(--ntb-navy)", marginTop: "0.2rem" }}>
                      {r.label.split(" ").slice(1).join(" ")}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="form-group">
              <label>Full Name</label>
              <input
                className="input"
                placeholder="Thabo Mokoena"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                required
              />
            </div>
            <div className="form-group">
              <label>Phone Number</label>
              <input
                className="input"
                type="tel"
                placeholder="+26650123456"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                required
              />
            </div>
            <div className="form-group">
              <label>Password</label>
              <input
                className="input"
                type="password"
                placeholder="At least 8 characters"
                value={form.password}
                onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                required
              />
            </div>
            <div className="form-group">
              <label>Confirm Password</label>
              <input
                className="input"
                type="password"
                placeholder="Repeat password"
                value={form.confirmPassword}
                onChange={(e) => setForm((f) => ({ ...f, confirmPassword: e.target.value }))}
                required
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary w-full"
              disabled={register.isPending}
              style={{ marginTop: "0.25rem" }}
            >
              {register.isPending
                ? <span className="spinner" style={{ width: 18, height: 18 }} />
                : "Create account"}
            </button>
          </form>

          <p style={{ marginTop: "1.25rem", textAlign: "center", fontSize: "0.9rem", color: "var(--ntb-muted)" }}>
            Already have an account?{" "}
            <Link to="/login" style={{ color: "var(--ntb-navy)", fontWeight: 600 }}>Sign in</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
