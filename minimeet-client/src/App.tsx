import React, { useState, useCallback, useRef } from "react";
import { apiClient } from "./services/api";
import { socketService } from "./services/socket";
import type { Socket } from "socket.io-client";
import ChatRoom from "./components/ChatRoom";
import VideoChatMesh from "./components/VideoChatMesh";
import AdminPanel from "./components/AdminPanel";
import StatusDisplay from "./components/StatusDisplay";
import Lobby from "./components/Lobby";
import PreJoin from "./components/PreJoin";
import RoomRail from "./components/RoomRail";
import MemberList from "./components/MemberList";
import "./App.css";
import "./style/Shell.css";

type DrawerTab = "members" | "chat";

const App: React.FC = () => {
  const [displayName, setDisplayName] = useState("");
  const [currentRoomId, setCurrentRoomId] = useState("");
  const [isConnected, setIsConnected] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [status, setStatus] = useState("Not connected");
  const [error, setError] = useState("");
  const [participants, setParticipants] = useState<
    Array<{ id: string; username: string; email: string }>
  >([]);
  const [currentUser, setCurrentUser] = useState<{
    id: string;
    username: string;
  } | null>(null);
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>("members");
  const [prejoin, setPrejoin] = useState<{ name: string; room: string } | null>(
    null,
  );
  const [initialAV, setInitialAV] = useState<{
    video: boolean;
    audio: boolean;
  }>({ video: true, audio: true });

  // Room to auto-join once the socket connects (lobby flow).
  const pendingRoomRef = useRef<string>("");

  const addLog = useCallback((message: string) => {
    const timestamp = new Date().toLocaleTimeString();
    console.log(`[${timestamp}] ${message}`);
  }, []);

  const showError = useCallback((message: string) => {
    setError(message);
    setTimeout(() => setError(""), 8000);
  }, []);

  const registerListeners = useCallback(
    (socket: Socket, name: string) => {
      socket.on("connect", () => {
        addLog(`Connected! Socket ID: ${socket.id}`);
        setStatus("Connected");
        setIsConnected(true);
        setCurrentUser({ id: name, username: name });
        if (pendingRoomRef.current) {
          addLog(`Joining room: ${pendingRoomRef.current}`);
          socketService.joinRoom(pendingRoomRef.current);
        }
      });

      socket.on("disconnect", () => {
        addLog("Disconnected from server");
        setStatus("Disconnected");
        setIsConnected(false);
        setCurrentRoomId("");
        setIsJoining(false);
      });

      socket.on("authError", (data: { message?: string }) => {
        addLog(`Auth error: ${data?.message}`);
        showError(`Authentication failed: ${data?.message ?? "unknown"}`);
        setIsJoining(false);
      });

      socketService.onJoinSuccess((data) => {
        addLog(`Successfully joined room: ${data.roomId}`);
        setCurrentRoomId(data.roomId);
        setIsJoining(false);
      });

      socketService.onLeaveSuccess((data) => {
        addLog(`Successfully left room: ${data.roomId}`);
        setCurrentRoomId("");
        setParticipants([]);
      });

      socketService.onJoinError((data) => {
        addLog(`Failed to join room: ${data.error}`);
        showError(`Failed to join room: ${data.error}`);
        setIsJoining(false);
      });

      socketService.onLeaveError((data) => {
        addLog(`Failed to leave room: ${data.error}`);
        showError(`Failed to leave room: ${data.error}`);
      });

      socketService.onMessageError((data) => {
        addLog(`Message error: ${data.error}`);
        let userMessage = data.error;
        if (data.error.includes("too long")) {
          userMessage =
            "Message is too long (max 500 characters). Please shorten it.";
        } else if (
          data.error.includes("empty") ||
          data.error.includes("too short")
        ) {
          userMessage = "Message cannot be empty. Please enter some text.";
        }
        showError(userMessage);
      });

      socketService.onParticipantsUpdate((data) => {
        setParticipants(data.participants);
        addLog(`Participants update: ${data.participants.length} users`);
      });
    },
    [addLog, showError],
  );

  // Lobby flow: name + room -> token -> connect -> auto-join.
  const handleJoin = useCallback(
    async (name: string, room: string) => {
      setError("");
      setIsJoining(true);
      setDisplayName(name);
      pendingRoomRef.current = room;

      try {
        if (isConnected && socketService.socket) {
          socketService.joinRoom(room);
          return;
        }
        const newToken = await apiClient.getToken(name);
        addLog(`Token obtained for ${name}`);
        const socket = socketService.connect(newToken);
        registerListeners(socket, name);
      } catch (e: any) {
        addLog(`Join error: ${e?.message ?? e}`);
        showError(e?.message ?? "Failed to join");
        setIsJoining(false);
      }
    },
    [isConnected, addLog, showError, registerListeners],
  );

  const handleLeave = useCallback(() => {
    if (!currentRoomId) return;
    addLog(`Leaving room: ${currentRoomId}`);
    pendingRoomRef.current = "";
    setPrejoin(null);
    socketService.leaveRoom(currentRoomId);
  }, [currentRoomId, addLog]);

  // Lobby submit -> show the green room (no network yet).
  const startPreJoin = useCallback((name: string, room: string) => {
    setError("");
    setDisplayName(name);
    setPrejoin({ name, room });
  }, []);

  if (!currentRoomId || !currentUser) {
    return (
      <>
        <div className="tui-scanline" />
        {prejoin ? (
          <PreJoin
            name={prejoin.name}
            room={prejoin.room}
            isJoining={isJoining}
            error={error}
            onProceed={(video, audio) => {
              setInitialAV({ video, audio });
              handleJoin(prejoin.name, prejoin.room);
            }}
            onCancel={() => {
              setPrejoin(null);
              setIsJoining(false);
            }}
          />
        ) : (
          <Lobby
            defaultName={displayName}
            isJoining={false}
            error={error}
            onJoin={startPreJoin}
          />
        )}
      </>
    );
  }

  return (
    <>
      <div className="tui-scanline" />
      <div className={`app-shell ${drawerOpen ? "" : "no-drawer"}`}>
        <RoomRail
          roomId={currentRoomId}
          onLeave={handleLeave}
          onOpenAdmin={() => setShowAdminPanel(true)}
        />

        <section className="stage">
          <header className="stage-header">
            <div className="stage-title">
              <span className="stage-room">{currentRoomId}</span>
              <StatusDisplay status={status} error={error} />
            </div>
            <div className="stage-actions">
              <button
                className="member-count-btn"
                onClick={() => {
                  setDrawerTab("members");
                  setDrawerOpen(true);
                }}
                title="Show members"
              >
                {participants.length} members
              </button>
              <button
                className="drawer-toggle"
                onClick={() => setDrawerOpen((o) => !o)}
              >
                {drawerOpen ? "Hide panel" : "Show panel"}
              </button>
            </div>
          </header>

          <div className="stage-body">
            <VideoChatMesh
              roomId={currentRoomId}
              currentUserId={currentUser.id}
              participants={participants}
              onLog={addLog}
              onError={showError}
              initialVideo={initialAV.video}
              initialAudio={initialAV.audio}
            />
          </div>
        </section>

        {drawerOpen && (
          <aside className="drawer">
            <div className="drawer-tabs">
              <button
                className={drawerTab === "members" ? "active" : ""}
                onClick={() => setDrawerTab("members")}
              >
                Members
              </button>
              <button
                className={drawerTab === "chat" ? "active" : ""}
                onClick={() => setDrawerTab("chat")}
              >
                Chat
              </button>
            </div>
            <div className="drawer-body">
              {drawerTab === "members" ? (
                <MemberList
                  members={participants}
                  currentUserId={currentUser.id}
                />
              ) : (
                <ChatRoom
                  roomId={currentRoomId}
                  currentUserId={currentUser.id}
                  onLog={addLog}
                  onError={showError}
                />
              )}
            </div>
          </aside>
        )}
      </div>

      {showAdminPanel && (
        <div
          className="admin-panel-overlay"
          onClick={() => setShowAdminPanel(false)}
        >
          <div
            className="admin-panel-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="admin-panel-header">
              <h2>Admin Panel</h2>
              <button
                className="admin-panel-close"
                onClick={() => setShowAdminPanel(false)}
                aria-label="Close admin panel"
              >
                <svg viewBox="0 0 24 24" fill="currentColor" width="20" height="20">
                  <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
                </svg>
              </button>
            </div>
            <div className="admin-panel-content">
              <AdminPanel />
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default App;
