/* 日光纸雕小楼 — 北京时间光影引擎 + 真实状态轮询 + 演示日常编排 */
window.HOUSE_STATE = (function () {
  const C = window.HOUSE_CONFIG;

  const listeners = new Set();
  let failCount = 0;
  let pollTimer = null;
  let demoTimer = null;
  let clockTimer = null;

  const params = new URLSearchParams(window.location.search);
  const forcedDemo = params.get("demo") === "1";
  const forcedAt = params.get("at"); // 格式如 "20:30" 或 "09:00"

  // 深拷贝样例状态作为初始兜底
  function cloneSample() {
    return JSON.parse(JSON.stringify(C.SAMPLE_STATE));
  }

  // 还没连上真实接口前，绝不先摆出样例里的人假装在线
  function emptyConnectingData() {
    return {
      updatedAt: null,
      roster: [],
      scene: {},
      visitors: null,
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

  // 解析北京时间（固定 UTC+8，不依赖访问者所在时区）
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
      data: current.data,
      phase: current.phase,
      timeLabel: current.timeLabel,
      greeting: current.greeting || "早安",
      hourFloat: current.hourFloat
    };
  }

  // 演示模式下的真实感日常轮转（基于样例 10 人，随时间鲜活变化，体现 busy / idle / waiting / done / off / unknown / away 全状态！）
  let demoStep = 0;
  const DEMO_SCENES = [
    // 第 0 幕：开场四层满满生活气（4F 泳池游泳 + 3F 书桌打字 + 圆桌忙活 + 信号不明 + 2F 唱K/庆祝/吊床睡觉 + 1F 喝早茶）
    {
      statuses: {
        cc: "busy",
        kimi: "busy",
        agy: "unknown",
        etwin: "off",
        muse: "done",
        duet: "idle",
        cobbler: "idle",
        codex: "away",
        grok: "away",
        doubao: "away"
      },
      meeting: [],
      visitors: 3
    },
    // 第 1 幕：Muse 来找老板拍板，Duet 去忙，CC 刚交完活庆祝
    {
      statuses: {
        cc: "done",
        kimi: "busy",
        agy: "waiting",
        etwin: "off",
        muse: "idle",
        duet: "busy",
        cobbler: "idle",
        codex: "away",
        grok: "away",
        doubao: "away"
      },
      meeting: ["kimi", "duet"],
      visitors: 4
    },
    // 第 2 幕：Kimi 等老板拍板，Agy 恢复信号去喝早茶，etwin 醒来闲逛，Muse 开始忙
    {
      statuses: {
        cc: "busy",
        kimi: "waiting",
        agy: "idle",
        etwin: "idle",
        muse: "busy",
        duet: "done",
        cobbler: "idle",
        codex: "away",
        grok: "away",
        doubao: "away"
      },
      meeting: ["cc", "muse"],
      visitors: 2
    },
    // 第 3 幕：回归热闹的一幕，Duet 睡午觉/夜觉，Agy 信号偶尔飘一下
    {
      statuses: {
        cc: "busy",
        kimi: "done",
        agy: "unknown",
        etwin: "waiting",
        muse: "idle",
        duet: "off",
        cobbler: "idle",
        codex: "away",
        grok: "away",
        doubao: "away"
      },
      meeting: [],
      visitors: 5
    }
  ];

  function applyDemoScene(idx) {
    const base = cloneSample();
    const sc = DEMO_SCENES[idx % DEMO_SCENES.length];
    base.demo = true;
    base.visitors = sc.visitors;
    base.scene = {
      meeting: sc.meeting.length ? { kind: "huddle", members: sc.meeting } : null
    };
    base.roster.forEach((m) => {
      if (sc.statuses[m.id]) {
        m.status = sc.statuses[m.id];
      }
      // 在演示模式下让忙活的人累加一点今日工时
      if (m.status === "busy") {
        m.workedToday = (m.workedToday || 0) + idx * 180000;
      }
    });
    current.data = base;
    emit();
  }

  function enterDemoMode() {
    if (current.mode === "demo") return;
    current.mode = "demo";
    demoStep = 0;
    applyDemoScene(demoStep);
    if (!demoTimer) {
      demoTimer = window.setInterval(() => {
        if (current.mode !== "demo") return;
        demoStep = (demoStep + 1) % DEMO_SCENES.length;
        applyDemoScene(demoStep);
      }, 24000);
    }
  }

  function stopDemoTimer() {
    if (demoTimer) {
      clearInterval(demoTimer);
      demoTimer = null;
    }
  }

  // 拉取真实接口（GET，超时 6 秒，每 10 秒一次）
  async function pollOnce() {
    if (forcedDemo) return;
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

      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      const json = await resp.json();
      if (!json || !Array.isArray(json.roster)) {
        throw new Error("Invalid state payload");
      }

      failCount = 0;
      stopDemoTimer();
      current.mode = json.demo ? "demo" : "live";
      current.data = json;
      current.lastLiveOkAt = Date.now();
      emit();
    } catch (_err) {
      clearTimeout(timeoutId);
      failCount += 1;
      if (failCount >= C.DEMO_FAIL_THRESHOLD) {
        enterDemoMode();
      }
    }
  }

  function start() {
    updateClock();
    clockTimer = window.setInterval(updateClock, 15000);

    if (forcedDemo) {
      current.mode = "demo";
      applyDemoScene(0);
      demoTimer = window.setInterval(() => {
        demoStep = (demoStep + 1) % DEMO_SCENES.length;
        applyDemoScene(demoStep);
      }, 24000);
    } else {
      // 未取到真实数据前保持「连接中…」状态，绝不预先摆出样例小伙伴
      current.mode = "connecting";
      current.data = emptyConnectingData();
      emit();
      pollOnce();
      pollTimer = window.setInterval(pollOnce, C.POLL_INTERVAL_MS);
    }
  }

  function subscribe(fn) {
    listeners.add(fn);
    fn(getSnapshot());
    return () => listeners.delete(fn);
  }

  function destroy() {
    if (pollTimer) clearInterval(pollTimer);
    if (demoTimer) clearInterval(demoTimer);
    if (clockTimer) clearInterval(clockTimer);
  }

  return {
    start,
    subscribe,
    getSnapshot,
    destroy
  };
})();
