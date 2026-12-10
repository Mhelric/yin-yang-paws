import { RoomDurableObject } from "./room-do";

export { RoomDurableObject };

const ROOM_CODE_RE = /^[A-Z2-9]{4}$/;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Health check endpoint
    if (url.pathname === "/api/health") {
      return Response.json({ ok: true, game: "yin-yang-paws" });
    }

    // Binary WebSocket & Room Status Route: /ws/:code or /api/room/:code
    if (url.pathname.startsWith("/ws/") || url.pathname.startsWith("/api/room/")) {
      const segments = url.pathname.split("/");
      const rawCode = (segments[segments.length - 1] ?? "").toUpperCase();
      if (!ROOM_CODE_RE.test(rawCode)) {
        return Response.json({ error: "Invalid 4-character room code" }, { status: 400 });
      }
      const stub = env.ROOMS.getByName(rawCode);
      return stub.fetch(request);
    }

    // Serve ultra-light PWA static client assets
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
