import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import * as tf from '@tensorflow/tfjs';
import * as handPoseDetection from '@tensorflow-models/hand-pose-detection';
import '@tensorflow/tfjs-backend-webgl';
import './CustomTrainer.css';

const SAMPLES_NEEDED = 40;

function CustomTrainer() {
  const navigate = useNavigate();
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  
  // Hand detector and state
  const [detector, setDetector] = useState(null);
  const [detectorState, setDetectorState] = useState('Initializing Hand Detector...');
  
  // User custom signs and dataset
  const [classes, setClasses] = useState([]);
  const [dataset, setDataset] = useState([]); // [{ className: 'HELLO', features: [...] }]
  const [newClassName, setNewClassName] = useState('');
  
  // Recording state
  const [recordingClass, setRecordingClass] = useState(null);
  const [recordedCount, setRecordedCount] = useState(0);
  const isRecording = useRef(false);
  const recordingClassRef = useRef(null);
  const collectedSamplesRef = useRef([]);

  // Training state
  const [trainingLogs, setTrainingLogs] = useState([]);
  const [isTraining, setIsTraining] = useState(false);
  const [trainingSuccess, setTrainingSuccess] = useState(false);
  const [useCustomModel, setUseCustomModel] = useState(false);

  // Load custom signs and dataset from localStorage
  useEffect(() => {
    const savedClasses = localStorage.getItem('custom_classes');
    if (savedClasses) {
      setClasses(JSON.parse(savedClasses));
    } else {
      // Start with empty to let the user define everything, satisfying "delete the signs present now"
      setClasses([]);
    }

    const savedDataset = localStorage.getItem('custom_dataset');
    if (savedDataset) {
      setDataset(JSON.parse(savedDataset));
    }

    const savedUseCustom = localStorage.getItem('use_custom_model');
    setUseCustomModel(savedUseCustom === 'true');
  }, []);

  // Sync classes to localStorage
  const saveClasses = (newClasses) => {
    setClasses(newClasses);
    localStorage.setItem('custom_classes', JSON.stringify(newClasses));
  };

  // Sync dataset to localStorage
  const saveDataset = (newDataset) => {
    setDataset(newDataset);
    localStorage.setItem('custom_dataset', JSON.stringify(newDataset));
  };

  // Setup webcam and MediaPipe Hands detector
  useEffect(() => {
    let isMounted = true;
    let streamInstance = null;

    async function setupCamera() {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user', width: 640, height: 480 }
          });
          streamInstance = stream;
          if (videoRef.current && isMounted) {
            videoRef.current.srcObject = stream;
            await new Promise((resolve) => {
              videoRef.current.onloadedmetadata = () => resolve(videoRef.current);
            });
          }
        } catch (e) {
          console.error("Camera access failed", e);
          if (isMounted) setDetectorState("Webcam connection failed.");
        }
      }
    }

    async function initDetector() {
      try {
        const detectorConfig = {
          runtime: 'tfjs',
          modelType: 'lite'
        };
        const handDetector = await handPoseDetection.createDetector(
          handPoseDetection.SupportedModels.MediaPipeHands,
          detectorConfig
        );
        if (isMounted) {
          setDetector(handDetector);
          setDetectorState("Camera & Hand Detector Ready");
        }
      } catch (e) {
        console.error("Failed to initialize hand detector", e);
        if (isMounted) setDetectorState("Failed to load MediaPipe Hands detector.");
      }
    }

    async function run() {
      await setupCamera();
      await initDetector();
    }

    run();

    return () => {
      isMounted = false;
      if (streamInstance) {
        streamInstance.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  // Drawing and landmark detection/recording loop
  useEffect(() => {
    if (!detector || !videoRef.current) return;
    let animationId;

    async function detectFrame() {
      if (videoRef.current && videoRef.current.readyState === 4) {
        const hands = await detector.estimateHands(videoRef.current);
        
        if (canvasRef.current) {
          const ctx = canvasRef.current.getContext('2d');
          ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);

          if (hands.length > 0) {
            const hand = hands[0];
            drawHand(hand.keypoints, ctx);

            // If recording is active and we have a hand
            if (isRecording.current && recordingClassRef.current) {
              const features = extractFeatures(hand.keypoints);
              collectedSamplesRef.current.push({
                className: recordingClassRef.current,
                features: features
              });
              
              const currentCount = collectedSamplesRef.current.length;
              setRecordedCount(currentCount);
              playBeep(600 + currentCount * 10, 0.03);

              if (currentCount >= SAMPLES_NEEDED) {
                // Done recording samples for this class
                stopRecording(true);
              }
            }
          }
        }
      }
      animationId = requestAnimationFrame(detectFrame);
    }

    detectFrame();

    return () => {
      cancelAnimationFrame(animationId);
    };
  }, [detector]);

  // Audio feedback helper
  const playBeep = (freq = 440, duration = 0.1) => {
    try {
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const oscillator = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();
      oscillator.connect(gainNode);
      gainNode.connect(audioCtx.destination);
      oscillator.frequency.value = freq;
      gainNode.gain.setValueAtTime(0.05, audioCtx.currentTime);
      oscillator.start();
      oscillator.stop(audioCtx.currentTime + duration);
    } catch (e) {
      // ignore
    }
  };

  const drawHand = (keypoints, ctx) => {
    ctx.fillStyle = "var(--accent)";
    ctx.strokeStyle = "var(--primary)";
    ctx.lineWidth = 2;

    // Draw joints/bones
    const connections = [
      [0, 1], [1, 2], [2, 3], [3, 4], // Thumb
      [0, 5], [5, 6], [6, 7], [7, 8], // Index
      [9, 10], [10, 11], [11, 12],     // Middle joint helper
      [0, 17], [17, 18], [18, 19], [19, 20], // Pinky
      [5, 9], [9, 13], [13, 17] // Palm connections
    ];
    // Add missing middle/ring main palm joints
    connections.push([0, 13], [13, 14], [14, 15], [15, 16]);

    connections.forEach(([start, end]) => {
      const kpStart = keypoints[start];
      const kpEnd = keypoints[end];
      if (kpStart && kpEnd) {
        ctx.beginPath();
        ctx.moveTo(kpStart.x, kpStart.y);
        ctx.lineTo(kpEnd.x, kpEnd.y);
        ctx.stroke();
      }
    });

    // Draw landmark points
    for (let i = 0; i < keypoints.length; i++) {
      const { x, y } = keypoints[i];
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, 2 * Math.PI);
      ctx.fill();
    }
  };

  const extractFeatures = (keypoints) => {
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
  };

  // Sign Management Actions
  const handleAddClass = (e) => {
    e.preventDefault();
    const formattedName = newClassName.trim().toUpperCase();
    if (!formattedName) return;
    if (classes.includes(formattedName)) {
      alert("Sign name already exists.");
      return;
    }
    const updatedClasses = [...classes, formattedName];
    saveClasses(updatedClasses);
    setNewClassName('');
    playBeep(880, 0.1);
  };

  const handleDeleteClass = (className) => {
    if (window.confirm(`Are you sure you want to delete sign "${className}" and all its samples?`)) {
      const updatedClasses = classes.filter(c => c !== className);
      saveClasses(updatedClasses);

      // Filter out samples from dataset
      const updatedDataset = dataset.filter(s => s.className !== className);
      saveDataset(updatedDataset);
      playBeep(300, 0.15);
    }
  };

  const handleClearAll = () => {
    if (window.confirm("Are you sure you want to delete ALL signs and reset? This will also clear the custom trained model.")) {
      saveClasses([]);
      saveDataset([]);
      localStorage.removeItem('use_custom_model');
      setUseCustomModel(false);
      setTrainingSuccess(false);
      
      // Attempt to clear from IndexedDB
      tf.io.removeModel('indexeddb://custom-sign-model')
        .then(() => console.log("Removed custom model from IndexedDB"))
        .catch(err => console.warn("No IndexedDB model to delete", err));
      
      playBeep(200, 0.3);
    }
  };

  // Sample Recording Actions
  const startRecording = (className) => {
    if (isRecording.current) return;
    
    // Clear old samples for this class from the state/dataset
    const filteredDataset = dataset.filter(s => s.className !== className);
    setDataset(filteredDataset);

    collectedSamplesRef.current = [];
    setRecordedCount(0);
    setRecordingClass(className);
    recordingClassRef.current = className;
    isRecording.current = true;
    
    playBeep(440, 0.2);
  };

  const stopRecording = (success = false) => {
    if (!isRecording.current) return;

    isRecording.current = false;
    const finalSamples = collectedSamplesRef.current;
    
    if (success && finalSamples.length >= SAMPLES_NEEDED) {
      // Append these new samples to the dataset
      const updatedDataset = [
        ...dataset.filter(s => s.className !== recordingClassRef.current),
        ...finalSamples
      ];
      saveDataset(updatedDataset);
      playBeep(880, 0.3);
    } else {
      playBeep(220, 0.2);
    }

    setRecordingClass(null);
    recordingClassRef.current = null;
  };

  // Training Action
  const handleTrainModel = async () => {
    if (classes.length < 2) {
      alert("You need at least 2 signs to train the classification model.");
      return;
    }
    
    // Verify each class has enough samples
    for (let c of classes) {
      const count = dataset.filter(s => s.className === c).length;
      if (count < 10) {
        alert(`Please record samples for "${c}" first (need at least 10 samples, current is ${count}).`);
        return;
      }
    }

    setIsTraining(true);
    setTrainingLogs(["Preparing training data...", `Total classes: ${classes.length}`, `Total samples: ${dataset.length}`]);
    setTrainingSuccess(false);

    try {
      // 1. Prepare Tensors
      const xData = dataset.map(d => d.features);
      // Map class name to label index
      const yData = dataset.map(d => classes.indexOf(d.className));

      const xs = tf.tensor2d(xData);
      const ys = tf.oneHot(tf.tensor1d(yData, 'int32'), classes.length);

      // 2. Build Sequential Model
      const model = tf.sequential();
      model.add(tf.layers.dense({ inputShape: [63], units: 64, activation: 'relu' }));
      model.add(tf.layers.dropout({ rate: 0.1 }));
      model.add(tf.layers.dense({ units: 32, activation: 'relu' }));
      model.add(tf.layers.dense({ units: classes.length, activation: 'softmax' }));

      model.compile({
        optimizer: tf.train.adam(0.005),
        loss: 'categoricalCrossentropy',
        metrics: ['accuracy']
      });

      // 3. Train
      await model.fit(xs, ys, {
        epochs: 50,
        batchSize: 16,
        shuffle: true,
        callbacks: {
          onEpochEnd: (epoch, logs) => {
            if ((epoch + 1) % 5 === 0 || epoch === 0) {
              setTrainingLogs(prev => [
                ...prev,
                `Epoch ${epoch + 1}/50 | Loss: ${logs.loss.toFixed(4)} | Acc: ${(logs.acc * 100).toFixed(1)}%`
              ]);
            }
          }
        }
      });

      // 4. Save model to IndexedDB
      setTrainingLogs(prev => [...prev, "Saving model to browser memory (IndexedDB)..."]);
      await model.save('indexeddb://custom-sign-model');

      // Dispose Tensors
      xs.dispose();
      ys.dispose();
      model.dispose();

      setTrainingLogs(prev => [...prev, "Training Complete! Model loaded successfully."]);
      setTrainingSuccess(true);
      
      // Auto enable custom model
      localStorage.setItem('use_custom_model', 'true');
      setUseCustomModel(true);
      playBeep(1000, 0.4);
    } catch (e) {
      console.error("Training failed", e);
      setTrainingLogs(prev => [...prev, `Error: ${e.message}`]);
      setIsTraining(false);
    } finally {
      setIsTraining(false);
    }
  };

  const toggleCustomModel = (checked) => {
    setUseCustomModel(checked);
    localStorage.setItem('use_custom_model', checked ? 'true' : 'false');
  };

  return (
    <div className="trainer-container">
      <header className="page-header">
        <button onClick={() => navigate('/')} className="back-btn" aria-label="Go Back">← BACK</button>
        <h2>CUSTOM SIGN MANAGER & TRAINER</h2>
      </header>

      <main className="trainer-grid">
        {/* Left Side: Sign Management List */}
        <section className="trainer-card sign-manager">
          <div className="card-header">
            <h3>Manage Signs</h3>
            {classes.length > 0 && (
              <button className="text-danger-btn" onClick={handleClearAll}>
                Clear All
              </button>
            )}
          </div>
          
          <form onSubmit={handleAddClass} className="add-sign-form">
            <input 
              type="text" 
              placeholder="e.g. HELLO, OK, HELP"
              value={newClassName}
              onChange={(e) => setNewClassName(e.target.value)}
              disabled={isRecording.current || isTraining}
            />
            <button type="submit" className="action-btn" disabled={isRecording.current || isTraining}>
              + ADD
            </button>
          </form>

          {classes.length === 0 ? (
            <p className="empty-message">No custom signs defined yet. Add a sign name above to begin capturing.</p>
          ) : (
            <div className="sign-list">
              {classes.map((cls) => {
                const sampleCount = dataset.filter(s => s.className === cls).length;
                return (
                  <div key={cls} className={`sign-item ${recordingClass === cls ? 'recording' : ''}`}>
                    <div className="sign-info">
                      <span className="sign-name">{cls}</span>
                      <span className="sign-count">{sampleCount} / {SAMPLES_NEEDED} samples</span>
                    </div>
                    <div className="sign-actions">
                      <button 
                        className={`action-btn ${recordingClass === cls ? 'recording-btn' : 'record-btn'}`}
                        onClick={() => {
                          if (recordingClass === cls) {
                            stopRecording(false);
                          } else {
                            startRecording(cls);
                          }
                        }}
                        disabled={(recordingClass && recordingClass !== cls) || isTraining}
                      >
                        {recordingClass === cls ? '⏹ STOP' : '⏺ REC'}
                      </button>
                      <button 
                        className="delete-icon-btn" 
                        onClick={() => handleDeleteClass(cls)}
                        disabled={isRecording.current || isTraining}
                        aria-label="Delete Sign"
                      >
                        🗑️
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Center: Camera Feed */}
        <section className="trainer-card camera-feed">
          <h3>Webcam Hand Capture</h3>
          <p className="detector-state">{detectorState}</p>
          
          <div className="video-wrapper">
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
              className="landmarks-overlay"
            />
            {recordingClass && (
              <div className="recording-overlay">
                <div className="pulse-dot"></div>
                Recording "{recordingClass}": {recordedCount} / {SAMPLES_NEEDED}
                <div className="progress-bar-container">
                  <div 
                    className="progress-bar-fill" 
                    style={{ width: `${(recordedCount / SAMPLES_NEEDED) * 100}%` }}
                  ></div>
                </div>
              </div>
            )}
          </div>
          <p className="instructions">
            Instructions: Add a sign, click <strong>REC</strong>, then make the sign gesture with your hand in front of the webcam. Move your hand slightly to capture different angles. Recording will stop automatically at {SAMPLES_NEEDED} samples.
          </p>
        </section>

        {/* Right Side: Training Controls */}
        <section className="trainer-card training-panel">
          <h3>Neural Network Training</h3>
          
          <div className="training-controls">
            <label className="toggle-label">
              <input 
                type="checkbox" 
                checked={useCustomModel} 
                onChange={(e) => toggleCustomModel(e.target.checked)} 
                disabled={!trainingSuccess && !localStorage.getItem('use_custom_model')}
              />
              Enable Custom Model Mode
            </label>

            <button 
              className="action-btn train-btn"
              onClick={handleTrainModel}
              disabled={classes.length < 2 || isTraining || isRecording.current}
            >
              {isTraining ? 'Training...' : '⚡ TRAIN MODEL'}
            </button>
          </div>

          <div className="terminal-logs">
            <div className="terminal-header">
              <span>Training Output Logs</span>
            </div>
            <div className="logs-content">
              {trainingLogs.map((log, idx) => (
                <div key={idx} className="log-line">{log}</div>
              ))}
              {trainingLogs.length === 0 && <span className="placeholder-log">Ready to train...</span>}
            </div>
          </div>

          {trainingSuccess && (
            <div className="success-banner">
              🎉 Custom model successfully trained and saved! Go to Signer Mode to try it out.
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

export default CustomTrainer;
