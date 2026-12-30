/* 日光纸雕小楼 — 主舞台协调器（高清画布、光影切换、人物详情、花名册、唱K、蒸笼） */
(function () {
  const C = window.HOUSE_CONFIG;
  const STATE = window.HOUSE_STATE;
  const CHARS = window.HOUSE_CHARACTERS;
  const STEAMER = window.HOUSE_STEAMER;
  const KTV = window.HOUSE_KTV;

  const canvas = document.getElementById("houseCanvas");
  const ctx = canvas.getContext("2d");
  const a11yLayer = document.getElementById("a11yLayer");
  const toastBanner = document.getElementById("toastBanner");

  // UI 元素引用
  const phasePill = document.getElementById("phasePill");
  const deskPhasePill = document.getElementById("deskPhasePill");
  const connectingPill = document.getElementById("connectingPill");
  const deskConnectingPill = document.getElementById("deskConnectingPill");
  const demoPill = document.getElementById("demoPill");
  const deskDemoPill = document.getElementById("deskDemoPill");
  const visitorPill = document.getElementById("visitorPill");
  const deskVisitorPill = document.getElementById("deskVisitorPill");
  const deskTreatPill = document.getElementById("deskTreatPill");
  const treatCountBadge = document.getElementById("treatCountBadge");
  const mobileTreatPill = document.getElementById("mobileTreatPill");
  const rosterSummary = document.getElementById("rosterSummary");
  const rosterList = document.getElementById("rosterList");
  const awayStrip = document.getElementById("awayStrip");
  const awayList = document.getElementById("awayList");
  const mobileRosterStrip = document.getElementById("mobileRosterStrip");

  const ktvToggleBtn = document.getElementById("ktvToggleBtn");
  const ktvBtnLabel = document.getElementById("ktvBtnLabel");
  const ktvDrawer = document.getElementById("ktvDrawer");
  const ktvBackdrop = document.getElementById("ktvBackdrop");
  const ktvCloseBtn = document.getElementById("ktvCloseBtn");
  const mobileSongList = document.getElementById("mobileSongList");
  const deskSongList = document.getElementById("deskSongList");
  const deskKtvStatus = document.getElementById("deskKtvStatus");
  const mobileKtvStatus = document.getElementById("mobileKtvStatus");

  const micToggleBtn = document.getElementById("micToggleBtn");
  const micBtnLabel = document.getElementById("micBtnLabel");
  const mobileMicBtn = document.getElementById("mobileMicBtn");
  const mobileMicLabel = document.getElementById("mobileMicLabel");
  const sfxToggleBtn = document.getElementById("sfxToggleBtn");
  const sfxBtnLabel = document.getElementById("sfxBtnLabel");

  const detailSheet = document.getElementById("detailSheet");
  const detailBackdrop = document.getElementById("detailBackdrop");
  const detailCloseBtn = document.getElementById("detailCloseBtn");
  const detailAvatar = document.getElementById("detailAvatar");
  const detailName = document.getElementById("detailName");
  const detailRole = document.getElementById("detailRole");
  const detailStatusDot = document.getElementById("detailStatusDot");
  const detailStatusText = document.getElementById("detailStatusText");
  const detailActivity = document.getElementById("detailActivity");
  const detailMeta = document.getElementById("detailMeta");
  const detailActions = document.getElementById("detailActions");

  // 减少动态偏好（响应系统实时切换）
  const motionMQ = window.matchMedia("(prefers-reduced-motion: reduce)");
  let reducedMotion = motionMQ.matches;
  motionMQ.addEventListener("change", (e) => {
    reducedMotion = e.matches;
    if (reducedMotion) STEAMER.stopMic();
  });

  // 按需懒加载三个时段的纸雕底图（第一屏只先下载当前时段那一张，保持极轻首屏！）
  const bgImages = {};
  function getBgImage(phase) {
    if (!bgImages[phase]) {
      const img = new Image();
      img.decoding = "async";
      img.src = `assets/house-${phase}.webp`;
      bgImages[phase] = img;
    }
    return bgImages[phase];
  }

  let currentSnap = STATE.getSnapshot();
  let currentKtv = KTV.getState();
  let selectedId = null;
  let hoveredId = null;
  let isFirstSync = true;
  let toastTimer = null;

  // 温和提示条
  function showToast(msg, durationMs) {
    if (!msg) return;
    toastBanner.textContent = msg;
    toastBanner.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastBanner.hidden = true;
    }, durationMs || 2800);
  }

  // 把工作时长毫秒转成自然中文大白话
  function formatWorked(ms) {
    if (!ms || ms < 60000) return "";
    const mins = Math.round(ms / 60000);
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h > 0 && m > 0) return `今天已经忙了 ${h} 小时 ${m} 分钟`;
    if (h > 0) return `今天已经忙了 ${h} 小时`;
    return `今天已经忙了 ${m} 分钟`;
  }

  // 刷新点心计数组件
  function updateTreatBadges(count) {
    if (deskTreatPill) deskTreatPill.textContent = `已送点心 ${count} 笼`;
    if (treatCountBadge) treatCountBadge.textContent = `${count} 笼`;
    if (mobileTreatPill) mobileTreatPill.textContent = `🥟 ${count}`;
  }
  updateTreatBadges(STEAMER.getDeliveredCount());

  STEAMER.setOnDelivered(({ count, recipientName, treatName }) => {
    updateTreatBadges(count);
    showToast(`热乎的${treatName}送到 ${recipientName} 手边啦！`, 2600);
  });

  // ======================================================
  // 渲染花名册（桌面双栏网格 + 手机底部横滑条）
  // ======================================================
  function renderRosterUI(snap) {
    const roster = Array.isArray(snap.data && snap.data.roster) ? snap.data.roster : [];
    const inHouseMembers = roster.filter((m) => m.status !== "away");
    const awayMembers = roster.filter((m) => m.status === "away");

    const phaseText = `${snap.greeting} · ${snap.timeLabel}`;
    phasePill.textContent = phaseText;
    deskPhasePill.textContent = phaseText;

    // 真实状态连上后严格隐藏「演示」和「连接中…」
    connectingPill.hidden = !snap.isConnecting;
    deskConnectingPill.hidden = !snap.isConnecting;
    demoPill.hidden = !snap.isDemo;
    deskDemoPill.hidden = !snap.isDemo;

    const visitorsText = snap.isConnecting
      ? "连线中"
      : `在看 ${(typeof snap.data.visitors === "number" ? snap.data.visitors : 0) + (snap.isDemo ? 0 : 1)}`; // 接口数的是像素办公室那边的人，这一页自己也算一个
    visitorPill.textContent = visitorsText;
    deskVisitorPill.textContent = visitorsText;

    const busyCount = inHouseMembers.filter((m) => m.status === "busy").length;
    rosterSummary.textContent = snap.isConnecting
      ? "正在连线，看看谁在忙…"
      : `${inHouseMembers.length} 位在楼 · ${busyCount} 位正忙`;

    // 桌面在楼花名册 + 老板 + 两只猫
    rosterList.innerHTML = "";
    const addChip = (container, id, name, color, shortState, isAway) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "roster-chip" + (isAway ? " is-away" : "") + (selectedId === id ? " is-selected" : "");
      btn.setAttribute("role", "listitem");
      btn.dataset.entityId = id;
      btn.innerHTML =
        `<span class="chip-swatch" style="background:${color}"></span>` +
        `<span class="chip-name"></span>` +
        `<span class="chip-state"></span>`;
      btn.querySelector(".chip-name").textContent = name;
      btn.querySelector(".chip-state").textContent = shortState;
      btn.addEventListener("click", () => openEntityDetail(id));
      container.appendChild(btn);
    };

    // 老板与两只猫常驻小楼；未连上真实状态前不摆样例小伙伴，并明示正在连线
    addChip(rosterList, "__boss__", "小试AI", "#EE8D86", currentKtv.isPlaying ? "唱K中" : "老板", false);
    if (snap.isConnecting) {
      const hint = document.createElement("div");
      hint.className = "roster-empty-hint";
      hint.style.gridColumn = "1 / -1";
      hint.textContent = "正在读取小伙伴状态，请稍等…";
      rosterList.appendChild(hint);
    } else {
      inHouseMembers.forEach((m) => {
        const st = C.STATUS_TEXT[m.status] || C.STATUS_TEXT.unknown;
        addChip(rosterList, String(m.id), m.name, m.color || "#8DA66F", st.short, false);
      });
    }
    addChip(rosterList, "__cat_orange__", "小橘", "#EFA555", "天台猫", false);
    addChip(rosterList, "__cat_calico__", "三花", "#E59553", "沙发猫", false);

    // 桌面外出 / 休假贴纸区（严格显示 awayLabel！）
    awayList.innerHTML = "";
    if (!snap.isConnecting && awayMembers.length > 0) {
      awayStrip.hidden = false;
      awayMembers.forEach((m) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "away-tag";
        btn.innerHTML = `<span class="chip-swatch" style="background:${m.color || "#889"}"></span><span></span>`;
        const lbl = m.awayLabel ? `${m.name} · ${m.awayLabel}` : `${m.name} · 不在楼里`;
        btn.querySelectorAll("span")[1].textContent = lbl;
        btn.addEventListener("click", () => openEntityDetail(String(m.id)));
        awayList.appendChild(btn);
      });
    } else {
      awayStrip.hidden = true;
    }

    // 手机底部精简横滑条
    mobileRosterStrip.innerHTML = "";
    addChip(mobileRosterStrip, "__boss__", "小试AI", "#EE8D86", currentKtv.isPlaying ? "♪" : "老板", false);
    if (snap.isConnecting) {
      const mHint = document.createElement("span");
      mHint.className = "roster-empty-hint";
      mHint.textContent = "正在连线小伙伴…";
      mobileRosterStrip.appendChild(mHint);
    } else {
      inHouseMembers.forEach((m) => {
        const st = C.STATUS_TEXT[m.status] || C.STATUS_TEXT.unknown;
        addChip(mobileRosterStrip, String(m.id), m.name, m.color || "#8DA66F", st.short, false);
      });
    }
    addChip(mobileRosterStrip, "__cat_orange__", "小橘", "#EFA555", "猫", false);
    addChip(mobileRosterStrip, "__cat_calico__", "三花", "#E59553", "猫", false);
    if (!snap.isConnecting) {
      awayMembers.forEach((m) => {
        const shortAway = m.awayLabel ? m.awayLabel.split("·")[0].trim() : "外出";
        addChip(mobileRosterStrip, String(m.id), m.name, m.color || "#889", shortAway, true);
      });
    }

    rebuildA11yHotspots();
  }

  // 构建键盘可达的透明无障碍按钮
  function rebuildA11yHotspots() {
    a11yLayer.innerHTML = "";
    const { members, boss, cats } = CHARS.getAllEntities();
    const list = [
      ...members.filter((m) => m.inHouse).map((m) => ({
        id: m.id,
        x: m.x,
        y: m.y - 38,
        label: `${m.member.name}，${m.activityLabel}`
      })),
      { id: boss.id, x: boss.x, y: boss.y - 40, label: `${boss.name}，${boss.activityLabel}` },
      ...cats.map((c) => ({ id: c.id, x: c.x, y: c.y - 10, label: `${c.name}，${c.activityLabel}` }))
    ];
    list.forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "a11y-hotspot";
      btn.style.left = `${(item.x / C.W) * 100}%`;
      btn.style.top = `${(item.y / C.H) * 100}%`;
      btn.style.width = "40px";
      btn.style.height = "40px";
      btn.style.transform = "translate(-50%, -50%)";
      btn.setAttribute("aria-label", item.label);
      btn.addEventListener("click", () => openEntityDetail(item.id));
      a11yLayer.appendChild(btn);
    });
  }

  // ======================================================
  // 渲染二楼唱K歌单（懒加载，点歌才放，再点停）
  // ======================================================
  function renderSongLists(ktvState) {
    currentKtv = ktvState;
    const playing = ktvState.status === "playing";
    const loading = ktvState.status === "loading";

    ktvToggleBtn.classList.toggle("is-playing", playing || loading);
    ktvBtnLabel.textContent = playing && ktvState.activeSong
      ? ktvState.activeSong.title.replace(/[《》]/g, "")
      : loading
        ? "加载中"
        : "唱K";

    const statusLine = ktvState.errorMsg
      ? ktvState.errorMsg
      : playing && ktvState.activeSong
        ? `正在唱 ${ktvState.activeSong.title}（再点停下）`
        : loading
          ? "正在加载歌声…"
          : "点歌才加载，再点停下";
    deskKtvStatus.textContent = statusLine;
    mobileKtvStatus.textContent = statusLine;

    [deskSongList, mobileSongList].forEach((container) => {
      container.innerHTML = "";
      ktvState.songs.forEach((s) => {
        const isMe = ktvState.activeKey === s.key && (playing || loading);
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "song-item" + (isMe ? " is-playing" : "");
        btn.innerHTML =
          `<span class="song-main"><span class="song-title"></span><span class="song-note"></span></span>` +
          `<span class="song-state"></span>`;
        btn.querySelector(".song-title").textContent = s.title;
        btn.querySelector(".song-note").textContent = s.note;
        btn.querySelector(".song-state").textContent = isMe ? (loading ? "加载…" : "■ 停止") : "▶ 放歌";
        btn.addEventListener("click", () => KTV.toggleSong(s.key));
        container.appendChild(btn);
      });
    });

    if (ktvState.errorMsg) {
      showToast(ktvState.errorMsg, 3200);
    }
  }

  // ======================================================
  // 详情浮卡（点击楼里任何人/猫，或点花名册打开）
  // ======================================================
  function openEntityDetail(id) {
    const entity = CHARS.getEntityById(id);
    if (!entity) return;
    closeKtvDrawer();
    selectedId = id;

    detailActions.innerHTML = "";
    detailMeta.hidden = true;

    if (entity.kind === "boss") {
      detailAvatar.style.background = "#EE8D86";
      detailAvatar.textContent = "🎤";
      detailName.textContent = entity.name;
      detailRole.textContent = entity.role;
      detailStatusDot.style.background = "#EE8D86";
      detailStatusText.textContent = currentKtv.isPlaying ? "正在二楼开心唱K" : "在楼里陪大家过日子";
      detailActivity.textContent = entity.activityLabel;

      const singBtn = document.createElement("button");
      singBtn.type = "button";
      singBtn.className = "paper-btn";
      singBtn.textContent = currentKtv.isPlaying ? "切歌 / 停歌" : "点一首歌给她唱";
      singBtn.addEventListener("click", () => {
        closeDetail();
        if (window.innerWidth < 860) openKtvDrawer();
        else KTV.toggleSong("yuyange");
      });
      detailActions.appendChild(singBtn);

      const treatBtn = document.createElement("button");
      treatBtn.type = "button";
      treatBtn.className = "paper-btn ghost";
      treatBtn.textContent = "送一笼点心给小试AI";
      treatBtn.addEventListener("click", () => {
        closeDetail();
        STEAMER.deliverDirectlyTo(entity, reducedMotion);
      });
      detailActions.appendChild(treatBtn);
    } else if (entity.kind === "cat") {
      detailAvatar.style.background = entity.variant === "orange" ? "#F0A754" : "#E59553";
      detailAvatar.textContent = "🐱";
      detailName.textContent = entity.name;
      detailRole.textContent = entity.role;
      detailStatusDot.style.background = "#EFA555";
      detailStatusText.textContent = entity.variant === "orange" ? "暖洋洋晒太阳中" : "舒舒服服听歌打盹";
      detailActivity.textContent = entity.activityLabel;

      const fishBtn = document.createElement("button");
      fishBtn.type = "button";
      fishBtn.className = "paper-btn";
      fishBtn.textContent = `送一笼小鱼干给${entity.name}`;
      fishBtn.addEventListener("click", () => {
        closeDetail();
        STEAMER.deliverDirectlyTo(entity, reducedMotion);
      });
      detailActions.appendChild(fishBtn);
    } else {
      const m = entity.member;
      const st = C.STATUS_TEXT[entity.status] || C.STATUS_TEXT.unknown;
      detailAvatar.style.background = m.color || "#8DA66F";
      detailAvatar.textContent = (m.name || "?").slice(0, 1).toUpperCase();
      detailAvatar.style.color = "#fffdf8";
      detailAvatar.style.fontWeight = "700";

      detailName.textContent = m.name;
      detailRole.textContent = m.role || "小楼伙伴";
      detailStatusDot.style.background = st.dot;
      detailStatusText.textContent = entity.status === "away" && m.awayLabel ? m.awayLabel : st.full;
      detailActivity.textContent = entity.activityLabel;

      const worked = formatWorked(m.workedToday);
      if (worked) {
        detailMeta.textContent = worked;
        detailMeta.hidden = false;
      }

      if (entity.inHouse) {
        const treatBtn = document.createElement("button");
        treatBtn.type = "button";
        treatBtn.className = "paper-btn";
        treatBtn.textContent = `送一笼热早茶给 ${m.name}`;
        treatBtn.addEventListener("click", () => {
          closeDetail();
          STEAMER.deliverDirectlyTo(entity, reducedMotion);
        });
        detailActions.appendChild(treatBtn);
      }
    }

    detailBackdrop.hidden = false;
    detailSheet.hidden = false;
    renderRosterUI(currentSnap);
  }

  function closeDetail() {
    selectedId = null;
    detailBackdrop.hidden = true;
    detailSheet.hidden = true;
    renderRosterUI(currentSnap);
  }

  function openKtvDrawer() {
    closeDetail();
    ktvBackdrop.hidden = false;
    ktvDrawer.hidden = false;
    ktvToggleBtn.setAttribute("aria-expanded", "true");
  }

  function closeKtvDrawer() {
    ktvBackdrop.hidden = true;
    ktvDrawer.hidden = true;
    ktvToggleBtn.setAttribute("aria-expanded", "false");
  }

  // 事件绑定
  detailCloseBtn.addEventListener("click", closeDetail);
  detailBackdrop.addEventListener("click", closeDetail);
  ktvCloseBtn.addEventListener("click", closeKtvDrawer);
  ktvBackdrop.addEventListener("click", closeKtvDrawer);
  ktvToggleBtn.addEventListener("click", () => {
    if (ktvDrawer.hidden) openKtvDrawer();
    else closeKtvDrawer();
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeDetail();
      closeKtvDrawer();
      STEAMER.cancelPickTarget();
    }
  });

  // 吹气按钮与音效按钮
  async function handleMicToggle() {
    const active = await STEAMER.toggleMic((ok, msg) => {
      micToggleBtn.setAttribute("aria-pressed", String(ok));
      mobileMicBtn.setAttribute("aria-pressed", String(ok));
      micBtnLabel.textContent = ok ? "吹气模式：开（点此关闭）" : "试试吹气送蒸笼";
      mobileMicLabel.textContent = ok ? "吹气中" : "吹气";
      showToast(msg, 3000);
    });
    micToggleBtn.setAttribute("aria-pressed", String(active));
    mobileMicBtn.setAttribute("aria-pressed", String(active));
  }
  micToggleBtn.addEventListener("click", handleMicToggle);
  mobileMicBtn.addEventListener("click", handleMicToggle);

  sfxToggleBtn.addEventListener("click", () => {
    const next = !STEAMER.isSfxEnabled();
    STEAMER.setSfxEnabled(next);
    sfxToggleBtn.setAttribute("aria-pressed", String(next));
    sfxBtnLabel.textContent = next ? "音效：开" : "音效：关";
  });

  // ======================================================
  // 画布坐标映射与手势交互（蒸笼拖拽 + 人物点选 + 二楼话筒点歌）
  // ======================================================
  function clientToCanvas(ev) {
    const rect = canvas.getBoundingClientRect();
    const x = ((ev.clientX - rect.left) / rect.width) * C.W;
    const y = ((ev.clientY - rect.top) / rect.height) * C.H;
    return { x, y };
  }

  canvas.addEventListener("pointerdown", (ev) => {
    const { x, y } = clientToCanvas(ev);

    // 1. 如果减少动态模式下刚点了蒸笼，再点任意角色就直接平稳送早茶
    if (STEAMER.isPickingTarget()) {
      const target = CHARS.hitTest(x, y);
      if (target) {
        STEAMER.deliverDirectlyTo(target, reducedMotion);
        return;
      }
      STEAMER.cancelPickTarget();
    }

    // 2. 优先检查是否按住一楼蒸笼
    if (STEAMER.onPointerDown(x, y, ev.pointerId, reducedMotion)) {
      if (canvas.setPointerCapture) {
        try { canvas.setPointerCapture(ev.pointerId); } catch (_e) {}
      }
      if (reducedMotion && STEAMER.isPickingTarget()) {
        showToast("点一下楼里任意一位小伙伴或小猫，把热早茶送给 TA", 2800);
      }
      return;
    }

    // 3. 点到二楼话筒架（未点到人时）→ 直接打开二楼唱K
    const hitEntity = CHARS.hitTest(x, y);
    if (hitEntity) {
      openEntityDetail(hitEntity.id);
      return;
    }

    if (Math.hypot(x - C.MIC_SPOT.x, y - C.MIC_SPOT.y) <= C.MIC_SPOT.r) {
      if (window.innerWidth < 860) openKtvDrawer();
      else KTV.toggleSong(currentKtv.activeKey || "yuyange");
    }
  });

  canvas.addEventListener("pointermove", (ev) => {
    const { x, y } = clientToCanvas(ev);
    if (STEAMER.onPointerMove(x, y, ev.pointerId)) {
      canvas.style.cursor = "grabbing";
      return;
    }
    if (ev.pointerType === "mouse") {
      if (STEAMER.hitSteamer(x, y)) {
        hoveredId = null;
        canvas.style.cursor = "grab";
        return;
      }
      const hit = CHARS.hitTest(x, y);
      hoveredId = hit ? hit.id : null;
      const nearMic = Math.hypot(x - C.MIC_SPOT.x, y - C.MIC_SPOT.y) <= C.MIC_SPOT.r;
      canvas.style.cursor = hit || nearMic ? "pointer" : "default";
    }
  });

  function handlePointerRelease(ev) {
    STEAMER.onPointerUp(ev.pointerId, reducedMotion);
    if (canvas.releasePointerCapture) {
      try { canvas.releasePointerCapture(ev.pointerId); } catch (_e) {}
    }
  }
  canvas.addEventListener("pointerup", handlePointerRelease);
  canvas.addEventListener("pointercancel", handlePointerRelease);
  canvas.addEventListener("pointerleave", () => {
    hoveredId = null;
  });

  // ======================================================
  // 动态环境微光（泳池水面波光 + 夜晚柔灯微闪，减少动态时完全静止）
  // ======================================================
  function drawAmbientEffects(nowSec, phase) {
    const t = reducedMotion ? 0 : nowSec;

    // 四楼泳池轻盈纸雕波光
    ctx.save();
    ctx.strokeStyle = phase === "night"
      ? "rgba(185, 252, 255, 0.36)"
      : phase === "evening"
        ? "rgba(255, 232, 198, 0.44)"
        : "rgba(255, 255, 255, 0.50)";
    ctx.lineWidth = 1.6;
    ctx.lineCap = "round";
    for (let i = 0; i < 3; i++) {
      const shift = reducedMotion ? 0 : Math.sin(t * 1.4 + i * 2.1) * 7;
      const rx = 166 + i * 62 + shift;
      const ry = 312 + (i % 2) * 16;
      ctx.beginPath();
      ctx.moveTo(rx - 14, ry);
      ctx.quadraticCurveTo(rx, ry - 2.5, rx + 14, ry);
      ctx.stroke();
    }
    ctx.restore();

    // 夜里：二楼唱K时微微晕开柔和浅粉湖蓝微光（减少动态时静止柔和，不闪）
    if (phase === "night" && currentKtv.isPlaying) {
      const pulse = reducedMotion ? 0.16 : 0.14 + Math.sin(t * 2.8) * 0.05;
      ctx.save();
      const grad = ctx.createRadialGradient(278, 860, 12, 278, 860, 140);
      grad.addColorStop(0, `rgba(255, 168, 200, ${pulse})`);
      grad.addColorStop(0.55, `rgba(120, 224, 240, ${pulse * 0.65})`);
      grad.addColorStop(1, "rgba(120, 224, 240, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(105, 694, 340, 252);
      ctx.restore();
    }

    // 二楼话筒微弱光圈提示（正在放歌时更明显）
    if (currentKtv.isPlaying) {
      ctx.save();
      const r = reducedMotion ? 16 : 14 + Math.sin(t * 4.5) * 3;
      ctx.strokeStyle = "rgba(238, 141, 134, 0.52)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(C.MIC_SPOT.x - 4, C.MIC_SPOT.y - 36, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 先启动状态引擎计算准确初始态（含 ?at= 与 ?demo=1），再订阅渲染，避免首帧闪烁移位
  STATE.start();

  STATE.subscribe((snap) => {
    currentSnap = snap;
    getBgImage(snap.phase); // 立刻加载当前时段底图
    const hasRoster = Array.isArray(snap.data && snap.data.roster) && snap.data.roster.length > 0;
    CHARS.syncRoster(snap.data, isFirstSync);
    if (hasRoster) isFirstSync = false;
    renderRosterUI(snap);
  });

  KTV.subscribe((ktvState) => {
    renderSongLists(ktvState);
    renderRosterUI(currentSnap);
  });

  // ======================================================
  // 高帧率主渲染循环（自动支持高清 DPR，手机流畅不卡）
  // ======================================================
  let lastMs = performance.now();

  function frame(nowMs) {
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) / 1000));
    lastMs = nowMs;
    const nowSec = nowMs / 1000;
    const phase = currentSnap.phase || "day";

    // 更新物理与角色动作
    STEAMER.update(dt, nowSec, reducedMotion);
    CHARS.update(dt, nowSec, {
      reducedMotion,
      isPlayingSong: currentKtv.isPlaying,
      steamerPos: STEAMER.getPosition()
    });

    // 清空画布并绘入像素对齐的纸雕空楼底图
    ctx.clearRect(0, 0, C.W, C.H);
    const bg = getBgImage(phase);
    if (bg && bg.complete && bg.naturalWidth > 0) {
      ctx.drawImage(bg, 0, 0, C.W, C.H);
    } else {
      // 图片首帧到达前用柔和纸底色占位
      ctx.fillStyle = phase === "night" ? "#314B75" : phase === "evening" ? "#E8BFC2" : "#D6ECF5";
      ctx.fillRect(0, 0, C.W, C.H);
    }

    drawAmbientEffects(nowSec, phase);

    // 绘制全部在楼小伙伴、老板小试AI、两只猫 + 精确楼层裁切与前景遮挡
    CHARS.renderAll(ctx, bg, nowSec, phase, reducedMotion, {
      selectedId,
      hoveredId,
      isPlayingSong: currentKtv.isPlaying
    });

    // 绘制一楼早茶蒸笼与蒸汽白云（浮在楼层之上，升空跨层清晰无比！）
    STEAMER.render(ctx, nowSec, phase, reducedMotion);

    // 顶层无裁切绘制对话气泡与悬停/选中名签（绝不被楼板截断，绝不被点心图标挡住！）
    CHARS.renderOverlays(ctx, nowSec, phase, {
      selectedId,
      hoveredId
    });

    // 连接中轻柔水纹卡片提示（仅在未拿到真实状态且未进演示时）
    if (currentSnap.isConnecting) {
      ctx.save();
      ctx.font = "600 13px 'PingFang SC', 'Hiragino Sans GB', sans-serif";
      const msg = "正在连线小楼，看看小伙伴在忙什么…";
      const tw = ctx.measureText(msg).width + 28;
      const th = 32;
      const cx = C.W / 2;
      const cy = 532;
      ctx.fillStyle = "rgba(255, 252, 245, 0.94)";
      ctx.shadowColor = "rgba(60, 82, 96, 0.16)";
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 3;
      ctx.beginPath();
      ctx.roundRect(cx - tw / 2, cy - th / 2, tw, th, 16);
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.strokeStyle = "rgba(110, 155, 168, 0.35)";
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = "#486875";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(msg, cx, cy + 0.5);
      ctx.restore();
    }

    window.requestAnimationFrame(frame);
  }

  window.requestAnimationFrame(frame);
})();
