import type { WsEvent } from "../types";

const WS_BASE = import.meta.env.VITE_WS_URL || "ws://localhost:8000/ws";

type EventHandler = (event: WsEvent) => void;

class NtabolelaWS {
  private ws: WebSocket | null = null;
  private handlers: Set<EventHandler> = new Set();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectDelay = 2000;
  private userId: string | null = null;
  private token: string | null = null;
  private intentionalClose = false;

  connect(userId: string, token: string) {
    this.userId = userId;
    this.token = token;
    this.intentionalClose = false;
    this._open();
  }

  private _open() {
    if (!this.userId || !this.token) return;

    const url = `${WS_BASE}/${this.userId}?token=${encodeURIComponent(this.token)}`;
    this.ws = new WebSocket(url);

    this.ws.onopen = () => {
      console.log("[WS] Connected");
      this.reconnectDelay = 2000;
    };

    this.ws.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data) as WsEvent;
        this.handlers.forEach((h) => h(data));
      } catch {
        // ignore malformed
      }
    };

    this.ws.onclose = () => {
      if (!this.intentionalClose) {
        console.log(`[WS] Disconnected — reconnecting in ${this.reconnectDelay}ms`);
        this.reconnectTimer = setTimeout(() => {
          this.reconnectDelay = Math.min(this.reconnectDelay * 2, 30000);
          this._open();
        }, this.reconnectDelay);
      }
    };

    this.ws.onerror = (err) => {
      console.error("[WS] Error:", err);
    };
  }

  disconnect() {
    this.intentionalClose = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.ws?.close();
    this.ws = null;
  }

  send(data: object) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(data));
    }
  }

  sendLocationUpdate(tripId: string, lat: number, lng: number) {
    this.send({ event: "location_update", trip_id: tripId, lat, lng });
  }

  on(handler: EventHandler) {
    this.handlers.add(handler);
    return () => this.handlers.delete(handler);
  }

  get isConnected() {
    return this.ws?.readyState === WebSocket.OPEN;
  }
}

export const ws = new NtabolelaWS();
