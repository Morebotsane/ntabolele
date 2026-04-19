import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";

export default function LoginForm() {
  const { login } = useAuth();
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    login.mutate({ phone, password });
  };

  return (
    <div style={{
      minHeight: "100vh",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      background: "linear-gradient(135deg, var(--ntb-navy) 0%, #004d99 100%)",
      padding: "1rem",
    }}>
      <div style={{ width: "100%", maxWidth: "400px" }}>
        {/* Logo */}
        <div style={{ textAlign: "center", marginBottom: "2rem", color: "#fff" }}>
          <div style={{ fontSize: "3rem" }}>🚖</div>
          <h1 style={{ fontSize: "2rem", fontWeight: 800, letterSpacing: "-0.03em" }}>Ntabolele</h1>
          <p style={{ opacity: 0.75, marginTop: "0.3rem" }}>Lesotho's Taxi Marketplace</p>
        </div>

        <div className="card">
          <h2 style={{ fontSize: "1.3rem", fontWeight: 700, marginBottom: "1.5rem", color: "var(--ntb-navy)" }}>
            Sign in
          </h2>

          {login.isError && (
            <div className="error-box" style={{ marginBottom: "1rem" }}>
              {(login.error as any)?.response?.data?.detail || "Invalid phone or password"}
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            <div className="form-group">
              <label>Phone Number</label>
              <input
                className="input"
                type="tel"
                placeholder="+26650123456"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
                autoComplete="tel"
              />
            </div>
            <div className="form-group">
              <label>Password</label>
              <input
                className="input"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
            </div>
            <button
              type="submit"
              className="btn btn-primary w-full"
              disabled={login.isPending}
              style={{ marginTop: "0.5rem" }}
            >
              {login.isPending ? <span className="spinner" style={{ width: 18, height: 18 }} /> : "Sign in"}
            </button>
          </form>

          <p style={{ marginTop: "1.25rem", textAlign: "center", fontSize: "0.9rem", color: "var(--ntb-muted)" }}>
            Don't have an account?{" "}
            <Link to="/register" style={{ color: "var(--ntb-navy)", fontWeight: 600 }}>
              Register
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
