import React from "react";

// Deterministic synthwave palette — same id always yields the same colour.
const COLORS = [
  "#ff0080",
  "#00d9ff",
  "#a855f7",
  "#10d97a",
  "#fbbf24",
  "#ff6b35",
  "#00ff9f",
  "#3b82f6",
];

function hash(value: string): number {
  let h = 0;
  for (let i = 0; i < value.length; i++) {
    h = (h << 5) - h + value.charCodeAt(i);
    h |= 0;
  }
  return Math.abs(h);
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

interface AvatarProps {
  id: string;
  name: string;
  size?: number;
  online?: boolean;
}

const Avatar: React.FC<AvatarProps> = ({ id, name, size = 36, online }) => {
  const color = COLORS[hash(id || name) % COLORS.length];
  return (
    <span
      className="mm-avatar"
      style={{
        width: size,
        height: size,
        background: color,
        fontSize: Math.round(size * 0.4),
      }}
      aria-hidden="true"
    >
      {initials(name || "?")}
      {online && <span className="mm-avatar-dot" />}
    </span>
  );
};

export default Avatar;
