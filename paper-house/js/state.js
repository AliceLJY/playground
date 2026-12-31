/* 日光纸雕小楼 — 北京时间光影引擎 + 真实状态轮询 + 访客打招呼 + 真实送点心 + 后台暂停 */
window.HOUSE_STATE = (function () {
  const C = window.HOUSE_CONFIG;

  const listeners = new Set();
  const incomingTreatListeners = new Set();

  let failCount = 0;
  let pollTimer = null;
  let demoTimer = null;
  let clockTimer = null;
  let started = false;
  let isPaused = false;

  // ======================================================
  // 访客标签与来路（与 ai-office/office.js 完全一致的键名与算法，跨页不重复计数！）
  // ======================================================
  let visitorTag = "";
  try {
    visitorTag = sessionStorage.getItem("office-visitor") || "";
  } catch (_e) {}
  if (!/^[a-f0-9]{16}$/.test(visitorTag)) {
    const bytes = new Uint8Array(8);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < 8; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    visitorTag = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    try {
      sessionStorage.setItem("office-visitor", visitorTag);
    } catch (_e) {}
  }

  let visitorSource = "";
  try {
    visitorSource = sessionStorage.getItem("office-source") || "";
  } catch (_e) {}
  if (!/^[a-z]{1,12}$/.test(visitorSource)) {
    const sp = new URLSearchParams(location.search);
    const from = (sp.get("from") || "").toLowerCase();
    const ua = navigator.userAgent || "";
    let ref = "";
    try {
      ref = document.referrer ? new URL(document.referrer).hostname : "";
    } catch (_e) {}
    const byRef = [
      [/(^|\.)(t\.co|x\.com|twitter\.com)$/, "x"],
      [/(^|\.)(youtube\.com|youtu\.be)$/, "youtube"],
      [/xiaohongshu|xhslink/, "xhs"],
      [/weixin|wechat|qq\.com$/, "wechat"],
      [/weibo/, "weibo"],
      [/douyin/, "douyin"],
      [/bilibili|b23\.tv/, "bilibili"],
      [/github/, "github"],
      [/google|bing|baidu|sogou|so\.com|duckduckgo/, "search"]
    ];
    visitorSource = /^[a-z]{1,12}$/.test(from)
      ? from
      : /xhsdiscover|xiaohongshu/i.test(ua)
        ? "xhs"
        : /MicroMessenger/i.test(ua)
          ? "wechat"
          : /Twitter/i.test(ua)
            ? "x"
            : /Weibo/i.test(ua)
              ? "weibo"
              : /aweme|Douyin/i.test(ua)
                ? "douyin"
                : /BiliApp/i.test(ua)
                  ? "bilibili"
                  : / QQ\//.test(ua)
                    ? "qq"
                    : (byRef.find(([re]) => re.test(ref)) || [null, ref && ref !== location.hostname ? "other" : "direct"])[1];
    try {
      sessionStorage.setItem("office-source", visitorSource);
    } catch (_e) {}
    if (sp.has("from")) {
      sp.delete("from");
      try {
        history.replaceState(null, "", location.pathname + (sp.size ? "?" + sp : "") + location.hash);
      } catch (_e) {}
    }
  }

  const params = new URLSearchParams(window.location.search);
  const forcedDemo = params.get("demo") === "1";
  const wallMode = params.get("wall") === "1";
  const forcedAt = params.get("at");

  // 已见过的 treats 时间戳（首次打开时把历史旧记录全部吞掉，不重放！）
  const seenTreats = new Set();
  let treatsInitialized = false;

  function cloneSample() {
    return JSON.parse(JSON.stringify(C.SAMPLE_STATE));
  }

  function emptyConnectingData() {
    return {
      updatedAt: null,
      roster: [],
      scene: {},
      visitors: null,
      treats: [],
      demo: false
    };
  }

  let current = {
    mode: forcedDemo ? "demo" : "connecting", // "connecting" | "live" | "demo"
    data: forcedDemo ? cloneSample() : emptyConnectingData(),
    phase: "day",
    timeLabel: "09:00",
    hourFloat: 9,
    lastLiveOkAt: null
  };

  // 解析北京时间（固定 UTC+8）
  function computeClock() {
    let hh = 9;
    let mm = 0;
    if (forcedAt && /^\d{1,2}:\d{2}$/.test(forcedAt.trim())) {
      const parts = forcedAt.trim().split(":");
      hh = Math.max(0, Math.min(23, parseInt(parts[0], 10) || 0));
      mm = Math.max(0, Math.min(59, parseInt(parts[1], 10) || 0));
    } else {
      const now = new Date();
      const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
      const bj = new Date(utcMs + 8 * 3600000);
      hh = bj.getHours();
      mm = bj.getMinutes();
    }

    const hourFloat = hh + mm / 60;
    let phase = "day";
    let greeting = "早安";
    if (hourFloat >= 6 && hourFloat < 17) {
      phase = "day";
      greeting = hourFloat < 11.5 ? "早安" : hourFloat < 14 ? "午间" : "午后";
    } else if (hourFloat >= 17 && hourFloat < 19.5) {
      phase = "evening";
      greeting = "傍晚";
    } else {
      phase = "night";
      greeting = hourFloat >= 19.5 ? "夜里" : "深夜";
    }

    const pad = (n) => String(n).padStart(2, "0");
    return {
      phase,
      hourFloat,
      timeLabel: `${pad(hh)}:${pad(mm)}`,
      greeting
    };
  }

  function updateClock() {
    const info = computeClock();
    const changed = info.phase !== current.phase || info.timeLabel !== current.timeLabel;
    current.phase = info.phase;
    current.timeLabel = info.timeLabel;
    current.hourFloat = info.hourFloat;
    current.greeting = info.greeting;
    document.documentElement.setAttribute("data-phase", info.phase);
    if (changed) emit();
  }

  function emit() {
    const snap = getSnapshot();
    listeners.forEach((fn) => {
      try {
        fn(snap);
      } catch (e) {
        console.error("state listener error:", e);
      }
    });
  }

  function getSnapshot() {
    return {
      mode: current.mode,
      isConnecting: current.mode === "connecting",
      isDemo: current.mode === "demo",
      isWall: wallMode,
      data: current.data,
      phase: current.phase,
      timeLabel: current.timeLabel,
      greeting: current.greeting || "早安",
      hourFloat: current.hourFloat,
      visitorTag,
      visitorSource
    };
  }

  // 演示日常剧本（仅在 ?demo=1 或连续 3 次取不到时使用）
  let demoStep = 0;
  const DEMO_SCENES = [
    {
      statuses: {
        cc: "busy",
        kimi: "busy",
        agy: "unknown",
        muse: "done",
        duet: "idle",
        cobbler: "idle",
        codex: "away",
        grok: "away",
        doubao: "away"
      },
      meeting: [],
      dispatched: ["kimi"],
      visitors: 3
    },
    {
      statuses: {
        cc: "done",
        kimi: "busy",
        agy: "waiting",
        muse: "idle",
        duet: "busy",
        cobbler: "idle",
        codex: "away",
        grok: "away",
        doubao: "away"
      },
      meeting: ["kimi", "duet"],
      dispatched: ["kimi"],
      visitors: 4
    },
    {
      statuses: {
        cc: "busy",
        kimi: "waiting",
        agy: "idle",
        muse: "busy",
        duet: "done",
        cobbler: "idle",
        codex: "away",
        grok: "away",
        doubao: "away"
      },
      meeting: ["cc", "muse"],
      dispatched: ["muse"],
      visitors: 2
    },
    {
      statuses: {
        cc: "busy",
        kimi: "done",
        agy: "unknown",
        muse: "idle",
        duet: "off",
        cobbler: "idle",
        codex: "away",
        grok: "away",
        doubao: "away"
      },
      meeting: [],
      dispatched: [],
      visitors: 5
    }
  ];

  function applyDemoScene(idx) {
    const base = cloneSample();
    const sc = DEMO_SCENES[idx % DEMO_SCENES.length];
    base.demo = true;
    base.visitors = sc.visitors;
    base.scene = {
      meeting: sc.meeting.length ? { kind: "huddle", members: sc.meeting } : null,
      dispatched: sc.dispatched
    };
    base.roster.forEach((m) => {
      if (sc.statuses[m.id]) m.status = sc.statuses[m.id];
      if (m.status === "busy") m.workedToday = (m.workedToday || 0) + idx * 180000;
    });
    current.data = base;
    emit();
  }

  function startDemoInterval() {
    stopDemoTimer();
    if (document.hidden) return;
    demoTimer = window.setInterval(() => {
      if (current.mode !== "demo" || document.hidden) return;
      demoStep = (demoStep + 1) % DEMO_SCENES.length;
      applyDemoScene(demoStep);
    }, 24000);
  }

  function stopDemoTimer() {
    if (demoTimer) {
      clearInterval(demoTimer);
      demoTimer = null;
    }
  }

  function enterDemoMode() {
    if (current.mode === "demo") return;
    current.mode = "demo";
    demoStep = 0;
    applyDemoScene(demoStep);
    startDemoInterval();
  }

  // 打招呼：仅在真实在线、非壁纸模式且页面可见时发一次；演示与壁纸模式都不打招呼！
  function sayHello() {
    if (forcedDemo || wallMode || current.mode !== "live" || document.hidden) return;
    const url = `${C.VISIT_URL}?v=${encodeURIComponent(visitorTag)}&s=${encodeURIComponent(visitorSource)}`;
    const controller = new AbortController();
    const tid = window.setTimeout(() => controller.abort(), C.FETCH_TIMEOUT_MS);
    fetch(url, {
      method: "GET",
      mode: "cors",
      cache: "no-store",
      signal: controller.signal
    })
      .catch(() => {})
      .finally(() => clearTimeout(tid));
  }

  // 真实送点心：演示与壁纸模式都不发；429 或断网当没事，不报错不吓人！
  async function sendRealTreat() {
    if (forcedDemo || wallMode || current.mode !== "live") {
      return { sent: false, demo: true };
    }
    const controller = new AbortController();
    const tid = window.setTimeout(() => controller.abort(), C.FETCH_TIMEOUT_MS);
    try {
      const resp = await fetch(C.TREAT_URL, {
        method: "POST",
        mode: "cors",
        cache: "no-store",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: "dimsum", v: visitorTag }),
        signal: controller.signal
      });
      clearTimeout(tid);
      if (resp.status === 429) {
        return { sent: false, throttled: true };
      }
      if (resp.ok) {
        try {
          const json = await resp.json();
          if (json && json.at) seenTreats.add(String(json.at));
        } catch (_e) {}
        return { sent: true };
      }
      return { sent: false };
    } catch (_e) {
      clearTimeout(tid);
      return { sent: false };
    }
  }

  // 处理真实接口里的 treats（首次打开只记账不重放；之后出现别人送的新东西立刻通知画面！）
  function processIncomingTreats(treats) {
    if (!Array.isArray(treats)) return;
    if (!treatsInitialized) {
      treats.forEach((t) => {
        if (t && t.at) seenTreats.add(String(t.at));
      });
      treatsInitialized = true;
      return;
    }
    treats.forEach((t) => {
      if (!t || !t.at) return;
      const key = String(t.at);
      if (seenTreats.has(key)) return;
      seenTreats.add(key);
      // 限制缓存长度
      while (seenTreats.size > 128) {
        const first = seenTreats.values().next().value;
        seenTreats.delete(first);
      }
      incomingTreatListeners.forEach((fn) => {
        try {
          fn(t);
        } catch (e) {
          console.error("incoming treat listener error:", e);
        }
      });
    });
  }

  // 拉取真实接口（GET，超时 6 秒，每 10 秒一次；后台暂停时不取）
  async function pollOnce() {
    if (forcedDemo || document.hidden) return;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), C.FETCH_TIMEOUT_MS);

    try {
      const resp = await fetch(C.API_URL, {
        method: "GET",
        mode: "cors",
        cache: "no-store",
        signal: controller.signal
      });
      clearTimeout(timeoutId);

      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json();
      if (!json || !Array.isArray(json.roster)) throw new Error("Invalid state payload");

      failCount = 0;
      stopDemoTimer();
      current.mode = json.demo ? "demo" : "live";
      current.data = json;
      current.lastLiveOkAt = Date.now();

      if (current.mode === "live") {
        sayHello();
        processIncomingTreats(json.treats);
      }
      emit();
    } catch (_err) {
      clearTimeout(timeoutId);
      if (document.hidden) return;
      failCount += 1;
      if (failCount >= C.DEMO_FAIL_THRESHOLD) {
        enterDemoMode();
      }
    }
  }

  function startTimers() {
    if (clockTimer) clearInterval(clockTimer);
    clockTimer = window.setInterval(updateClock, 15000);

    if (forcedDemo) {
      startDemoInterval();
    } else {
      if (pollTimer) clearInterval(pollTimer);
      pollTimer = window.setInterval(pollOnce, C.POLL_INTERVAL_MS);
    }
  }

  function stopTimers() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    if (clockTimer) {
      clearInterval(clockTimer);
      clockTimer = null;
    }
    stopDemoTimer();
  }

  // 切到后台立刻停下不取状态，切回来马上接上！
  function handleVisibilityChange() {
    if (!started) return;
    if (document.hidden) {
      isPaused = true;
      stopTimers();
    } else if (isPaused) {
      isPaused = false;
      updateClock();
      if (!forcedDemo) {
        pollOnce();
      }
      startTimers();
    }
  }
  document.addEventListener("visibilitychange", handleVisibilityChange);

  function start() {
    started = true;
    updateClock();
    if (forcedDemo) {
      current.mode = "demo";
      applyDemoScene(0);
    } else {
      current.mode = "connecting";
      current.data = emptyConnectingData();
      emit();
      if (!document.hidden) pollOnce();
    }
    if (!document.hidden) {
      startTimers();
    } else {
      isPaused = true;
    }
  }

  function subscribe(fn) {
    listeners.add(fn);
    fn(getSnapshot());
    return () => listeners.delete(fn);
  }

  function onIncomingTreat(fn) {
    incomingTreatListeners.add(fn);
    return () => incomingTreatListeners.delete(fn);
  }

  function destroy() {
    started = false;
    stopTimers();
    document.removeEventListener("visibilitychange", handleVisibilityChange);
  }

  return {
    start,
    subscribe,
    onIncomingTreat,
    sendRealTreat,
    getSnapshot,
    destroy
  };
})();
