import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './Home.css';

function Home() {
  const navigate = useNavigate();
  const recognitionRef = useRef(null);
  const [voiceCommandStatus, setVoiceCommandStatus] = useState('');

  useEffect(() => {
    // 1. One-time voice announcement on load
    const greeting = new SpeechSynthesisUtterance("Welcome to Sign Bridge. Say Speaker Mode to open Speaker Mode, or tap the top of the screen.");
    greeting.lang = 'en-US';
    // Small delay to ensure it plays after routing
    const timer = setTimeout(() => {
      window.speechSynthesis.speak(greeting);
    }, 500);

    // 2. Setup optional Speech Recognition for voice commands
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = true;
      recognitionRef.current.interimResults = true;
      recognitionRef.current.lang = 'en-US';

      recognitionRef.current.onresult = (event) => {
        let currentTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          currentTranscript += event.results[i][0].transcript;
        }
        
        const text = currentTranscript.toLowerCase();
        if (text.includes('speaker mode') || text.includes('open speaker mode')) {
          navigate('/speaker');
        } else if (text.includes('signer mode') || text.includes('open signer mode')) {
          navigate('/signer');
        }
      };

      recognitionRef.current.onerror = (event) => {
        console.warn('Speech recognition for Home Screen commands failed', event.error);
        if (event.error !== 'not-allowed') {
           // Silently fail if not allowed, user can use touch
        }
      };

      try {
        recognitionRef.current.start();
        setVoiceCommandStatus('Listening for commands...');
      } catch (e) {
        console.warn('Could not auto-start speech recognition on Home Screen', e);
      }
    }

    return () => {
      clearTimeout(timer);
      window.speechSynthesis.cancel();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch (e) {
          // ignore
        }
      }
    };
  }, [navigate]);

  return (
    <div className="home-container">
      <main className="home-actions-massive">
        
        <button 
          className="massive-btn speaker-btn" 
          onClick={() => navigate('/speaker')}
          aria-label="Open Speaker Mode. For Visually Impaired Users. Translates Speech to Text."
        >
          <div className="btn-content">
            <span className="btn-icon" aria-hidden="true">🎤</span>
            <h1 className="btn-title">SPEAKER MODE</h1>
            <p className="btn-desc" aria-hidden="true">Speech → Text</p>
          </div>
        </button>

        <button 
          className="massive-btn signer-btn" 
          onClick={() => navigate('/signer')}
          aria-label="Open Signer Mode. For Deaf or Mute Users. Translates Sign Language to Voice."
        >
          <div className="btn-content">
            <span className="btn-icon" aria-hidden="true">✋</span>
            <h1 className="btn-title">SIGNER MODE</h1>
            <p className="btn-desc" aria-hidden="true">Sign → Voice</p>
          </div>
        </button>

      </main>
      
      {/* Settings / Convo buttons can be placed small at the bottom or removed if not requested.
          I'll add a small footer for them so they aren't lost, but visually impaired users 
          won't be obstructed by them. */}
      <footer className="home-footer">
        <button onClick={() => navigate('/conversation')} className="footer-btn" aria-label="Conversation Mode">💬 Convo</button>
        <button onClick={() => navigate('/settings')} className="footer-btn" aria-label="Settings">⚙️ Settings</button>
      </footer>
    </div>
  );
}

export default Home;
