import { io, Socket } from "socket.io-client";
import {
  CreateMessageDto,
  Message,
  LoadMessageHistoryDto,
} from "../types/message.types";
import { encode, decode } from "./protoCodec";
import {
  JoinRoom,
  LeaveRoom,
  JoinRoomSuccess,
  LeaveRoomSuccess,
  JoinRoomError,
  LeaveRoomError,
  ParticipantsUpdate,
} from "../generated/room";
import {
  ChatMessage,
  LoadMessageHistory,
  NewMessage,
  MessageHistory,
  MessageError,
} from "../generated/chat";

class SocketService {
  // Expose the active socket so other modules (e.g., WebRTC hook) can reuse the same connection.
  public socket: Socket | null = null;

  connect(token: string): Socket {
    this.socket = io(
      process.env.REACT_APP_SOCKET_URL || "http://localhost:3001",
      {
        auth: { token },
        transports: ["websocket"],
      },
    );

    this.socket.on("connect", () => {
      console.log("Socket connected");
    });

    this.socket.on("disconnect", () => {
      console.log("Socket disconnected");
    });

    return this.socket;
  }

  // Chat/room APIs — all payloads are Protocol Buffer binary frames.
  joinRoom(roomId: string) {
    this.socket?.emit("joinRoom", encode(JoinRoom, { roomId }));
  }

  leaveRoom(roomId: string) {
    this.socket?.emit("leaveRoom", encode(LeaveRoom, { roomId }));
  }

  sendMessage(dto: CreateMessageDto) {
    this.socket?.emit(
      "sendMessage",
      encode(ChatMessage, { content: dto.content, roomId: dto.roomId }),
    );
  }

  loadMessageHistory(dto: LoadMessageHistoryDto) {
    this.socket?.emit(
      "loadMessageHistory",
      encode(LoadMessageHistory, { roomId: dto.roomId, limit: dto.limit }),
    );
  }

  onJoinSuccess(callback: (data: { roomId: string; message: string }) => void) {
    this.socket?.on("joinRoomSuccess", (raw) =>
      callback(decode(JoinRoomSuccess, raw)),
    );
  }

  onLeaveSuccess(
    callback: (data: { roomId: string; message: string }) => void,
  ) {
    this.socket?.on("leaveRoomSuccess", (raw) =>
      callback(decode(LeaveRoomSuccess, raw)),
    );
  }

  onJoinError(callback: (data: { roomId: string; error: string }) => void) {
    this.socket?.on("joinRoomError", (raw) =>
      callback(decode(JoinRoomError, raw)),
    );
  }

  onLeaveError(callback: (data: { roomId: string; error: string }) => void) {
    this.socket?.on("leaveRoomError", (raw) =>
      callback(decode(LeaveRoomError, raw)),
    );
  }

  onParticipantsUpdate(
    callback: (data: {
      roomId: string;
      participants: Array<{ id: string; username: string; email: string }>;
    }) => void,
  ) {
    this.socket?.on("participantsUpdate", (raw) =>
      callback(decode(ParticipantsUpdate, raw)),
    );
  }

  onNewMessage(callback: (message: Message) => void) {
    this.socket?.on("newMessage", (raw) =>
      callback(decode(NewMessage, raw) as unknown as Message),
    );
  }

  onMessageHistory(
    callback: (data: { roomId: string; messages: Message[] }) => void,
  ) {
    this.socket?.on("messageHistory", (raw) => {
      const history = decode(MessageHistory, raw);
      callback({
        roomId: history.roomId,
        messages: history.messages as unknown as Message[],
      });
    });
  }

  onMessageError(callback: (data: { error: string }) => void) {
    this.socket?.on("messageError", (raw) =>
      callback(decode(MessageError, raw)),
    );
  }

  disconnect() {
    this.socket?.disconnect();
  }
}

export const socketService = new SocketService();
