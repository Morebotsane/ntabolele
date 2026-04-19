import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { paymentsApi } from "../../services/api";
import { useAuthStore } from "../../store/authStore";

const PROVIDERS = [
  { value: "mpesa",   label: "M-Pesa",   color: "#e32728", emoji: "📱" },
  { value: "ecocash", label: "EcoCash",  color: "#1e7e34", emoji: "💚" },
  { value: "cpay",    label: "C-Pay",    color: "#0066cc", emoji: "💳" },
];

interface Props { onClose: () => void; }

export default function DepositModal({ onClose }: Props) {
  const { user } = useAuthStore();
  const qc = useQueryClient();
  const [provider, setProvider] = useState("mpesa");
  const [amount, setAmount] = useState("50");
  const [phone, setPhone] = useState(user?.phone || "");
  const [success, setSuccess] = useState(false);

  const deposit = useMutation({
    mutationFn: () => paymentsApi.deposit({
      provider,
      amount_lsl: parseFloat(amount),
      phone_number: phone,
    }),
    onSuccess: (payment) => {
      setSuccess(true);
      qc.invalidateQueries({ queryKey: ["me"] });
      qc.invalidateQueries({ queryKey: ["credits"] });
      // Auto-close after 3s
      setTimeout(onClose, 3000);
    },
  });

  const presets = ["20", "50", "100", "200", "500"];

  return (
    <div
      style={{
        position: "fixed", inset: 0,
        background: "rgba(0,0,0,0.55)",
        display: "flex", alignItems: "center", justifyContent: "center",
        zIndex: 1000, padding: "1rem",
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="card" style={{ width: "100%", maxWidth: "420px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem" }}>
          <h3 style={{ fontWeight: 700, fontSize: "1.2rem", color: "var(--ntb-navy)" }}>
            Top Up Credits
          </h3>
          <button
            onClick={onClose}
            style={{ background: "none", border: "none", fontSize: "1.4rem", cursor: "pointer", color: "var(--ntb-muted)" }}
          >×</button>
        </div>

        {success ? (
          <div style={{ textAlign: "center", padding: "2rem 1rem" }}>
            <div style={{ fontSize: "3rem" }}>✅</div>
            <h4 style={{ marginTop: "0.75rem", color: "var(--ntb-green)", fontWeight: 700 }}>
              Payment initiated!
            </h4>
            <p style={{ marginTop: "0.5rem", color: "var(--ntb-muted)", fontSize: "0.9rem" }}>
              Check your phone to confirm. Credits will be added in seconds.
            </p>
          </div>
        ) : (
          <>
            {/* Rate info */}
            <div style={{
              background: "#eef3fa", borderRadius: "8px", padding: "0.65rem 0.9rem",
              marginBottom: "1.25rem", fontSize: "0.875rem", color: "var(--ntb-navy)",
            }}>
              📊 Rate: <strong>M1.00 = 1 credit</strong> &nbsp;|&nbsp; Current balance: <strong>◎ {Number(user?.credits || 0).toFixed(2)}</strong>
            </div>

            {/* Provider selector */}
            <div className="form-group" style={{ marginBottom: "1rem" }}>
              <label>Payment Method</label>
              <div style={{ display: "flex", gap: "0.5rem" }}>
                {PROVIDERS.map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => setProvider(p.value)}
                    style={{
                      flex: 1, padding: "0.6rem 0.4rem",
                      borderRadius: "8px",
                      border: provider === p.value
                        ? `2px solid ${p.color}`
                        : "2px solid var(--ntb-grey2)",
                      background: provider === p.value ? `${p.color}15` : "var(--ntb-white)",
                      cursor: "pointer",
                      fontWeight: 700,
                      fontSize: "0.82rem",
                      color: provider === p.value ? p.color : "var(--ntb-muted)",
                      transition: "all 0.15s",
                      textAlign: "center",
                    }}
                  >
                    {p.emoji}<br />{p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Amount */}
            <div className="form-group" style={{ marginBottom: "1rem" }}>
              <label>Amount (LSL)</label>
              <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", marginBottom: "0.5rem" }}>
                {presets.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setAmount(p)}
                    style={{
                      padding: "0.3rem 0.7rem",
                      borderRadius: "999px",
                      border: amount === p ? "2px solid var(--ntb-navy)" : "2px solid var(--ntb-grey2)",
                      background: amount === p ? "var(--ntb-navy)" : "var(--ntb-white)",
                      color: amount === p ? "#fff" : "var(--ntb-text)",
                      fontWeight: 600,
                      fontSize: "0.85rem",
                      cursor: "pointer",
                    }}
                  >
                    M{p}
                  </button>
                ))}
              </div>
              <input
                className="input"
                type="number"
                min="5" max="5000"
                placeholder="Custom amount (min M5)"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>

            {/* Phone */}
            <div className="form-group" style={{ marginBottom: "1.25rem" }}>
              <label>Mobile Number (to charge)</label>
              <input
                className="input"
                type="tel"
                placeholder="+26650123456"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>

            {deposit.isError && (
              <div className="error-box" style={{ marginBottom: "1rem" }}>
                {(deposit.error as any)?.response?.data?.detail || "Payment failed. Please try again."}
              </div>
            )}

            <button
              className="btn btn-green w-full"
              disabled={deposit.isPending || !amount || !phone}
              onClick={() => deposit.mutate()}
            >
              {deposit.isPending
                ? <><span className="spinner" style={{ width: 18, height: 18 }} /> Processing…</>
                : `Pay M${amount} via ${PROVIDERS.find((p) => p.value === provider)?.label}`}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
