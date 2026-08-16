import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { soundFx, triggerHaptic, speakText } from '../utils/audioFeedback';

function Settings() {
  const navigate = useNavigate();

  const [haptics, setHaptics] = useState(localStorage.getItem('sb_haptics') !== 'false');
  const [audioCues, setAudioCues] = useState(localStorage.getItem('sb_audio_cues') !== 'false');
  const [speechRate, setSpeechRate] = useState(localStorage.getItem('sb_speech_rate') || '1.0');
  const [theme, setTheme] = useState(localStorage.getItem('sb_theme') || 'yellow-black');
  const [saveStatus, setSaveStatus] = useState('');

  const saveSettings = () => {
    localStorage.setItem('sb_haptics', haptics);
    localStorage.setItem('sb_audio_cues', audioCues);
    localStorage.setItem('sb_speech_rate', speechRate);
    localStorage.setItem('sb_theme', theme);

    if (audioCues) soundFx.playChime('success');
    if (haptics) triggerHaptic('success');

    setSaveStatus('Settings Saved Successfully!');
    speakText('Settings saved successfully');

    setTimeout(() => setSaveStatus(''), 3000);
  };

  return (
    <div style={{ padding: '2rem', minHeight: '100vh', backgroundColor: 'var(--bg-color)', color: 'var(--text-color)' }}>
      <header className="page-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '2rem', position: 'relative' }}>
        <button 
          onClick={() => {
            soundFx.playChime('tap');
            navigate('/');
          }} 
          className="back-btn" 
          style={{ position: 'absolute', left: '0' }}
          aria-label="Go Back to Main Menu"
        >
          ← BACK
        </button>
        <h2>ACCESSIBILITY SETTINGS</h2>
      </header>

      <main style={{ maxWidth: '640px', margin: '0 auto', backgroundColor: 'var(--card-bg)', padding: '2.5rem', borderRadius: '1.5rem', border: '1px solid rgba(255,255,255,0.1)' }}>
        <p style={{ color: 'var(--text-muted)', marginBottom: '2rem', lineHeight: '1.6' }}>
          SignBridge runs on-device AI for privacy. Customize text-to-speech rates, haptic vibration alerts, sound effects, and contrast themes for optimal accessibility.
        </p>

        <div style={{ textAlign: 'left', marginBottom: '2rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <h3>Accessibility Preferences</h3>

          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '1.1rem', cursor: 'pointer' }}>
            <span>📳 Enable Haptic Vibration Feedback</span>
            <input 
              type="checkbox" 
              checked={haptics} 
              onChange={(e) => setHaptics(e.target.checked)}
              style={{ width: '24px', height: '24px', accentColor: 'var(--primary)' }}
            />
          </label>

          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '1.1rem', cursor: 'pointer' }}>
            <span>🔊 Enable Sound Synthesis Cues</span>
            <input 
              type="checkbox" 
              checked={audioCues} 
              onChange={(e) => setAudioCues(e.target.checked)}
              style={{ width: '24px', height: '24px', accentColor: 'var(--primary)' }}
            />
          </label>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <label style={{ fontSize: '1.1rem', fontWeight: 'bold' }}>🗣️ Speech Synthesis Rate ({speechRate}x):</label>
            <input 
              type="range" 
              min="0.6" 
              max="1.6" 
              step="0.1" 
              value={speechRate}
              onChange={(e) => setSpeechRate(e.target.value)}
              style={{ width: '100%', accentColor: 'var(--accent)' }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <label style={{ fontSize: '1.1rem', fontWeight: 'bold' }}>🎨 High-Contrast Theme Preset:</label>
            <select 
              value={theme}
              onChange={(e) => setTheme(e.target.value)}
              style={{ padding: '0.8rem', fontSize: '1rem', borderRadius: '0.5rem', backgroundColor: '#0f172a', color: '#ffffff', border: '1px solid #3b82f6' }}
            >
              <option value="yellow-black">High-Contrast Yellow on Black</option>
              <option value="neon-dark">Neon Cyan on Dark</option>
              <option value="white-black">White on Black</option>
              <option value="light-contrast">Light High Contrast</option>
            </select>
          </div>
        </div>

        {saveStatus && (
          <p style={{ color: '#10b981', fontWeight: 'bold', marginBottom: '1rem' }}>{saveStatus}</p>
        )}

        <button 
          className="action-btn speak-btn" 
          onClick={saveSettings}
          style={{ width: '100%', padding: '1.2rem', fontSize: '1.2rem', fontWeight: '900', borderRadius: '0.75rem' }}
        >
          SAVE PREFERENCES
        </button>
      </main>
    </div>
  );
}

export default Settings;
