import React, { useState, useEffect } from "react";
import { socketService } from "../services/socket";
import { Message, User, CreateMessageDto } from "../types/message.types";
import MessageSearch from "./MessageSearch";
import "../style/ChatRoom.css";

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
  const [messages, setMessages] = useState<Message[]>([]);
  const [participants, setParticipants] = useState<User[]>([]);
  const [messageInput, setMessageInput] = useState("");
  const [roomName, setRoomName] = useState<string>("");

  // Generate a friendly room name from the room ID
  const getRoomName = (id: string) => {
    // Create a mapping of common room IDs to friendly names
    const roomNameMap: { [key: string]: string } = {
      'be20a495-f7c8-47ee-bc7b-8a2571798a39': 'Room E - Mesh Test',
      'be20a495-f7c8-47ee-bc7b-8a257179ba39': 'Room A - Main Test',
      // Add more mappings as needed
    };

    // Check if we have a friendly name for this room
    if (roomNameMap[id]) {
      return roomNameMap[id];
    }

    // Fallback: create a name from the first part of the ID
    const shortId = id.substring(0, 8).toUpperCase();
    return `Room ${shortId.charAt(0)} - ${shortId.substring(1)}`;
  };

  // Load room name
  useEffect(() => {
    setRoomName(getRoomName(roomId));
  }, [roomId]);

  // Separate effect for setting up event listeners (run once)
  useEffect(() => {
    // Set up socket event listeners ONCE
    const handleNewMessage = (message: Message) => {
      onLog(`New message from ${message.sender.username}`);
      setMessages((prev) => [...prev, message]);
    };

    const handleParticipantsUpdate = (data: {
      roomId: string;
      participants: User[];
    }) => {
      onLog(`Participants update: ${data.participants.length} users`);
      setParticipants(data.participants);
    };

    const handleMessageHistory = (data: {
      roomId: string;
      messages: Message[];
    }) => {
      onLog(`Loaded ${data.messages.length} previous messages`);
      setMessages(data.messages);
    };

    // Register listeners
    socketService.onNewMessage(handleNewMessage);
    socketService.onParticipantsUpdate(handleParticipantsUpdate);
    socketService.onMessageHistory(handleMessageHistory);

    // Load message history when joining room
    onLog(`Loading message history for room ${roomId}`);
    socketService.loadMessageHistory({ roomId, limit: 50 });

    // Cleanup function to remove listeners
    return () => {
      // Remove event listeners to prevent duplicates
      if (socketService.socket) {
        socketService.socket.off("newMessage", handleNewMessage);
        socketService.socket.off(
          "participantsUpdate",
          handleParticipantsUpdate,
        );
        socketService.socket.off("messageHistory", handleMessageHistory);
      }
    };
  }, [roomId, onLog]); // Include onLog in the dependency array

  const handleSendMessage = () => {
    const content = messageInput.trim();
    if (!content) {
      onError("Message cannot be empty");
      return;
    }

    if (content.length > 500) {
      onError("Message too long (max 500 characters)");
      return;
    }

    const dto: CreateMessageDto = { content, roomId };
    onLog(
      ` Sending message: "${content.substring(0, 50)}${content.length > 50 ? "..." : ""
      }", roomId=${roomId}`,
    );

    socketService.sendMessage(dto);
    setMessageInput("");
  };

  const handleKeyPress = (event: React.KeyboardEvent) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      handleSendMessage();
    }
  };

  return (
    <div className="chat-room">
      <h2>{roomName}</h2>

      {/* Message Search */}
      <MessageSearch roomId={roomId} onLog={onLog} onError={onError} />

      {/* Participants Section */}
      <div className="participants-section">
        <h3>Room Participants:</h3>
        {participants.length === 0 ? (
          <p>No participants</p>
        ) : (
          <div className="participants-list">
            {participants.map((participant) => (
              <div key={participant.id} className="participant-card">
                <strong>{participant.username}</strong>
                <div>{participant.email}</div>
                <small>ID: {participant.id.substring(0, 8)}...</small>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Chat Area */}
      <div className="chat-section">
        <h3>Chat Messages:</h3>
        <div className="messages-container">
          {messages.length === 0 ? (
            <p>No messages</p>
          ) : (
            messages.map((message) => (
              <div
                key={message.id}
                className={`message ${message.sender.id === currentUserId ? 'message-sent' : 'message-received'}`}
              >
                <div className="message-header">
                  <strong>{message.sender.username}</strong>
                  <span className="message-time">
                    {new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <div className="message-content">{message.content}</div>
              </div>
            ))
          )}
        </div>

        {/* Message Input */}
        <div className="message-input-section">
          <textarea
            value={messageInput}
            onChange={(e) => setMessageInput(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="Type your message... (1-500 characters)"
            rows={2}
            maxLength={500}
            className="message-textarea"
          />
          <button
            onClick={handleSendMessage}
            disabled={!messageInput.trim() || messageInput.length > 500}
            className="btn btn-primary"
          >
            Send
          </button>

          {/* Character Counter */}
          <div className="character-counter">{messageInput.length}/500</div>
        </div>
      </div>
    </div>
  );
};

export default ChatRoom;
