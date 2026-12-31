/* 日光纸雕小楼 — 主舞台协调器（等比零变形、后台暂停、柔滑渐显、唱K提示条、客人与来礼） */
(function () {
  const C = window.HOUSE_CONFIG;
  const STATE = window.HOUSE_STATE;
  const CHARS = window.HOUSE_CHARACTERS;
  const STEAMER = window.HOUSE_STEAMER;
  const KTV = window.HOUSE_KTV;
  const WALL = window.HOUSE_WALL;

  const isWall = new URLSearchParams(window.location.search).get("wall") === "1";
  if (isWall) {
    document.documentElement.setAttribute("data-wall", "1");
  }

  const dioramaFrame = document.getElementById("dioramaFrame");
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

  // 放歌收起后的醒目正在播放控制条
  const nowPlayingBar = document.getElementById("nowPlayingBar");
  const npSongText = document.getElementById("npSongText");
  const npOpenBtn = document.getElementById("npOpenBtn");
  const npStopBtn = document.getElementById("npStopBtn");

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

  const motionMQ = window.matchMedia("(prefers-reduced-motion: reduce)");
  let reducedMotion = motionMQ.matches;
  motionMQ.addEventListener("change", (e) => {
    reducedMotion = e.matches;
    if (reducedMotion) STEAMER.stopMic();
  });

  // 按需加载三时段纸雕底图 + 平滑淡入（普通模式只载 house-*.webp，壁纸模式只载 wall-*.webp！）
  const bgImages = {};
  const bgLoadedAt = {};
  function getBgImage(phase) {
    if (isWall && WALL) {
      return WALL.getWallImage(phase);
    }
    if (!bgImages[phase]) {
      const img = new Image();
      img.decoding = "async";
      img.addEventListener("load", () => {
        bgLoadedAt[phase] = performance.now();
      });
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
  let isFirstVisitorSync = true;
  let toastTimer = null;

  function showToast(msg, durationMs) {
    if (!msg) return;
    toastBanner.textContent = msg;
    toastBanner.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastBanner.hidden = true;
    }, durationMs || 2800);
  }

  function formatWorked(ms) {
    if (!ms || ms < 60000) return "";
    const mins = Math.round(ms / 60000);
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h > 0 && m > 0) return `今天已经忙了 ${h} 小时 ${m} 分钟`;
    if (h > 0) return `今天已经忙了 ${h} 小时`;
    return `今天已经忙了 ${m} 分钟`;
  }

  function updateTreatBadges(count) {
    if (deskTreatPill) deskTreatPill.textContent = `已送点心 ${count} 笼`;
    if (treatCountBadge) treatCountBadge.textContent = `${count} 笼`;
    if (mobileTreatPill) mobileTreatPill.textContent = `🥟${count}`;
  }
  updateTreatBadges(STEAMER.getDeliveredCount());

  STEAMER.setOnDelivered(({ count, recipientName, treatName }) => {
    updateTreatBadges(count);
    showToast(`热乎的${treatName}送到 ${recipientName} 手边啦！`, 2600);
  });

  // 收到别人送来的新点心时，楼里立刻开心回应！（壁纸模式只画画面，不弹提示条）
  STATE.onIncomingTreat((t) => {
    const kindName = (C.TREAT_KIND_NAMES && C.TREAT_KIND_NAMES[t.kind]) || "好吃的";
    STEAMER.spawnIncomingTreatVisual(t.kind);
    CHARS.triggerIncomingTreat(kindName);
    if (!isWall) showToast(`有客人送来了${kindName}～`, 3200);
  });

  // 计算展示的在看人数（桌面壁纸模式自己不算客人，绝不保底加到 1；普通模式接口已含自己，仅首次招呼未算进返回 0 时保底 1）
  function computeDisplayVisitors(snap) {
    if (snap.isConnecting) return null;
    const raw = typeof snap.data.visitors === "number" ? snap.data.visitors : 0;
    if (isWall) return Math.max(0, raw);
    if (snap.isDemo) return Math.max(1, raw);
    return raw < 1 ? 1 : raw;
  }

  // ======================================================
  // 渲染花名册与顶栏
  // ======================================================
  function renderRosterUI(snap) {
    const roster = Array.isArray(snap.data && snap.data.roster) ? snap.data.roster : [];
    const inHouseMembers = roster.filter((m) => m.status !== "away");
    const awayMembers = roster.filter((m) => m.status === "away");

    const phaseText = `${snap.greeting} · ${snap.timeLabel}`;
    phasePill.textContent = phaseText;
    deskPhasePill.textContent = phaseText;

    connectingPill.hidden = !snap.isConnecting;
    deskConnectingPill.hidden = !snap.isConnecting;
    demoPill.hidden = !snap.isDemo;
    deskDemoPill.hidden = !snap.isDemo;

    const dispVis = computeDisplayVisitors(snap);
    const visitorsText = dispVis === null ? "连线中" : `在看 ${dispVis}`;
    visitorPill.textContent = visitorsText;
    deskVisitorPill.textContent = visitorsText;

    const busyCount = inHouseMembers.filter((m) => m.status === "busy").length;
    rosterSummary.textContent = snap.isConnecting
      ? "正在连线，看看谁在忙…"
      : `${inHouseMembers.length} 位在楼 · ${busyCount} 位正忙`;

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

  function rebuildA11yHotspots() {
    a11yLayer.innerHTML = "";
    const { members, boss, cats, visitors } = CHARS.getAllEntities();
    const list = [
      ...members.filter((m) => m.inHouse).map((m) => ({
        id: m.id,
        x: m.x,
        y: m.y - 38,
        label: `${m.member.name}，${m.activityLabel}`
      })),
      { id: boss.id, x: boss.x, y: boss.y - 40, label: `${boss.name}，${boss.activityLabel}` },
      ...(visitors || []).map((v) => ({ id: v.id, x: v.x, y: v.y - 34, label: `${v.name}，${v.activityLabel}` })),
      ...cats.map((c) => ({ id: c.id, x: c.x, y: c.y - 10, label: `${c.name}，${c.activityLabel}` }))
    ];
    list.forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "a11y-hotspot";
      btn.style.left = `${(item.x / C.W) * 100}%`;
      btn.style.top = `${(item.y / C.H) * 100}%`;
      btn.style.width = "44px";
      btn.style.height = "44px";
      btn.style.transform = "translate(-50%, -50%)";
      btn.setAttribute("aria-label", item.label);
      btn.addEventListener("click", () => openEntityDetail(item.id));
      a11yLayer.appendChild(btn);
    });
  }

  // ======================================================
  // 渲染二楼唱K歌单 + 收起后依然醒目的「正在放歌 / 一键停止」浮条
  // ======================================================
  function updateNowPlayingBar() {
    const active = currentKtv.status === "playing" || currentKtv.status === "loading";
    const drawerOpen = !ktvDrawer.hidden;
    if (active && currentKtv.activeSong && !drawerOpen) {
      npSongText.textContent = currentKtv.status === "loading"
        ? `加载中${currentKtv.activeSong.title}`
        : `正在唱${currentKtv.activeSong.title}`;
      nowPlayingBar.hidden = false;
    } else {
      nowPlayingBar.hidden = true;
    }
  }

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

    updateNowPlayingBar();

    if (ktvState.errorMsg) {
      showToast(ktvState.errorMsg, 3200);
    }
  }

  npOpenBtn.addEventListener("click", () => {
    if (window.innerWidth < 740 && window.innerHeight > 460) {
      openKtvDrawer();
    } else {
      const card = document.querySelector(".desk-ktv-card");
      if (card) card.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "nearest" });
    }
  });
  npStopBtn.addEventListener("click", () => {
    KTV.stop();
  });

  // ======================================================
  // 详情浮卡（小伙伴 / 老板 / 客人 / 两只猫）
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
        if (window.innerWidth < 740 && window.innerHeight > 460) openKtvDrawer();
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
    } else if (entity.kind === "visitor") {
      detailAvatar.style.background = entity.color || "#EE9B7B";
      detailAvatar.textContent = entity.isSelf ? "你" : "👒";
      detailAvatar.style.color = "#fffdf8";
      detailAvatar.style.fontWeight = "700";
      detailName.textContent = entity.isSelf ? "你（来逛小楼的客人）" : "来串门的客人";
      detailRole.textContent = entity.role;
      detailStatusDot.style.background = entity.color || "#EE9B7B";
      detailStatusText.textContent = "正在楼里四处逛逛";
      detailActivity.textContent = entity.activityLabel;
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
    updateNowPlayingBar();
  }

  function closeKtvDrawer() {
    ktvBackdrop.hidden = true;
    ktvDrawer.hidden = true;
    ktvToggleBtn.setAttribute("aria-expanded", "false");
    updateNowPlayingBar();
  }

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
  // 画布坐标映射与手势交互
  // ======================================================
  function clientToCanvas(ev) {
    const rect = canvas.getBoundingClientRect();
    const x = ((ev.clientX - rect.left) / rect.width) * C.W;
    const y = ((ev.clientY - rect.top) / rect.height) * C.H;
    return { x, y };
  }

  canvas.addEventListener("pointerdown", (ev) => {
    if (isWall) return;
    const { x, y } = clientToCanvas(ev);

    if (STEAMER.isPickingTarget()) {
      const target = CHARS.hitTest(x, y);
      if (target && target.kind !== "visitor") {
        STEAMER.deliverDirectlyTo(target, reducedMotion);
        return;
      }
      STEAMER.cancelPickTarget();
    }

    if (STEAMER.onPointerDown(x, y, ev.pointerId, reducedMotion)) {
      if (canvas.setPointerCapture) {
        try { canvas.setPointerCapture(ev.pointerId); } catch (_e) {}
      }
      if (reducedMotion && STEAMER.isPickingTarget()) {
        showToast("点一下楼里任意一位小伙伴或小猫，把热早茶送给 TA", 2800);
      }
      return;
    }

    const hitEntity = CHARS.hitTest(x, y);
    if (hitEntity) {
      openEntityDetail(hitEntity.id);
      return;
    }

    if (Math.hypot(x - C.MIC_SPOT.x, y - C.MIC_SPOT.y) <= C.MIC_SPOT.r) {
      if (window.innerWidth < 740 && window.innerHeight > 460) openKtvDrawer();
      else KTV.toggleSong(currentKtv.activeKey || "yuyange");
    }
  });

  canvas.addEventListener("pointermove", (ev) => {
    if (isWall) return;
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
  // 底图尚未到达时的柔和纸雕四层骨架（绝不白屏、绝不跳动！）
  // ======================================================
  function drawPlaceholderHouse(phase) {
    const sky = phase === "night" ? "#2E4773" : phase === "evening" ? "#DFB6C4" : "#CFE9F4";
    const wall = phase === "night" ? "#5A739C" : phase === "evening" ? "#F4DEC8" : "#F6F1E6";
    const room = phase === "night" ? "#E8D49E" : phase === "evening" ? "#F6DFC2" : "#F9F3E7";
    const floor = phase === "night" ? "#899DBD" : phase === "evening" ? "#E9C7AA" : "#EFE8D9";

    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, C.W, C.H);

    // 柔和四层纸盒外框
    ctx.fillStyle = wall;
    ctx.beginPath();
    ctx.roundRect(84, 248, 588, 1020, 12);
    ctx.fill();

    // 四个柔和房间色块，待底图到达时原位无缝淡入
    ctx.fillStyle = phase === "night" ? "#59CCD4" : "#A6DCE3";
    ctx.fillRect(126, 290, 234, 94);
    ctx.fillStyle = room;
    ctx.fillRect(104, 408, 548, 258);
    ctx.fillRect(104, 692, 548, 256);
    ctx.fillRect(104, 992, 548, 256);
    ctx.fillStyle = floor;
    ctx.fillRect(0, 1254, C.W, 90);
  }

  function drawAmbientEffects(nowSec, phase) {
    const t = reducedMotion ? 0 : nowSec;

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

  // ======================================================
  // #ktv 锚点支持（普通模式打开 #ktv 直接亮出二楼歌单，绝不自动放歌！）
  // ======================================================
  let ktvHighlightTimer = null;
  function handleKtvHash() {
    if (isWall) return;
    if ((window.location.hash || "").toLowerCase() !== "#ktv") return;
    const isMobilePortrait = window.innerWidth < 740 && window.innerHeight > 460;
    if (isMobilePortrait) {
      openKtvDrawer();
    } else {
      const card = document.querySelector(".desk-ktv-card");
      if (card) {
        card.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "center" });
        card.classList.add("is-ktv-highlight");
        if (ktvHighlightTimer) clearTimeout(ktvHighlightTimer);
        ktvHighlightTimer = window.setTimeout(() => {
          card.classList.remove("is-ktv-highlight");
        }, 3600);
      }
    }
  }
  window.addEventListener("hashchange", handleKtvHash);

  // 壁纸模式初始化：6 小时安全刷新 + 监听窗口变化重绘全屏无缝背景
  function syncWallBackdrop() {
    if (!isWall || !WALL || !dioramaFrame) return;
    WALL.renderBackdrop(currentSnap.phase || "day", dioramaFrame.getBoundingClientRect());
  }
  if (isWall && WALL) {
    WALL.scheduleSafeReload();
    window.addEventListener("resize", () => {
      WALL.invalidate();
      syncWallBackdrop();
    });
  }

  // 启动状态引擎再订阅
  STATE.start();

  STATE.subscribe((snap) => {
    currentSnap = snap;
    getBgImage(snap.phase);
    const hasRoster = Array.isArray(snap.data && snap.data.roster) && snap.data.roster.length > 0;
    CHARS.syncRoster(snap.data, isFirstSync);
    if (hasRoster) isFirstSync = false;
    // CC 派活给谁，蒸笼就自己飞去给谁送虾饺
    if (hasRoster) STEAMER.setDispatched(snap.data.scene && snap.data.scene.dispatched);

    const dispVis = computeDisplayVisitors(snap);
    if (dispVis !== null) {
      CHARS.syncVisitors(dispVis, isFirstVisitorSync, { markSelf: !isWall });
      isFirstVisitorSync = false;
    } else {
      CHARS.syncVisitors(0, true, { markSelf: !isWall });
    }

    if (isWall && WALL) {
      WALL.updateWallNote(snap);
      syncWallBackdrop();
    } else {
      renderRosterUI(snap);
    }
  });

  KTV.subscribe((ktvState) => {
    renderSongLists(ktvState);
    if (!isWall) renderRosterUI(currentSnap);
  });

  // 首次打开带 #ktv 时立刻展开/点亮歌单
  if (!isWall && (window.location.hash || "").toLowerCase() === "#ktv") {
    window.setTimeout(handleKtvHash, 120);
  }

  // ======================================================
  // 渲染循环 + 切后台立刻停画 + 壁纸模式省电限频（严格 <= 20 帧/秒）
  // ======================================================
  let rafId = null;
  let lastMs = performance.now();
  let lastDrawMs = 0;
  const WALL_MIN_FRAME_MS = 56; // 约 17.8 fps，严格不超过 20 fps（120Hz ProMotion 同样省电！）
  window.__paperHouseFrameCount = 0;
  window.__paperHouseDrawCount = 0;

  function frame(nowMs) {
    if (document.hidden) {
      rafId = null;
      return;
    }
    if (isWall && lastDrawMs > 0 && nowMs - lastDrawMs < WALL_MIN_FRAME_MS) {
      rafId = window.requestAnimationFrame(frame);
      return;
    }
    lastDrawMs = nowMs;
    window.__paperHouseFrameCount += 1;
    window.__paperHouseDrawCount += 1;
    const dt = Math.min(0.1, Math.max(0.001, (nowMs - lastMs) / 1000));
    lastMs = nowMs;
    const nowSec = nowMs / 1000;
    const phase = currentSnap.phase || "day";

    if (isWall && WALL) {
      syncWallBackdrop();
    }

    STEAMER.update(dt, nowSec, reducedMotion);
    CHARS.update(dt, nowSec, {
      reducedMotion,
      isPlayingSong: !isWall && currentKtv.isPlaying,
      steamerPos: STEAMER.getPosition()
    });

    ctx.clearRect(0, 0, C.W, C.H);
    const bg = getBgImage(phase);
    const ready = !!(bg && bg.complete && bg.naturalWidth > 0);

    if (isWall) {
      // 壁纸模式：整幅宽屏底图（含锁定原位小楼）由底层 #wallBackdropCanvas 一次性绘出，
      // 上层 #houseCanvas 保持透明，只叠加小人、两只猫、客人、蒸笼与吊床前景，从根源上杜绝任何拼缝！
      if (!ready) {
        drawPlaceholderHouse(phase);
      }
    } else if (!ready) {
      drawPlaceholderHouse(phase);
    } else {
      const elapsedLoad = bgLoadedAt[phase] ? nowMs - bgLoadedAt[phase] : 999;
      const fadeAlpha = reducedMotion ? 1 : Math.min(1, elapsedLoad / 220);
      if (fadeAlpha < 1) {
        drawPlaceholderHouse(phase);
        ctx.save();
        ctx.globalAlpha = fadeAlpha;
        ctx.drawImage(bg, 0, 0, C.W, C.H);
        ctx.restore();
      } else {
        ctx.drawImage(bg, 0, 0, C.W, C.H);
      }
    }

    drawAmbientEffects(nowSec, phase);

    CHARS.renderAll(ctx, ready ? bg : null, nowSec, phase, reducedMotion, {
      selectedId: isWall ? null : selectedId,
      hoveredId: isWall ? null : hoveredId,
      isPlayingSong: !isWall && currentKtv.isPlaying
    });

    STEAMER.render(ctx, nowSec, phase, reducedMotion);

    CHARS.renderOverlays(ctx, nowSec, phase, {
      selectedId: isWall ? null : selectedId,
      hoveredId: isWall ? null : hoveredId
    });

    if (!isWall && currentSnap.isConnecting) {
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

    rafId = window.requestAnimationFrame(frame);
  }

  function startLoop() {
    if (rafId !== null || document.hidden) return;
    lastMs = performance.now();
    rafId = window.requestAnimationFrame(frame);
  }

  function stopLoop() {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      stopLoop();
    } else {
      startLoop();
    }
  });

  startLoop();
})();
