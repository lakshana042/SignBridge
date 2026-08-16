import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { soundFx, triggerHaptic, speakText } from '../utils/audioFeedback';
import './SpeakerMode.css';

function SpeakerMode() {
  const navigate = useNavigate();
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [status, setStatus] = useState('Speaker Mode Active. Tap anywhere to start speaking.');
  const [contrastTheme, setContrastTheme] = useState(localStorage.getItem('sb_theme') || 'yellow-black');
  const [fontSize, setFontSize] = useState(localStorage.getItem('sb_font_size') || 'massive');
  
  const recognitionRef = useRef(null);
  const isAutoRestarting = useRef(false);

  useEffect(() => {
    // Save settings
    localStorage.setItem('sb_theme', contrastTheme);
    localStorage.setItem('sb_font_size', fontSize);
  }, [contrastTheme, fontSize]);

  useEffect(() => {
    // 1. Initial Voice Guidance for Visually Impaired user
    const announcement = 'Speaker Mode active. Tap the screen to speak, or use voice commands like repeat, clear, or home.';
    speakText(announcement, {
      onEnd: () => {
        soundFx.playChime('tap');
      }
    });

    // 2. Initialize Web Speech API
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = true;
      recognitionRef.current.interimResults = true;
      recognitionRef.current.lang = 'en-US';

      recognitionRef.current.onstart = () => {
        setIsListening(true);
        setStatus('Listening... Speak now.');
        soundFx.playChime('start');
        triggerHaptic('start');
      };

      recognitionRef.current.onresult = (event) => {
        let finalStr = '';
        let interimStr = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const text = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalStr += text + ' ';
          } else {
            interimStr += text;
          }
        }

        if (finalStr.trim()) {
          const upperFinal = finalStr.trim().toUpperCase();
          
          // Check for hands-free voice commands
          if (upperFinal === 'CLEAR' || upperFinal === 'DELETE ALL') {
            setTranscript('');
            setInterimTranscript('');
            soundFx.playChime('clear');
            triggerHaptic('clear');
            speakText('Cleared');
            return;
          } else if (upperFinal === 'REPEAT' || upperFinal === 'READ') {
            speakCurrentTranscript();
            return;
          } else if (upperFinal === 'GO HOME' || upperFinal === 'MAIN MENU' || upperFinal === 'BACK') {
            soundFx.playChime('tap');
            navigate('/');
            return;
          }

          setTranscript(prev => (prev ? prev + ' ' + upperFinal : upperFinal));
          setInterimTranscript('');
          soundFx.playChime('success');
          triggerHaptic('success');
        } else {
          setInterimTranscript(interimStr.toUpperCase());
        }
      };

      recognitionRef.current.onerror = (event) => {
        console.error('Speech recognition error', event.error);
        if (event.error === 'not-allowed') {
          setStatus('Microphone access denied. Tap to grant permission.');
          soundFx.playChime('error');
          triggerHaptic('error');
          speakText('Microphone access denied.');
        } else if (event.error !== 'no-speech') {
          setStatus('Recognition paused. Tap to resume.');
        }
        setIsListening(false);
      };

      recognitionRef.current.onend = () => {
        setIsListening(false);
        if (isAutoRestarting.current) {
          try {
            recognitionRef.current.start();
          } catch (e) {
            console.warn('Auto-restart error', e);
          }
        } else {
          setStatus('Tap anywhere to start speaking.');
        }
      };
    } else {
      setStatus('Speech Recognition is not supported on this browser.');
      speakText('Speech Recognition is not supported on this browser.');
    }

    return () => {
      isAutoRestarting.current = false;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch (e) {
          // ignore
        }
      }
      window.speechSynthesis.cancel();
    };
  }, [navigate]);

  const speakCurrentTranscript = () => {
    const textToSpeak = transcript || interimTranscript || 'No speech recorded yet.';
    speakText(textToSpeak);
    triggerHaptic('tick');
  };

  const toggleListening = (e) => {
    // Prevent double triggers if clicking child controls
    if (e && e.target && e.target.closest('.control-bar')) return;

    soundFx.init();
    if (!recognitionRef.current) return;

    if (isListening) {
      isAutoRestarting.current = false;
      recognitionRef.current.stop();
      setIsListening(false);
      soundFx.playChime('clear');
      triggerHaptic('tick');
      speakText('Listening stopped');
    } else {
      try {
        isAutoRestarting.current = true;
        recognitionRef.current.start();
        speakText('Listening now');
      } catch (err) {
        console.warn('Start recognition failed', err);
      }
    }
  };

  const clearTranscript = (e) => {
    if (e) e.stopPropagation();
    setTranscript('');
    setInterimTranscript('');
    soundFx.playChime('clear');
    triggerHaptic('clear');
    speakText('Text cleared');
  };

  const cycleTheme = (e) => {
    if (e) e.stopPropagation();
    const themes = ['yellow-black', 'neon-dark', 'white-black', 'light-contrast'];
    const currentIndex = themes.indexOf(contrastTheme);
    const nextTheme = themes[(currentIndex + 1) % themes.length];
    setContrastTheme(nextTheme);
    soundFx.playChime('tap');
    triggerHaptic('tick');
    
    const themeNames = {
      'yellow-black': 'High Contrast Yellow on Black',
      'neon-dark': 'Neon Cyan on Dark',
      'white-black': 'White on Black',
      'light-contrast': 'Light High Contrast'
    };
    speakText(`Theme: ${themeNames[nextTheme]}`);
  };

  const cycleFontSize = (e) => {
    if (e) e.stopPropagation();
    const sizes = ['large', 'massive', 'ultra'];
    const nextSize = sizes[(sizes.indexOf(fontSize) + 1) % sizes.length];
    setFontSize(nextSize);
    soundFx.playChime('tap');
    triggerHaptic('tick');
    speakText(`Font size ${nextSize}`);
  };

  return (
    <div 
      className={`speaker-container theme-${contrastTheme} size-${fontSize}`} 
      onClick={toggleListening} 
      role="region"
      aria-label="Visually Impaired Mode. Tap anywhere to toggle voice recording."
    >
      <header className="speaker-header" onClick={(e) => e.stopPropagation()}>
        <button 
          onClick={() => {
            soundFx.playChime('tap');
            navigate('/');
          }} 
          className="accessible-btn back-btn" 
          aria-label="Go Back to Home"
        >
          ← BACK
        </button>
        
        <h2 className="header-title">VISUALLY IMPAIRED MODE</h2>

        <div className="header-actions">
          <button 
            onClick={cycleTheme} 
            className="accessible-btn icon-btn"
            aria-label={`Current Theme: ${contrastTheme}. Tap to change high-contrast display theme.`}
          >
            🎨 THEME
          </button>
          <button 
            onClick={cycleFontSize} 
            className="accessible-btn icon-btn"
            aria-label={`Current font size ${fontSize}. Tap to adjust font scale.`}
          >
            🔤 SIZE
          </button>
        </div>
      </header>

      <main className="speaker-content">
        <div className={`status-indicator ${isListening ? 'listening' : ''}`} aria-live="polite">
          <div className="mic-visualizer">
            <span className="mic-icon" aria-hidden="true">{isListening ? '🎙️' : '🎤'}</span>
            {isListening && (
              <div className="soundwave">
                <span></span>
                <span></span>
                <span></span>
                <span></span>
                <span></span>
              </div>
            )}
          </div>
          <p className="status-text">{status}</p>
        </div>
        
        <div className="transcript-display" aria-live="assertive" aria-atomic="true">
          {transcript || interimTranscript ? (
            <div className="text-content">
              <h1 className="live-transcript">{transcript}</h1>
              {interimTranscript && (
                <span className="interim-transcript">{interimTranscript}...</span>
              )}
            </div>
          ) : (
            <h1 className="placeholder-text">TAP SCREEN & SPEAK</h1>
          )}
        </div>
      </main>

      <footer className="control-bar" onClick={(e) => e.stopPropagation()}>
        <button 
          className={`accessible-btn main-mic-btn ${isListening ? 'active' : ''}`} 
          onClick={toggleListening}
          aria-label={isListening ? 'Stop Listening' : 'Start Speech Recognition'}
        >
          {isListening ? '⏹️ STOP LISTENING' : '🎤 TAP TO SPEAK'}
        </button>
        
        <button 
          className="accessible-btn speak-read-btn" 
          onClick={(e) => { e.stopPropagation(); speakCurrentTranscript(); }}
          aria-label="Read current text out loud"
        >
          🔊 READ ALOUD
        </button>

        <button 
          className="accessible-btn clear-text-btn" 
          onClick={clearTranscript}
          aria-label="Clear recorded text"
        >
          🗑️ CLEAR
        </button>
      </footer>
    </div>
  );
}

export default SpeakerMode;
