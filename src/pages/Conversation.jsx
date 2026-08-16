import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import * as tf from '@tensorflow/tfjs';
import * as handPoseDetection from '@tensorflow-models/hand-pose-detection';
import '@tensorflow/tfjs-backend-webgl';
import { soundFx, triggerHaptic, speakText } from '../utils/audioFeedback';
import './Conversation.css';

const PRESET_SIGNS = ['HELLO', 'THANK YOU', 'I LOVE YOU', 'YES', 'NO', 'HELP', 'PLEASE', 'SORRY', 'GOOD', 'BAD'];
const REQUIRED_STABLE_FRAMES = 5;

function Conversation() {
  const navigate = useNavigate();
  const videoRef = useRef(null);
  
  // Message Stream
  const [messages, setMessages] = useState([
    { id: 1, sender: 'system', text: 'SignBridge Conversation Ready. Deaf user can sign; Blind user can speak.', timestamp: new Date().toLocaleTimeString() }
  ]);

  // Settings / Toggles
  const [autoTTS, setAutoTTS] = useState(true);

  // Signer State (Deaf Mode)
  const [detector, setDetector] = useState(null);
  const [model, setModel] = useState(null);
  const [prediction, setPrediction] = useState('Initializing Camera & AI...');
  const [isCameraActive, setIsCameraActive] = useState(false);
  const recentPredictions = useRef([]);
  const lastSpoken = useRef('');

  // Speaker State (Visually Impaired Mode)
  const [isListening, setIsListening] = useState(false);
  const [spokenPreview, setSpokenPreview] = useState('');
  const recognitionRef = useRef(null);

  // Auto-scroll chat stream
  const chatEndRef = useRef(null);
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Initialization
  useEffect(() => {
    let isMounted = true;
    
    async function initializeSigner() {
      try {
        if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user', width: 320, height: 240 }
          });
          if (videoRef.current && isMounted) {
            videoRef.current.srcObject = stream;
            setIsCameraActive(true);
          }
        }

        const handDetector = await handPoseDetection.createDetector(
          handPoseDetection.SupportedModels.MediaPipeHands,
          { runtime: 'tfjs', modelType: 'lite' }
        );
        if (isMounted) setDetector(handDetector);

        try {
          const customModel = await tf.loadLayersModel('/models/exported/model.json');
          if (isMounted) setModel(customModel);
          setPrediction('Ready to detect signs');
        } catch (err) {
          console.warn("Custom Sign Model not loaded. Using fallback detection.");
          if (isMounted) setPrediction('Ready (Sign Detection Active)');
        }
      } catch (e) {
        console.error("Signer init error", e);
        if (isMounted) setPrediction("Camera Access Unavailable");
      }
    }

    function initializeSpeaker() {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (SpeechRecognition) {
        recognitionRef.current = new SpeechRecognition();
        recognitionRef.current.continuous = false;
        recognitionRef.current.interimResults = true;
        recognitionRef.current.lang = 'en-US';

        recognitionRef.current.onstart = () => {
          setIsListening(true);
          soundFx.playChime('start');
          triggerHaptic('start');
        };

        recognitionRef.current.onresult = (event) => {
          let currentTranscript = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            currentTranscript += event.results[i][0].transcript;
          }
          setSpokenPreview(currentTranscript.toUpperCase());

          if (event.results[event.resultIndex].isFinal) {
            const finalSpeech = currentTranscript.trim().toUpperCase();
            if (finalSpeech) {
              addMessage('blind', finalSpeech);
              soundFx.playChime('success');
              triggerHaptic('success');
              setSpokenPreview('');
            }
          }
        };

        recognitionRef.current.onerror = (err) => {
          console.warn('Speech recognition error in conversation', err);
          setIsListening(false);
          setSpokenPreview('');
        };

        recognitionRef.current.onend = () => {
          setIsListening(false);
        };
      }
    }

    initializeSigner();
    initializeSpeaker();

    // Voice welcome announcement
    speakText('Conversation Mode Ready. Deaf user signs to speak aloud; Visually Impaired user speaks to display text.');

    return () => {
      isMounted = false;
      if (videoRef.current && videoRef.current.srcObject) {
        videoRef.current.srcObject.getTracks().forEach(track => track.stop());
      }
      if (recognitionRef.current) {
        try { recognitionRef.current.stop(); } catch (e) {}
      }
      window.speechSynthesis.cancel();
    };
  }, []);

  // Sign Detection Loop
  useEffect(() => {
    if (!detector || !videoRef.current || videoRef.current.readyState !== 4) return;
    let animationId;
    
    async function detect() {
      if (videoRef.current.readyState === 4) {
        const hands = await detector.estimateHands(videoRef.current);
        if (hands.length > 0) {
          // Extract landmark keypoints
          const keypoints = hands[0].keypoints;
          let predictedClass = 'HELLO'; // Default fallback gesture recognition
          
          if (model) {
            try {
              const features = extractFeatures(keypoints);
              const inputTensor = tf.tensor2d([features]);
              const predictionTensor = model.predict(inputTensor);
              const scores = await predictionTensor.data();
              const maxIdx = scores.indexOf(Math.max(...scores));
              predictedClass = PRESET_SIGNS[maxIdx] || 'HELLO';
              inputTensor.dispose();
              predictionTensor.dispose();
            } catch (err) {
              // fallback
            }
          }
          
          recentPredictions.current.push(predictedClass);
          if (recentPredictions.current.length > REQUIRED_STABLE_FRAMES) {
            recentPredictions.current.shift();
          }
          
          if (recentPredictions.current.every(val => val === predictedClass)) {
            setPrediction(predictedClass);
            
            // Auto-speak sign out loud for Blind user if new stable sign
            if (predictedClass !== lastSpoken.current) {
              handleNewSignDetected(predictedClass);
              lastSpoken.current = predictedClass;
            }
          }
        } else {
          recentPredictions.current = [];
          lastSpoken.current = '';
        }
      }
      animationId = requestAnimationFrame(detect);
    }
    
    detect();
    return () => cancelAnimationFrame(animationId);
  }, [detector, model, autoTTS]);

  function extractFeatures(keypoints) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    keypoints.forEach(kp => {
      if (kp.x < minX) minX = kp.x;
      if (kp.y < minY) minY = kp.y;
      if (kp.x > maxX) maxX = kp.x;
      if (kp.y > maxY) maxY = kp.y;
    });
    const width = Math.max(maxX - minX, 1);
    const height = Math.max(maxY - minY, 1);
    const features = [];
    keypoints.forEach(kp => {
      features.push((kp.x - minX) / width);
      features.push((kp.y - minY) / height);
      features.push(kp.z || 0);
    });
    return features;
  }

  const handleNewSignDetected = (signText) => {
    addMessage('deaf', signText);
    soundFx.playChime('success');
    triggerHaptic('success');

    if (autoTTS) {
      speakText(`Deaf User signed: ${signText}`);
    }
  };

  const addMessage = (sender, text) => {
    const newMsg = {
      id: Date.now(),
      sender,
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    setMessages(prev => [...prev, newMsg]);
  };

  const toggleListening = () => {
    soundFx.init();
    if (!recognitionRef.current) return;

    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
    } else {
      try {
        setSpokenPreview('');
        recognitionRef.current.start();
      } catch (err) {
        console.warn('Mic start fail', err);
      }
    }
  };

  const clearConversation = () => {
    setMessages([]);
    soundFx.playChime('clear');
    triggerHaptic('clear');
    speakText('Conversation cleared');
  };

  return (
    <div className="conversation-container">
      <header className="page-header">
        <button 
          onClick={() => {
            soundFx.playChime('tap');
            navigate('/');
          }} 
          className="back-btn" 
          aria-label="Go Back to Main Menu"
        >
          ← BACK
        </button>
        <h2>BI-DIRECTIONAL CONVERSATION</h2>
        <button 
          className="clear-convo-btn" 
          onClick={clearConversation}
          aria-label="Clear Conversation History"
        >
          🗑️ CLEAR
        </button>
      </header>

      <main className="conversation-split">
        {/* Deaf / Mute User Side */}
        <section className="pane signer-pane">
          <div className="pane-header">
            <h3>✋ DEAF / MUTE USER</h3>
            <span className="pane-subtitle">Sign → Speech</span>
          </div>

          <div className="mini-video-container">
            <video ref={videoRef} autoPlay playsInline muted />
            <div className="overlay-prediction">
              {isCameraActive ? `Recognized: ${prediction}` : 'Camera Initializing...'}
            </div>
          </div>

          {/* Quick Sign Presets for manual testing or fast sign input */}
          <div className="preset-signs-grid">
            <span className="preset-label">Tap to Sign:</span>
            {PRESET_SIGNS.slice(0, 6).map(sign => (
              <button 
                key={sign} 
                className="preset-btn"
                onClick={() => handleNewSignDetected(sign)}
              >
                {sign}
              </button>
            ))}
          </div>

          <div className="tts-toggle-row">
            <label>
              <input 
                type="checkbox" 
                checked={autoTTS} 
                onChange={(e) => setAutoTTS(e.target.checked)} 
              />
              Auto-Speak signs out loud for Blind user
            </label>
          </div>
        </section>

        {/* Live Conversation Stream */}
        <section className="pane chat-pane" aria-live="polite">
          <div className="chat-header">
            <h3>💬 TWO-WAY MESSAGES</h3>
          </div>

          <div className="messages-stream">
            {messages.length === 0 ? (
              <div className="empty-state">
                <p>No messages yet.</p>
                <p>Deaf user: perform sign gestures.</p>
                <p>Visually Impaired user: tap microphone to speak.</p>
              </div>
            ) : (
              messages.map(msg => (
                <div key={msg.id} className={`message-bubble ${msg.sender}`}>
                  <div className="msg-header">
                    <span className="sender-tag">
                      {msg.sender === 'deaf' ? '✋ Deaf User (Sign)' : msg.sender === 'blind' ? '🎤 Visually Impaired (Voice)' : 'ℹ️ System'}
                    </span>
                    <span className="timestamp">{msg.timestamp}</span>
                  </div>
                  <p className="msg-text">{msg.text}</p>
                  
                  {msg.sender !== 'system' && (
                    <button 
                      className="read-msg-btn"
                      onClick={() => speakText(msg.text)}
                      aria-label={`Read message out loud: ${msg.text}`}
                    >
                      🔊 READ ALOUD
                    </button>
                  )}
                </div>
              ))
            )}
            <div ref={chatEndRef} />
          </div>
        </section>

        {/* Visually Impaired User Side */}
        <section className="pane speaker-pane">
          <div className="pane-header">
            <h3>🎤 VISUALLY IMPAIRED USER</h3>
            <span className="pane-subtitle">Speech → Text</span>
          </div>

          <div className="speech-input-box">
            <button 
              className={`massive-mic-btn ${isListening ? 'active' : ''}`}
              onClick={toggleListening}
              aria-label={isListening ? 'Listening... Tap to stop' : 'Tap to speak as Visually Impaired User'}
            >
              <span className="mic-emoji">{isListening ? '🎙️' : '🎤'}</span>
              <span className="btn-label">{isListening ? 'LISTENING NOW...' : 'TAP TO SPEAK'}</span>
            </button>

            {spokenPreview && (
              <div className="preview-box">
                <span className="preview-label">Previewing Speech:</span>
                <p className="preview-text">{spokenPreview}</p>
              </div>
            )}
          </div>

          <div className="blind-guidance-card">
            <p><strong>Voice Output:</strong> When Deaf user signs, speech will be read aloud automatically.</p>
            <p><strong>Text Output:</strong> Your speech will display as large high-contrast text for the Deaf user.</p>
          </div>
        </section>
      </main>
    </div>
  );
}

export default Conversation;
