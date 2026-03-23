import React, { useState, useEffect, useRef, useCallback } from "react";
import { socketService } from "../services/socket";
import { Message, User, CreateMessageDto } from "../types/message.types";
import MessageSearch from "./MessageSearch";
import Avatar from "./Avatar";
import "../style/ChatRoom.css";

interface SystemMessage {
  id: string;
  type: "system";
  text: string;
  timestamp: string;
}

type ChatEntry = Message | SystemMessage;

function isSystemMessage(entry: ChatEntry): entry is SystemMessage {
  return (entry as SystemMessage).type === "system";
}

interface ChatRoomProps {
  roomId: string;
  currentUserId: string;
  onLog: (message: string) => void;
  onError: (error: string) => void;
}

const ChatRoom: React.FC<ChatRoomProps> = ({
  roomId,
  currentUserId,
  onLog,
  onError,
}) => {
  const [entries, setEntries] = useState<ChatEntry[]>([]);
  const [participants, setParticipants] = useState<User[]>([]);
  const [messageInput, setMessageInput] = useState("");
  const [isHistoryLoading, setIsHistoryLoading] = useState(true);
  const [typingUsers, setTypingUsers] = useState<Map<string, string>>(new Map());

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const prevParticipantsRef = useRef<User[]>([]);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef = useRef(false);

  // Derive room display name from ID
  const roomName = roomId.substring(0, 8).toUpperCase();

  // Auto-scroll on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [entries]);

  // Track participant join/leave events
  const handleParticipantsUpdate = useCallback(
    (data: { roomId: string; participants: User[] }) => {
      onLog(`Participants update: ${data.participants.length} users`);
      const prev = prevParticipantsRef.current;
      const next = data.participants;

      const prevIds = new Set(prev.map((u) => u.id));
      const nextIds = new Set(next.map((u) => u.id));

      const systemMessages: SystemMessage[] = [];

      next.forEach((u) => {
        if (!prevIds.has(u.id) && u.id !== currentUserId) {
          systemMessages.push({
            id: `join-${u.id}-${Date.now()}`,
            type: "system",
            text: `${u.username} joined the room`,
            timestamp: new Date().toISOString(),
          });
        }
      });

      prev.forEach((u) => {
        if (!nextIds.has(u.id)) {
          systemMessages.push({
            id: `leave-${u.id}-${Date.now()}`,
            type: "system",
            text: `${u.username} left the room`,
            timestamp: new Date().toISOString(),
          });
        }
      });

      if (systemMessages.length > 0) {
        setEntries((prev) => [...prev, ...systemMessages]);
      }

      prevParticipantsRef.current = next;
      setParticipants(next);
    },
    [currentUserId, onLog],
  );

  useEffect(() => {
    const handleNewMessage = (message: Message) => {
      onLog(`New message from ${message.sender.username}`);
      setEntries((prev) => [...prev, message]);
    };

    const handleMessageHistory = (data: { roomId: string; messages: Message[] }) => {
      onLog(`Loaded ${data.messages.length} previous messages`);
      setEntries(data.messages);
      setIsHistoryLoading(false);
    };

    const handleUserTyping = (data: { userId: string; username: string }) => {
      if (data.userId === currentUserId) return;
      setTypingUsers((prev) => new Map(prev).set(data.userId, data.username));
    };

    const handleUserStoppedTyping = (data: { userId: string }) => {
      setTypingUsers((prev) => {
        const next = new Map(prev);
        next.delete(data.userId);
        return next;
      });
    };

    socketService.onNewMessage(handleNewMessage);
    socketService.onParticipantsUpdate(handleParticipantsUpdate);
    socketService.onMessageHistory(handleMessageHistory);
    socketService.onUserTyping(handleUserTyping);
    socketService.onUserStoppedTyping(handleUserStoppedTyping);

    setIsHistoryLoading(true);
    socketService.loadMessageHistory({ roomId, limit: 50 });

    return () => {
      if (socketService.socket) {
        socketService.socket.off("newMessage", handleNewMessage);
        socketService.socket.off("participantsUpdate", handleParticipantsUpdate);
        socketService.socket.off("messageHistory", handleMessageHistory);
        socketService.socket.off("userTyping", handleUserTyping);
        socketService.socket.off("userStoppedTyping", handleUserStoppedTyping);
      }
    };
  }, [roomId, currentUserId, onLog, handleParticipantsUpdate]);

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setMessageInput(e.target.value);

    // Typing indicator logic
    if (!isTypingRef.current) {
      isTypingRef.current = true;
      socketService.emitTyping(roomId);
    }

    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      isTypingRef.current = false;
      socketService.emitStopTyping(roomId);
    }, 1500);
  };

  const handleSendMessage = () => {
    const content = messageInput.trim();
    if (!content) return;
    if (content.length > 500) {
      onError("Message too long (max 500 characters)");
      return;
    }

    // Stop typing indicator
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    isTypingRef.current = false;
    socketService.emitStopTyping(roomId);

    const dto: CreateMessageDto = { content, roomId };
    socketService.sendMessage(dto);
    setMessageInput("");
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      handleSendMessage();
    }
  };

  const formatTime = (timestamp: string) =>
    new Date(timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  const typingLabel = Array.from(typingUsers.values()).join(", ");

  return (
    <div className="chat-room">
      {/* Header */}
      <div className="chat-room-header">
        <div className="chat-room-title">
          <span className="chat-room-name">Room {roomName}</span>
          <span className="chat-room-count">
            {participants.length} {participants.length === 1 ? "member" : "members"}
          </span>
        </div>
        <MessageSearch roomId={roomId} onLog={onLog} onError={onError} />
      </div>

      {/* Participants strip */}
      {participants.length > 0 && (
        <div className="participants-strip">
          {participants.map((p) => (
            <div key={p.id} className="participant-chip">
              <Avatar userId={p.id} username={p.username} size={22} />
              <span>{p.username}</span>
              {p.id === currentUserId && <span className="chip-you">you</span>}
            </div>
          ))}
        </div>
      )}

      {/* Messages */}
      <div className="messages-container">
        {isHistoryLoading ? (
          <div className="messages-skeleton">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className={`skeleton-row ${i % 2 === 0 ? "skeleton-right" : ""}`}>
                {i % 2 !== 0 && <div className="skeleton skeleton-avatar" />}
                <div className="skeleton-lines">
                  <div className="skeleton skeleton-name" />
                  <div className="skeleton skeleton-text" />
                </div>
                {i % 2 === 0 && <div className="skeleton skeleton-avatar" />}
              </div>
            ))}
          </div>
        ) : entries.length === 0 ? (
          <div className="messages-empty">
            <p>No messages yet. Start the conversation!</p>
          </div>
        ) : (
          entries.map((entry) => {
            if (isSystemMessage(entry)) {
              return (
                <div key={entry.id} className="message-system">
                  <span>{entry.text}</span>
                  <span className="message-system-time">{formatTime(entry.timestamp)}</span>
                </div>
              );
            }

            const isOwn = entry.sender.id === currentUserId;
            return (
              <div
                key={entry.id}
                className={`message ${isOwn ? "message-own" : "message-other"}`}
              >
                {!isOwn && (
                  <Avatar userId={entry.sender.id} username={entry.sender.username} size={28} />
                )}
                <div className="message-bubble">
                  {!isOwn && (
                    <div className="message-sender">{entry.sender.username}</div>
                  )}
                  <div className="message-text">{entry.content}</div>
                  <div className="message-time">{formatTime(entry.timestamp)}</div>
                </div>
                {isOwn && (
                  <Avatar userId={entry.sender.id} username={entry.sender.username} size={28} />
                )}
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Typing indicator */}
      <div className="typing-indicator-area">
        {typingUsers.size > 0 && (
          <div className="typing-indicator">
            <span className="typing-dots">
              <span />
              <span />
              <span />
            </span>
            <span className="typing-text">
              {typingLabel} {typingUsers.size === 1 ? "is" : "are"} typing…
            </span>
          </div>
        )}
      </div>

      {/* Input */}
      <div className="message-input-section">
        <textarea
          value={messageInput}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          placeholder="Type a message… (Enter to send, Shift+Enter for newline)"
          rows={1}
          maxLength={500}
          className="message-textarea"
        />
        <div className="message-input-footer">
          <span className={`character-counter ${messageInput.length > 450 ? "counter-warn" : ""}`}>
            {messageInput.length}/500
          </span>
          <button
            onClick={handleSendMessage}
            disabled={!messageInput.trim() || messageInput.length > 500}
            className="btn btn-primary send-button"
          >
            Send
          </button>
        </div>
      </div>
    </div>
  );
};

export default ChatRoom;
