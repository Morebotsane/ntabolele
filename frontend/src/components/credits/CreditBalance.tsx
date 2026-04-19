import { useQuery } from "@tanstack/react-query";
import { creditsApi } from "../../services/api";
import type { CreditLedgerEntry } from "../../types";

const TX_LABELS: Record<string, { label: string; color: string }> = {
  deposit:                   { label: "Deposit",         color: "var(--ntb-green)" },
  hail:                      { label: "Taxi Hail",       color: "var(--ntb-danger)" },
  swap:                      { label: "Swap Request",    color: "#d97706" },
  trip_completion:           { label: "Trip",            color: "var(--ntb-danger)" },
  coordinator_facilitation:  { label: "Facilitation",   color: "#7c3aed" },
  platform_fee:              { label: "Platform Fee",    color: "var(--ntb-muted)" },
  refund:                    { label: "Refund",          color: "var(--ntb-green)" },
  admin_adjustment:          { label: "Adjustment",      color: "#0369a1" },
};

function TxRow({ entry }: { entry: CreditLedgerEntry }) {
  const meta = TX_LABELS[entry.tx_type] || { label: entry.tx_type, color: "var(--ntb-text)" };
  const isCredit = Number(entry.amount) > 0;

  return (
    <div style={{
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      padding: "0.65rem 0",
      borderBottom: "1px solid var(--ntb-grey2)",
    }}>
      <div>
        <div style={{ fontWeight: 600, fontSize: "0.9rem", color: meta.color }}>
          {meta.label}
        </div>
        {entry.description && (
          <div style={{ fontSize: "0.78rem", color: "var(--ntb-muted)", marginTop: "0.1rem" }}>
            {entry.description}
          </div>
        )}
        <div style={{ fontSize: "0.75rem", color: "var(--ntb-muted)", marginTop: "0.1rem" }}>
          {new Date(entry.created_at).toLocaleString()}
        </div>
      </div>
      <div style={{ textAlign: "right" }}>
        <div style={{
          fontWeight: 700,
          fontSize: "1rem",
          color: isCredit ? "var(--ntb-green)" : "var(--ntb-danger)",
        }}>
          {isCredit ? "+" : ""}{Number(entry.amount).toFixed(4)} ◎
        </div>
        <div style={{ fontSize: "0.78rem", color: "var(--ntb-muted)" }}>
          bal: {Number(entry.balance_after).toFixed(4)}
        </div>
      </div>
    </div>
  );
}

export default function CreditBalance() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["credits"],
    queryFn: creditsApi.getBalance,
    refetchInterval: 15_000,
  });

  if (isLoading) return (
    <div style={{ display: "flex", justifyContent: "center", padding: "2rem" }}>
      <span className="spinner" />
    </div>
  );

  if (error) return <div className="error-box">Could not load credit balance.</div>;

  return (
    <div className="card">
      <div style={{
        display: "flex", justifyContent: "space-between", alignItems: "center",
        marginBottom: "1.25rem",
      }}>
        <h3 style={{ fontWeight: 700, color: "var(--ntb-navy)" }}>Credit Balance</h3>
        <div style={{
          background: "linear-gradient(135deg, var(--ntb-navy), #0066aa)",
          color: "#fff",
          borderRadius: "999px",
          padding: "0.4rem 1rem",
          fontWeight: 800,
          fontSize: "1.1rem",
        }}>
          ◎ {Number(data?.credits || 0).toFixed(4)}
        </div>
      </div>

      {data?.ledger && data.ledger.length === 0 && (
        <p style={{ color: "var(--ntb-muted)", textAlign: "center", padding: "1rem 0" }}>
          No transactions yet. Deposit credits to get started.
        </p>
      )}

      {data?.ledger?.map((entry) => (
        <TxRow key={entry.id} entry={entry} />
      ))}

      <div style={{ marginTop: "0.75rem", textAlign: "center" }}>
        <a
          href="#"
          onClick={(e) => { e.preventDefault(); }}
          style={{ fontSize: "0.85rem", color: "var(--ntb-navy)" }}
        >
          View full ledger
        </a>
      </div>
    </div>
  );
}
