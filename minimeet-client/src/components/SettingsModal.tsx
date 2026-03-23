import React, { useState, useEffect } from "react";

interface DeviceSettings {
  videoDeviceId: string;
  audioDeviceId: string;
}

interface SettingsModalProps {
  onClose: () => void;
  onSave: (settings: DeviceSettings) => void;
  currentSettings: DeviceSettings;
}

const SettingsModal: React.FC<SettingsModalProps> = ({
  onClose,
  onSave,
  currentSettings,
}) => {
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [mics, setMics] = useState<MediaDeviceInfo[]>([]);
  const [videoDeviceId, setVideoDeviceId] = useState(currentSettings.videoDeviceId);
  const [audioDeviceId, setAudioDeviceId] = useState(currentSettings.audioDeviceId);

  useEffect(() => {
    navigator.mediaDevices
      .enumerateDevices()
      .then((devices) => {
        setCameras(devices.filter((d) => d.kind === "videoinput"));
        setMics(devices.filter((d) => d.kind === "audioinput"));
      })
      .catch(() => {});
  }, []);

  const handleSave = () => {
    onSave({ videoDeviceId, audioDeviceId });
    onClose();
  };

  return (
    <div className="settings-overlay" onClick={onClose}>
      <div className="settings-modal" onClick={(e) => e.stopPropagation()}>
        <div className="settings-header">
          <h3>Device Settings</h3>
          <button className="settings-close btn-secondary" onClick={onClose} aria-label="Close">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
            </svg>
          </button>
        </div>

        <div className="settings-body">
          <div className="settings-field">
            <label className="settings-label">Camera</label>
            <select
              className="settings-select"
              value={videoDeviceId}
              onChange={(e) => setVideoDeviceId(e.target.value)}
            >
              <option value="">Default camera</option>
              {cameras.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || `Camera ${d.deviceId.slice(0, 8)}`}
                </option>
              ))}
            </select>
          </div>

          <div className="settings-field">
            <label className="settings-label">Microphone</label>
            <select
              className="settings-select"
              value={audioDeviceId}
              onChange={(e) => setAudioDeviceId(e.target.value)}
            >
              <option value="">Default microphone</option>
              {mics.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || `Mic ${d.deviceId.slice(0, 8)}`}
                </option>
              ))}
            </select>
          </div>

          {cameras.length === 0 && mics.length === 0 && (
            <p className="settings-hint">
              Allow camera/mic access first to see available devices.
            </p>
          )}
        </div>

        <div className="settings-footer">
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={handleSave}>Save</button>
        </div>
      </div>
    </div>
  );
};

export default SettingsModal;
