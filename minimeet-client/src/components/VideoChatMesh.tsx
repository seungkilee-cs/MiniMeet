import React, { useEffect, useRef, useState } from "react";
import { useWebRTCMesh } from "../hooks/useWebRTCMesh";
import SettingsModal from "./SettingsModal";
import Avatar from "./Avatar";
import "../style/VideoChat.css";

interface Participant {
  id: string;
  username: string;
  email: string;
}

interface VideoChatMeshProps {
  roomId: string;
  currentUserId: string;
  participants?: Participant[];
  onLog: (message: string) => void;
  onError: (error: string) => void;
}

const VideoChatMesh: React.FC<VideoChatMeshProps> = ({
  roomId,
  currentUserId,
  participants = [],
  onLog,
  onError,
}) => {
  const remoteVideoRefs = useRef<Map<string, HTMLVideoElement>>(new Map());
  const [showSettings, setShowSettings] = useState(false);
  const [deviceSettings, setDeviceSettings] = useState({
    videoDeviceId: "",
    audioDeviceId: "",
  });

  const {
    localVideoRef,
    connectedUserIds,
    startMeshCall,
    endMeshCall,
    toggleVideo,
    toggleAudio,
    startScreenShare,
    stopScreenShare,
    isCallActive,
    isLocalVideoEnabled,
    isLocalAudioEnabled,
    isScreenSharing,
    remoteStreams,
  } = useWebRTCMesh({
    roomId,
    localUserId: currentUserId,
    onLog,
    onError,
    videoDeviceId: deviceSettings.videoDeviceId || undefined,
    audioDeviceId: deviceSettings.audioDeviceId || undefined,
  });

  const others = participants.filter((p) => p.id !== currentUserId);
  const totalParticipants = connectedUserIds.length + (isCallActive ? 1 : 0);

  useEffect(() => {
    remoteStreams.forEach((stream: MediaStream, userId: string) => {
      const el = remoteVideoRefs.current.get(userId);
      if (el && stream) el.srcObject = stream;
    });
  }, [remoteStreams]);

  return (
    <div className="video-chat">
      {/* Header */}
      <div className="video-chat-header">
        <span className="video-chat-title">
          Video
          {isCallActive && (
            <span className="video-chat-badge">{totalParticipants}</span>
          )}
        </span>
        {isScreenSharing && (
          <span className="screen-share-pill">● Sharing screen</span>
        )}
        <button
          className="control-btn control-btn-gear"
          onClick={() => setShowSettings(true)}
          title="Device settings"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="3" />
            <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
          </svg>
        </button>
      </div>

      {/* Controls */}
      <div className="video-controls-section">
        {isCallActive ? (
          <>
            <button
              onClick={toggleVideo}
              className={`control-btn ${isLocalVideoEnabled ? "control-btn-active" : "control-btn-off"}`}
              title={isLocalVideoEnabled ? "Turn off camera" : "Turn on camera"}
            >
              {isLocalVideoEnabled ? (
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <path d="M17 10.5V7a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h12a1 1 0 001-1v-3.5l4 4v-11l-4 4z" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <path d="M21 6.5l-4 4V7a1 1 0 00-1-1H9.82L21 17.18V6.5zM3.27 2L2 3.27 4.73 6H4a1 1 0 00-1 1v10a1 1 0 001 1h12c.21 0 .39-.08.54-.18L19.73 21 21 19.73 3.27 2z" />
                </svg>
              )}
            </button>

            <button
              onClick={toggleAudio}
              className={`control-btn ${isLocalAudioEnabled ? "control-btn-active" : "control-btn-off"}`}
              title={isLocalAudioEnabled ? "Mute microphone" : "Unmute microphone"}
            >
              {isLocalAudioEnabled ? (
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 14a3 3 0 003-3V5a3 3 0 00-6 0v6a3 3 0 003 3zm5-3a5 5 0 01-10 0H5a7 7 0 0014 0h-2zM12 18a7 7 0 007-7h-2a5 5 0 01-10 0H5a7 7 0 007 7v2h-2v2h6v-2h-2v-2z" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <path d="M19 11h-1.7c0 .74-.16 1.43-.43 2.05l1.23 1.23c.56-.98.9-2.09.9-3.28zm-4.02.17c0-.06.02-.11.02-.17V5c0-1.66-1.34-3-3-3S9 3.34 9 5v.18l5.98 5.99zM4.27 3L3 4.27l6.01 6.01V11c0 1.66 1.33 3 2.99 3 .22 0 .44-.03.65-.08l1.66 1.66c-.71.33-1.5.52-2.31.52-2.76 0-5.3-2.1-5.3-5.1H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c.91-.13 1.77-.45 2.54-.9L19.73 21 21 19.73 4.27 3z" />
                </svg>
              )}
            </button>

            <button
              onClick={isScreenSharing ? stopScreenShare : startScreenShare}
              className={`control-btn ${isScreenSharing ? "control-btn-active" : ""}`}
              title={isScreenSharing ? "Stop sharing screen" : "Share screen"}
            >
              <svg viewBox="0 0 24 24" fill="currentColor">
                <path d="M20 3H4a2 2 0 00-2 2v11a2 2 0 002 2h7v2H8v2h8v-2h-3v-2h7a2 2 0 002-2V5a2 2 0 00-2-2zm0 13H4V5h16v11z" />
                {isScreenSharing && <circle cx="12" cy="10" r="3" />}
              </svg>
            </button>

            <button
              onClick={endMeshCall}
              className="control-btn control-btn-danger"
              title="End call"
            >
              <svg viewBox="0 0 24 24" fill="currentColor">
                <path d="M6.6 10.8c1.4 2.8 3.8 5.1 6.6 6.6l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.24 1.01L6.6 10.8z" />
                <line x1="3" y1="3" x2="21" y2="21" stroke="currentColor" strokeWidth="2" />
              </svg>
            </button>
          </>
        ) : others.length > 0 ? (
          <button onClick={startMeshCall} className="call-start-button">
            <svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18">
              <path d="M17 10.5V7a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h12a1 1 0 001-1v-3.5l4 4v-11l-4 4z" />
            </svg>
            Start Call ({others.length + 1})
          </button>
        ) : (
          <span className="video-waiting-text">Waiting for participants…</span>
        )}
      </div>

      {/* Video Grid */}
      <div className={`video-grid video-grid-${Math.max(totalParticipants, 1)}`}>
        <div className="video-tile local-video">
          <div className="video-label-row">
            <Avatar userId={currentUserId} username="You" size={20} />
            <span className="video-label-name">You</span>
            {isScreenSharing && <span className="video-tag">Sharing</span>}
          </div>
          <video ref={localVideoRef} autoPlay muted playsInline className="video-element" />
          {isCallActive && !isLocalVideoEnabled && (
            <div className="video-overlay">
              <Avatar userId={currentUserId} username="You" size={48} />
              <span>Camera off</span>
            </div>
          )}
        </div>

        {connectedUserIds.map((userId: string) => {
          const participant = participants.find((p) => p.id === userId);
          return (
            <div key={userId} className="video-tile remote-video">
              <div className="video-label-row">
                <Avatar
                  userId={userId}
                  username={participant?.username || "User"}
                  size={20}
                />
                <span className="video-label-name">
                  {participant?.username || "User"}
                </span>
              </div>
              <video
                ref={(el) => {
                  if (el) {
                    remoteVideoRefs.current.set(userId, el);
                    const stream = remoteStreams.get(userId);
                    if (stream && el.srcObject !== stream) el.srcObject = stream;
                  }
                }}
                autoPlay
                playsInline
                className="video-element"
              />
            </div>
          );
        })}
      </div>

      {!isCallActive && others.length === 0 && (
        <div className="video-empty-state">
          <p>Waiting for other participants to join…</p>
        </div>
      )}

      {showSettings && (
        <SettingsModal
          onClose={() => setShowSettings(false)}
          onSave={setDeviceSettings}
          currentSettings={deviceSettings}
        />
      )}
    </div>
  );
};

export default VideoChatMesh;
