import { useEffect, useRef, useState } from 'react';
import { Pose, Results } from '@mediapipe/pose';
import { Camera } from '@mediapipe/camera_utils';
import { drawConnectors, drawLandmarks } from '@mediapipe/drawing_utils';
import { POSE_CONNECTIONS } from '@mediapipe/pose';

interface SessionData {
  deltas: number[];
  avgDelta: number;
  maxDelta: number;
}

export function PoseAuditor() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const poseRef = useRef<Pose | null>(null);
  const cameraRef = useRef<Camera | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentAngle, setCurrentAngle] = useState<number | null>(null);
  const [currentDelta, setCurrentDelta] = useState<number | null>(null);
  const [showGhost, setShowGhost] = useState(false);
  const [showDeviation, setShowDeviation] = useState(false);
  
  const [isSessionActive, setIsSessionActive] = useState(false);
  const [sessionTime, setSessionTime] = useState(0);
  const [sessionData, setSessionData] = useState<SessionData | null>(null);
  const sessionDeltasRef = useRef<number[]>([]);
  const sessionStartRef = useRef<number | null>(null);

  const BENCHMARK_ANGLE = 90;
  const DEVIATION_THRESHOLD = 15;

  // Calculate angle between three points using vectors
  const calculateAngle = (p1: { x: number; y: number }, p2: { x: number; y: number }, p3: { x: number; y: number }): number => {
    const v1 = { x: p1.x - p2.x, y: p1.y - p2.y };
    const v2 = { x: p3.x - p2.x, y: p3.y - p2.y };

    const dot = v1.x * v2.x + v1.y * v2.y;
    const mag1 = Math.sqrt(v1.x * v1.x + v1.y * v1.y);
    const mag2 = Math.sqrt(v2.x * v2.x + v2.y * v2.y);

    const cosAngle = dot / (mag1 * mag2);
    const angleRad = Math.acos(Math.max(-1, Math.min(1, cosAngle)));
    return (angleRad * 180) / Math.PI;
  };

  // Draw ghost benchmark arm
  const drawGhost = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    // Position ghost in upper right area
    const shoulderX = width * 0.7;
    const shoulderY = height * 0.3;
    const armLength = 80;

    // Calculate elbow position (vertical down)
    const elbowX = shoulderX;
    const elbowY = shoulderY + armLength;

    // Calculate wrist position at 90 degrees (horizontal)
    const wristX = elbowX + armLength;
    const wristY = elbowY;

    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.lineWidth = 4;

    // Draw shoulder to elbow
    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY);
    ctx.lineTo(elbowX, elbowY);
    ctx.stroke();

    // Draw elbow to wrist
    ctx.beginPath();
    ctx.moveTo(elbowX, elbowY);
    ctx.lineTo(wristX, wristY);
    ctx.stroke();

    // Draw joints
    ctx.beginPath();
    ctx.arc(shoulderX, shoulderY, 6, 0, 2 * Math.PI);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(elbowX, elbowY, 8, 0, 2 * Math.PI);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(wristX, wristY, 6, 0, 2 * Math.PI);
    ctx.fill();

    // Draw angle text
    ctx.font = '16px monospace';
    ctx.fillText('90°', elbowX + 15, elbowY - 10);

    ctx.restore();
  };

  const onResults = (results: Results) => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clear canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw ghost if enabled
    if (showGhost) {
      drawGhost(ctx, canvas.width, canvas.height);
    }

    // Draw pose landmarks
    if (results.poseLandmarks) {
      // Draw skeleton connections in cyan
      drawConnectors(ctx, results.poseLandmarks, POSE_CONNECTIONS, {
        color: '#06b6d4',
        lineWidth: 3,
      });

      // Draw landmarks in cyan
      drawLandmarks(ctx, results.poseLandmarks, {
        color: '#06b6d4',
        fillColor: '#22d3ee',
        lineWidth: 2,
        radius: 4,
      });

      // Calculate right elbow angle
      const shoulder = results.poseLandmarks[12]; // Right shoulder
      const elbow = results.poseLandmarks[14]; // Right elbow
      const wrist = results.poseLandmarks[16]; // Right wrist

      if (shoulder && elbow && wrist) {
        const angle = calculateAngle(
          { x: shoulder.x * canvas.width, y: shoulder.y * canvas.height },
          { x: elbow.x * canvas.width, y: elbow.y * canvas.height },
          { x: wrist.x * canvas.width, y: wrist.y * canvas.height }
        );

        const delta = Math.abs(angle - BENCHMARK_ANGLE);
        
        setCurrentAngle(angle);
        setCurrentDelta(delta);
        setShowDeviation(delta > DEVIATION_THRESHOLD);

        // Record delta during session
        if (isSessionActive && sessionStartRef.current) {
          const elapsed = (Date.now() - sessionStartRef.current) / 1000;
          if (elapsed <= 10) {
            sessionDeltasRef.current.push(delta);
            setSessionTime(elapsed);
          } else {
            // End session
            endSession();
          }
        }

        // Draw angle on canvas
        ctx.save();
        ctx.font = '20px monospace';
        ctx.fillStyle = delta > DEVIATION_THRESHOLD ? '#ef4444' : '#22d3ee';
        ctx.fillText(
          `${angle.toFixed(1)}°`,
          elbow.x * canvas.width + 20,
          elbow.y * canvas.height - 10
        );
        ctx.restore();
      }
    }
  };

  const startSession = () => {
    sessionDeltasRef.current = [];
    sessionStartRef.current = Date.now();
    setIsSessionActive(true);
    setSessionTime(0);
    setSessionData(null);
  };

  const endSession = () => {
    const deltas = sessionDeltasRef.current;
    const avgDelta = deltas.length > 0
      ? deltas.reduce((a, b) => a + b, 0) / deltas.length
      : 0;
    const maxDelta = deltas.length > 0 ? Math.max(...deltas) : 0;

    setSessionData({
      deltas,
      avgDelta,
      maxDelta,
    });
    setIsSessionActive(false);
    sessionStartRef.current = null;
  };

  const initializePose = async () => {
    if (!videoRef.current) return;

    try {
      // Request camera access first
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 1280, height: 720 }
      });
      
      // Set the stream to video element
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      // Initialize MediaPipe Pose
      const pose = new Pose({
        locateFile: (file) => {
          return `https://cdn.jsdelivr.net/npm/@mediapipe/pose/${file}`;
        },
      });

      pose.setOptions({
        modelComplexity: 1,
        smoothLandmarks: true,
        enableSegmentation: false,
        minDetectionConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });

      pose.onResults(onResults);
      poseRef.current = pose;

      // Initialize camera
      const camera = new Camera(videoRef.current, {
        onFrame: async () => {
          if (videoRef.current && poseRef.current) {
            await poseRef.current.send({ image: videoRef.current });
          }
        },
        width: 1280,
        height: 720,
      });

      await camera.start();
      cameraRef.current = camera;
      setIsLoading(false);
      setError(null);
    } catch (err: any) {
      console.error('Error initializing pose detection:', err);
      
      let errorMessage = 'Unable to access camera.';
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        errorMessage = 'Camera access denied. Please allow camera permissions and try again.';
      } else if (err.name === 'NotFoundError') {
        errorMessage = 'No camera found. Please connect a camera and try again.';
      } else if (err.name === 'NotReadableError') {
        errorMessage = 'Camera is already in use by another application.';
      }
      
      setError(errorMessage);
      setIsLoading(false);
    }
  };

  const retryCamera = () => {
    setError(null);
    setIsLoading(true);
    initializePose();
  };

  useEffect(() => {
    initializePose();

    return () => {
      // Cleanup
      if (cameraRef.current) {
        cameraRef.current.stop();
      }
      if (poseRef.current) {
        poseRef.current.close();
      }
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, []);

  return (
    <div className="min-h-screen bg-slate-900 text-cyan-400 p-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-5xl font-mono mb-2 text-cyan-300">
            GHOSTRIDE
          </h1>
          <p className="text-cyan-600 font-mono text-sm">
            Real-time Sports Posture Auditor
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Video Feed */}
          <div className="lg:col-span-2">
            <div className="relative bg-slate-800 rounded-lg overflow-hidden border-2 border-cyan-700">
              {error && (
                <div className="absolute inset-0 flex items-center justify-center bg-slate-900 z-10">
                  <div className="text-center p-8 max-w-md">
                    <div className="text-red-400 text-6xl mb-4">📷</div>
                    <p className="font-mono text-red-400 mb-6">{error}</p>
                    <button
                      onClick={retryCamera}
                      className="px-6 py-3 bg-cyan-500 text-slate-900 rounded-lg font-mono hover:bg-cyan-400 transition-all"
                    >
                      🔄 Retry Camera Access
                    </button>
                    <p className="text-xs text-cyan-600 mt-4 font-mono">
                      Make sure to allow camera permissions in your browser settings
                    </p>
                  </div>
                </div>
              )}
              
              {isLoading && !error && (
                <div className="absolute inset-0 flex items-center justify-center bg-slate-900 z-10">
                  <div className="text-center">
                    <div className="animate-spin rounded-full h-16 w-16 border-t-2 border-cyan-400 mx-auto mb-4"></div>
                    <p className="font-mono">Initializing Camera...</p>
                    <p className="text-xs text-cyan-600 mt-2 font-mono">
                      Please allow camera access when prompted
                    </p>
                  </div>
                </div>
              )}
              
              <video
                ref={videoRef}
                className="hidden"
                playsInline
              />
              
              <canvas
                ref={canvasRef}
                width={1280}
                height={720}
                className="w-full h-auto"
              />
            </div>

            {/* Controls */}
            <div className="mt-4 flex gap-4 justify-center">
              <button
                onClick={() => setShowGhost(!showGhost)}
                className={`px-6 py-3 rounded-lg font-mono transition-all ${
                  showGhost
                    ? 'bg-cyan-500 text-slate-900'
                    : 'bg-slate-800 text-cyan-400 border-2 border-cyan-700'
                }`}
              >
                {showGhost ? '👻 Ghost ON' : '👻 Show Ghost'}
              </button>

              <button
                onClick={isSessionActive ? endSession : startSession}
                disabled={isLoading}
                className={`px-6 py-3 rounded-lg font-mono transition-all ${
                  isSessionActive
                    ? 'bg-red-500 text-white'
                    : 'bg-cyan-500 text-slate-900 hover:bg-cyan-400'
                } disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                {isSessionActive ? `⏸ Stop (${sessionTime.toFixed(1)}s)` : '▶ Start Session'}
              </button>
            </div>
          </div>

          {/* Stats Panel */}
          <div className="space-y-4">
            {/* Live Stats */}
            <div className="bg-slate-800 rounded-lg p-6 border-2 border-cyan-700">
              <h2 className="text-xl font-mono mb-4 text-cyan-300">Live Stats</h2>
              
              <div className="space-y-4">
                <div>
                  <p className="text-sm text-cyan-600 font-mono">Current Angle</p>
                  <p className="text-3xl font-mono text-cyan-400">
                    {currentAngle !== null ? `${currentAngle.toFixed(1)}°` : '--'}
                  </p>
                </div>

                <div>
                  <p className="text-sm text-cyan-600 font-mono">Deviation (Δ)</p>
                  <p className={`text-3xl font-mono ${
                    showDeviation ? 'text-red-400' : 'text-cyan-400'
                  }`}>
                    {currentDelta !== null ? `${currentDelta.toFixed(1)}°` : '--'}
                  </p>
                </div>

                {showDeviation && (
                  <div className="mt-4 p-3 bg-red-500/20 border-2 border-red-500 rounded animate-pulse">
                    <p className="text-red-400 font-mono text-sm text-center">
                      ⚠ Form Deviation Detected
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Session Results */}
            {sessionData && (
              <div className="bg-slate-800 rounded-lg p-6 border-2 border-cyan-700 animate-in fade-in duration-500">
                <h2 className="text-xl font-mono mb-4 text-cyan-300">Session Results</h2>
                
                <div className="space-y-3">
                  <div className="flex justify-between">
                    <span className="text-sm text-cyan-600 font-mono">Avg Deviation</span>
                    <span className="text-xl font-mono text-cyan-400">
                      {sessionData.avgDelta.toFixed(2)}°
                    </span>
                  </div>

                  <div className="flex justify-between">
                    <span className="text-sm text-cyan-600 font-mono">Max Deviation</span>
                    <span className="text-xl font-mono text-red-400">
                      {sessionData.maxDelta.toFixed(2)}°
                    </span>
                  </div>

                  <div className="flex justify-between">
                    <span className="text-sm text-cyan-600 font-mono">Data Points</span>
                    <span className="text-lg font-mono text-cyan-400">
                      {sessionData.deltas.length}
                    </span>
                  </div>

                  <div className="mt-4 pt-4 border-t border-cyan-800">
                    <p className="text-xs text-cyan-600 text-center font-mono">
                      {sessionData.avgDelta < 10
                        ? '✓ Excellent Form!'
                        : sessionData.avgDelta < 15
                        ? '○ Good Form'
                        : '⚠ Needs Improvement'}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Instructions */}
            <div className="bg-slate-800/50 rounded-lg p-4 border border-cyan-800">
              <h3 className="text-sm font-mono mb-2 text-cyan-300">Instructions</h3>
              <ul className="text-xs text-cyan-600 space-y-1 font-mono">
                <li>• Position your right arm in view</li>
                <li>• Toggle ghost to see 90° benchmark</li>
                <li>• Start session to record 10 seconds</li>
                <li>• Keep deviation under 15° for good form</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}