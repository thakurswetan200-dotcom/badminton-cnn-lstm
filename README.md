🏸 Badminton CNN-LSTM



An AI-powered badminton stroke recognition system that uses a CNN-LSTM deep learning model to classify badminton shots from video.



The project combines a React frontend, FastAPI backend, OpenCV video processing, and a PyTorch CNN-LSTM model to provide an end-to-end video-based shot prediction system.






📌 Overview



Badminton involves fast and complex movements where identifying individual strokes from match footage can be difficult to perform manually.



This project aims to automate badminton stroke recognition by analyzing video frames and classifying the detected stroke into one of five categories:



\- Clear

\- Drive

\- Drop Shot

\- Net Shot

\- Smash



The system accepts a badminton video through a web interface, processes the video, extracts a sequence of frames, and passes the frames through a trained CNN-LSTM model.



The final prediction and confidence score are returned to the React frontend.



🎯 Objective



The main objective of this project is to build an automated badminton stroke recognition system that can:



\- Accept badminton video as input

\- Extract representative frames from the video

\- Learn spatial information from individual frames

\- Learn temporal information across consecutive frames

\- Classify the badminton stroke

\- Return the predicted class and confidence

\- Provide the result through a web-based interface






🧠 System Architecture

The overall system follows this pipeline:

```text
User
  ↓
React Frontend
  ↓
HTTP POST Request
  ↓
FastAPI Backend
  ↓
Video Upload
  ↓
predict.py
  ↓
OpenCV Video Processing
  ↓
16 Sampled Frames
  ↓
CNN Spatial Feature Extraction
  ↓
LSTM Temporal Modeling
  ↓
5-Class Classification
  ↓
Softmax Probabilities
  ↓
JSON Response
  ↓
React Frontend
  ↓
Prediction + Confidence
```

---

## 🚀 Running Locally

### 1. Backend (FastAPI)

```bash
python -m venv venv
# Windows PowerShell:
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload
```

### 2. Frontend (React + Vite)

```bash
cd frontend
npm install
npm run dev
```

Open `http://127.0.0.1:5173/` in your browser.

---

## 👥 Contributors

- [thakurswetan200-dotcom](https://github.com/thakurswetan200-dotcom)
- [ysirishchandra-lgtm](https://github.com/ysirishchandra-lgtm)
- [durgam-sai-ashwidha](https://github.com/durgam-sai-ashwidha)
