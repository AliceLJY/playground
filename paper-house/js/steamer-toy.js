/* 日光纸雕小楼 — 新玩意：一楼早茶蒸笼升空送点心（单指可玩 + 可选吹气模式 + 减少动态友好） */
window.HOUSE_STEAMER = (function () {
  const C = window.HOUSE_CONFIG;
  const HOME = C.STEAMER_HOME;

  const TREATS_HUMAN = [
    { id: "har_gow", name: "水晶虾饺", color: "#F7EFE6", accent: "#EFA09A" },
    { id: "char_siu", name: "蜜汁叉烧包", color: "#FFFDF7", accent: "#D98A6C" },
    { id: "egg_tart", name: "酥皮蛋挞", color: "#F3C760", accent: "#D99F45" },
    { id: "siu_mai", name: "蟹籽烧卖", color: "#F5D26B", accent: "#E77954" },
    { id: "paper_note", name: "折纸小幸运", color: "#BEE3D5", accent: "#74B89F" }
  ];
  const TREAT_CAT = { id: "fish", name: "香酥小鱼干", color: "#E6B472", accent: "#C58642" };

  let x = HOME.x;
  let y = HOME.y;
  let vx = 0;
  let vy = 0;
  let tilt = 0;

  let mode = "idle"; // "idle" | "dragging" | "blowing" | "falling" | "delivering" | "returning" | "pickTarget"
  let activePointerId = null;
  let dragTargetX = HOME.x;
  let dragTargetY = HOME.y;
  let hoverEntity = null;
  let hoverHoldSec = 0;

  let deliverAnim = null; // { x, y, t, treat, recipientName }
  let deliveredCount = 0;
  try {
    deliveredCount = parseInt(localStorage.getItem("paper_house_treats") || "0", 10) || 0;
  } catch (_e) {
    deliveredCount = 0;
  }

  // 纸雕蒸汽白云粒子
  const clouds = [];
  const confetti = [];

  // 可选柔和拟音（全内置 Web Audio，无外链，仅在用户操作后轻响）
  let sfxEnabled = true;
  let audioCtx = null;
  function ensureAudioCtx() {
    if (!sfxEnabled) return null;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playSoftPop(freqStart, freqEnd, dur) {
    const ac = ensureAudioCtx();
    if (!ac) return;
    try {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "sine";
      const now = ac.currentTime;
      osc.frequency.setValueAtTime(freqStart, now);
      osc.frequency.exponentialRampToValueAtTime(freqEnd, now + dur);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.09, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch (_e) {}
  }

  function playDeliverChime() {
    playSoftPop(523, 659, 0.16);
    window.setTimeout(() => playSoftPop(659, 784, 0.22), 95);
  }

  // 可选麦克风吹气模式（低误触频谱吹气检测，绝不强求权限！）
  let micEnabled = false;
  let micStream = null;
  let micAnalyser = null;
  let micData = null;
  let micBreath = 0;

  async function toggleMic(onStatus) {
    if (micEnabled) {
      stopMic();
      if (onStatus) onStatus(false, "已切回单指拖蒸笼");
      return false;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (onStatus) onStatus(false, "当前浏览器不支持麦克风，用手指按住蒸笼往上拖就能玩");
      return false;
    }
    try {
      micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const AC = window.AudioContext || window.webkitAudioContext;
      const ctx = audioCtx || new AC();
      audioCtx = ctx;
      if (ctx.state === "suspended") await ctx.resume();
      const src = ctx.createMediaStreamSource(micStream);
      micAnalyser = ctx.createAnalyser();
      micAnalyser.fftSize = 256;
      micAnalyser.smoothingTimeConstant = 0.72;
      src.connect(micAnalyser);
      micData = new Uint8Array(micAnalyser.frequencyBinCount);
      micEnabled = true;
      if (onStatus) onStatus(true, "吹气模式开了！对着话筒轻轻吹气，蒸笼就会乘云升起来");
      return true;
    } catch (_e) {
      stopMic();
      if (onStatus) onStatus(false, "没打开麦克风也没事，直接按住一楼蒸笼往上拖就行");
      return false;
    }
  }

  function stopMic() {
    micEnabled = false;
    micBreath = 0;
    if (micStream) {
      micStream.getTracks().forEach((t) => t.stop());
      micStream = null;
    }
    micAnalyser = null;
    micData = null;
  }

  function sampleBreathLevel() {
    if (!micEnabled || !micAnalyser || !micData) return 0;
    micAnalyser.getByteFrequencyData(micData);
    // 吹气能量主要集中在低中频均匀宽带噪声，平滑读取避免突然尖啸
    let sum = 0;
    const len = Math.min(48, micData.length);
    for (let i = 2; i < len; i++) sum += micData[i];
    const avg = sum / (len - 2) / 255;
    // 去底噪阈值
    return Math.max(0, (avg - 0.14) * 2.4);
  }

  function spawnCloud(cx, cy, big) {
    if (clouds.length > 42) clouds.shift();
    clouds.push({
      x: cx + (Math.random() - 0.5) * (big ? 24 : 12),
      y: cy + (Math.random() - 0.5) * 6,
      vx: (Math.random() - 0.5) * 18,
      vy: big ? 16 + Math.random() * 14 : -14 - Math.random() * 10,
      r: big ? 10 + Math.random() * 9 : 4.5 + Math.random() * 4.5,
      life: 0,
      maxLife: big ? 0.9 + Math.random() * 0.4 : 1.1 + Math.random() * 0.5
    });
  }

  function spawnDeliverBurst(cx, cy) {
    const palette = ["#F4B266", "#84C9A7", "#F08C85", "#8AC4E8", "#F9DF8B"];
    for (let i = 0; i < 14; i++) {
      const ang = (Math.PI * 2 * i) / 14 + Math.random() * 0.25;
      const spd = 50 + Math.random() * 75;
      confetti.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 8,
        size: 4 + Math.random() * 4,
        color: palette[i % palette.length],
        life: 0,
        maxLife: 0.9 + Math.random() * 0.45
      });
    }
  }

  // 别人送来新点心时的可视化浮现（不增加自己的计数，温柔提示楼里来好东西啦！）
  let incomingAnim = null; // { x, y, t, kind, name }
  function spawnIncomingTreatVisual(kind) {
    const name = (C.TREAT_KIND_NAMES && C.TREAT_KIND_NAMES[kind]) || "好吃的";
    incomingAnim = {
      x: 514,
      y: 1140,
      t: 0,
      kind: kind || "dimsum",
      name
    };
    spawnDeliverBurst(514, 1142);
    playDeliverChime();
  }
  let onDeliveredCallback = null;
  function setOnDelivered(fn) {
    onDeliveredCallback = fn;
  }

  function completeDelivery(entity, reduced) {
    const isCat = entity.kind === "cat";
    const treat = isCat
      ? TREAT_CAT
      : TREATS_HUMAN[deliveredCount % TREATS_HUMAN.length];
    deliveredCount += 1;
    try {
      localStorage.setItem("paper_house_treats", String(deliveredCount));
    } catch (_e) {}

    // 真实模式下顺手向办公室记一次早茶点心（演示时不发，429 当没事！）
    if (window.HOUSE_STATE && window.HOUSE_STATE.sendRealTreat) {
      window.HOUSE_STATE.sendRealTreat();
    }

    window.HOUSE_CHARACTERS.triggerTreatReaction(entity.id, treat.name);
    if (!reduced) {
      spawnDeliverBurst(x, y - 16);
      playDeliverChime();
    }

    const rName = entity.kind === "member" ? entity.member.name : entity.name;
    // 把纸雕点心图标放到接收者身侧（低于气泡文字），绝不盖住对话气泡里的字！
    const side = entity.x > C.W * 0.68 ? -1 : 1;
    deliverAnim = {
      x: entity.x + side * 36,
      y: entity.kind === "cat" ? entity.y - 16 : entity.y - 54,
      t: 0,
      treat,
      recipientName: rName
    };
    mode = "delivering";
    activePointerId = null;
    hoverEntity = null;
    hoverHoldSec = 0;

    if (onDeliveredCallback) {
      onDeliveredCallback({
        count: deliveredCount,
        recipientName: rName,
        treatName: treat.name
      });
    }
  }

  // 点中蒸笼开始托举（减少动态时进入轻点选人模式）
  function hitSteamer(px, py) {
    return Math.hypot(px - x, py - y) <= 44;
  }

  function onPointerDown(px, py, pointerId, reduced) {
    if (mode === "delivering" || mode === "returning") return false;
    if (!hitSteamer(px, py)) return false;

    if (reduced) {
      mode = mode === "pickTarget" ? "idle" : "pickTarget";
      return true;
    }

    activePointerId = pointerId;
    mode = "dragging";
    // 手指略低于蒸笼 44px，像用手掌托着蒸汽云把蒸笼托上去，绝不遮挡蒸笼！
    dragTargetX = px;
    dragTargetY = Math.max(255, Math.min(HOME.y, py - 44));
    playSoftPop(280, 420, 0.12);
    for (let i = 0; i < 5; i++) spawnCloud(x, y + 14, true);
    return true;
  }

  function onPointerMove(px, py, pointerId) {
    if (mode !== "dragging" || pointerId !== activePointerId) return false;
    dragTargetX = Math.max(115, Math.min(C.W - 115, px));
    dragTargetY = Math.max(250, Math.min(HOME.y + 8, py - 44));
    return true;
  }

  function onPointerUp(pointerId, reduced) {
    if (mode !== "dragging" || pointerId !== activePointerId) return false;
    activePointerId = null;
    // 松手时如果正好在某人/猫身旁，直接立刻送达！
    const near = window.HOUSE_CHARACTERS.findNearestRecipient(x, y, 66);
    if (near && y < HOME.y - 36) {
      completeDelivery(near, reduced);
    } else {
      mode = "falling";
    }
    return true;
  }

  // 减少动态模式或详情卡片里点击「送一笼点心给TA」的直达接口
  function deliverDirectlyTo(entity, reduced) {
    if (!entity) return;
    x = entity.x;
    y = entity.kind === "cat" ? entity.y - 24 : entity.y - 54;
    completeDelivery(entity, reduced);
  }

  let ambientCloudTimer = 0;

  function update(dt, nowSec, reduced) {
    // 1. 平时在一楼桌子上轻轻冒热气云（不看文字也一眼看出这是活的互动蒸笼！）
    if (!reduced && (mode === "idle" || mode === "dragging" || mode === "blowing")) {
      ambientCloudTimer -= dt;
      if (ambientCloudTimer <= 0) {
        ambientCloudTimer = mode === "idle" ? 0.42 : 0.08;
        spawnCloud(x, y + (mode === "idle" ? -12 : 14), mode !== "idle");
      }
    }

    // 2. 吹气模式自动推力（如果用户开了吹气）
    if (micEnabled && !reduced && mode !== "dragging" && mode !== "delivering" && mode !== "returning") {
      const b = sampleBreathLevel();
      micBreath = micBreath * 0.78 + b * 0.22;
      if (micBreath > 0.14) {
        mode = "blowing";
        vy -= micBreath * 440 * dt;
        vy = Math.max(-230, vy);
        // 微微左右摆动巡游，方便吹气也能送到各层
        vx += Math.sin(nowSec * 1.6) * 140 * dt;
        vx *= 0.94;
      } else if (mode === "blowing") {
        mode = "falling";
      }
    }

    // 3. 状态物理机
    if (mode === "idle" || mode === "pickTarget") {
      x += (HOME.x - x) * Math.min(1, dt * 8);
      y += (HOME.y - y) * Math.min(1, dt * 8);
      vx = 0;
      vy = 0;
      tilt *= 0.85;
    } else if (mode === "dragging") {
      const prevX = x;
      // 带柔顺空气浮力的跟随手感
      x += (dragTargetX - x) * Math.min(1, dt * 11);
      y += (dragTargetY - y) * Math.min(1, dt * 11);
      vx = (x - prevX) / Math.max(dt, 0.008);
      tilt = Math.max(-0.22, Math.min(0.22, vx * 0.0007));

      // 在空中悬停在某人/猫身旁 0.45 秒自动开盖送达！
      if (y < HOME.y - 40) {
        const near = window.HOUSE_CHARACTERS.findNearestRecipient(x, y, 56);
        if (near) {
          if (hoverEntity && hoverEntity.id === near.id) {
            hoverHoldSec += dt;
            if (hoverHoldSec >= 0.45) {
              completeDelivery(near, reduced);
            }
          } else {
            hoverEntity = near;
            hoverHoldSec = 0;
          }
        } else {
          hoverEntity = null;
          hoverHoldSec = 0;
        }
      }
    } else if (mode === "blowing") {
      vy += 125 * dt; // 轻缓重力
      x = Math.max(125, Math.min(C.W - 125, x + vx * dt));
      y = Math.max(255, Math.min(HOME.y, y + vy * dt));
      tilt = Math.max(-0.2, Math.min(0.2, vx * 0.0012));

      if (y < HOME.y - 48) {
        const near = window.HOUSE_CHARACTERS.findNearestRecipient(x, y, 58);
        if (near) {
          hoverHoldSec += dt;
          if (hoverHoldSec >= 0.35) {
            completeDelivery(near, reduced);
          }
        } else {
          hoverHoldSec = 0;
        }
      }
    } else if (mode === "falling") {
      // 松手后像小降落伞一样缓缓飘回一楼桌面
      vy = Math.min(165, vy + 220 * dt);
      x += (HOME.x - x) * Math.min(1, dt * 2.4);
      y += vy * dt;
      tilt = Math.sin(nowSec * 5) * 0.07;
      if (y >= HOME.y) {
        x = HOME.x;
        y = HOME.y;
        vy = 0;
        tilt = 0;
        mode = "idle";
      }
    } else if (mode === "delivering") {
      if (deliverAnim) {
        deliverAnim.t += dt;
        if (deliverAnim.t >= 1.5) {
          deliverAnim = null;
          mode = "returning";
        }
      } else {
        mode = "returning";
      }
    } else if (mode === "returning") {
      x += (HOME.x - x) * Math.min(1, dt * 6.5);
      y += (HOME.y - y) * Math.min(1, dt * 6.5);
      tilt *= 0.85;
      if (Math.hypot(HOME.x - x, HOME.y - y) < 3) {
        x = HOME.x;
        y = HOME.y;
        tilt = 0;
        mode = "idle";
      }
    }

    // 4. 更新蒸汽纸云与彩纸粒子
    for (let i = clouds.length - 1; i >= 0; i--) {
      const c = clouds[i];
      c.life += dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.r += dt * 4.5;
      if (c.life >= c.maxLife) clouds.splice(i, 1);
    }
    for (let i = confetti.length - 1; i >= 0; i--) {
      const p = confetti[i];
      p.life += dt;
      p.vy += 180 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
      if (p.life >= p.maxLife) confetti.splice(i, 1);
    }
    if (incomingAnim) {
      incomingAnim.t += dt;
      if (incomingAnim.t >= 3.2) incomingAnim = null;
    }
  }

  function render(ctx, nowSec, phase, reduced) {
    const t = reduced ? 0 : nowSec;

    // 1. 蒸汽白云（层叠哑光棉白圆片，纯正纸雕云质感！）
    clouds.forEach((c) => {
      const ratio = c.life / c.maxLife;
      const alpha = Math.sin(ratio * Math.PI) * (phase === "night" ? 0.72 : 0.82);
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.fillStyle = phase === "night" ? "#FFF7E2" : "#FFFFFF";
      ctx.shadowColor = "rgba(105, 130, 145, 0.14)";
      ctx.shadowBlur = 4;
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    // 2. 托举时的蒸汽云托垫 + 锁定目标环
    if (mode === "dragging" || mode === "blowing") {
      ctx.save();
      ctx.translate(x, y + 18);
      ctx.fillStyle = "rgba(255, 253, 248, 0.92)";
      ctx.shadowColor = "rgba(95, 120, 138, 0.18)";
      ctx.shadowBlur = 8;
      [
        [-14, 2, 11],
        [0, 5, 14],
        [14, 2, 11],
        [-7, -2, 10],
        [8, -2, 10]
      ].forEach(([cx, cy, r]) => {
        ctx.beginPath();
        ctx.arc(cx, cy + Math.sin(t * 7 + cx) * 1.5, r, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();

      // 悬停靠近接收者时画出温柔进度弧
      if (hoverEntity && hoverHoldSec > 0.02) {
        const pct = Math.min(1, hoverHoldSec / 0.45);
        ctx.save();
        ctx.strokeStyle = "#E89B54";
        ctx.lineWidth = 3;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(x, y - 4, 30, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 3. 纸雕竹蒸笼本体
    if (mode !== "delivering") {
      const idleBob = mode === "idle" && !reduced ? Math.sin(t * 3.1) * 1.8 : 0;
      const pulseGlow = mode === "idle" && !reduced ? 0.28 + Math.sin(t * 2.4) * 0.14 : 0;
      ctx.save();
      ctx.translate(x, y + idleBob);
      ctx.rotate(tilt);

      // 在一楼桌面待机时有一圈极温柔的暖光，一眼暗示「可以摸我！」
      if (mode === "idle" || mode === "pickTarget") {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(0, 6, 26, 10, 0, 0, Math.PI * 2);
        ctx.fillStyle = mode === "pickTarget"
          ? "rgba(232, 155, 84, 0.42)"
          : `rgba(255, 224, 150, ${pulseGlow.toFixed(2)})`;
        ctx.fill();
        ctx.restore();
      }

      // 蒸笼底部投影
      ctx.fillStyle = "rgba(85, 70, 56, 0.22)";
      ctx.beginPath();
      ctx.ellipse(2, 12, 20, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // 竹编笼身（温润焦糖竹编卡纸感，清晰跳出浅木桌面）
      ctx.fillStyle = "#CFA46B";
      ctx.strokeStyle = "rgba(155, 110, 58, 0.45)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(-22, -7, 44, 18, 5);
      ctx.fill();
      ctx.stroke();

      // 编织横纹与竹箍
      ctx.strokeStyle = "#A97B44";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-21, -1);
      ctx.lineTo(21, -1);
      ctx.moveTo(-21, 5);
      ctx.lineTo(21, 5);
      ctx.stroke();

      // 拱形竹盖（升空时微微掀开一点缝，透出热气和香味！）
      const lidLift = (mode === "dragging" || mode === "blowing") ? -5 : (mode === "idle" && !reduced ? Math.min(0, Math.sin(t * 3.1) * 1.5) : 0);
      ctx.save();
      ctx.translate(0, lidLift);
      ctx.fillStyle = "#E2BE88";
      ctx.strokeStyle = "rgba(168, 122, 66, 0.45)";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(0, -8, 23, 8.5, 0, Math.PI, Math.PI * 2);
      ctx.lineTo(23, -5);
      ctx.ellipse(0, -5, 23, 5.5, 0, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // 笼盖高光弧线 + 小竹提手
      ctx.strokeStyle = "rgba(255, 248, 232, 0.65)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, -10, 15, 4, 0, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      ctx.strokeStyle = "#9E713B";
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(0, -15, 5.5, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // 极淡的小小向上浮标提示（仅在非壁纸模式待机且尚未送过任何点心时出现，纯图形无文字！）
      const isWall = document.documentElement.getAttribute("data-wall") === "1";
      if (!isWall && mode === "idle" && deliveredCount === 0 && !reduced) {
        const up = Math.sin(t * 3.2) * 3;
        ctx.save();
        ctx.globalAlpha = 0.72;
        ctx.strokeStyle = "#FFFDF8";
        ctx.lineWidth = 2.4;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(-6, -28 + up);
        ctx.lineTo(0, -34 + up);
        ctx.lineTo(6, -28 + up);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    }

    // 4. 送达瞬间：竹盖弹开 + 手工纸雕点心浮现（温和微浮 8px，绝不侵入上方气泡区！）
    if (deliverAnim) {
      const p = Math.min(1, deliverAnim.t / 1.5);
      const lift = Math.sin(Math.min(1, p * 2.2) * Math.PI * 0.5) * 8;
      const alpha = p > 0.75 ? Math.max(0, (1 - p) / 0.25) : 1;
      const tr = deliverAnim.treat;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(deliverAnim.x, deliverAnim.y - lift);

      // 纸雕暖光底圆
      ctx.fillStyle = "rgba(255, 251, 240, 0.96)";
      ctx.shadowColor = "rgba(180, 120, 60, 0.22)";
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowColor = "transparent";

      // 按点心种类画一枚精致纸雕小点心
      if (tr.id === "fish") {
        // 小鱼干
        ctx.fillStyle = tr.color;
        ctx.beginPath();
        ctx.ellipse(-2, 0, 10, 5.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(7, 0);
        ctx.lineTo(14, -5);
        ctx.lineTo(14, 5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#5A4230";
        ctx.beginPath();
        ctx.arc(-6, -1, 1.4, 0, Math.PI * 2);
        ctx.fill();
      } else if (tr.id === "egg_tart") {
        ctx.fillStyle = tr.accent;
        ctx.beginPath();
        ctx.ellipse(0, 2, 12, 7.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = tr.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, 8.5, 5, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (tr.id === "paper_note") {
        ctx.fillStyle = tr.color;
        ctx.beginPath();
        ctx.roundRect(-10, -8, 20, 16, 3);
        ctx.fill();
        ctx.fillStyle = tr.accent;
        ctx.beginPath();
        ctx.arc(0, 0, 4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // 虾饺 / 叉烧包 / 烧卖
        ctx.fillStyle = tr.color;
        ctx.strokeStyle = tr.accent;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 2, 11, Math.PI, Math.PI * 2);
        ctx.quadraticCurveTo(11, 9, 0, 9);
        ctx.quadraticCurveTo(-11, 9, -11, 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // 小褶子
        ctx.beginPath();
        ctx.moveTo(-4, -8);
        ctx.lineTo(-2, -3);
        ctx.moveTo(0, -9);
        ctx.lineTo(0, -3);
        ctx.moveTo(4, -8);
        ctx.lineTo(2, -3);
        ctx.stroke();
      }

      ctx.restore();
    }

    // 5. 别人送来新点心时，在一楼茶桌上浮现一枚手工纸雕礼盒/点心
    if (incomingAnim) {
      const p = Math.min(1, incomingAnim.t / 3.2);
      const lift = Math.sin(Math.min(1, p * 3) * Math.PI * 0.5) * 14;
      const alpha = p > 0.8 ? Math.max(0, (1 - p) / 0.2) : 1;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(incomingAnim.x, incomingAnim.y - lift);

      ctx.fillStyle = "rgba(255, 251, 240, 0.96)";
      ctx.shadowColor = "rgba(180, 120, 60, 0.24)";
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowColor = "transparent";

      const k = incomingAnim.kind;
      if (k === "melon") {
        ctx.fillStyle = "#5EA57B";
        ctx.beginPath();
        ctx.arc(0, -2, 12, 0, Math.PI);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#EE7E74";
        ctx.beginPath();
        ctx.arc(0, -2, 9.5, 0, Math.PI);
        ctx.closePath();
        ctx.fill();
      } else if (k === "milktea" || k === "coffee") {
        ctx.fillStyle = k === "milktea" ? "#E8C39E" : "#A67C5B";
        ctx.beginPath();
        ctx.roundRect(-7, -7, 14, 16, 3);
        ctx.fill();
        ctx.fillStyle = "#FFFDF7";
        ctx.fillRect(-8, -9, 16, 3);
        ctx.strokeStyle = "#7D6250";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(2, -9);
        ctx.lineTo(4, -15);
        ctx.stroke();
      } else if (k === "cake") {
        ctx.fillStyle = "#F7DF9C";
        ctx.beginPath();
        ctx.roundRect(-10, -4, 20, 11, 3);
        ctx.fill();
        ctx.fillStyle = "#FFFDF7";
        ctx.fillRect(-10, -6, 20, 4);
        ctx.fillStyle = "#E77575";
        ctx.beginPath();
        ctx.arc(0, -9, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = "#F7EFE6";
        ctx.strokeStyle = "#EFA09A";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 2, 10, Math.PI, Math.PI * 2);
        ctx.quadraticCurveTo(10, 8, 0, 8);
        ctx.quadraticCurveTo(-10, 8, -10, 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // 迷你纯文字小礼签
      ctx.font = "600 11px 'PingFang SC', 'Hiragino Sans GB', sans-serif";
      const lbl = `客人送来${incomingAnim.name}`;
      const lw = ctx.measureText(lbl).width + 14;
      ctx.fillStyle = "rgba(255, 252, 245, 0.96)";
      ctx.beginPath();
      ctx.roundRect(-lw / 2, -44, lw, 22, 11);
      ctx.fill();
      ctx.strokeStyle = "rgba(224, 154, 112, 0.45)";
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.fillStyle = "#5B4333";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(lbl, 0, -32.5);
      ctx.restore();
    }

    // 6. 纸雕庆祝彩片
    confetti.forEach((p) => {
      const a = Math.max(0, 1 - p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size * 0.35, p.size, p.size * 0.7);
      ctx.restore();
    });
  }

  return {
    update,
    render,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    hitSteamer,
    deliverDirectlyTo,
    toggleMic,
    stopMic,
    setOnDelivered,
    spawnIncomingTreatVisual,
    isPickingTarget: () => mode === "pickTarget",
    cancelPickTarget: () => { if (mode === "pickTarget") mode = "idle"; },
    isDragging: () => mode === "dragging" || mode === "blowing",
    getPosition: () => (mode === "dragging" || mode === "blowing" ? { x, y } : null),
    getDeliveredCount: () => deliveredCount,
    isMicEnabled: () => micEnabled,
    setSfxEnabled: (v) => { sfxEnabled = !!v; },
    isSfxEnabled: () => sfxEnabled
  };
})();
