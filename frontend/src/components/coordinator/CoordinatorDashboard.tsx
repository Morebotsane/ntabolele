import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { swapsApi } from "../../services/api";
import CreditBalance from "../credits/CreditBalance";
import type { SwapRequest } from "../../types";

function SwapCard({ swap, onFacilitate, facilitating }: {
  swap: SwapRequest;
  onFacilitate: (id: string) => void;
  facilitating: boolean;
}) {
  const timeAgo = (dateStr: string) => {
    const diff = Math.round((Date.now() - new Date(dateStr).getTime()) / 60000);
    if (diff < 1) return "just now";
    if (diff < 60) return `${diff}m ago`;
    return `${Math.floor(diff / 60)}h ago`;
  };

  return (
    <div style={{
      padding: "1rem",
      borderRadius: "10px",
      background: "var(--ntb-white)",
      border: "1.5px solid var(--ntb-grey2)",
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      gap: "1rem",
    }}>
      <div>
        <div style={{ fontWeight: 600 }}>Swap Request</div>
        <div style={{ fontSize: "0.82rem", color: "var(--ntb-muted)", marginTop: "0.2rem" }}>
          From driver ID: <code style={{ background: "var(--ntb-grey)", padding: "0 0.3rem", borderRadius: "4px" }}>
            {swap.requester_id.slice(0, 8)}…
          </code>
        </div>
        {swap.notes && (
          <div style={{ fontSize: "0.85rem", marginTop: "0.3rem", color: "var(--ntb-text)" }}>
            "{swap.notes}"
          </div>
        )}
        <div style={{ fontSize: "0.78rem", color: "var(--ntb-muted)", marginTop: "0.2rem" }}>
          {timeAgo(swap.created_at)}
        </div>
      </div>
      <div style={{ flexShrink: 0 }}>
        <button
          className="btn btn-green"
          style={{ fontSize: "0.85rem" }}
          disabled={facilitating}
          onClick={() => onFacilitate(swap.id)}
        >
          {facilitating ? <span className="spinner" style={{ width: 16, height: 16 }} /> : "✅ Facilitate"}
        </button>
      </div>
    </div>
  );
}

export default function CoordinatorDashboard() {
  const qc = useQueryClient();
  const [view, setView] = useState<"swaps" | "credits">("swaps");
  const [facilitatingId, setFacilitatingId] = useState<string | null>(null);

  const { data: openSwaps = [], isLoading, refetch } = useQuery({
    queryKey: ["open-swaps"],
    queryFn: swapsApi.getOpen,
    refetchInterval: 15_000,
  });

  const facilitateMutation = useMutation({
    mutationFn: swapsApi.facilitate,
    onMutate: (id) => setFacilitatingId(id),
    onSettled: () => {
      setFacilitatingId(null);
      refetch();
      qc.invalidateQueries({ queryKey: ["credits"] });
    },
  });

  return (
    <div>
      <h2 style={{ fontWeight: 800, fontSize: "1.4rem", color: "var(--ntb-navy)", marginBottom: "1.25rem" }}>
        🎯 Coordinator Dashboard
      </h2>

      {/* Info banner */}
      <div style={{
        background: "linear-gradient(135deg, var(--ntb-navy), #004d99)",
        color: "#fff",
        borderRadius: "12px",
        padding: "1.25rem 1.5rem",
        marginBottom: "1.5rem",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
      }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: "1.1rem" }}>Taxi Rank Coordinator</div>
          <div style={{ opacity: 0.8, fontSize: "0.875rem", marginTop: "0.25rem" }}>
            Facilitate driver swaps · Earn ◎{(0.25 * 0.8).toFixed(2)} per swap (platform takes 20%)
          </div>
        </div>
        <div style={{
          background: "rgba(255,255,255,0.15)",
          borderRadius: "10px",
          padding: "0.5rem 1rem",
          textAlign: "center",
        }}>
          <div style={{ fontWeight: 800, fontSize: "1.5rem" }}>{openSwaps.length}</div>
          <div style={{ fontSize: "0.75rem", opacity: 0.8 }}>Open Swaps</div>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1.5rem" }}>
        {(["swaps", "credits"] as const).map((v) => (
          <button key={v} className={`btn ${view === v ? "btn-primary" : "btn-ghost"}`}
            style={{ fontSize: "0.85rem" }} onClick={() => setView(v)}>
            {v === "swaps" ? "🔄 Open Swaps" : "◎ Credits"}
          </button>
        ))}
      </div>

      {view === "credits" && <CreditBalance />}

      {view === "swaps" && (
        <div>
          {isLoading && (
            <div style={{ display: "flex", justifyContent: "center", padding: "2rem" }}>
              <span className="spinner" />
            </div>
          )}

          {!isLoading && openSwaps.length === 0 && (
            <div className="card" style={{ textAlign: "center", padding: "3rem 1rem" }}>
              <div style={{ fontSize: "2.5rem", marginBottom: "0.75rem" }}>✅</div>
              <div style={{ fontWeight: 700, color: "var(--ntb-navy)" }}>No open swap requests</div>
              <div style={{ color: "var(--ntb-muted)", marginTop: "0.5rem", fontSize: "0.9rem" }}>
                Requests will appear here as drivers submit them.
              </div>
            </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
            {openSwaps.map((swap) => (
              <SwapCard
                key={swap.id}
                swap={swap}
                onFacilitate={(id) => facilitateMutation.mutate(id)}
                facilitating={facilitatingId === swap.id && facilitateMutation.isPending}
              />
            ))}
          </div>

          {facilitateMutation.isError && (
            <div className="error-box" style={{ marginTop: "1rem" }}>
              {(facilitateMutation.error as any)?.response?.data?.detail || "Failed to facilitate swap"}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
