# 🧠 GHOSTRIDE  
### Real-Time Sports Posture Auditor (Frontend Prototype)

Ghostride is a real-time biomechanical posture auditing interface built using **React** and **MediaPipe Pose**.  
It provides live skeletal tracking, joint angle calculation, and deviation analysis against a benchmark form.

> ⚡ Frontend-only working prototype built for rapid demo and experimentation.

---

## 🚀 Features

- 🎥 **Live Webcam Integration**
- 🦴 **Real-Time Skeleton Overlay (MediaPipe Pose)**
- 👻 **Ghost Benchmark Toggle (90° Elbow Reference)**
- 📐 **3D Joint Angle Calculation (Vector Dot Product)**
- ⚠️ **Deviation Detection (>15° Threshold)**
- ⏱️ **10-Second Session Recording**
- 📊 **Session Summary (Average & Max Deviation)**
- 🎮 Cyberpunk-themed UI (Tailwind CSS)

---

## 🛠 Tech Stack

- **React (Hooks)**
- **Tailwind CSS**
- **MediaPipe Pose**
- **HTML5 Canvas**
- **Webcam API (`getUserMedia`)**

---

## 🧮 Biomechanical Logic

The elbow angle is calculated using:

- Shoulder → Elbow → Wrist landmarks
- 3D vector dot product
- Angle conversion to degrees
- Absolute Delta from 90° benchmark

If deviation exceeds **15°**, form warning is triggered.

---

## 📸 Demo Workflow

1. Allow camera permissions
2. Position right arm in frame
3. Toggle “Show Ghost” to view 90° reference
4. Start 10-second session
5. Observe deviation tracking
6. Review session summary

---

## 🏗 How To Run Locally

```bash
git clone https://github.com/yourusername/ghostride-frontend.git
cd ghostride-frontend
npm install
npm run dev

  
