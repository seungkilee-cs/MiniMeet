import React from "react";
import ThemeToggle from "./ThemeToggle";

interface RoomRailProps {
  roomId: string;
  onLeave: () => void;
  onOpenAdmin: () => void;
}

const RoomRail: React.FC<RoomRailProps> = ({ roomId, onLeave, onOpenAdmin }) => {
  const badge = (roomId || "?").slice(0, 2).toUpperCase();
  return (
    <nav className="rail" aria-label="Rooms">
      <div className="rail-room active" title={`Room: ${roomId}`}>
        {badge}
      </div>

      <div className="rail-spacer" />

      <button
        className="rail-btn"
        onClick={onOpenAdmin}
        title="Admin panel"
        aria-label="Open admin panel"
      >
        <svg viewBox="0 0 24 24" fill="currentColor" width="20" height="20">
          <path d="M19.14 12.94a7.49 7.49 0 0 0 .05-.94 7.49 7.49 0 0 0-.05-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7.3 7.3 0 0 0-1.62-.94l-.36-2.54a.5.5 0 0 0-.5-.42h-3.84a.5.5 0 0 0-.5.42l-.36 2.54c-.59.24-1.13.56-1.62.94l-2.39-.96a.5.5 0 0 0-.6.22L2.74 8.84a.5.5 0 0 0 .12.64l2.03 1.58c-.03.31-.05.62-.05.94 0 .32.02.63.05.94l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32c.13.24.42.32.66.22l2.39-.96c.49.38 1.03.7 1.62.94l.36 2.54c.04.24.25.42.5.42h3.84c.25 0 .46-.18.5-.42l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.24.1.53.02.66-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58ZM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7Z" />
        </svg>
      </button>

      <div className="rail-theme">
        <ThemeToggle />
      </div>

      <button
        className="rail-btn rail-leave"
        onClick={onLeave}
        title="Leave room"
        aria-label="Leave room"
      >
        <svg viewBox="0 0 24 24" fill="currentColor" width="20" height="20">
          <path d="M10 17l5-5-5-5v3H3v4h7v3zm9-15H11a2 2 0 0 0-2 2v3h2V4h8v16h-8v-3H9v3a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2z" />
        </svg>
      </button>
    </nav>
  );
};

export default RoomRail;
