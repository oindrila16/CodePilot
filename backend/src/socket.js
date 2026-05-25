import { Server } from "socket.io";

const DEFAULT_ROOM = "collab-room";

const roomState = new Map();

function getRoomCode(roomId) {
  if (!roomState.has(roomId)) {
    roomState.set(roomId, "");
  }
  return roomState.get(roomId);
}

function setRoomCode(roomId, code) {
  roomState.set(roomId, code);
}

export function setupSocket(httpServer, allowedOrigins = ["http://localhost:5173"]) {
  const io = new Server(httpServer, {
    cors: {
      origin: allowedOrigins,
      methods: ["GET", "POST"],
      credentials: true,
    },
  });

  io.on("connection", (socket) => {
    const roomId = DEFAULT_ROOM;
    socket.join(roomId);

    const clients = io.sockets.adapter.rooms.get(roomId);
    const userCount = clients?.size ?? 0;

    console.log(`Socket connected: ${socket.id} (${userCount} in ${roomId})`);

    const currentCode = getRoomCode(roomId);
    if (currentCode) {
      socket.emit("code-update", {
        code: currentCode,
        from: "server",
      });
    }

    io.to(roomId).emit("users-count", { count: userCount });

    socket.on("code-change", ({ code }) => {
      if (typeof code !== "string") return;

      setRoomCode(roomId, code);
      socket.to(roomId).emit("code-update", {
        code,
        from: socket.id,
      });
    });

    socket.on("disconnect", () => {
      const remaining = io.sockets.adapter.rooms.get(roomId);
      const count = remaining?.size ?? 0;
      io.to(roomId).emit("users-count", { count });
      console.log(`Socket disconnected: ${socket.id} (${count} remaining)`);
    });
  });

  console.log("Socket.io server ready");
  return io;
}
