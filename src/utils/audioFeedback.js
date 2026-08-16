// Web Audio API & Haptic Feedback Utility for Accessibility

class SoundFeedback {
  constructor() {
    this.audioCtx = null;
  }

  init() {
    if (!this.audioCtx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) {
        this.audioCtx = new AudioContext();
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
  }

  playTone(freq = 440, type = 'sine', duration = 0.15, gainVal = 0.15) {
    try {
      this.init();
      if (!this.audioCtx) return;

      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, this.audioCtx.currentTime);

      gain.gain.setValueAtTime(gainVal, this.audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, this.audioCtx.currentTime + duration);

      osc.connect(gain);
      gain.connect(this.audioCtx.destination);

      osc.start();
      osc.stop(this.audioCtx.currentTime + duration);
    } catch (e) {
      console.warn('Audio feedback error', e);
    }
  }

  playChime(kind = 'start') {
    switch (kind) {
      case 'start':
        // Ascending double tone
        this.playTone(440, 'sine', 0.1, 0.2);
        setTimeout(() => this.playTone(880, 'sine', 0.15, 0.2), 100);
        break;
      case 'success':
        // High pleasant pitch chime
        this.playTone(523.25, 'triangle', 0.1, 0.2); // C5
        setTimeout(() => this.playTone(659.25, 'triangle', 0.1, 0.2), 90); // E5
        setTimeout(() => this.playTone(783.99, 'triangle', 0.2, 0.25), 180); // G5
        break;
      case 'error':
        // Low double buzz
        this.playTone(180, 'sawtooth', 0.15, 0.2);
        setTimeout(() => this.playTone(140, 'sawtooth', 0.2, 0.2), 120);
        break;
      case 'tap':
        this.playTone(600, 'sine', 0.05, 0.1);
        break;
      case 'clear':
        this.playTone(350, 'sine', 0.1, 0.15);
        setTimeout(() => this.playTone(250, 'sine', 0.15, 0.15), 90);
        break;
      default:
        this.playTone(440, 'sine', 0.1, 0.15);
    }
  }
}

export const soundFx = new SoundFeedback();

export function triggerHaptic(type = 'start') {
  if (!navigator.vibrate) return;

  try {
    switch (type) {
      case 'start':
        navigator.vibrate(60); // Single medium pulse
        break;
      case 'success':
        navigator.vibrate([100, 50, 100]); // Sent pattern
        break;
      case 'error':
        navigator.vibrate([50, 50, 50, 50, 100]); // Rapid warning pulses
        break;
      case 'clear':
        navigator.vibrate(150); // Heavy pulse
        break;
      case 'tick':
        navigator.vibrate(25); // Subtle tap
        break;
      default:
        navigator.vibrate(50);
    }
  } catch (e) {
    console.warn('Vibration API error', e);
  }
}

export function speakText(text, options = {}) {
  if (!text || !('speechSynthesis' in window)) return;

  const {
    rate = parseFloat(localStorage.getItem('sb_speech_rate') || '1.0'),
    pitch = 1.0,
    onEnd = () => {}
  } = options;

  window.speechSynthesis.cancel(); // Stop any pending speech

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-US';
  utterance.rate = rate;
  utterance.pitch = pitch;

  utterance.onend = onEnd;
  utterance.onerror = (e) => {
    console.warn('SpeechSynthesis error', e);
    onEnd();
  };

  window.speechSynthesis.speak(utterance);
}
