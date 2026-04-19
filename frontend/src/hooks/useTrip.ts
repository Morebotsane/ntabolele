import { useEffect, useState, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { tripsApi } from "../services/api";
import { ws } from "../services/websocket";
import type { Trip, WsEvent } from "../types";

export function useActiveTrip() {
  const qc = useQueryClient();

  const { data: trip, isLoading, error } = useQuery<Trip>({
    queryKey: ["active-trip"],
    queryFn: tripsApi.getActive,
    retry: false,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (!status || status === "completed" || status === "cancelled") return false;
      return 10_000;
    },
  });

  // Keep trip in sync via WebSocket
  useEffect(() => {
    const off = ws.on((event: WsEvent) => {
      if (
        event.event === "trip_matched" ||
        event.event === "trip_started" ||
        event.event === "trip_completed" ||
        event.event === "trip_cancelled"
      ) {
        qc.invalidateQueries({ queryKey: ["active-trip"] });
        qc.invalidateQueries({ queryKey: ["credits"] });
      }
    });
    return off;
  }, [qc]);

  const hailMutation = useMutation({
    mutationFn: tripsApi.hail,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["active-trip"] }),
  });

  const cancelMutation = useMutation({
    mutationFn: ({ tripId, reason }: { tripId: string; reason?: string }) =>
      tripsApi.cancel(tripId, reason),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["active-trip"] }),
  });

  return { trip, isLoading, error, hailMutation, cancelMutation };
}

export function useDriverTrip() {
  const qc = useQueryClient();
  const [pendingRequest, setPendingRequest] = useState<WsEvent | null>(null);

  const { data: activeTrip } = useQuery<Trip>({
    queryKey: ["driver-active-trip"],
    queryFn: tripsApi.getActive,
    retry: false,
  });

  useEffect(() => {
    const off = ws.on((event: WsEvent) => {
      if (event.event === "trip_request") {
        setPendingRequest(event);
      } else if (
        event.event === "trip_completed" ||
        event.event === "trip_cancelled"
      ) {
        setPendingRequest(null);
        qc.invalidateQueries({ queryKey: ["driver-active-trip"] });
        qc.invalidateQueries({ queryKey: ["credits"] });
      }
    });
    return off;
  }, [qc]);

  const acceptMutation = useMutation({
    mutationFn: tripsApi.accept,
    onSuccess: () => {
      setPendingRequest(null);
      qc.invalidateQueries({ queryKey: ["driver-active-trip"] });
    },
  });

  const startMutation = useMutation({
    mutationFn: tripsApi.start,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["driver-active-trip"] }),
  });

  const completeMutation = useMutation({
    mutationFn: tripsApi.complete,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["driver-active-trip"] });
      qc.invalidateQueries({ queryKey: ["credits"] });
    },
  });

  const dismissRequest = useCallback(() => setPendingRequest(null), []);

  return {
    activeTrip,
    pendingRequest,
    dismissRequest,
    acceptMutation,
    startMutation,
    completeMutation,
  };
}
