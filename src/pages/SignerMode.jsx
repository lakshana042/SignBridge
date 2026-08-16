import { useRef, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as tf from '@tensorflow/tfjs';
import * as handPoseDetection from '@tensorflow-models/hand-pose-detection';
import '@tensorflow/tfjs-backend-webgl';
import './SignerMode.css';

const CLASSES = ['HELLO', 'THANK YOU', 'I LOVE YOU', 'YES', 'NO', 'HELP', 'PLEASE', 'SORRY', 'GOOD', 'BAD', 'WHAT', 'WHO', 'WHERE', 'WHEN', 'WHY'];
const CONFIDENCE_THRESHOLD = 0.7;
const REQUIRED_STABLE_FRAMES = 5;

function SignerMode() {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const navigate = useNavigate();
  
  const [model, setModel] = useState(null);
  const [detector, setDetector] = useState(null);
  const [prediction, setPrediction] = useState('Initializing...');
  const [confidence, setConfidence] = useState(0);
  const [lastSpoken, setLastSpoken] = useState('');
  
  const recentPredictions = useRef([]);

  useEffect(() => {
    let isMounted = true;
    
    async function setupCamera() {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user', width: 640, height: 480 }
          });
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            return new Promise((resolve) => {
              videoRef.current.onloadedmetadata = () => {
                resolve(videoRef.current);
              };
            });
          }
        } catch (e) {
          console.error("Camera access denied or unavailable", e);
          if (isMounted) setPrediction("Camera Access Denied");
        }
      }
    }

    async function loadModels() {
      try {
        // Load hand pose detection model
        const detectorConfig = {
          runtime: 'tfjs',
          modelType: 'lite'
        };
        const handDetector = await handPoseDetection.createDetector(
          handPoseDetection.SupportedModels.MediaPipeHands,
          detectorConfig
        );
        if (isMounted) setDetector(handDetector);

        // Load custom trained sign model
        try {
          const customModel = await tf.loadLayersModel('/models/exported/model.json');
          if (isMounted) setModel(customModel);
          if (isMounted) setPrediction('Ready');
        } catch (err) {
          console.warn("Could not load custom model.", err);
          if (isMounted) setPrediction('SIGN MODEL NOT AVAILABLE');
        }
      } catch (e) {
        console.error("Error loading models", e);
        if (isMounted) setPrediction("Error loading models");
      }
    }

    async function initialize() {
      await setupCamera();
      await loadModels();
    }
    
    initialize();

    return () => {
      isMounted = false;
      if (videoRef.current && videoRef.current.srcObject) {
        videoRef.current.srcObject.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  useEffect(() => {
    if (!detector || !videoRef.current || videoRef.current.readyState !== 4) return;
    
    let animationId;
    
    async function renderPredict() {
      if (videoRef.current.readyState === 4) {
        const hands = await detector.estimateHands(videoRef.current);
        
        if (canvasRef.current) {
          const ctx = canvasRef.current.getContext('2d');
          ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
          
          if (hands.length > 0) {
            const hand = hands[0];
            drawHand(hand.keypoints, ctx);
            
            if (model) {
               const features = extractFeatures(hand.keypoints);
               const inputTensor = tf.tensor2d([features]);
               const predictionTensor = model.predict(inputTensor);
               const scores = await predictionTensor.data();
               
               const maxScoreIndex = scores.indexOf(Math.max(...scores));
               const maxScore = scores[maxScoreIndex];
               
               handlePrediction(maxScoreIndex, maxScore);
               
               inputTensor.dispose();
               predictionTensor.dispose();
            }
          } else {
            setConfidence(0);
            recentPredictions.current = [];
            if (model) setPrediction("Ready");
          }
        }
      }
      animationId = requestAnimationFrame(renderPredict);
    }
    
    renderPredict();
    
    return () => {
      cancelAnimationFrame(animationId);
    };
  }, [detector, model]);

  // Handle Text-To-Speech properly to prevent repeated spam
  useEffect(() => {
    if (
      prediction && 
      prediction !== "Sign not recognized" && 
      prediction !== "SIGN MODEL NOT AVAILABLE" && 
      prediction !== "Initializing..." && 
      prediction !== "Ready"
    ) {
      if (prediction !== lastSpoken) {
        speakText(prediction);
        setLastSpoken(prediction);
      }
    }
  }, [prediction, lastSpoken]);

  function drawHand(keypoints, ctx) {
    ctx.fillStyle = "red";
    for (let i = 0; i < keypoints.length; i++) {
      const x = keypoints[i].x;
      const y = keypoints[i].y;
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, 2 * Math.PI);
      ctx.fill();
    }
  }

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

  function handlePrediction(index, score) {
    if (score >= CONFIDENCE_THRESHOLD) {
      const predictedClass = CLASSES[index];
      
      // Temporal smoothing
      recentPredictions.current.push(predictedClass);
      if (recentPredictions.current.length > REQUIRED_STABLE_FRAMES) {
        recentPredictions.current.shift();
      }
      
      const allMatch = recentPredictions.current.every(val => val === predictedClass);
      
      if (allMatch && recentPredictions.current.length === REQUIRED_STABLE_FRAMES) {
        setPrediction(predictedClass);
        setConfidence(score);
      }
    } else {
      setPrediction("Sign not recognized");
      setConfidence(0);
    }
  }

  const speakText = (text = prediction) => {
    if (!text || text === "Sign not recognized" || text === "SIGN MODEL NOT AVAILABLE" || text.includes("Initializing") || text === "Ready") return;
    
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    window.speechSynthesis.speak(utterance);
  };

  return (
    <div className="signer-container">
      <header className="page-header">
        <button onClick={() => navigate('/')} className="back-btn" aria-label="Go Back">← BACK</button>
        <h2>SIGNER MODE</h2>
      </header>

      <main className="camera-section">
        <div className="video-container">
          <video 
            ref={videoRef} 
            autoPlay 
            playsInline 
            muted 
            width="640" 
            height="480"
          />
          <canvas 
            ref={canvasRef}
            width="640" 
            height="480"
            className="landmarks-canvas"
          />
        </div>

        <div className="prediction-box">
          <p className="prediction-label">Recognized Sign</p>
          <h1 className="prediction-text">{prediction}</h1>
          {confidence > 0 && prediction !== 'SIGN MODEL NOT AVAILABLE' && prediction !== 'Sign not recognized' && (
            <p className="confidence">Confidence: {(confidence * 100).toFixed(0)}%</p>
          )}
          {prediction === 'SIGN MODEL NOT AVAILABLE' && (
             <button className="action-btn" onClick={() => window.location.reload()} style={{marginTop: '1rem'}}>
               RETRY MODEL LOAD
             </button>
          )}
        </div>

        <div className="controls">
          <button className="action-btn speak-btn" onClick={() => speakText()} aria-label="Speak recognized sign">
            🔊 SPEAK
          </button>
          <button className="action-btn clear-btn" onClick={() => {
            setPrediction('Ready');
            setLastSpoken('');
          }} aria-label="Clear text">
            CLEAR
          </button>
        </div>
      </main>
    </div>
  );
}

export default SignerMode;
