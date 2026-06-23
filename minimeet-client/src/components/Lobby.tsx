import React, { useState } from "react";
import ThemeToggle from "./ThemeToggle";

interface LobbyProps {
  defaultName?: string;
  isJoining: boolean;
  error?: string;
  onJoin: (name: string, room: string) => void;
}

const Lobby: React.FC<LobbyProps> = ({
  defaultName = "",
  isJoining,
  error,
  onJoin,
}) => {
  const [name, setName] = useState(defaultName);
  const [room, setRoom] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !room.trim()) return;
    onJoin(name.trim(), room.trim());
  };

  return (
    <div className="lobby">
      <div className="lobby-topbar">
        <ThemeToggle />
      </div>

      <form className="lobby-card" onSubmit={submit}>
        <div className="lobby-logo">◉ MiniMeet</div>
        <p className="lobby-tagline">
          Jump straight into a call — pick a name and a room.
        </p>

        <label className="lobby-field">
          <span>Display name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. ada"
            autoFocus
            maxLength={40}
          />
        </label>

        <label className="lobby-field">
          <span>Room</span>
          <input
            value={room}
            onChange={(e) => setRoom(e.target.value)}
            placeholder="e.g. standup"
            maxLength={60}
          />
        </label>

        {error && <div className="lobby-error">{error}</div>}

        <button
          className="lobby-join"
          type="submit"
          disabled={isJoining || !name.trim() || !room.trim()}
        >
          {isJoining ? "Joining…" : "Join room"}
        </button>

        <p className="lobby-hint">
          No account needed — your name is your identity. Anyone who enters the
          same room joins the same call.
        </p>
      </form>
    </div>
  );
};

export default Lobby;
