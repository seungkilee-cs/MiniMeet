import React from "react";

const PALETTE = [
  "#6366f1", // indigo
  "#8b5cf6", // violet
  "#ec4899", // pink
  "#f59e0b", // amber
  "#10b981", // emerald
  "#0ea5e9", // sky
  "#f97316", // orange
  "#14b8a6", // teal
];

function hashColor(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return PALETTE[hash % PALETTE.length];
}

function getInitials(username: string): string {
  const parts = username.trim().split(/[\s_-]+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return username.slice(0, 2).toUpperCase();
}

interface AvatarProps {
  userId: string;
  username: string;
  size?: number;
}

const Avatar: React.FC<AvatarProps> = ({ userId, username, size = 32 }) => {
  const bg = hashColor(userId);
  const initials = getInitials(username || "?");
  const fontSize = Math.round(size * 0.38);

  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        background: bg,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        color: "white",
        fontSize,
        fontWeight: 600,
        fontFamily: "var(--font-sans)",
        userSelect: "none",
      }}
      title={username}
    >
      {initials}
    </div>
  );
};

export default Avatar;
