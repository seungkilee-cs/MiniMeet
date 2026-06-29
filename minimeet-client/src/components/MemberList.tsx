import React from "react";
import Avatar from "./Avatar";

interface Member {
  id: string;
  username: string;
  email: string;
}

interface MemberListProps {
  members: Member[];
  currentUserId: string;
}

const MemberList: React.FC<MemberListProps> = ({ members, currentUserId }) => (
  <div className="member-list">
    <div className="member-list-head">In this room — {members.length}</div>
    {members.map((m) => (
      <div className="member-row" key={m.id}>
        <Avatar id={m.id} name={m.username} size={32} online />
        <div className="member-meta">
          <span className="member-name">
            {m.username}
            {m.id === currentUserId && <span className="member-you"> (you)</span>}
          </span>
          <span className="member-sub">{m.email || "online"}</span>
        </div>
      </div>
    ))}
    {members.length === 0 && (
      <div className="member-empty">No one else here yet.</div>
    )}
  </div>
);

export default MemberList;
