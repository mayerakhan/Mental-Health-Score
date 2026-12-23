/* =========================================================
   MindPulse — Student Mental Health Predictor (Vanilla JS)
   Connects directly to FastAPI POST /predict
   ========================================================= */

(() => {
  "use strict";

  const STORAGE_API_KEY = "mindpulse_api_url";
  const STORAGE_HISTORY_KEY = "mindpulse_history";
  const GAUGE_CIRCUMFERENCE = 2 * Math.PI * 90; // r = 90 => 565.48
  const DATASET_MIN = 3.6;
  const DATASET_MAX = 9.4;
  const DATASET_AVG = 6.23;
  const MIN_LOADING_MS = 950;

  const PRESETS = {
    balanced: {
      Age: 22,
      Gender: "Female",
      Country: "Canada",
      Academic_Level: "Graduate",
      Most_Used_Platform: "LinkedIn",
      Purpose_Of_Use: "Education",
      Avg_Daily_Usage_Hours: 2.1,
      Daily_Unlocks: 78,
      Study_Hours: 6.2,
      Physical_Activity_Hours: 2.4,
      Sleep_Hours_Per_Night: 8.2,
      Stress_Level: "Low",
    },
    scroller: {
      Age: 20,
      Gender: "Male",
      Country: "India",
      Academic_Level: "Undergraduate",
      Most_Used_Platform: "Instagram",
      Purpose_Of_Use: "Entertainment",
      Avg_Daily_Usage_Hours: 6.8,
      Daily_Unlocks: 225,
      Study_Hours: 1.6,
      Physical_Activity_Hours: 0.7,
      Sleep_Hours_Per_Night: 5.5,
      Stress_Level: "High",
    },
    exam: {
      Age: 19,
      Gender: "Female",
      Country: "USA",
      Academic_Level: "High School",
      Most_Used_Platform: "TikTok",
      Purpose_Of_Use: "Entertainment",
      Avg_Daily_Usage_Hours: 7.4,
      Daily_Unlocks: 245,
      Study_Hours: 1.2,
      Physical_Activity_Hours: 0.5,
      Sleep_Hours_Per_Night: 4.8,
      Stress_Level: "Very High",
    },
  };

  const DEFAULT_VALUES = {
    Age: 21,
    Gender: "Male",
    Country: "India",
    Academic_Level: "Undergraduate",
    Most_Used_Platform: "Instagram",
    Purpose_Of_Use: "Entertainment",
    Avg_Daily_Usage_Hours: 4.2,
    Daily_Unlocks: 135,
    Study_Hours: 4.0,
    Physical_Activity_Hours: 1.5,
    Sleep_Hours_Per_Night: 7.2,
    Stress_Level: "Medium",
  };

  const LOADING_MESSAGES = [
    "Analyzing daily screen habits…",
    "Weighing sleep & study balance…",
    "Running Random Forest model…",
    "Preparing your wellness card…",
  ];

  // DOM References
  const form = document.getElementById("predictionForm");
  const submitBtn = document.getElementById("submitBtn");
  const submitLabel = submitBtn.querySelector(".btn-label");
  const resetBtn = document.getElementById("resetBtn");
  const errorBanner = document.getElementById("errorBanner");
  const errorText = document.getElementById("errorText");

  const apiStatusBtn = document.getElementById("apiStatusBtn");
  const statusDot = document.getElementById("statusDot");
  const statusText = document.getElementById("statusText");
  const apiConfigWrap = document.getElementById("apiConfigWrap");
  const apiUrlInput = document.getElementById("apiUrlInput");
  const apiSaveBtn = document.getElementById("apiSaveBtn");

  const scoreCard = document.getElementById("scoreCard");
  const loadingStep = document.getElementById("loadingStep");
  const resultBadge = document.getElementById("resultBadge");
  const gaugeProgress = document.getElementById("gaugeProgress");
  const gradStop1 = document.getElementById("gradStop1");
  const gradStop2 = document.getElementById("gradStop2");
  const scoreNum = document.getElementById("scoreNum");
  const resultTitle = document.getElementById("resultTitle");
  const resultSummary = document.getElementById("resultSummary");
  const benchmarkLabel = document.getElementById("benchmarkLabel");
  const benchmarkPin = document.getElementById("benchmarkPin");
  const metricsGrid = document.getElementById("metricsGrid");
  const insightsList = document.getElementById("insightsList");
  const copyBtn = document.getElementById("copyBtn");
  const copyBtnLabel = document.getElementById("copyBtnLabel");
  const editBtn = document.getElementById("editBtn");

  const historyCard = document.getElementById("historyCard");
  const historyList = document.getElementById("historyList");
  const clearHistoryBtn = document.getElementById("clearHistoryBtn");

  const balanceTotal = document.getElementById("balanceTotal");
  const balanceNote = document.getElementById("balanceNote");
  const segSleep = document.getElementById("segSleep");
  const segStudy = document.getElementById("segStudy");
  const segActivity = document.getElementById("segActivity");
  const segSocial = document.getElementById("segSocial");

  const defaultApiUrl =
    window.location.protocol === "http:" || window.location.protocol === "https:"
      ? window.location.origin
      : "http://127.0.0.1:8000";

  function safeStorageGet(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function safeStorageSet(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Ignore storage errors (e.g. strict file:// privacy mode)
    }
  }

  function safeStorageRemove(key) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore storage errors
    }
  }

  let apiBaseUrl = normalizeUrl(safeStorageGet(STORAGE_API_KEY) || defaultApiUrl);
  apiUrlInput.value = apiBaseUrl;

  let lastResult = null;
  let loadingTimer = null;
  let animFrame = null;

  /* ---------------- Utilities ---------------- */
  function normalizeUrl(url) {
    return url.trim().replace(/\/+$/, "") || "http://127.0.0.1:8000";
  }

  function clamp(val, min, max) {
    return Math.min(Math.max(val, min), max);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showError(msg) {
    errorText.textContent = msg;
    errorBanner.classList.remove("hidden");
  }

  function hideError() {
    errorBanner.classList.add("hidden");
  }

  function setCardState(state) {
    scoreCard.setAttribute("data-state", state);
    document.getElementById("idleView").setAttribute("aria-hidden", String(state !== "idle"));
    document.getElementById("loadingView").setAttribute("aria-hidden", String(state !== "loading"));
    document.getElementById("resultView").setAttribute("aria-hidden", String(state !== "result"));
  }

  /* ---------------- API Health Check ---------------- */
  async function checkApiHealth() {
    statusDot.className = "status-dot";
    statusText.textContent = "Checking API…";
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(`${apiBaseUrl}/`, { signal: controller.signal });
      clearTimeout(timeout);
      if (res.ok) {
        statusDot.className = "status-dot online";
        statusText.textContent = "API Online";
      } else {
        throw new Error(`HTTP ${res.status}`);
      }
    } catch {
      statusDot.className = "status-dot offline";
      statusText.textContent = "API Offline";
    }
  }

  apiStatusBtn.addEventListener("click", () => {
    apiConfigWrap.classList.toggle("hidden");
    if (!apiConfigWrap.classList.contains("hidden")) {
      apiUrlInput.focus();
    }
  });

  apiSaveBtn.addEventListener("click", () => {
    apiBaseUrl = normalizeUrl(apiUrlInput.value);
    apiUrlInput.value = apiBaseUrl;
    safeStorageSet(STORAGE_API_KEY, apiBaseUrl);
    checkApiHealth();
  });

  apiUrlInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      apiSaveBtn.click();
    }
  });

  /* ---------------- Range <-> Number Sync & Fill ---------------- */
  function paintRange(rangeEl) {
    const min = parseFloat(rangeEl.min);
    const max = parseFloat(rangeEl.max);
    const val = parseFloat(rangeEl.value);
    const pct = clamp(((val - min) / (max - min)) * 100, 0, 100);
    rangeEl.style.setProperty("--fill", `${pct}%`);
  }

  const rangeInputs = document.querySelectorAll('input[type="range"][data-sync]');
  rangeInputs.forEach((rangeEl) => {
    const numEl = document.getElementById(rangeEl.dataset.sync);
    paintRange(rangeEl);

    rangeEl.addEventListener("input", () => {
      numEl.value = rangeEl.value;
      paintRange(rangeEl);
      numEl.classList.remove("invalid");
      updateBalanceBar();
    });

    numEl.addEventListener("input", () => {
      const val = parseFloat(numEl.value);
      if (!Number.isNaN(val)) {
        rangeEl.value = clamp(val, parseFloat(rangeEl.min), parseFloat(rangeEl.max));
        paintRange(rangeEl);
      }
      numEl.classList.remove("invalid");
      updateBalanceBar();
    });
  });

  /* ---------------- 24h Routine Balance Bar ---------------- */
  function updateBalanceBar() {
    const sleep = Math.max(0, parseFloat(document.getElementById("sleepHours").value) || 0);
    const study = Math.max(0, parseFloat(document.getElementById("studyHours").value) || 0);
    const activity = Math.max(0, parseFloat(document.getElementById("activityHours").value) || 0);
    const social = Math.max(0, parseFloat(document.getElementById("usageHours").value) || 0);

    const total = sleep + study + activity + social;
    const denom = Math.max(24, total);

    segSleep.style.width = `${(sleep / denom) * 100}%`;
    segStudy.style.width = `${(study / denom) * 100}%`;
    segActivity.style.width = `${(activity / denom) * 100}%`;
    segSocial.style.width = `${(social / denom) * 100}%`;

    balanceTotal.textContent = `${total.toFixed(1)} / 24 hrs`;
    const isOver = total > 24.01;
    balanceTotal.classList.toggle("over", isOver);
    balanceNote.classList.toggle("hidden", !isOver);
  }

  /* ---------------- Apply Form Values (Presets / Reset) ---------------- */
  function applyValues(values) {
    document.getElementById("age").value = values.Age;
    document.getElementById("country").value = values.Country;
    document.getElementById("platform").value = values.Most_Used_Platform;
    document.getElementById("purpose").value = values.Purpose_Of_Use;
    document.getElementById("usageHours").value = values.Avg_Daily_Usage_Hours;
    document.getElementById("dailyUnlocks").value = values.Daily_Unlocks;
    document.getElementById("studyHours").value = values.Study_Hours;
    document.getElementById("activityHours").value = values.Physical_Activity_Hours;
    document.getElementById("sleepHours").value = values.Sleep_Hours_Per_Night;

    ["Gender", "Academic_Level", "Stress_Level"].forEach((name) => {
      const radio = form.querySelector(`input[name="${name}"][value="${values[name]}"]`);
      if (radio) radio.checked = true;
    });

    rangeInputs.forEach((rangeEl) => {
      const numEl = document.getElementById(rangeEl.dataset.sync);
      rangeEl.value = clamp(parseFloat(numEl.value) || 0, parseFloat(rangeEl.min), parseFloat(rangeEl.max));
      paintRange(rangeEl);
    });

    form.querySelectorAll(".invalid").forEach((el) => el.classList.remove("invalid"));
    hideError();
    updateBalanceBar();
  }

  const presetChips = document.querySelectorAll(".preset-chip");
  presetChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      const preset = PRESETS[chip.dataset.preset];
      if (!preset) return;
      presetChips.forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      applyValues(preset);
    });
  });

  // Clear active preset badge when user tweaks any field manually
  form.addEventListener("input", () => {
    presetChips.forEach((c) => c.classList.remove("active"));
  });

  resetBtn.addEventListener("click", () => {
    presetChips.forEach((c) => c.classList.remove("active"));
    applyValues(DEFAULT_VALUES);
    setCardState("idle");
    scoreCard.style.removeProperty("--tier-primary");
    scoreCard.style.removeProperty("--tier-secondary");
    scoreCard.style.removeProperty("--tier-soft");
    scoreCard.style.removeProperty("--tier-text");
  });

  editBtn.addEventListener("click", () => {
    form.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  /* ---------------- Payload & Validation ---------------- */
  function readAndValidatePayload() {
    const countryEl = document.getElementById("country");
    const ageEl = document.getElementById("age");
    const usageEl = document.getElementById("usageHours");
    const unlocksEl = document.getElementById("dailyUnlocks");
    const studyEl = document.getElementById("studyHours");
    const activityEl = document.getElementById("activityHours");
    const sleepEl = document.getElementById("sleepHours");

    form.querySelectorAll(".invalid").forEach((el) => el.classList.remove("invalid"));

    const age = parseInt(ageEl.value, 10);
    const country = countryEl.value.trim();
    const usage = parseFloat(usageEl.value);
    const unlocks = parseInt(unlocksEl.value, 10);
    const study = parseFloat(studyEl.value);
    const activity = parseFloat(activityEl.value);
    const sleep = parseFloat(sleepEl.value);

    const checks = [
      [Number.isInteger(age) && age >= 10 && age <= 100, ageEl, "Age must be a whole number between 10 and 100."],
      [country.length > 0, countryEl, "Please enter a country."],
      [!Number.isNaN(usage) && usage >= 0 && usage <= 24, usageEl, "Daily usage hours must be between 0 and 24."],
      [Number.isInteger(unlocks) && unlocks >= 0, unlocksEl, "Daily unlocks must be a non-negative whole number."],
      [!Number.isNaN(study) && study >= 0 && study <= 24, studyEl, "Study hours must be between 0 and 24."],
      [!Number.isNaN(activity) && activity >= 0 && activity <= 24, activityEl, "Physical activity hours must be between 0 and 24."],
      [!Number.isNaN(sleep) && sleep >= 0 && sleep <= 24, sleepEl, "Sleep hours must be between 0 and 24."],
    ];

    for (const [valid, el, message] of checks) {
      if (!valid) {
        el.classList.add("invalid");
        el.focus();
        showError(message);
        return null;
      }
    }

    return {
      Age: age,
      Gender: form.querySelector('input[name="Gender"]:checked').value,
      Country: country,
      Academic_Level: form.querySelector('input[name="Academic_Level"]:checked').value,
      Most_Used_Platform: document.getElementById("platform").value,
      Purpose_Of_Use: document.getElementById("purpose").value,
      Avg_Daily_Usage_Hours: usage,
      Daily_Unlocks: unlocks,
      Study_Hours: study,
      Physical_Activity_Hours: activity,
      Sleep_Hours_Per_Night: sleep,
      Stress_Level: form.querySelector('input[name="Stress_Level"]:checked').value,
    };
  }

  /* ---------------- Loading Animation Controller ---------------- */
  function startLoading() {
    submitBtn.disabled = true;
    submitBtn.classList.add("loading");
    submitLabel.textContent = "Predicting…";
    setCardState("loading");

    let idx = 0;
    loadingStep.textContent = LOADING_MESSAGES[0];
    clearInterval(loadingTimer);
    loadingTimer = setInterval(() => {
      idx = (idx + 1) % LOADING_MESSAGES.length;
      loadingStep.textContent = LOADING_MESSAGES[idx];
    }, 650);

    if (window.innerWidth <= 980) {
      scoreCard.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  function stopLoading() {
    clearInterval(loadingTimer);
    submitBtn.disabled = false;
    submitBtn.classList.remove("loading");
    submitLabel.textContent = "Predict Mental Health Score";
  }

  /* ---------------- Score Classification & Insights ---------------- */
  function getScoreTier(score) {
    if (score >= 7.5) {
      return {
        label: "Thriving",
        title: "Strong Wellbeing",
        summary: "Your routine reflects restorative sleep, purposeful habits, and healthy digital boundaries.",
        primary: "#0f766e",
        secondary: "#2dd4bf",
        soft: "rgba(15, 118, 110, 0.14)",
        text: "#0f5f59",
      };
    }
    if (score >= 6.0) {
      return {
        label: "Balanced",
        title: "Steady & Balanced",
        summary: "You're maintaining a solid baseline. Small trims to screen time or stress can lift this further.",
        primary: "#0284c7",
        secondary: "#38bdf8",
        soft: "rgba(2, 132, 199, 0.13)",
        text: "#075985",
      };
    }
    if (score >= 4.8) {
      return {
        label: "Moderate Strain",
        title: "Signs of Strain",
        summary: "Heavy screen habits, shorter sleep, or stress may be weighing on your mental energy.",
        primary: "#d97706",
        secondary: "#fbbf24",
        soft: "rgba(217, 119, 6, 0.14)",
        text: "#92400e",
      };
    }
    return {
      label: "Needs Care",
      title: "High Strain Risk",
      summary: "Your pattern points to fatigue and elevated stress. Consider pausing to reset sleep and screen load.",
      primary: "#e11d48",
      secondary: "#fb7185",
      soft: "rgba(225, 29, 72, 0.13)",
      text: "#9f1239",
    };
  }

  function buildMetricTiles(payload) {
    const socialTag =
      payload.Avg_Daily_Usage_Hours <= 3 ? ["Low", "good"] :
      payload.Avg_Daily_Usage_Hours <= 5 ? ["Moderate", "mid"] :
      payload.Avg_Daily_Usage_Hours <= 6.5 ? ["High", "warn"] : ["Very High", "risk"];

    const sleepTag =
      payload.Sleep_Hours_Per_Night >= 7.5 ? ["Restorative", "good"] :
      payload.Sleep_Hours_Per_Night >= 6.5 ? ["Adequate", "mid"] :
      payload.Sleep_Hours_Per_Night >= 5.5 ? ["Short", "warn"] : ["Deprived", "risk"];

    const studyTag =
      payload.Study_Hours >= 4.5 ? ["Strong", "good"] :
      payload.Study_Hours >= 2.5 ? ["Steady", "mid"] : ["Light", "warn"];

    const stressMap = {
      Low: ["Calm", "good"],
      Medium: ["Manageable", "mid"],
      High: ["Elevated", "warn"],
      "Very High": ["Critical", "risk"],
    };
    const stressTag = stressMap[payload.Stress_Level] || ["Moderate", "mid"];

    const tiles = [
      ["Screen Time", `${payload.Avg_Daily_Usage_Hours.toFixed(1)} hrs/day`, socialTag],
      ["Sleep", `${payload.Sleep_Hours_Per_Night.toFixed(1)} hrs/night`, sleepTag],
      ["Study Time", `${payload.Study_Hours.toFixed(1)} hrs/day`, studyTag],
      ["Stress Level", payload.Stress_Level, stressTag],
    ];

    metricsGrid.innerHTML = tiles
      .map(
        ([label, val, [tagText, tagClass]]) => `
          <div class="metric-tile">
            <span class="metric-label">${escapeHtml(label)}</span>
            <span class="metric-value">${escapeHtml(val)}</span>
            <span class="metric-tag ${tagClass}">${escapeHtml(tagText)}</span>
          </div>`
      )
      .join("");
  }

  function buildInsights(payload) {
    const tips = [];

    if (payload.Sleep_Hours_Per_Night < 6.5) {
      tips.push(`Sleeping ${payload.Sleep_Hours_Per_Night.toFixed(1)}h is below the typical 7–9h student target.`);
    } else if (payload.Sleep_Hours_Per_Night >= 7.5) {
      tips.push("Consistent restorative sleep is actively supporting your predicted score.");
    }

    if (payload.Avg_Daily_Usage_Hours > 5) {
      tips.push(`${payload.Avg_Daily_Usage_Hours.toFixed(1)}h on ${payload.Most_Used_Platform} is a major drag — trimming 1h can noticeably help.`);
    } else if (payload.Avg_Daily_Usage_Hours <= 2.5) {
      tips.push(`Light daily usage (${payload.Avg_Daily_Usage_Hours.toFixed(1)}h) helps protect focus and mood.`);
    }

    if (payload.Daily_Unlocks > 180) {
      tips.push(`${payload.Daily_Unlocks} daily unlocks suggest frequent interruptions — try app timers or Do Not Disturb.`);
    }

    if (payload.Physical_Activity_Hours < 1) {
      tips.push("Adding even a 30-minute daily walk can buffer stress levels.");
    } else if (payload.Physical_Activity_Hours >= 2) {
      tips.push("Strong daily physical activity is working in your favor.");
    }

    if (payload.Stress_Level === "High" || payload.Stress_Level === "Very High") {
      tips.push(`"${payload.Stress_Level}" stress is pulling the estimate down — short breaks and sleep help most.`);
    }

    if (tips.length === 0) {
      tips.push("Your digital, study, and recovery habits look nicely balanced overall.");
    }

    insightsList.innerHTML = tips.slice(0, 3).map((t) => `<li>${escapeHtml(t)}</li>`).join("");
  }

  /* ---------------- Animate Score Display ---------------- */
  function animateScore(targetScore) {
    cancelAnimationFrame(animFrame);
    const duration = 950;
    const start = performance.now();

    function frame(now) {
      const elapsed = now - start;
      const t = clamp(elapsed / duration, 0, 1);
      // easeOutCubic
      const eased = 1 - Math.pow(1 - t, 3);
      scoreNum.textContent = (targetScore * eased).toFixed(2);
      if (t < 1) {
        animFrame = requestAnimationFrame(frame);
      } else {
        scoreNum.textContent = targetScore.toFixed(2);
      }
    }

    animFrame = requestAnimationFrame(frame);
  }

  function renderResult(score, payload) {
    const safeScore = clamp(Number(score), 0, 10);
    const tier = getScoreTier(safeScore);

    // Apply dynamic theme to the score card
    scoreCard.style.setProperty("--tier-primary", tier.primary);
    scoreCard.style.setProperty("--tier-secondary", tier.secondary);
    scoreCard.style.setProperty("--tier-soft", tier.soft);
    scoreCard.style.setProperty("--tier-text", tier.text);
    gradStop1.setAttribute("stop-color", tier.primary);
    gradStop2.setAttribute("stop-color", tier.secondary);

    resultBadge.textContent = tier.label;
    resultTitle.textContent = tier.title;
    resultSummary.textContent = tier.summary;

    const diff = safeScore - DATASET_AVG;
    if (Math.abs(diff) < 0.15) {
      benchmarkLabel.textContent = `Right at avg (${DATASET_AVG.toFixed(1)})`;
    } else if (diff > 0) {
      benchmarkLabel.textContent = `+${diff.toFixed(2)} above avg`;
    } else {
      benchmarkLabel.textContent = `${diff.toFixed(2)} below avg`;
    }

    const pinPct = clamp(((safeScore - DATASET_MIN) / (DATASET_MAX - DATASET_MIN)) * 100, 2, 98);
    benchmarkPin.style.left = `${pinPct}%`;

    buildMetricTiles(payload);
    buildInsights(payload);

    // Reset gauge so transition always sweeps smoothly
    gaugeProgress.style.transition = "none";
    gaugeProgress.style.strokeDashoffset = String(GAUGE_CIRCUMFERENCE);

    setCardState("result");

    // Trigger sweep on next frame
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        gaugeProgress.style.transition = "stroke-dashoffset 1.05s cubic-bezier(0.22, 1, 0.36, 1)";
        const offset = GAUGE_CIRCUMFERENCE * (1 - safeScore / 10);
        gaugeProgress.style.strokeDashoffset = String(offset);
      });
    });

    animateScore(safeScore);

    lastResult = { score: safeScore, tier, payload };
    saveToHistory(safeScore, tier, payload);
  }

  /* ---------------- History (localStorage) ---------------- */
  function loadHistory() {
    try {
      const raw = localStorage.getItem(STORAGE_HISTORY_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function saveToHistory(score, tier, payload) {
    const entry = {
      score: Number(score.toFixed(2)),
      label: tier.label,
      primary: tier.primary,
      soft: tier.soft,
      text: tier.text,
      meta: `${payload.Most_Used_Platform} · ${payload.Avg_Daily_Usage_Hours}h use · ${payload.Sleep_Hours_Per_Night}h sleep`,
      ts: Date.now(),
    };
    const list = [entry, ...loadHistory()].slice(0, 5);
    try {
      localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(list));
    } catch {
      // Ignore storage quota errors
    }
    renderHistory(list);
  }

  function renderHistory(list = loadHistory()) {
    if (!list.length) {
      historyCard.classList.add("hidden");
      return;
    }
    historyCard.classList.remove("hidden");
    historyList.innerHTML = list
      .map(
        (item) => `
          <li class="history-item">
            <span class="history-meta">${escapeHtml(item.meta)}</span>
            <span class="history-score" style="background:${escapeHtml(item.soft)};color:${escapeHtml(item.text)}">
              ${Number(item.score).toFixed(2)}
            </span>
          </li>`
      )
      .join("");
  }

  clearHistoryBtn.addEventListener("click", () => {
    safeStorageRemove(STORAGE_HISTORY_KEY);
    renderHistory([]);
  });

  /* ---------------- Copy Result ---------------- */
  copyBtn.addEventListener("click", async () => {
    if (!lastResult) return;
    const { score, tier, payload } = lastResult;
    const summary = [
      `MindPulse Mental Health Score: ${score.toFixed(2)} / 10 (${tier.label})`,
      `Platform: ${payload.Most_Used_Platform} (${payload.Purpose_Of_Use}) | Usage: ${payload.Avg_Daily_Usage_Hours}h/day | Unlocks: ${payload.Daily_Unlocks}`,
      `Study: ${payload.Study_Hours}h | Exercise: ${payload.Physical_Activity_Hours}h | Sleep: ${payload.Sleep_Hours_Per_Night}h | Stress: ${payload.Stress_Level}`,
    ].join("\n");

    try {
      await navigator.clipboard.writeText(summary);
      copyBtnLabel.textContent = "Copied!";
    } catch {
      copyBtnLabel.textContent = "Copy failed";
    }
    setTimeout(() => {
      copyBtnLabel.textContent = "Copy Result";
    }, 1800);
  });

  /* ---------------- Submit Handler ---------------- */
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    hideError();

    const payload = readAndValidatePayload();
    if (!payload) return;

    startLoading();
    const startedAt = performance.now();

    try {
      const response = await fetch(`${apiBaseUrl}/predict`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        let detail = `Server returned status ${response.status}.`;
        try {
          const errJson = await response.json();
          if (Array.isArray(errJson.detail) && errJson.detail[0]?.msg) {
            const loc = errJson.detail[0].loc?.slice(-1)[0] || "input";
            detail = `Validation error on ${loc}: ${errJson.detail[0].msg}`;
          } else if (typeof errJson.detail === "string") {
            detail = errJson.detail;
          }
        } catch {
          // Keep generic detail
        }
        throw new Error(detail);
      }

      const data = await response.json();
      if (typeof data.predicted_mental_health_score !== "number") {
        throw new Error("Unexpected response format from server.");
      }

      // Ensure the loading animation gets a brief, smooth moment to play
      const elapsed = performance.now() - startedAt;
      if (elapsed < MIN_LOADING_MS) {
        await new Promise((r) => setTimeout(r, MIN_LOADING_MS - elapsed));
      }

      statusDot.className = "status-dot online";
      statusText.textContent = "API Online";
      stopLoading();
      renderResult(data.predicted_mental_health_score, payload);
    } catch (err) {
      stopLoading();
      setCardState(lastResult ? "result" : "idle");

      if (err instanceof TypeError) {
        statusDot.className = "status-dot offline";
        statusText.textContent = "API Offline";
        showError(
          `Cannot reach ${apiBaseUrl}/predict. Make sure your FastAPI server is running (uvicorn main:app --reload) and CORS is enabled.`
        );
      } else {
        showError(err.message || "Prediction failed. Please try again.");
      }
    }
  });

  // Boot
  updateBalanceBar();
  renderHistory();
  checkApiHealth();
})();
