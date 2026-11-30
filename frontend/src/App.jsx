import { useEffect, useRef, useState } from "react";
import "./App.css";

const API_URL = "http://127.0.0.1:8000";
const ACCEPTED_TYPES = ".mp4,.avi,.mov,.mkv";
const SHOT_CLASSES = ["Smash", "Clear", "Drop", "Drive", "Net Shot"];

function App() {
  const [mode, setMode] = useState("single");
  const [files, setFiles] = useState([]);
  const [filePreviews, setFilePreviews] = useState({});
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("Select a video and click Analyze Video.");
  const [dragging, setDragging] = useState(false);

  const inputRef = useRef(null);
  const videoRef = useRef(null);

  // Manage video preview object URLs
  useEffect(() => {
    const urls = {};
    files.forEach((file, index) => {
      urls[index] = URL.createObjectURL(file);
    });
    setFilePreviews(urls);

    if (files.length > 0) {
      setStatusMessage(
        `Ready: ${files.length} video${files.length > 1 ? "s" : ""} selected. Click "Analyze Video" to start.`
      );
    } else {
      setStatusMessage("Select a video and click Analyze Video.");
    }

    return () => {
      Object.values(urls).forEach((u) => URL.revokeObjectURL(u));
    };
  }, [files]);

  function handleFileSelection(fileList) {
    const selected = Array.from(fileList || []);
    if (!selected.length) return;

    const valid = selected.filter((file) => {
      const ext = file.name.split(".").pop().toLowerCase();
      return ["mp4", "avi", "mov", "mkv"].includes(ext);
    });

    if (valid.length !== selected.length) {
      setError("Some non-video files were skipped. Accepted formats: MP4, AVI, MOV, MKV.");
    } else {
      setError("");
    }

    if (mode === "single") {
      setFiles(valid.slice(0, 1));
    } else {
      const combined = [...files, ...valid];
      const unique = combined.filter(
        (f, idx, arr) =>
          arr.findIndex((o) => o.name === f.name && o.size === f.size && o.lastModified === f.lastModified) === idx
      );
      setFiles(unique);
    }
    setResults([]);
  }

  function removeFile(index) {
    setFiles((prev) => prev.filter((_, i) => i !== index));
    setResults([]);
  }

  function resetAll() {
    if (inputRef.current) inputRef.current.value = "";
    setFiles([]);
    setResults([]);
    setError("");
    setProgress({ done: 0, total: 0 });
    setStatusMessage("Select a video and click Analyze Video.");
  }

  async function predictOne(file, index) {
    const formData = new FormData();
    formData.append("file", file);

    const response = await fetch(`${API_URL}/predict`, {
      method: "POST",
      body: formData,
    });

    const contentType = response.headers.get("content-type") || "";
    const data = contentType.includes("application/json")
      ? await response.json()
      : { detail: await response.text() };

    if (!response.ok) {
      throw new Error(data.detail || data.error || `Server error (${response.status})`);
    }

    let prediction =
      data.predicted_class ||
      data.prediction ||
      data.predicted_stroke ||
      data.class_name;

    let confidence = data.confidence ?? data.confidence_score ?? 0;
    const rawProbs = data.probabilities || {};

    const normalizedClassProbs = {
      Smash: 0,
      Clear: 0,
      Drop: 0,
      Drive: 0,
      "Net Shot": 0,
    };

    Object.entries(rawProbs).forEach(([k, v]) => {
      const val = Number(v) <= 1 ? Number(v) * 100 : Number(v);
      const cleanKey = k.replace("_", " ");
      if (cleanKey.toLowerCase().includes("smash")) normalizedClassProbs["Smash"] = val;
      else if (cleanKey.toLowerCase().includes("clear")) normalizedClassProbs["Clear"] = val;
      else if (cleanKey.toLowerCase().includes("drop")) normalizedClassProbs["Drop"] = val;
      else if (cleanKey.toLowerCase().includes("drive")) normalizedClassProbs["Drive"] = val;
      else if (cleanKey.toLowerCase().includes("net")) normalizedClassProbs["Net Shot"] = val;
    });

    let displayPrediction = String(prediction || "").replace("_", " ");
    if (!displayPrediction && Object.keys(normalizedClassProbs).length) {
      displayPrediction = Object.entries(normalizedClassProbs).sort((a, b) => b[1] - a[1])[0][0];
    }

    let displayConfidence = Number(confidence);
    if (displayConfidence <= 1) displayConfidence *= 100;
    if (displayConfidence === 0 && normalizedClassProbs[displayPrediction]) {
      displayConfidence = normalizedClassProbs[displayPrediction];
    }

    return {
      index,
      filename: file.name,
      fileSize: file.size,
      prediction: displayPrediction || "Unknown",
      confidence: displayConfidence,
      classProbabilities: normalizedClassProbs,
      status: "success",
    };
  }

  async function handleAnalyze() {
    if (!files.length || loading) {
      if (!files.length) {
        alert("Please select a badminton video first.");
      }
      return;
    }

    setLoading(true);
    setError("");
    setStatusMessage("⏳ Processing video(s) and running CNN-LSTM inference...");
    setProgress({ done: 0, total: files.length });

    // Scroll to analysis section smoothly
    const analyzeSection = document.getElementById("analyze");
    if (analyzeSection) {
      analyzeSection.scrollIntoView({ behavior: "smooth" });
    }

    const completed = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        try {
          const res = await predictOne(file, i);
          completed.push(res);
        } catch (err) {
          completed.push({
            index: i,
            filename: file.name,
            fileSize: file.size,
            prediction: "Failed",
            confidence: 0,
            classProbabilities: { Smash: 0, Clear: 0, Drop: 0, Drive: 0, "Net Shot": 0 },
            status: "error",
            message: err.message || "Prediction failed.",
          });
        }
        setResults([...completed]);
        setProgress({ done: completed.length, total: files.length });
      }

      const successful = completed.filter((c) => c.status === "success");
      if (successful.length > 0) {
        setStatusMessage(
          `✅ Analysis complete for ${successful.length} clip${successful.length > 1 ? "s" : ""}! Review predictions below.`
        );
      } else {
        setError("Inference failed for all clips. Make sure the backend server is running.");
        setStatusMessage("❌ Analysis failed.");
      }
    } catch (err) {
      setError(err.message || "An unexpected error occurred.");
      setStatusMessage("❌ Analysis error.");
    } finally {
      setLoading(false);
    }
  }

  // Active / latest result metrics
  const latestResult = results.length > 0 ? results[0] : null;
  const isAnalyzed = results.some((r) => r.status === "success");

  // Main Prediction display values for single clip
  const displayPredictedShot = latestResult && latestResult.status === "success" ? latestResult.prediction : "---";
  const displayConfidenceStr =
    latestResult && latestResult.status === "success" ? `${latestResult.confidence.toFixed(2)}%` : "--";

  const singleShotClassesData = {
    Smash:
      latestResult && latestResult.status === "success"
        ? `${(latestResult.classProbabilities?.["Smash"] || 0).toFixed(2)}%`
        : "--",
    Clear:
      latestResult && latestResult.status === "success"
        ? `${(latestResult.classProbabilities?.["Clear"] || 0).toFixed(2)}%`
        : "--",
    Drop:
      latestResult && latestResult.status === "success"
        ? `${(latestResult.classProbabilities?.["Drop"] || 0).toFixed(2)}%`
        : "--",
    Drive:
      latestResult && latestResult.status === "success"
        ? `${(latestResult.classProbabilities?.["Drive"] || 0).toFixed(2)}%`
        : "--",
    "Net Shot":
      latestResult && latestResult.status === "success"
        ? `${(latestResult.classProbabilities?.["Net Shot"] || 0).toFixed(2)}%`
        : "--",
  };

  // Analytics Computation across all successful clips
  const successfulResults = results.filter((r) => r.status === "success");

  // Frequency
  const frequency = { Smash: 0, Clear: 0, Drop: 0, Drive: 0, "Net Shot": 0 };
  if (successfulResults.length > 0) {
    successfulResults.forEach((r) => {
      if (frequency[r.prediction] !== undefined) {
        frequency[r.prediction] += 1;
      }
    });
  }

  // Distribution
  const distribution = { Smash: 0, Clear: 0, Drop: 0, Drive: 0, "Net Shot": 0 };
  if (successfulResults.length === 1 && latestResult) {
    // Single clip: show model probability breakdown
    distribution["Smash"] = latestResult.classProbabilities?.["Smash"] || 0;
    distribution["Clear"] = latestResult.classProbabilities?.["Clear"] || 0;
    distribution["Drop"] = latestResult.classProbabilities?.["Drop"] || 0;
    distribution["Drive"] = latestResult.classProbabilities?.["Drive"] || 0;
    distribution["Net Shot"] = latestResult.classProbabilities?.["Net Shot"] || 0;
  } else if (successfulResults.length > 1) {
    // Multiple clips: proportion of shots detected
    const total = successfulResults.length;
    SHOT_CLASSES.forEach((cls) => {
      distribution[cls] = (frequency[cls] / total) * 100;
    });
  }

  // Sequence
  const sequenceList = successfulResults.map((r) => r.prediction);

  // Combinations
  const combinations = { twoShot: [], threeShot: [] };
  if (sequenceList.length >= 2) {
    const twoMap = {};
    for (let i = 0; i < sequenceList.length - 1; i++) {
      const pat = `${sequenceList[i]} → ${sequenceList[i + 1]}`;
      twoMap[pat] = (twoMap[pat] || 0) + 1;
    }
    combinations.twoShot = Object.entries(twoMap).map(([pattern, count]) => ({ pattern, count }));
  }
  if (sequenceList.length >= 3) {
    const threeMap = {};
    for (let i = 0; i < sequenceList.length - 2; i++) {
      const pat = `${sequenceList[i]} → ${sequenceList[i + 1]} → ${sequenceList[i + 2]}`;
      threeMap[pat] = (threeMap[pat] || 0) + 1;
    }
    combinations.threeShot = Object.entries(threeMap).map(([pattern, count]) => ({ pattern, count }));
  }

  return (
    <div className="badminton-app">
      {/* HEADER */}
      <header className="site-header">
        <div className="header-inner">
          <div className="logo" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>
            <span className="logo-icon">🏸</span>
            <span className="logo-text">
              Badminton <span className="logo-accent">AI</span>
            </span>
          </div>

          <nav className="nav-menu">
            <a className="nav-link active" href="#home">
              Home
            </a>
            <a className="nav-link" href="#analyze">
              Analyze
            </a>
            <a className="nav-link" href="#analytics">
              Analytics
            </a>
            <a className="nav-link" href="#about">
              About
            </a>
          </nav>
        </div>
      </header>

      <main className="main-content" id="home">
        {/* HERO */}
        <section className="hero">
          <div className="badge-pill">🏸 AI-POWERED STROKE RECOGNITION</div>
          <h1>
            Badminton <span>Shot Recognition</span>
          </h1>
          <p>
            Upload badminton video clips and let our trained CNN-LSTM model classify every stroke with spatial and temporal deep learning.
          </p>
        </section>

        {/* MODE SELECTOR (DIRECTLY VISIBLE) */}
        <section className="mode-selector-section">
          <div className="mode-selector-card">
            <span className="mode-selector-title">Select Mode:</span>
            <div className="mode-buttons-group">
              <button
                type="button"
                className={`mode-toggle-card ${mode === "single" ? "active" : ""}`}
                onClick={() => {
                  setMode("single");
                  resetAll();
                }}
              >
                <span className="mode-icon">📹</span>
                <div className="mode-info">
                  <strong>Single Clip</strong>
                  <span>Analyze 1 video clip directly</span>
                </div>
                {mode === "single" && <span className="active-check">✓</span>}
              </button>

              <button
                type="button"
                className={`mode-toggle-card ${mode === "multiple" ? "active" : ""}`}
                onClick={() => {
                  setMode("multiple");
                  resetAll();
                }}
              >
                <span className="mode-icon">🎬</span>
                <div className="mode-info">
                  <strong>Multiple Clips</strong>
                  <span>Batch analyze each clip individually</span>
                </div>
                {mode === "multiple" && <span className="active-check">✓</span>}
              </button>
            </div>
          </div>
        </section>

        {/* UPLOAD BOX */}
        <section className="upload-box-wrapper">
          <div
            className={`upload-box ${dragging ? "dragging" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              handleFileSelection(e.dataTransfer.files);
            }}
          >
            <div className="upload-icon">☁</div>
            <h3>Drag &amp; drop your {mode === "single" ? "video" : "videos"} here</h3>
            <p className="or-text">or</p>

            <label htmlFor="videoInput" className="choose-btn">
              📁 Choose {mode === "single" ? "Video" : "Multiple Videos"}
            </label>
            <input
              type="file"
              id="videoInput"
              ref={inputRef}
              accept={ACCEPTED_TYPES}
              multiple={mode === "multiple"}
              onChange={(e) => handleFileSelection(e.target.files)}
              style={{ display: "none" }}
            />

            <small className="supported-formats">Supported formats: MP4, AVI, MOV, MKV</small>

            {/* SELECTED FILE DISPLAY */}
            <p id="selectedFileName" className="selected-file-name">
              {files.length === 0
                ? "No video selected"
                : files.length === 1
                ? `Selected: ${files[0].name} (${(files[0].size / (1024 * 1024)).toFixed(2)} MB)`
                : `${files.length} videos selected (${(
                    files.reduce((acc, f) => acc + f.size, 0) /
                    (1024 * 1024)
                  ).toFixed(2)} MB total)`}
            </p>

            {/* DIRECT ANALYZE BUTTON (IMMEDIATELY CLICKABLE AFTER CHOOSING VIDEO) */}
            {files.length > 0 && (
              <div className="direct-upload-actions">
                <button
                  type="button"
                  className="direct-analyze-btn"
                  onClick={handleAnalyze}
                  disabled={loading}
                >
                  {loading
                    ? "⏳ Analyzing..."
                    : `▶ Analyze ${files.length === 1 ? "Video" : `${files.length} Videos`}`}
                </button>
                <button
                  type="button"
                  className="direct-clear-btn"
                  onClick={resetAll}
                  disabled={loading}
                >
                  ✕ Clear Selection
                </button>
              </div>
            )}

            {/* MULTI-FILE CHIPS LIST */}
            {files.length > 1 && (
              <div className="multi-file-tags">
                {files.map((file, idx) => (
                  <span className="file-chip" key={file.name + idx}>
                    📹 {file.name}
                    <button
                      type="button"
                      className="chip-remove"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeFile(idx);
                      }}
                      title="Remove clip"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* ERROR DISPLAY */}
        {error && (
          <div className="alert-box">
            <span>⚠️</span> {error}
          </div>
        )}

        {/* PROGRESS PANEL */}
        {loading && (
          <div className="progress-banner">
            <div className="progress-info">
              <span>Running CNN-LSTM inference on selected clip(s)...</span>
              <strong>
                {progress.done} / {progress.total}
              </strong>
            </div>
            <div className="progress-bar-bg">
              <div
                className="progress-bar-fill"
                style={{
                  width: `${progress.total ? (progress.done / progress.total) * 100 : 35}%`,
                }}
              />
            </div>
          </div>
        )}

        {/* ANALYSIS SECTION */}
        <section className="analysis-card-wrapper" id="analyze">
          {mode === "single" || files.length <= 1 ? (
            /* ==========================================
               SINGLE CLIP VIEW
               ========================================== */
            <div className="analysis-card">
              {/* VIDEO SECTION */}
              <div className="video-section">
                {files[0] && filePreviews[0] ? (
                  <video
                    id="videoPreview"
                    ref={videoRef}
                    src={filePreviews[0]}
                    controls
                    preload="metadata"
                  />
                ) : (
                  <div id="noVideo" className="no-video-placeholder">
                    <span className="placeholder-icon">🎬</span>
                    <p>Upload a video to preview it</p>
                  </div>
                )}
              </div>

              {/* RESULTS SECTION */}
              <div className="result-section">
                <p className="result-title">Model Prediction</p>

                <div className="prediction">
                  <div className="shot-icon">🏸</div>
                  <div>
                    <h2 id="prediction">{displayPredictedShot}</h2>
                    <p className="confidence-text">
                      Confidence: <strong id="confidence">{displayConfidenceStr}</strong>
                    </p>
                  </div>
                </div>

                <h3>Shot Classes</h3>

                <div className="shot-row">
                  <span className="dot smash"></span>
                  <span className="shot-name">Smash</span>
                  <strong id="smash">{singleShotClassesData["Smash"]}</strong>
                </div>

                <div className="shot-row">
                  <span className="dot clear"></span>
                  <span className="shot-name">Clear</span>
                  <strong id="clear">{singleShotClassesData["Clear"]}</strong>
                </div>

                <div className="shot-row">
                  <span className="dot drop"></span>
                  <span className="shot-name">Drop</span>
                  <strong id="drop">{singleShotClassesData["Drop"]}</strong>
                </div>

                <div className="shot-row">
                  <span className="dot drive"></span>
                  <span className="shot-name">Drive</span>
                  <strong id="drive">{singleShotClassesData["Drive"]}</strong>
                </div>

                <div className="shot-row">
                  <span className="dot net"></span>
                  <span className="shot-name">Net Shot</span>
                  <strong id="net">{singleShotClassesData["Net Shot"]}</strong>
                </div>

                <button
                  id="analyzeBtn"
                  type="button"
                  className="analyze-btn"
                  onClick={handleAnalyze}
                  disabled={loading || files.length === 0}
                >
                  {loading ? "⏳ Analyzing..." : "▶ Analyze Video"}
                </button>

                <p id="statusMessage" className="status-message">
                  {statusMessage}
                </p>
              </div>
            </div>
          ) : (
            /* ==========================================
               MULTIPLE CLIPS INDIVIDUAL ANALYSIS VIEW
               ========================================== */
            <div className="multi-analysis-container">
              <div className="multi-analysis-header">
                <div>
                  <div className="badge-pill">MULTI-CLIP ANALYSIS</div>
                  <h2>Individual Clip Predictions</h2>
                  <p>Each clip receives its own independent deep learning prediction and breakdown.</p>
                </div>
                <button
                  type="button"
                  className="analyze-btn inline-btn"
                  onClick={handleAnalyze}
                  disabled={loading || files.length === 0}
                >
                  {loading ? "⏳ Analyzing..." : `▶ Analyze All ${files.length} Clips`}
                </button>
              </div>

              <div className="individual-clips-grid">
                {files.map((file, idx) => {
                  const clipResult = results.find((r) => r.index === idx);
                  const isDone = clipResult && clipResult.status === "success";
                  const isErr = clipResult && clipResult.status === "error";

                  return (
                    <article className="individual-clip-card" key={file.name + idx}>
                      <div className="clip-card-header">
                        <span className="clip-number">#{idx + 1}</span>
                        <div className="clip-name-box">
                          <strong title={file.name}>{file.name}</strong>
                          <small>{(file.size / (1024 * 1024)).toFixed(2)} MB</small>
                        </div>
                        <span
                          className={`status-pill ${
                            isDone ? "success" : isErr ? "error" : "pending"
                          }`}
                        >
                          {isDone ? "Analyzed" : isErr ? "Error" : "Ready"}
                        </span>
                      </div>

                      {/* INDIVIDUAL VIDEO PREVIEW */}
                      <div className="individual-video-frame">
                        {filePreviews[idx] ? (
                          <video src={filePreviews[idx]} controls preload="metadata" />
                        ) : (
                          <div className="no-video-placeholder small">
                            <span>🎬</span>
                          </div>
                        )}
                      </div>

                      {/* INDIVIDUAL PREDICTION RESULT */}
                      <div className="clip-prediction-body">
                        {isDone ? (
                          <>
                            <div className="clip-badge-row">
                              <div>
                                <span className="clip-sublabel">DETECTED STROKE</span>
                                <div className="clip-pred-title">
                                  <span
                                    className={`dot ${clipResult.prediction
                                      .toLowerCase()
                                      .replace(" ", "")}`}
                                  ></span>
                                  <h4>{clipResult.prediction}</h4>
                                </div>
                              </div>
                              <div className="clip-conf-box">
                                <span className="clip-sublabel">CONFIDENCE</span>
                                <strong>{clipResult.confidence.toFixed(2)}%</strong>
                              </div>
                            </div>

                            {/* MINI CLASS PROBABILITY BARS */}
                            <div className="clip-bars-list">
                              {SHOT_CLASSES.map((cls) => {
                                const prob = clipResult.classProbabilities?.[cls] || 0;
                                const dotClass = cls.toLowerCase().replace(" ", "");
                                return (
                                  <div className="mini-prob-row" key={cls}>
                                    <span className="mini-label">{cls}</span>
                                    <div className="mini-bar-track">
                                      <div
                                        className={`mini-bar-fill ${dotClass}-fill`}
                                        style={{ width: `${prob}%` }}
                                      />
                                    </div>
                                    <span className="mini-val">{prob.toFixed(1)}%</span>
                                  </div>
                                );
                              })}
                            </div>
                          </>
                        ) : isErr ? (
                          <div className="clip-error-msg">
                            ⚠️ {clipResult.message || "Failed to analyze this clip."}
                          </div>
                        ) : (
                          <div className="clip-pending-msg">
                            <span>Ready for analysis. Click "Analyze All Clips" above.</span>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* ANALYTICS SECTION */}
        <section className="analytics-section" id="analytics">
          <div className="analytics-heading">
            <h2>Match Analytics</h2>
            <p>
              {mode === "multiple" && successfulResults.length > 1
                ? `Consolidated rally analytics across all ${successfulResults.length} analyzed video clips.`
                : "Detailed stroke breakdown generated by the CNN-LSTM model."}
            </p>
          </div>

          <div className="analytics-cards-grid">
            {/* FREQUENCY */}
            <div className="analytics-card">
              <h3>🏸 Shot Frequency</h3>
              <p className="analytics-description">Number of times each shot was detected.</p>
              <div className="analytics-grid">
                <div className="analytics-item">
                  <span className="dot smash"></span>
                  <span>Smash</span>
                  <strong id="frequency-smash">{isAnalyzed ? frequency["Smash"] : "--"}</strong>
                </div>
                <div className="analytics-item">
                  <span className="dot clear"></span>
                  <span>Clear</span>
                  <strong id="frequency-clear">{isAnalyzed ? frequency["Clear"] : "--"}</strong>
                </div>
                <div className="analytics-item">
                  <span className="dot drop"></span>
                  <span>Drop</span>
                  <strong id="frequency-drop">{isAnalyzed ? frequency["Drop"] : "--"}</strong>
                </div>
                <div className="analytics-item">
                  <span className="dot drive"></span>
                  <span>Drive</span>
                  <strong id="frequency-drive">{isAnalyzed ? frequency["Drive"] : "--"}</strong>
                </div>
                <div className="analytics-item">
                  <span className="dot net"></span>
                  <span>Net Shot</span>
                  <strong id="frequency-net">{isAnalyzed ? frequency["Net Shot"] : "--"}</strong>
                </div>
              </div>
            </div>

            {/* DISTRIBUTION */}
            <div className="analytics-card">
              <h3>📊 Shot Distribution</h3>
              <p className="analytics-description">Percentage breakdown of each shot detected.</p>
              <div className="distribution-list">
                <div className="distribution-row">
                  <span className="dist-label">Smash</span>
                  <div className="distribution-bar">
                    <div
                      className="distribution-fill smash-fill"
                      id="bar-smash"
                      style={{ width: `${isAnalyzed ? distribution["Smash"] : 0}%` }}
                    ></div>
                  </div>
                  <strong id="distribution-smash">
                    {isAnalyzed ? `${distribution["Smash"].toFixed(2)}%` : "--"}
                  </strong>
                </div>

                <div className="distribution-row">
                  <span className="dist-label">Clear</span>
                  <div className="distribution-bar">
                    <div
                      className="distribution-fill clear-fill"
                      id="bar-clear"
                      style={{ width: `${isAnalyzed ? distribution["Clear"] : 0}%` }}
                    ></div>
                  </div>
                  <strong id="distribution-clear">
                    {isAnalyzed ? `${distribution["Clear"].toFixed(2)}%` : "--"}
                  </strong>
                </div>

                <div className="distribution-row">
                  <span className="dist-label">Drop</span>
                  <div className="distribution-bar">
                    <div
                      className="distribution-fill drop-fill"
                      id="bar-drop"
                      style={{ width: `${isAnalyzed ? distribution["Drop"] : 0}%` }}
                    ></div>
                  </div>
                  <strong id="distribution-drop">
                    {isAnalyzed ? `${distribution["Drop"].toFixed(2)}%` : "--"}
                  </strong>
                </div>

                <div className="distribution-row">
                  <span className="dist-label">Drive</span>
                  <div className="distribution-bar">
                    <div
                      className="distribution-fill drive-fill"
                      id="bar-drive"
                      style={{ width: `${isAnalyzed ? distribution["Drive"] : 0}%` }}
                    ></div>
                  </div>
                  <strong id="distribution-drive">
                    {isAnalyzed ? `${distribution["Drive"].toFixed(2)}%` : "--"}
                  </strong>
                </div>

                <div className="distribution-row">
                  <span className="dist-label">Net Shot</span>
                  <div className="distribution-bar">
                    <div
                      className="distribution-fill net-fill"
                      id="bar-net"
                      style={{ width: `${isAnalyzed ? distribution["Net Shot"] : 0}%` }}
                    ></div>
                  </div>
                  <strong id="distribution-net">
                    {isAnalyzed ? `${distribution["Net Shot"].toFixed(2)}%` : "--"}
                  </strong>
                </div>
              </div>
            </div>

            {/* SEQUENCE */}
            <div className="analytics-card">
              <h3>🔗 Shot Sequence</h3>
              <p className="analytics-description">The order in which shots were detected.</p>
              <div className="sequence-box" id="shotSequence">
                {!isAnalyzed || sequenceList.length === 0 ? (
                  <span className="empty-state-text">No analysis yet.</span>
                ) : (
                  <div className="sequence-flow">
                    {sequenceList.map((shot, idx) => (
                      <span className="sequence-tag" key={idx}>
                        <span className="seq-idx">#{idx + 1}</span> {shot}
                        {idx < sequenceList.length - 1 && <span className="arrow">→</span>}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* COMBINATIONS */}
            <div className="analytics-card">
              <h3>🎯 Shot Combinations</h3>
              <p className="analytics-description">Most common two- and three-shot rally patterns.</p>
              <div className="combinations-box" id="shotCombinations">
                {!isAnalyzed ? (
                  <span className="empty-state-text">No analysis yet.</span>
                ) : combinations.twoShot.length === 0 && combinations.threeShot.length === 0 ? (
                  <span className="empty-state-text">
                    Analyzed single stroke: <strong>{displayPredictedShot}</strong>. Upload multiple clips to see 2-shot and 3-shot rally transitions.
                  </span>
                ) : (
                  <div className="patterns-list">
                    {combinations.twoShot.length > 0 && (
                      <div className="pattern-group">
                        <strong>2-shot patterns:</strong>
                        {combinations.twoShot.map((p, i) => (
                          <div key={i} className="pattern-item">
                            {p.pattern} <span className="count-badge">({p.count})</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {combinations.threeShot.length > 0 && (
                      <div className="pattern-group">
                        <strong>3-shot patterns:</strong>
                        {combinations.threeShot.map((p, i) => (
                          <div key={i} className="pattern-item">
                            {p.pattern} <span className="count-badge">({p.count})</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* ABOUT SECTION */}
        <section className="about-section" id="about">
          <div className="about-card">
            <h2>About Badminton AI</h2>
            <p>
              Badminton AI uses a trained CNN + LSTM deep learning model to recognize badminton strokes from video recordings with spatial and temporal feature extraction.
            </p>
            <p>
              The system breaks video feeds into 16 normalized frames, extracts spatial visual cues with convolutional networks, models motion transitions across time with LSTM recurrent units, and outputs stroke predictions across five primary classes: <strong>Smash, Clear, Drop, Drive, and Net Shot</strong>.
            </p>
            <div className="tech-stack-row">
              <span className="tech-badge">PyTorch</span>
              <span className="tech-badge">CNN + LSTM</span>
              <span className="tech-badge">OpenCV</span>
              <span className="tech-badge">FastAPI</span>
              <span className="tech-badge">React</span>
            </div>
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="site-footer">
        <p>© 2026 Badminton AI · Automated Stroke Recognition &amp; Analytics</p>
      </footer>
    </div>
  );
}

export default App;
