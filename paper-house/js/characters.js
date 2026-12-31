/* 日光纸雕小楼 — 纸雕多关节小人、老板小试AI、两只猫的动作引擎与渲染器 */
window.HOUSE_CHARACTERS = (function () {
  const C = window.HOUSE_CONFIG;

  // 离屏生成极细棉纸噪点图案（叠加到衣服/皮肤上，告别塑料矢量感）
  let paperPattern = null;
  function getPaperPattern(ctx) {
    if (paperPattern) return paperPattern;
    const p = document.createElement("canvas");
    p.width = 48;
    p.height = 48;
    const g = p.getContext("2d");
    for (let i = 0; i < 180; i++) {
      const x = (i * 29) % 48;
      const y = (i * 17 + Math.floor(i / 5) * 7) % 48;
      g.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.09)" : "rgba(95,78,60,0.05)";
      g.fillRect(x, y, 1.5, 1.5);
    }
    paperPattern = ctx.createPattern(p, "repeat");
    return paperPattern;
  }

  // 根据白天/傍晚/夜里与所在楼层返回统一的环境光色调，让纸雕小人真正融进房间光影里
  function getLightProfile(phase, floor) {
    if (phase === "evening") {
      return {
        shadowColor: "rgba(116, 72, 86, 0.28)",
        shadowDx: 5.5,
        shadowDy: 4.0,
        rimColor: "rgba(145, 92, 74, 0.16)",
        topGlow: "rgba(255, 224, 174, 0.18)",
        ambientFilter: "rgba(255, 190, 140, 0.08)"
      };
    }
    if (phase === "night") {
      if (floor === 4) {
        // 四楼露天月光：清爽月蓝质感（不发亮塑料！）
        return {
          shadowColor: "rgba(22, 34, 58, 0.34)",
          shadowDx: 3.0,
          shadowDy: 4.0,
          rimColor: "rgba(62, 88, 128, 0.24)",
          topGlow: "rgba(180, 215, 255, 0.16)",
          ambientFilter: "rgba(44, 72, 122, 0.26)"
        };
      }
      return {
        shadowColor: "rgba(52, 42, 58, 0.32)",
        shadowDx: 3.0,
        shadowDy: 4.2,
        rimColor: "rgba(128, 96, 62, 0.18)",
        topGlow: "rgba(255, 236, 172, 0.20)",
        ambientFilter: "rgba(255, 218, 134, 0.10)"
      };
    }
    return {
      shadowColor: "rgba(86, 108, 118, 0.24)",
      shadowDx: 3.5,
      shadowDy: 4.0,
      rimColor: "rgba(122, 102, 86, 0.14)",
      topGlow: "rgba(255, 253, 246, 0.20)",
      ambientFilter: null
    };
  }

  // 颜色调亮/调暗辅助
  function shadeHex(hex, amount) {
    if (!hex || hex[0] !== "#" || (hex.length !== 7 && hex.length !== 4)) return hex || "#888";
    let r, g, b;
    if (hex.length === 4) {
      r = parseInt(hex[1] + hex[1], 16);
      g = parseInt(hex[2] + hex[2], 16);
      b = parseInt(hex[3] + hex[3], 16);
    } else {
      r = parseInt(hex.slice(1, 3), 16);
      g = parseInt(hex.slice(3, 5), 16);
      b = parseInt(hex.slice(5, 7), 16);
    }
    const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
    r = clamp(r + amount);
    g = clamp(g + amount);
    b = clamp(b + amount);
    return `rgb(${r},${g},${b})`;
  }

  // 四楼泳池精确水面多边形判定（透视梯形：含 8px 池沿缓冲 y=280..386，任何脚落点在此区内一律只能游泳，绝不站在水面上！）
  function isInsidePoolWater(floor, x, y) {
    if (floor !== 4) return false;
    if (y < 280 || y > 386) return false;
    const leftEdge = 174 - (y - 280) * 0.56;
    const rightEdge = 346 + (y - 280) * 0.22;
    return x >= leftEdge && x <= rightEdge;
  }

  // 计算楼层间真实楼梯与门洞路径（进出四楼泳池严格走后方干木道 y=268 绕过菜箱，从池梯 x=228 下水/上岸，水面内全程游泳；跨层通过 portal 切换！）
  function buildPath(fromFloor, fromX, fromY, toFloor, toX, toY) {
    const pts = [];
    let curF = fromFloor;
    const startInPool = curF === 4 && (fromX < 365 || isInsidePoolWater(4, fromX, fromY));
    const endInPool = toFloor === 4 && (toX < 365 || isInsidePoolWater(4, toX, toY));

    if (curF === toFloor) {
      if (curF === 4 && startInPool && endInPool) {
        // 泳池内换位：直接在水里游过去，绝不站起来！
        pts.push({ x: toX, y: toY, floor: 4, swim: true });
        return pts;
      }
      if (curF === 4 && startInPool && !endInPool) {
        // 从泳池离开到天台：先游到池梯脚 (228, 316) -> 扶梯上干木岸 (228, 268) -> 沿池后木道绕过菜箱
        pts.push({ x: 228, y: 316, floor: 4, swim: true });
        pts.push({ x: 228, y: 268, floor: 4, swim: true });
        pts.push({ x: 372, y: 268, floor: 4 });
        pts.push({ x: 455, y: 278, floor: 4 });
        pts.push({ x: toX, y: toY, floor: 4 });
        return pts;
      }
      if (curF === 4 && !startInPool && endInPool) {
        // 从天台去游泳：沿菜箱后干木道 (455,278)->(372,268)->池梯顶 (228,268) -> 下梯入水 (228,316) -> 游到泳位！
        pts.push({ x: 455, y: 278, floor: 4 });
        pts.push({ x: 372, y: 268, floor: 4 });
        pts.push({ x: 228, y: 268, floor: 4 });
        pts.push({ x: 228, y: 316, floor: 4, swim: true });
        pts.push({ x: toX, y: toY, floor: 4, swim: true });
        return pts;
      }
      pts.push({ x: toX, y: toY, floor: toFloor });
      return pts;
    }

    // 跨层离开四楼泳池：游回池梯 -> 上干木岸 -> 绕过菜箱走向小屋门
    if (startInPool) {
      pts.push({ x: 228, y: 316, floor: 4, swim: true });
      pts.push({ x: 228, y: 268, floor: 4, swim: true });
      pts.push({ x: 372, y: 268, floor: 4 });
      pts.push({ x: 455, y: 278, floor: 4 });
    }

    const step = toFloor > curF ? 1 : -1;
    while (curF !== toFloor) {
      const nextF = curF + step;
      const key = `${curF}-${nextF}`;
      if (key === "1-2") {
        // 一楼左拱门走左薄荷绿门 (324)，右拱门走右薄荷绿门 (434)，绝不跨中柱和茶桌！
        const doorX = fromX < 378 ? 324 : 434;
        pts.push({ x: doorX, y: 1218, floor: 1 });
        pts.push({ x: doorX, y: 1152, floor: 1 });
        pts.push({ x: 468, y: 916, floor: 2, portal: true });
      } else if (key === "2-1") {
        const doorX = toX < 378 ? 324 : 434;
        pts.push({ x: 468, y: 916, floor: 2 });
        pts.push({ x: doorX, y: 1152, floor: 1, portal: true });
        pts.push({ x: doorX, y: 1218, floor: 1 });
      } else {
        const route = C.STAIR_ROUTES[key] || [];
        route.forEach((p) => pts.push({ x: p.x, y: p.y, floor: p.floor, portal: !!p.portal }));
      }
      curF = nextF;
    }

    // 跨层进入四楼泳池：从小屋门走上干木道 -> 绕过菜箱到池梯顶 -> 下水游向目标点
    if (endInPool) {
      pts.push({ x: 455, y: 278, floor: 4 });
      pts.push({ x: 372, y: 268, floor: 4 });
      pts.push({ x: 228, y: 268, floor: 4 });
      pts.push({ x: 228, y: 316, floor: 4, swim: true });
      pts.push({ x: toX, y: toY, floor: 4, swim: true });
    } else {
      pts.push({ x: toX, y: toY, floor: toFloor });
    }
    return pts;
  }

  // ======================================================
  // 实体集合：动态小伙伴 + 老板小试AI + 两只猫（小橘 & 三花）+ 来逛的纸雕客人（最多 6 位）
  // ======================================================
  const actors = new Map(); // id -> actor
  const visitors = []; // 纸雕客人数组，最多 6 位，第一位标为「你」
  let visitorSeq = 0;

  // 二楼吊床前景遮罩缓存（按当前时段底图动态合成，白天/傍晚/夜里零色差！）
  const hammockMaskImg = new Image();
  hammockMaskImg.decoding = "async";
  hammockMaskImg.src = "assets/hammock-mask.png";
  let hammockCacheCanvas = null;
  let hammockCachePhase = "";

  function drawBgRegion(targetCtx, bgImg, x, y, w, h, dx, dy) {
    const outX = dx === undefined ? x : dx;
    const outY = dy === undefined ? y : dy;
    if (bgImg.__wallAnchor) {
      const a = bgImg.__wallAnchor;
      const iw = bgImg.naturalWidth;
      const ih = bgImg.naturalHeight;
      const sx = iw * (a.x + (x / C.W) * a.w);
      const sy = ih * (a.y + (y / C.H) * a.h);
      const sw = iw * ((w / C.W) * a.w);
      const sh = ih * ((h / C.H) * a.h);
      targetCtx.drawImage(bgImg, sx, sy, sw, sh, outX, outY, w, h);
    } else {
      targetCtx.drawImage(bgImg, x, y, w, h, outX, outY, w, h);
    }
  }

  function getHammockForeground(bgImg, phase) {
    if (!bgImg || !bgImg.complete || !bgImg.naturalWidth) return null;
    if (!hammockMaskImg.complete || !hammockMaskImg.naturalWidth) return null;
    const cacheKey = `${phase}|${bgImg.__wallAnchor ? "wall" : "house"}`;
    if (hammockCacheCanvas && hammockCachePhase === cacheKey) return hammockCacheCanvas;
    const occ = C.HAMMOCK_OCC;
    const c = hammockCacheCanvas || document.createElement("canvas");
    c.width = occ.w;
    c.height = occ.h;
    const g = c.getContext("2d");
    g.clearRect(0, 0, occ.w, occ.h);
    g.globalCompositeOperation = "source-over";
    drawBgRegion(g, bgImg, occ.x, occ.y, occ.w, occ.h, 0, 0);
    g.globalCompositeOperation = "destination-in";
    g.drawImage(hammockMaskImg, 0, 0, occ.w, occ.h);
    g.globalCompositeOperation = "source-over";
    hammockCacheCanvas = c;
    hammockCachePhase = cacheKey;
    return c;
  }

  // 为来逛小楼的纸雕客人挑一个不撞小伙伴、不撞柱子的空位
  function pickVisitorSpot(selfVisitor, preferredIdx) {
    const spots = C.VISITOR_SPOTS || [];
    if (!spots.length) return { id: "vis-1f-l", floor: 1, x: 134, y: 1244, facing: 1, label: "在一楼骑楼逛逛" };
    const isClear = (s) => {
      if (s.floor === boss.floor && Math.hypot(s.x - boss.targetX, s.y - boss.targetY) < 46) return false;
      for (const a of actors.values()) {
        if (!a.inHouse) continue;
        const af = a.targetFloor || a.floor;
        if (af === s.floor && Math.hypot(a.targetX - s.x, a.targetY - s.y) < 46) return false;
      }
      for (const v of visitors) {
        if (v === selfVisitor || v.leaving) continue;
        if (v.spotId === s.id) return false;
        const vf = v.targetFloor || v.floor;
        if (vf === s.floor && Math.hypot(v.targetX - s.x, v.targetY - s.y) < 46) return false;
      }
      return true;
    };
    if (typeof preferredIdx === "number") {
      const pref = spots[preferredIdx % spots.length];
      if (isClear(pref)) return pref;
    }
    for (let i = 0; i < spots.length; i++) {
      const s = spots[(i + (preferredIdx || 0)) % spots.length];
      if (isClear(s)) return s;
    }
    return spots[(preferredIdx || 0) % spots.length];
  }

  // 同步来逛的客人数量（最多 6 位；普通模式第一位标「你」，壁纸模式自己不算客人不标「你」！）
  function syncVisitors(count, isInitial, opts) {
    const markSelf = !(opts && opts.markSelf === false);
    const target = Math.max(0, Math.min(6, Math.floor(count || 0)));
    const active = visitors.filter((v) => !v.leaving);

    // 1. 需要新增客人
    while (active.length < target) {
      const hasSelf = visitors.some((v) => !v.leaving && v.isSelf);
      const isSelf = markSelf && !hasSelf;
      const idx = active.length;
      const entrySide = idx % 2 === 0 ? 112 : 644;
      const spot = pickVisitorSpot(null, isSelf ? 0 : idx + 1);
      const palettes = [
        { cloak: "#FAF6EE", scarf: "#EE9B7B", hat: "#F0D594" },
        { cloak: "#F1F7F8", scarf: "#84BEB0", hat: "#DCE9EE" },
        { cloak: "#F9F2F0", scarf: "#D99AA8", hat: "#F4DEC8" },
        { cloak: "#F4F2FA", scarf: "#9E94C9", hat: "#E7DFF2" },
        { cloak: "#F6F7EE", scarf: "#A6BF7C", hat: "#EAE5C8" },
        { cloak: "#FAF4EA", scarf: "#DFAC70", hat: "#F2E2C4" }
      ];
      const pal = palettes[isSelf ? 0 : ((visitorSeq % (palettes.length - 1)) + 1)];
      visitorSeq += 1;
      const v = {
        id: `__visitor_${visitorSeq}__`,
        kind: "visitor",
        isSelf,
        name: isSelf ? "你" : "来串门的客人",
        role: isSelf ? "正在逛日光纸雕小楼的你" : "路过进楼串门的朋友",
        color: pal.scarf,
        palette: pal,
        floor: isInitial ? spot.floor : 1,
        x: isInitial ? spot.x : entrySide,
        y: isInitial ? spot.y : 1244,
        targetFloor: spot.floor,
        targetX: spot.x,
        targetY: spot.y,
        spotId: spot.id,
        facing: spot.facing || 1,
        targetFacing: spot.facing || 1,
        pose: isInitial ? "guestIdle" : "walk",
        path: isInitial ? [] : buildPath(1, entrySide, 1244, spot.floor, spot.x, spot.y),
        activityLabel: spot.label,
        leaving: false,
        walkPhase: idx * 1.1,
        bobSeed: idx * 0.9,
        roamTimer: 16 + idx * 5,
        speech: null,
        speechUntil: 0,
        cheerUntil: 0
      };
      visitors.push(v);
      active.push(v);
    }

    // 2. 人走了 → 非「你」的客人先从一楼走出门！
    while (active.length > target) {
      let victimIdx = active.length - 1;
      if (target > 0 && active[victimIdx].isSelf) {
        victimIdx = active.findIndex((v) => !v.isSelf);
        if (victimIdx < 0) victimIdx = active.length - 1;
      }
      const victim = active.splice(victimIdx, 1)[0];
      victim.leaving = true;
      victim.spotId = null;
      const exitX = victim.x < 378 ? 108 : 648;
      victim.targetFloor = 1;
      victim.targetX = exitX;
      victim.targetY = 1244;
      victim.activityLabel = "挥挥手出门啦";
      victim.path = buildPath(victim.floor, victim.x, victim.y, 1, exitX, 1244);
    }
  }

  const boss = {
    id: "__boss__",
    kind: "boss",
    name: "小试AI",
    role: "小楼老板 · 爱唱歌爱笑的广州女生",
    color: "#EE8D86",
    floor: 2,
    x: C.SPOTS.bossMic.x,
    y: C.SPOTS.bossMic.y,
    targetX: C.SPOTS.bossMic.x,
    targetY: C.SPOTS.bossMic.y,
    path: [],
    facing: 1,
    pose: "sing",
    occlude: null,
    teaSpotId: null,
    activityLabel: "在二楼客厅举着话筒开怀唱歌",
    bobSeed: 0.4,
    blinkTimer: 2.2,
    speech: null,
    speechUntil: 0,
    cheerUntil: 0,
    roamCooldown: 14
  };

  const cats = [
    {
      id: "__cat_orange__",
      kind: "cat",
      variant: "orange",
      name: "小橘",
      role: "天台首席晒太阳官 · 胖橘猫",
      color: "#EFA555",
      floor: 4,
      x: C.SPOTS.catOrangeBench.x,
      y: C.SPOTS.catOrangeBench.y,
      homeX: C.SPOTS.catOrangeBench.x,
      homeY: C.SPOTS.catOrangeBench.y,
      targetX: C.SPOTS.catOrangeBench.x,
      targetY: C.SPOTS.catOrangeBench.y,
      facing: -1,
      pose: "catNap",
      activityLabel: "趴在四楼天台木凳晒太阳打盹",
      tailPhase: 0.5,
      roamTimer: 9,
      speech: null,
      speechUntil: 0,
      happyUntil: 0
    },
    {
      id: "__cat_calico__",
      kind: "cat",
      variant: "calico",
      name: "三花",
      role: "二楼沙发总监 · 三花猫",
      color: "#E59553",
      floor: 2,
      x: C.SPOTS.catCalicoSofa.x,
      y: C.SPOTS.catCalicoSofa.y,
      homeX: C.SPOTS.catCalicoSofa.x,
      homeY: C.SPOTS.catCalicoSofa.y,
      targetX: C.SPOTS.catCalicoSofa.x,
      targetY: C.SPOTS.catCalicoSofa.y,
      facing: 1,
      pose: "catCurl",
      activityLabel: "蜷在二楼沙发靠背听歌打盹",
      tailPhase: 2.1,
      roamTimer: 12,
      speech: null,
      speechUntil: 0,
      happyUntil: 0
    }
  ];

  // 为当前 roster 分配楼内精准工位/活动位，确保绝不叠人、状态变化立刻换动作
  function syncRoster(stateData, isInitial) {
    const roster = Array.isArray(stateData && stateData.roster) ? stateData.roster : [];
    const meetingMembers = new Set(
      (stateData && stateData.scene && stateData.scene.meeting && Array.isArray(stateData.scene.meeting.members))
        ? stateData.scene.meeting.members
        : []
    );

    const aliveIds = new Set(roster.map((m) => String(m.id)));
    for (const key of actors.keys()) {
      if (!aliveIds.has(key)) actors.delete(key);
    }

    // 占座与防挡脸校验：任何两位同层停下来的角色中心距严格 >= 50px
    const usedIds = new Set();
    const takenSpots = [];
    if (boss.floor === 1 && boss.teaSpotId) {
      usedIds.add(boss.teaSpotId);
    }

    function isSpotClear(s) {
      if (!s || usedIds.has(s.id)) return false;
      // 不和老板在二楼话筒位或一楼已坐茶位叠脸
      if (s.floor === boss.floor && Math.hypot(s.x - boss.targetX, s.y - boss.targetY) < 50) {
        return false;
      }
      for (const prev of takenSpots) {
        if (prev.floor === s.floor && Math.hypot(prev.x - s.x, prev.y - s.y) < 50) {
          return false;
        }
      }
      return true;
    }

    function claim(s) {
      usedIds.add(s.id);
      takenSpots.push(s);
      return s;
    }

    function takeSpot(pool, preferredIndex, fallbackPools) {
      const allPools = [pool, ...(fallbackPools || [])].filter(Boolean);
      if (pool && pool.length && typeof preferredIndex === "number" && preferredIndex >= 0) {
        const pref = pool[preferredIndex % pool.length];
        if (isSpotClear(pref)) return claim(pref);
      }
      for (const p of allPools) {
        for (const s of p) {
          if (isSpotClear(s)) return claim(s);
        }
      }
      // 极端情况（超过 12 人同时在楼）：在全楼兜底池再找任意空位
      const emergency = [
        ...C.SPOTS.tea,
        ...C.SPOTS.garden,
        ...C.SPOTS.ktvAudience,
        ...C.SPOTS.work,
        ...C.SPOTS.idleExtra
      ];
      for (const s of emergency) {
        if (isSpotClear(s)) return claim(s);
      }
      return claim(pool[0]);
    }

    // 给 idle 分配多种丰富日常：覆盖 10 人同时闲着绝不重叠！
    const idlePools = [
      C.SPOTS.pool[0],
      C.SPOTS.tea[0],
      C.SPOTS.garden[0],
      C.SPOTS.ktvAudience[0],
      C.SPOTS.tea[1],
      C.SPOTS.pool[1],
      C.SPOTS.tea[2],
      C.SPOTS.ktvAudience[1],
      C.SPOTS.garden[1],
      C.SPOTS.tea[3],
      C.SPOTS.courier[0],
      C.SPOTS.idleExtra[0]
    ];
    let idleOrder = 0;

    roster.forEach((m, idx) => {
      const id = String(m.id);
      let actor = actors.get(id);
      const style = C.getCharacterStyle(m);
      const status = m.status || "unknown";

      if (!actor) {
        const myIdleIdx = status === "idle" ? idleOrder : idx;
        if (status === "idle") idleOrder += 1;
        actor = {
          id,
          kind: "member",
          member: m,
          style,
          status,
          floor: 3,
          x: 360,
          y: 650,
          targetX: 360,
          targetY: 650,
          path: [],
          facing: 1,
          pose: "stand",
          occlude: null,
          driftMin: null,
          driftMax: null,
          activityLabel: "",
          spotId: null,
          inHouse: status !== "away",
          bobSeed: idx * 1.17,
          walkPhase: idx * 0.9,
          blinkTimer: 1.5 + (idx % 4) * 0.7,
          idleRotateTimer: 18 + (idx % 5) * 6,
          idleSlotIndex: myIdleIdx,
          courierDir: -1,
          speech: null,
          speechUntil: 0,
          cheerUntil: 0
        };
        actors.set(id, actor);
      } else {
        actor.member = m;
        actor.style = style;
      }

      const prevStatus = actor.status;
      actor.status = status;

      if (status === "away") {
        actor.inHouse = false;
        actor.spotId = null;
        actor.activityLabel = m.awayLabel ? `${m.awayLabel}（不在楼里）` : "出差或休假中（不在楼里）";
        return;
      }

      actor.inHouse = true;
      let spot = null;

      if (status === "busy") {
        if (meetingMembers.has(id)) {
          spot = takeSpot(C.SPOTS.meeting, -1, [C.SPOTS.work]);
        } else {
          spot = takeSpot(C.SPOTS.work);
        }
      } else if (status === "waiting") {
        spot = takeSpot(C.SPOTS.waiting);
      } else if (status === "done") {
        spot = takeSpot(C.SPOTS.done, -1, [C.SPOTS.tea, C.SPOTS.ktvAudience]);
      } else if (status === "off") {
        spot = takeSpot(C.SPOTS.sleep, -1, [C.SPOTS.tea]);
      } else if (status === "unknown") {
        spot = takeSpot(C.SPOTS.unknown, -1, [C.SPOTS.idleExtra]);
      } else {
        if (m.courier && actor.idleSlotIndex % 2 === 1 && isSpotClear(C.SPOTS.courier[0])) {
          spot = claim(C.SPOTS.courier[0]);
        } else {
          spot = takeSpot(idlePools, actor.idleSlotIndex);
        }
      }

      if (!spot) spot = C.SPOTS.tea[0];

      const spotChanged = actor.spotId !== spot.id || prevStatus !== status;
      actor.spotId = spot.id;
      actor.targetPose = spot.pose;
      actor.targetFacing = spot.facing;
      actor.targetOcclude = spot.occlude || null;
      actor.driftMin = typeof spot.driftMin === "number" ? spot.driftMin : null;
      actor.driftMax = typeof spot.driftMax === "number" ? spot.driftMax : null;
      actor.activityLabel = spot.label;

      if (isInitial || !actor.initialized) {
        actor.floor = spot.floor;
        actor.x = spot.x;
        actor.y = spot.y;
        actor.targetX = spot.x;
        actor.targetY = spot.y;
        actor.pose = spot.pose;
        actor.facing = spot.facing;
        actor.occlude = spot.occlude || null;
        actor.path = [];
        actor.initialized = true;
      } else if (spotChanged) {
        actor.occlude = isInsidePoolWater(actor.floor, actor.x, actor.y) ? "pool" : null;
        actor.path = buildPath(actor.floor, actor.x, actor.y, spot.floor, spot.x, spot.y);
        actor.targetFloor = spot.floor;
        actor.targetX = spot.x;
        actor.targetY = spot.y;
      }
    });
  }

  // 随机让某个 idle 小伙伴换个好玩的地方逛（严格检查防重与防挡脸！）
  function pickNewIdleSpot(actor) {
    actor.idleSlotIndex = (actor.idleSlotIndex + 1) % 10;
    const m = actor.member;
    const poolChoices = [
      C.SPOTS.pool[0],
      C.SPOTS.pool[1],
      C.SPOTS.garden[0],
      C.SPOTS.garden[1],
      C.SPOTS.tea[0],
      C.SPOTS.tea[1],
      C.SPOTS.tea[2],
      C.SPOTS.tea[3],
      C.SPOTS.ktvAudience[0],
      C.SPOTS.ktvAudience[1]
    ];
    if (m && m.courier) {
      poolChoices.push(C.SPOTS.courier[0]);
    }
    const candidates = poolChoices.filter((s) => {
      if (s.id === actor.spotId) return false;
      if (s.floor === boss.floor && Math.hypot(s.x - boss.targetX, s.y - boss.targetY) < 52) return false;
      for (const other of actors.values()) {
        if (other.id === actor.id || !other.inHouse) continue;
        if (other.spotId === s.id) return false;
        const of = other.targetFloor || other.floor;
        if (of === s.floor && Math.hypot(other.targetX - s.x, other.targetY - s.y) < 52) return false;
      }
      return true;
    });
    if (!candidates.length) return;
    const chosen = candidates[actor.idleSlotIndex % candidates.length];
    actor.spotId = chosen.id;
    actor.targetPose = chosen.pose;
    actor.targetFacing = chosen.facing;
    actor.targetOcclude = chosen.occlude || null;
    actor.driftMin = typeof chosen.driftMin === "number" ? chosen.driftMin : null;
    actor.driftMax = typeof chosen.driftMax === "number" ? chosen.driftMax : null;
    actor.activityLabel = chosen.label;
    actor.occlude = null;
    actor.path = buildPath(actor.floor, actor.x, actor.y, chosen.floor, chosen.x, chosen.y);
    actor.targetFloor = chosen.floor;
    actor.targetX = chosen.x;
    actor.targetY = chosen.y;
  }

  // 更新全部角色、老板与两只猫的物理动画与状态机
  function update(dt, nowSec, opts) {
    const reduced = !!(opts && opts.reducedMotion);
    const isPlayingSong = !!(opts && opts.isPlayingSong);
    const steamerPos = opts && opts.steamerPos;

    // 1. 更新 10 位小伙伴
    actors.forEach((a) => {
      if (!a.inHouse) return;

      // 眨眼计时
      a.blinkTimer -= dt;
      if (a.blinkTimer < -0.14) {
        a.blinkTimer = 2.6 + ((a.bobSeed * 1.7) % 3.2);
      }

      if (a.path && a.path.length > 0) {
        if (reduced) {
          // 减少动态：直接平稳落位，不蹦跳奔跑
          const last = a.path[a.path.length - 1];
          a.x = last.x;
          a.y = last.y;
          a.floor = last.floor;
          a.path = [];
          a.pose = a.targetPose;
          a.facing = a.targetFacing;
          a.occlude = a.targetOcclude;
        } else {
          const next = a.path[0];
          if (next.portal) {
            // 楼板/门洞背后瞬切到目标层入口，绝不穿墙浮在楼板前！
            a.x = next.x;
            a.y = next.y;
            a.floor = next.floor;
            a.path.shift();
          } else {
            const dx = next.x - a.x;
            const dy = next.y - a.y;
            const dist = Math.hypot(dx, dy);
            const inWaterNow = !!(next.swim || isInsidePoolWater(a.floor, a.x, a.y));
            const speed = inWaterNow ? 54 : (a.status === "done" ? 96 : 78);
            if (Math.abs(dx) > 1.5) a.facing = dx >= 0 ? 1 : -1;
            a.pose = inWaterNow ? "swim" : "walk";
            a.occlude = inWaterNow ? "pool" : null;
            a.walkPhase += dt * (inWaterNow ? 7.5 : 10.5);

            if (dist <= speed * dt + 1) {
              a.x = next.x;
              a.y = next.y;
              a.floor = next.floor;
              a.path.shift();
              if (a.path.length === 0) {
                a.pose = a.targetPose;
                a.facing = a.targetFacing;
                a.occlude = a.targetOcclude;
              } else {
                const stillWater = !!(a.path[0].swim || isInsidePoolWater(a.floor, a.x, a.y));
                a.pose = stillWater ? "swim" : "walk";
                a.occlude = stillWater ? "pool" : null;
              }
            } else {
              a.x += (dx / dist) * speed * dt;
              a.y += (dy / dist) * speed * dt;
              if (isInsidePoolWater(a.floor, a.x, a.y)) {
                a.pose = "swim";
                a.occlude = "pool";
              }
            }
          }
        }
      } else {
        // 到达工位后的微动态
        if (!reduced && a.pose === "courier") {
          // 送信员在三楼楼梯前走廊小跑，动态避开三楼右侧停驻的伙伴（如信号不明）绝不叠脸！
          let minX = 468;
          let maxX = 542;
          actors.forEach((other) => {
            if (other.id !== a.id && other.inHouse && other.floor === 3 && other.path.length === 0) {
              if (other.x > 500) maxX = Math.min(maxX, other.x - 62);
              if (other.x < 500) minX = Math.max(minX, other.x + 62);
            }
          });
          if (maxX - minX < 18) {
            a.x = Math.max(minX, Math.min(maxX, a.x));
          } else {
            a.x += a.courierDir * 40 * dt;
            a.walkPhase += dt * 11;
            if (a.x < minX) {
              a.x = minX;
              a.courierDir = 1;
            } else if (a.x > maxX) {
              a.x = maxX;
              a.courierDir = -1;
            }
            a.facing = a.courierDir;
          }
        } else if (!reduced && a.pose === "swim") {
          // 泳池里在各自半区慢悠悠游动，两位泳客绝不撞头！
          const dMin = typeof a.driftMin === "number" ? a.driftMin : 200;
          const dMax = typeof a.driftMax === "number" ? a.driftMax : 290;
          const mid = (dMin + dMax) * 0.5;
          const amp = (dMax - dMin) * 0.5;
          a.x = mid + Math.sin(nowSec * 0.65 + a.bobSeed) * amp;
          a.facing = Math.cos(nowSec * 0.65 + a.bobSeed) >= 0 ? 1 : -1;
        }

        // idle 定时换一个休闲活动，让整栋楼真正过日子！
        if (a.status === "idle" && !reduced) {
          a.idleRotateTimer -= dt;
          if (a.idleRotateTimer <= 0) {
            a.idleRotateTimer = 18 + Math.random() * 14;
            pickNewIdleSpot(a);
          }
        }
      }

      // 如果热气蒸笼飘近，朝蒸笼看过去！
      if (steamerPos && a.pose !== "hammock" && a.pose !== "nap") {
        const dSteamer = Math.hypot(steamerPos.x - a.x, steamerPos.y - (a.y - 36));
        a.lookingAtSteamer = dSteamer < 165;
        if (a.lookingAtSteamer && a.path.length === 0) {
          a.facing = steamerPos.x >= a.x ? 1 : -1;
        }
      } else {
        a.lookingAtSteamer = false;
      }
    });

    // 2. 更新老板小试AI
    boss.blinkTimer -= dt;
    if (boss.blinkTimer < -0.14) boss.blinkTimer = 3.1;
    // 如果正在放歌，或者有小伙伴在等老板拍板，她一定留在二楼唱歌/接待！
    const anyoneWaiting = Array.from(actors.values()).some((a) => a.inHouse && a.status === "waiting");
    if (!reduced && boss.path.length === 0) {
      if (isPlayingSong || anyoneWaiting) {
        if (Math.hypot(boss.x - C.SPOTS.bossMic.x, boss.y - C.SPOTS.bossMic.y) > 10 || boss.floor !== 2) {
          boss.occlude = null;
          boss.teaSpotId = null;
          boss.targetX = C.SPOTS.bossMic.x;
          boss.targetY = C.SPOTS.bossMic.y;
          boss.path = buildPath(boss.floor, boss.x, boss.y, 2, C.SPOTS.bossMic.x, C.SPOTS.bossMic.y);
          boss.targetPose = "sing";
          boss.targetOcclude = null;
          boss.targetFacing = 1;
          boss.activityLabel = isPlayingSong ? "正在二楼忘情唱K" : "在二楼客厅笑着和小伙伴聊活";
        } else {
          boss.pose = "sing";
          boss.facing = 1;
          boss.occlude = null;
          boss.teaSpotId = null;
          boss.activityLabel = isPlayingSong
            ? "正举着麦克风开心唱K呢"
            : anyoneWaiting
              ? "在二楼笑着给小伙伴拍板"
              : "在二楼客厅轻哼小调";
        }
      } else {
        boss.roamCooldown -= dt;
        if (boss.roamCooldown <= 0) {
          boss.roamCooldown = 22 + Math.random() * 12;
          // 老板下楼时绝不站在骑楼中柱前！只挑一张空着的早茶椅坐下喝茶
          const freeTea = C.SPOTS.tea.find((s) => {
            for (const other of actors.values()) {
              if (other.inHouse && (other.spotId === s.id || (other.floor === 1 && Math.hypot(other.targetX - s.x, other.targetY - s.y) < 52))) {
                return false;
              }
            }
            return true;
          });
          if (boss.floor === 2 && freeTea && Math.random() < 0.35) {
            boss.occlude = null;
            boss.teaSpotId = freeTea.id;
            boss.targetX = freeTea.x;
            boss.targetY = freeTea.y;
            boss.path = buildPath(2, boss.x, boss.y, 1, freeTea.x, freeTea.y);
            boss.targetPose = "bossTea";
            boss.targetOcclude = freeTea.occlude;
            boss.targetFacing = freeTea.facing;
            boss.activityLabel = "下楼到骑楼坐着喝早茶";
          } else if (boss.floor !== 2) {
            boss.occlude = null;
            boss.teaSpotId = null;
            boss.targetX = C.SPOTS.bossMic.x;
            boss.targetY = C.SPOTS.bossMic.y;
            boss.path = buildPath(boss.floor, boss.x, boss.y, 2, C.SPOTS.bossMic.x, C.SPOTS.bossMic.y);
            boss.targetPose = "sing";
            boss.targetOcclude = null;
            boss.targetFacing = 1;
            boss.activityLabel = "在二楼客厅举着话筒唱歌";
          }
        }
      }
    }

    if (boss.path.length > 0) {
      if (reduced) {
        const last = boss.path[boss.path.length - 1];
        boss.x = last.x;
        boss.y = last.y;
        boss.floor = last.floor;
        boss.path = [];
        boss.pose = boss.targetPose || "sing";
        boss.occlude = boss.targetOcclude || null;
        boss.facing = boss.targetFacing || 1;
      } else {
        const next = boss.path[0];
        if (next.portal) {
          boss.x = next.x;
          boss.y = next.y;
          boss.floor = next.floor;
          boss.path.shift();
        } else {
          const dx = next.x - boss.x;
          const dy = next.y - boss.y;
          const dist = Math.hypot(dx, dy);
          const speed = 78;
          if (Math.abs(dx) > 1.5) boss.facing = dx >= 0 ? 1 : -1;
          boss.pose = "walk";
          boss.walkPhase = (boss.walkPhase || 0) + dt * 10;
          if (dist <= speed * dt + 1) {
            boss.x = next.x;
            boss.y = next.y;
            boss.floor = next.floor;
            boss.path.shift();
            if (boss.path.length === 0) {
              boss.pose = boss.targetPose || "sing";
              boss.occlude = boss.targetOcclude || null;
              boss.facing = boss.targetFacing || 1;
            }
          } else {
            boss.x += (dx / dist) * speed * dt;
            boss.y += (dy / dist) * speed * dt;
          }
        }
      }
    }

    // 3. 更新两只猫（小橘 & 三花）
    cats.forEach((cat) => {
      cat.tailPhase += dt * (reduced ? 0 : 2.6);
      if (reduced) return;

      const dx = cat.targetX - cat.x;
      const dy = cat.targetY - cat.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 2) {
        const sp = 36;
        cat.facing = dx >= 0 ? 1 : -1;
        cat.pose = "catWalk";
        cat.x += (dx / dist) * sp * dt;
        cat.y += (dy / dist) * sp * dt;
      } else {
        cat.pose = cat.variant === "orange" ? "catNap" : "catCurl";
        cat.roamTimer -= dt;
        if (cat.roamTimer <= 0) {
          cat.roamTimer = 11 + Math.random() * 10;
          if (cat.variant === "orange") {
            // 小橘在天台木凳和菜地之间散步
            const atBench = Math.abs(cat.x - cat.homeX) < 12;
            cat.targetX = atBench ? 528 : cat.homeX;
            cat.targetY = atBench ? 350 : cat.homeY;
            cat.activityLabel = atBench ? "溜达到四楼菜地边巡逻" : "趴在四楼天台木凳晒太阳打盹";
          } else {
            // 三花在二楼沙发靠背左右换个姿势窝着
            const atRight = cat.x > 290;
            cat.targetX = atRight ? 248 : cat.homeX;
            cat.targetY = cat.homeY;
            cat.activityLabel = atRight ? "跳到沙发左边听小试AI唱歌" : "蜷在二楼沙发靠背打盹";
          }
        }
      }

      if (steamerPos) {
        const dS = Math.hypot(steamerPos.x - cat.x, steamerPos.y - cat.y);
        cat.lookingAtSteamer = dS < 155;
      } else {
        cat.lookingAtSteamer = false;
      }
    });

    // 4. 更新来逛小楼的纸雕客人（进门漫步、换层逛逛、离开时走到一楼出门）
    for (let i = visitors.length - 1; i >= 0; i--) {
      const v = visitors[i];
      if (v.path && v.path.length > 0) {
        if (reduced) {
          const last = v.path[v.path.length - 1];
          v.x = last.x;
          v.y = last.y;
          v.floor = last.floor;
          v.path = [];
          if (v.leaving) {
            visitors.splice(i, 1);
            continue;
          }
          v.pose = "guestIdle";
          v.facing = v.targetFacing || 1;
        } else {
          const next = v.path[0];
          if (next.portal) {
            v.x = next.x;
            v.y = next.y;
            v.floor = next.floor;
            v.path.shift();
          } else {
            const dx = next.x - v.x;
            const dy = next.y - v.y;
            const dist = Math.hypot(dx, dy);
            const speed = v.leaving ? 82 : 64;
            if (Math.abs(dx) > 1.5) v.facing = dx >= 0 ? 1 : -1;
            v.pose = "walk";
            v.walkPhase += dt * 9.5;
            if (dist <= speed * dt + 1) {
              v.x = next.x;
              v.y = next.y;
              v.floor = next.floor;
              v.path.shift();
              if (v.path.length === 0) {
                if (v.leaving) {
                  visitors.splice(i, 1);
                  continue;
                }
                v.pose = "guestIdle";
                v.facing = v.targetFacing || 1;
              }
            } else {
              v.x += (dx / dist) * speed * dt;
              v.y += (dy / dist) * speed * dt;
            }
          }
        }
      } else if (!reduced && !v.leaving) {
        v.roamTimer -= dt;
        if (v.roamTimer <= 0) {
          v.roamTimer = 18 + Math.random() * 14;
          const nextSpot = pickVisitorSpot(v, Math.floor(Math.random() * (C.VISITOR_SPOTS.length || 1)));
          if (nextSpot && nextSpot.id !== v.spotId) {
            v.spotId = nextSpot.id;
            v.targetFloor = nextSpot.floor;
            v.targetX = nextSpot.x;
            v.targetY = nextSpot.y;
            v.targetFacing = nextSpot.facing || 1;
            v.activityLabel = nextSpot.label;
            v.path = buildPath(v.floor, v.x, v.y, nextSpot.floor, nextSpot.x, nextSpot.y);
          }
        }
      }
    }
  }

  // 收到别人送来的真实点心时，楼里老板与小伙伴开心回应！
  function triggerIncomingTreat(kindName) {
    const now = performance.now();
    boss.cheerUntil = now + 3800;
    boss.speech = `哇，有客人送来${kindName}啦！`;
    boss.speechUntil = now + 3800;
    // 挑一位醒着的在楼小伙伴一起开心
    for (const a of actors.values()) {
      if (a.inHouse && a.status !== "off" && a.status !== "unknown") {
        a.cheerUntil = now + 3400;
        a.speech = `谢谢客人的${kindName}～`;
        a.speechUntil = now + 3400;
        break;
      }
    }
  }

  // 给某个角色或猫触发开心反应 & 一句短气泡（用于蒸笼送到点心时！）
  // CC 派了活、蒸笼把虾饺送到手边：吃一口，开工
  const DISPATCH_LINES = ["收到！吃完就开工", "有虾饺？这活我接了", "虾饺先吃，活马上干", "多谢 CC，这就去办"];
  function triggerDispatchReaction(entityId) {
    const a = actors.get(String(entityId));
    if (!a) return null;
    const now = performance.now();
    a.cheerUntil = now + 2600;
    a.speech = DISPATCH_LINES[Math.floor(Math.random() * DISPATCH_LINES.length)];
    a.speechUntil = now + 3800;
    return a;
  }

  function triggerTreatReaction(entityId, treatName) {
    const now = performance.now();
    const linesMember = [
      `哇，刚出笼的${treatName}！`,
      `热乎的${treatName}，太香啦！`,
      `谢谢投喂${treatName}～`,
      `干活配${treatName}，满血啦！`
    ];
    if (entityId === boss.id) {
      boss.cheerUntil = now + 3800;
      boss.speech = `哈哈，多谢你的${treatName}！`;
      boss.speechUntil = now + 3800;
      return boss;
    }
    const cat = cats.find((c) => c.id === entityId);
    if (cat) {
      cat.happyUntil = now + 4000;
      cat.speech = cat.variant === "orange" ? `喵呜～最爱${treatName}！` : `呼噜噜～谢谢${treatName}！`;
      cat.speechUntil = now + 3800;
      return cat;
    }
    const a = actors.get(entityId);
    if (a) {
      a.cheerUntil = now + 3800;
      if (a.status === "off") {
        a.speech = `嗯…梦到${treatName}了…`;
      } else if (a.status === "unknown") {
        a.speech = `闻到${treatName}香了！`;
      } else {
        a.speech = linesMember[Math.floor(Math.random() * linesMember.length)];
      }
      a.speechUntil = now + 3800;
      return a;
    }
    return null;
  }

  // ======================================================
  // 纸雕质感绘制函数（柔和立体卡纸厚度 + 棉纹 + 自然柔边，告别生硬白框贴纸！）
  // ======================================================
  function drawPaperPath(ctx, drawFn, fillStyle, light, rimWidth) {
    ctx.save();
    ctx.fillStyle = fillStyle;
    drawFn(ctx);
    ctx.fill();

    // 柔和棉纸颗粒
    const pat = getPaperPattern(ctx);
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fill();
    }

    // 昼夜环境光统一揉色（比如夜晚四楼月光、室内纸灯笼暖光）
    if (light.ambientFilter) {
      ctx.fillStyle = light.ambientFilter;
      ctx.fill();
    }

    // 极轻的纸片柔和切边（不再是刺眼粗白边！）
    if (rimWidth !== 0) {
      ctx.strokeStyle = light.rimColor;
      ctx.lineWidth = Math.min(0.95, rimWidth || 0.85);
      ctx.stroke();
    }
    ctx.restore();
  }

  function roundedRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  // 10 种绝不重样的纸雕头顶配饰（手机小屏靠它 + 纯色衣服秒认 10 人！）
  function drawHeadgear(ctx, type, accent, shirt, light) {
    ctx.save();
    if (type === "crown") {
      // CC 总监：暖金折纸小皇冠
      drawPaperPath(ctx, (c) => {
        c.beginPath();
        c.moveTo(-11, -2);
        c.lineTo(-13, -13);
        c.lineTo(-5, -7);
        c.lineTo(0, -16);
        c.lineTo(5, -7);
        c.lineTo(13, -13);
        c.lineTo(11, -2);
        c.closePath();
      }, accent || "#F2C65C", light, 1);
    } else if (type === "headphones") {
      // Kimi：夸张立体大耳机
      ctx.strokeStyle = "#5F72A3";
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.arc(0, 7, 19, Math.PI * 1.06, Math.PI * 1.94);
      ctx.stroke();
      // 左右大耳罩
      drawPaperPath(ctx, (c) => roundedRectPath(c, -23, 2, 8.5, 14, 4), "#DCE6FF", light, 1);
      drawPaperPath(ctx, (c) => roundedRectPath(c, 14.5, 2, 8.5, 14, 4), "#DCE6FF", light, 1);
    } else if (type === "sprout") {
      // Agy：头顶两片清脆嫩绿小芽呆毛
      ctx.strokeStyle = "#6FA45C";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, -1);
      ctx.quadraticCurveTo(1, -9, 0, -14);
      ctx.stroke();
      drawPaperPath(ctx, (c) => {
        c.beginPath();
        c.ellipse(-7, -14, 8, 4.2, -0.45, 0, Math.PI * 2);
      }, "#8CD07B", light, 0.9);
      drawPaperPath(ctx, (c) => {
        c.beginPath();
        c.ellipse(7, -13, 7.5, 3.8, 0.45, 0, Math.PI * 2);
      }, "#73BA64", light, 0.9);
    } else if (type === "bow") {
      // etwin-cc：头顶翘起大蝴蝶结
      drawPaperPath(ctx, (c) => {
        c.beginPath();
        c.moveTo(0, -5);
        c.lineTo(-14, -14);
        c.lineTo(-12, -1);
        c.closePath();
      }, "#F6B0B8", light, 0.9);
      drawPaperPath(ctx, (c) => {
        c.beginPath();
        c.moveTo(0, -5);
        c.lineTo(14, -14);
        c.lineTo(12, -1);
        c.closePath();
      }, "#F6B0B8", light, 0.9);
      drawPaperPath(ctx, (c) => {
        c.beginPath();
        c.arc(0, -6, 4, 0, Math.PI * 2);
      }, "#E78C98", light, 0.8);
    } else if (type === "beret") {
      // Muse：香芋紫画家贝雷帽 + 小揪揪
      drawPaperPath(ctx, (c) => {
        c.beginPath();
        c.ellipse(-1, -6, 17, 7.5, -0.14, 0, Math.PI * 2);
      }, "#D6B7DE", light, 1);
      drawPaperPath(ctx, (c) => {
        c.beginPath();
        c.arc(-2, -14, 3, 0, Math.PI * 2);
      }, "#B58BC2", light, 0.8);
    } else if (type === "twinBuns") {
      // Duet：高高翘起双丸子头 + 莓红发带
      drawPaperPath(ctx, (c) => {
        c.beginPath();
        c.arc(-14, -6, 7.2, 0, Math.PI * 2);
      }, "#553844", light, 0.8);
      drawPaperPath(ctx, (c) => {
        c.beginPath();
        c.arc(14, -6, 7.2, 0, Math.PI * 2);
      }, "#553844", light, 0.8);
      drawPaperPath(ctx, (c) => {
        c.beginPath();
        c.arc(-13, -1, 3.2, 0, Math.PI * 2);
      }, "#F29CB8", light, 0.6);
      drawPaperPath(ctx, (c) => {
        c.beginPath();
        c.arc(13, -1, 3.2, 0, Math.PI * 2);
      }, "#F29CB8", light, 0.6);
    } else if (type === "mailCap") {
      // Cobbler：邮差鸭舌帽 + 小金徽
      drawPaperPath(ctx, (c) => {
        c.beginPath();
        c.arc(0, -1, 15.5, Math.PI, Math.PI * 2);
        c.closePath();
      }, "#C99661", light, 1);
      drawPaperPath(ctx, (c) => {
        c.beginPath();
        c.ellipse(9, -1, 11, 3.4, 0.08, 0, Math.PI * 2);
      }, "#A67645", light, 0.8);
      drawPaperPath(ctx, (c) => {
        c.beginPath();
        c.arc(2, -7, 2.8, 0, Math.PI * 2);
      }, "#F7DE8A", light, 0.5);
    } else if (type === "chef") {
      // 豆包：高高褶皱厨师帽
      drawPaperPath(ctx, (c) => {
        c.beginPath();
        c.arc(-7, -11, 7, 0, Math.PI * 2);
        c.arc(0, -14, 8, 0, Math.PI * 2);
        c.arc(7, -11, 7, 0, Math.PI * 2);
        c.rect(-11, -10, 22, 9);
      }, "#FFF9EE", light, 1);
    } else if (type === "glasses") {
      // Codex：圆框文艺纸眼镜（画在眼睛位置）
      ctx.strokeStyle = "#486C61";
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.arc(-5.5, 9, 4.8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(5.5, 9, 4.8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-0.7, 9);
      ctx.lineTo(0.7, 9);
      ctx.stroke();
    } else if (type === "clapper") {
      // Grok：青灰小礼帽/导演帽
      drawPaperPath(ctx, (c) => roundedRectPath(c, -13, -12, 26, 9, 3), "#5C7374", light, 0.9);
      drawPaperPath(ctx, (c) => roundedRectPath(c, -17, -4, 34, 3.5, 2), "#475B5C", light, 0.8);
    } else {
      // 兜底可爱草帽 / 小星星发卡（给未来接口新伙伴用）
      drawPaperPath(ctx, (c) => {
        c.beginPath();
        c.ellipse(0, -3, 18, 4.5, 0, 0, Math.PI * 2);
      }, "#F0D696", light, 0.9);
      drawPaperPath(ctx, (c) => {
        c.beginPath();
        c.arc(0, -3, 11, Math.PI, Math.PI * 2);
      }, "#E5C67E", light, 0.9);
    }
    ctx.restore();
  }

  // 绘制单个纸雕小伙伴（含多关节动作 & 状态道具）
  function drawMember(ctx, a, nowSec, phase, reduced, isSelected, isHovered) {
    if (!a.inHouse) return;
    const light = getLightProfile(phase, a.floor);
    const st = a.style;
    // 强守恒：脚落点落在四楼泳池水面上时，一律以游泳姿态呈现，绝不出现站在水上的帧！
    const pose = isInsidePoolWater(a.floor, a.x, a.y) ? "swim" : a.pose;
    const isUnknown = a.status === "unknown";
    const isCheering = nowSec * 1000 < a.cheerUntil;
    const t = reduced ? 0 : nowSec;

    ctx.save();
    ctx.translate(a.x, a.y);

    // 信号不明用半透明描图纸剪影呈现，绝不伪装成闲着！
    if (isUnknown) {
      ctx.globalAlpha = 0.62;
    }

    // 选中 / 悬停暖光纸圈
    if (isSelected || isHovered) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(0, -4, 26, 9.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = isSelected ? "rgba(235, 134, 112, 0.34)" : "rgba(255, 245, 210, 0.42)";
      ctx.fill();
      ctx.strokeStyle = isSelected ? "rgba(224, 123, 103, 0.85)" : "rgba(255, 255, 255, 0.85)";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // ====== 特殊姿态 1：吊床睡觉（二楼右侧，脑袋自然枕在吊床左侧、盖着薄毯）======
    if (pose === "hammock") {
      const breathe = reduced ? 0 : Math.sin(t * 1.9 + a.bobSeed) * 1.3;
      ctx.save();
      ctx.translate(0, breathe);

      // 露出头和肩膀枕在吊床左边（位置清爽不撞背景毯子！）
      ctx.save();
      ctx.translate(-30, -24);
      ctx.rotate(0.24);
      // 衣领肩部
      drawPaperPath(ctx, (c) => roundedRectPath(c, 4, -8, 22, 16, 7), st.shirt, light, 0.8);
      // 圆润小脑袋
      drawPaperPath(ctx, (c) => {
        c.beginPath();
        c.arc(0, 0, 15.5, 0, Math.PI * 2);
      }, st.skin, light, 0.8);
      // 头发
      drawPaperPath(ctx, (c) => {
        c.beginPath();
        c.arc(0, -2, 15.8, Math.PI * 0.92, Math.PI * 2.08);
        c.closePath();
      }, st.hairColor, light, 0.7);
      // 标志头饰
      ctx.save();
      ctx.translate(0, -11);
      ctx.scale(0.88, 0.88);
      drawHeadgear(ctx, st.headgear, st.accent, st.shirt, light);
      ctx.restore();
      // 安稳闭眼弧线 + 浅浅腮红 + 微微笑
      ctx.strokeStyle = "#4A3A32";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(-4.8, 2.5, 2.8, 0.2, Math.PI - 0.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(4.8, 2.5, 2.8, 0.2, Math.PI - 0.2);
      ctx.stroke();
      ctx.fillStyle = "rgba(235, 138, 132, 0.36)";
      ctx.beginPath();
      ctx.arc(-8, 6, 2.7, 0, Math.PI * 2);
      ctx.arc(8, 6, 2.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#8B584E";
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(0, 6.8, 2.4, 0.2, Math.PI - 0.2);
      ctx.stroke();
      ctx.restore();

      // 轻飘的小睡意 Z（柔和线描）
      if (!reduced) {
        const zPhase = (t * 0.42 + a.bobSeed) % 1;
        ctx.save();
        ctx.globalAlpha = Math.sin(zPhase * Math.PI) * 0.65;
        ctx.strokeStyle = phase === "night" ? "#FFF2CC" : "#8FA5B2";
        ctx.lineWidth = 1.6;
        const zx = -44 - zPhase * 10;
        const zy = -42 - zPhase * 18;
        ctx.beginPath();
        ctx.moveTo(zx - 4, zy - 4);
        ctx.lineTo(zx + 4, zy - 4);
        ctx.lineTo(zx - 4, zy + 4);
        ctx.lineTo(zx + 4, zy + 4);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
      ctx.restore();
      return;
    }

    // ====== 特殊姿态 2：四楼泳池游泳（带条纹泳圈 + 水波 + 夜晚碧蓝水底反光）======
    if (pose === "swim") {
      const poolLight = phase === "night"
        ? { ...light, ambientFilter: "rgba(95, 224, 236, 0.14)" }
        : light;
      const bob = reduced ? 0 : Math.sin(t * 2.7 + a.bobSeed) * 2.6;
      const paddle = reduced ? 0 : Math.sin(t * 4.8 + a.bobSeed) * 0.45;
      ctx.save();
      ctx.translate(0, bob);
      ctx.scale(1.08, 1.08);

      // 纸雕水面涟漪圈
      ctx.save();
      ctx.strokeStyle = phase === "night" ? "rgba(185, 252, 255, 0.58)" : "rgba(255, 255, 255, 0.72)";
      ctx.lineWidth = 1.6;
      const rip = reduced ? 0 : (t * 14 + a.bobSeed * 8) % 18;
      ctx.globalAlpha = Math.max(0.18, 0.78 - rip / 24);
      ctx.beginPath();
      ctx.ellipse(0, 5, 25 + rip * 0.65, 8.5 + rip * 0.25, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // 水下淡淡小脚（后面会被半透明泳池前玻璃壁叠住！）
      drawPaperPath(ctx, (c) => roundedRectPath(c, -8, 6, 6.5, 16, 3), st.skin, poolLight, 0);
      drawPaperPath(ctx, (c) => roundedRectPath(c, 2, 8, 6.5, 15, 3), st.skin, poolLight, 0);

      // 泳圈后半圈（珊瑚白条纹纸圈）
      drawPaperPath(ctx, (c) => {
        c.beginPath();
        c.ellipse(0, 2, 24, 10.5, 0, 0, Math.PI * 2);
      }, "#FAF6EE", poolLight, 0.8);
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(0, 2, 24, 10.5, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = st.shirt;
      ctx.fillRect(-20, -10, 8.5, 24);
      ctx.fillRect(-3, -10, 7.5, 24);
      ctx.fillRect(12, -10, 8.5, 24);
      ctx.restore();

      // 上半身和划水小手
      drawPaperPath(ctx, (c) => roundedRectPath(c, -9.5, -12, 19, 15, 7), st.shirt, poolLight, 0.7);
      ctx.save();
      ctx.translate(-11, -5);
      ctx.rotate(-0.4 + paddle);
      drawPaperPath(ctx, (c) => roundedRectPath(c, -9, -3, 11, 6, 3), st.skin, poolLight, 0.5);
      ctx.restore();
      ctx.save();
      ctx.translate(11, -5);
      ctx.rotate(0.4 - paddle);
      drawPaperPath(ctx, (c) => roundedRectPath(c, -2, -3, 11, 6, 3), st.skin, poolLight, 0.5);
      ctx.restore();

      // 头部（含头饰和开心表情）
      drawCharacterHead(ctx, 0, -25, a, poolLight, nowSec, reduced, true);

      // 泳圈前半弧覆盖腰腹
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(0, 2, 24, 10.5, 0, 0.12, Math.PI - 0.12);
      ctx.lineWidth = 7.8;
      ctx.strokeStyle = "#F7F3EA";
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 2, 24, 10.5, 0, 0.48, 1.05);
      ctx.strokeStyle = st.shirt;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 2, 24, 10.5, 0, 2.05, 2.68);
      ctx.strokeStyle = st.shirt;
      ctx.stroke();
      ctx.restore();

      ctx.restore();
      ctx.restore();
      return;
    }

    // ====== 通用立姿 / 坐姿 / 行走 / 庆祝 / 办公 / 喝茶 / 浇水 ======
    const isWalking = pose === "walk" || pose === "courier";
    const isSeated =
      pose === "type" ||
      pose === "workTable" ||
      pose === "meet" ||
      pose === "tea" ||
      pose === "nap" ||
      pose === "celebrateSeated" ||
      pose === "waitSeated";
    const isCelebratePose = pose === "celebrate" || pose === "celebrateSeated";
    const walkSin = isWalking && !reduced ? Math.sin(a.walkPhase) : 0;
    const bounceY = isCheering || pose === "celebrate"
      ? (reduced ? 0 : -Math.abs(Math.sin(t * 6.5 + a.bobSeed)) * 9)
      : pose === "celebrateSeated"
        ? (reduced ? 0 : -Math.abs(Math.sin(t * 5.2 + a.bobSeed)) * 2.4)
        : isWalking
          ? (reduced ? 0 : -Math.abs(walkSin) * 3.8)
          : (reduced ? 0 : Math.sin(t * 2.2 + a.bobSeed) * 1.0);

    const leanAngle = pose === "courier"
      ? a.facing * 0.11
      : isWalking
        ? walkSin * 0.055
        : pose === "clap"
          ? (reduced ? 0 : Math.sin(t * 5.2 + a.bobSeed) * 0.05)
          : 0;

    // 脚底纸雕柔和投影
    ctx.save();
    ctx.fillStyle = light.shadowColor;
    ctx.beginPath();
    ctx.ellipse(light.shadowDx * 0.6, 1, isSeated ? 16 : 15, 4.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.scale(1.08, 1.08);
    ctx.translate(0, bounceY);
    ctx.rotate(leanAngle);

    // 腿与鞋（站姿真实迈步，坐姿自然屈膝朝向桌前、脚落地！）
    const pantsColor = shadeHex(st.shirt, -58);
    const shoeColor = "#5B4A3F";
    const f = a.facing || 1;
    if (!isSeated) {
      const legL = isWalking ? walkSin * 0.48 : 0;
      const legR = isWalking ? -walkSin * 0.48 : 0;

      ctx.save();
      ctx.translate(-5.5, -22);
      ctx.rotate(legL);
      drawPaperPath(ctx, (c) => roundedRectPath(c, -4.0, 0, 8.0, 18, 3.8), pantsColor, light, 0.7);
      drawPaperPath(ctx, (c) => roundedRectPath(c, -4.6, 16, 10.4, 5.5, 2.8), shoeColor, light, 0.5);
      ctx.restore();

      ctx.save();
      ctx.translate(5.5, -22);
      ctx.rotate(legR);
      drawPaperPath(ctx, (c) => roundedRectPath(c, -4.0, 0, 8.0, 18, 3.8), pantsColor, light, 0.7);
      drawPaperPath(ctx, (c) => roundedRectPath(c, -4.6, 16, 10.4, 5.5, 2.8), shoeColor, light, 0.5);
      ctx.restore();
    } else {
      // 侧坐屈膝，小腿落地、自然探向桌面方向
      const kneeX = f * 10;
      drawPaperPath(ctx, (c) => roundedRectPath(c, Math.min(-4, kneeX - 4), -24, 15, 8.5, 4), pantsColor, light, 0.6);
      drawPaperPath(ctx, (c) => roundedRectPath(c, kneeX - 4, -20, 8, 17, 3.5), pantsColor, light, 0.6);
      drawPaperPath(ctx, (c) => roundedRectPath(c, kneeX - 5 + f * 2, -5, 10.5, 5.2, 2.6), shoeColor, light, 0.5);
    }

    // 纸雕纯色衣服躯干（柔和立体投影，手机一眼认出的主色块！）
    ctx.save();
    ctx.shadowColor = light.shadowColor;
    ctx.shadowBlur = 7;
    ctx.shadowOffsetX = light.shadowDx * 0.6;
    ctx.shadowOffsetY = light.shadowDy * 0.7;
    drawPaperPath(ctx, (c) => {
      c.beginPath();
      c.moveTo(-12, -47);
      c.quadraticCurveTo(0, -50, 12, -47);
      c.lineTo(15.5, -20);
      c.quadraticCurveTo(0, -16.5, -15.5, -20);
      c.closePath();
    }, st.shirt, light, 0.85);
    ctx.restore();

    // 衣服小翻领（清爽纸感点缀）
    drawPaperPath(ctx, (c) => {
      c.beginPath();
      c.moveTo(-6, -48);
      c.lineTo(0, -42);
      c.lineTo(6, -48);
      c.closePath();
    }, "#FFFBF2", light, 0.5);

    // 头部 + 专属头饰剪影
    const headBob = isWalking ? 0 : (reduced ? 0 : Math.sin(t * 2.6 + a.bobSeed) * 0.8);
    const headTilt = pose === "unknown"
      ? (reduced ? 0.14 : Math.sin(t * 1.8 + a.bobSeed) * 0.15)
      : pose === "clap"
        ? (reduced ? 0 : Math.sin(t * 5.2 + a.bobSeed) * 0.08)
        : 0;
    ctx.save();
    ctx.translate(0, -61 + headBob);
    ctx.rotate(headTilt);
    drawCharacterHead(ctx, 0, 0, a, light, nowSec, reduced, false);
    ctx.restore();

    // 双臂与动态道具
    drawArmsAndProps(ctx, a, light, nowSec, reduced, walkSin, isCheering);

    // 庆祝纸彩带（done / 刚收到点心）
    if ((isCelebratePose || isCheering) && !reduced) {
      const colors = ["#F7B267", "#88D4AB", "#F28482", "#90BEEC"];
      for (let i = 0; i < 4; i++) {
        const ang = (t * 2.4 + i * 1.57 + a.bobSeed);
        const cx = Math.cos(ang) * 23;
        const cy = -74 - ((t * 26 + i * 13) % 24);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(ang * 1.6);
        ctx.fillStyle = colors[i];
        ctx.fillRect(-3, -2, 6, 4);
        ctx.restore();
      }
    }

    // 信号不明波纹徽标（绝不伪装成闲着！）
    if (isUnknown) {
      ctx.save();
      ctx.translate(0, -90);
      const pulse = reduced ? 0 : Math.sin(t * 3.0 + a.bobSeed) * 2;
      drawPaperPath(ctx, (c) => {
        c.beginPath();
        c.arc(0, pulse, 10, 0, Math.PI * 2);
      }, "rgba(255, 252, 245, 0.92)", light, 0.9);
      ctx.fillStyle = "#7D756C";
      ctx.font = "bold 13px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("?", 0, pulse + 1);
      ctx.restore();
    }

    // waiting 等待老板拍板的微小三点气泡
    if (pose === "wait" || pose === "waitSeated") {
      ctx.save();
      ctx.translate(a.facing * 18, -82);
      drawPaperPath(ctx, (c) => roundedRectPath(c, -12, -9, 24, 15, 7), "#FFFBF0", light, 0.8);
      for (let i = 0; i < 3; i++) {
        const bump = reduced ? 0 : Math.sin(t * 5 - i * 0.8) * 1.5;
        ctx.fillStyle = "#C98D34";
        ctx.beginPath();
        ctx.arc(-6 + i * 6, -1.5 + bump, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore(); // 结束 scale & bounceY & lean
    ctx.restore();
  }

  function drawCharacterHead(ctx, hx, hy, a, light, nowSec, reduced, isSwim) {
    const st = a.style;
    const facing = a.facing || 1;
    const blinking = !reduced && a.blinkTimer < 0;
    const isSleeping = a.pose === "nap" || a.pose === "hammock";
    const isJoyLaugh = a.pose === "celebrate" || a.pose === "celebrateSeated" || nowSec * 1000 < a.cheerUntil;

    ctx.save();
    ctx.translate(hx, hy);

    // 后发层（bob / wavyShort）
    if (st.hair === "bob" || st.hair === "wavyShort") {
      drawPaperPath(ctx, (c) => {
        c.beginPath();
        c.arc(0, 2, 17, 0, Math.PI * 2);
      }, st.hairColor, light, 0.6);
    }

    // 圆润棉纸小脸（自带柔和纸感立体阴影）
    ctx.save();
    ctx.shadowColor = light.shadowColor;
    ctx.shadowBlur = 5;
    ctx.shadowOffsetX = 1.5;
    ctx.shadowOffsetY = 2.5;
    drawPaperPath(ctx, (c) => {
      c.beginPath();
      c.arc(0, 2, 15.6, 0, Math.PI * 2);
    }, st.skin, light, 0.7);
    ctx.restore();

    // 顶部刘海发片
    drawPaperPath(ctx, (c) => {
      c.beginPath();
      c.arc(0, 0, 16.0, Math.PI * 0.94, Math.PI * 2.06);
      c.quadraticCurveTo(6, -3, 1, -7.5);
      c.quadraticCurveTo(-5, -2, -16.0, 0);
      c.closePath();
    }, st.hairColor, light, 0.6);

    // 五官朝向微偏
    const lookX = facing * 2.2;
    // 腮红
    ctx.fillStyle = "rgba(236, 134, 128, 0.36)";
    ctx.beginPath();
    ctx.arc(lookX - 7.5, 6.8, 3.0, 0, Math.PI * 2);
    ctx.arc(lookX + 7.5, 6.8, 3.0, 0, Math.PI * 2);
    ctx.fill();

    // 眼睛（清亮暖深棕圆眼 + 温柔高光点，大笑时弯眼！）
    ctx.fillStyle = "#3E312B";
    ctx.strokeStyle = "#3E312B";
    ctx.lineWidth = 1.65;
    if (isSleeping || blinking) {
      ctx.beginPath();
      ctx.arc(lookX - 4.8, 3.5, 2.6, 0.15, Math.PI - 0.15);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(lookX + 4.8, 3.5, 2.6, 0.15, Math.PI - 0.15);
      ctx.stroke();
    } else if (isJoyLaugh) {
      ctx.beginPath();
      ctx.arc(lookX - 4.8, 4.4, 2.6, Math.PI + 0.2, Math.PI * 2 - 0.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(lookX + 4.8, 4.4, 2.6, Math.PI + 0.2, Math.PI * 2 - 0.2);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(lookX - 4.8, 3.5, 2.2, 0, Math.PI * 2);
      ctx.arc(lookX + 4.8, 3.5, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 252, 245, 0.85)";
      ctx.beginPath();
      ctx.arc(lookX - 5.4, 2.8, 0.7, 0, Math.PI * 2);
      ctx.arc(lookX + 4.2, 2.8, 0.7, 0, Math.PI * 2);
      ctx.fill();
    }

    // 嘴巴
    ctx.strokeStyle = "#7D4C42";
    ctx.lineWidth = 1.45;
    if (a.status === "unknown") {
      ctx.beginPath();
      ctx.moveTo(lookX - 2.6, 9.6);
      ctx.lineTo(lookX + 2.6, 9.6);
      ctx.stroke();
    } else if (isJoyLaugh || isSwim) {
      ctx.fillStyle = "#D97B73";
      ctx.beginPath();
      ctx.arc(lookX, 8.2, 3.2, 0, Math.PI);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(lookX, 7.8, 2.8, 0.2, Math.PI - 0.2);
      ctx.stroke();
    }

    // 独一无二的纸雕头饰
    ctx.save();
    // 眼镜要跟着眼睛走（眼睛随朝向偏 lookX），别的头饰照旧戴在头顶
    if (st.headgear === "glasses") ctx.translate(lookX, -5.7);
    else ctx.translate(0, -10.5);
    drawHeadgear(ctx, st.headgear, st.accent, st.shirt, light);
    ctx.restore();

    ctx.restore();
  }

  function drawArmsAndProps(ctx, a, light, nowSec, reduced, walkSin, isCheering) {
    const st = a.style;
    const pose = a.pose;
    const f = a.facing || 1;
    const t = reduced ? 0 : nowSec;

    if (pose === "type") {
      // 快速敲键盘双臂
      const tapL = reduced ? 0 : Math.sin(t * 15 + a.bobSeed) * 2.5;
      const tapR = reduced ? 0 : Math.cos(t * 15 + a.bobSeed) * 2.5;
      drawPaperPath(ctx, (c) => roundedRectPath(c, 5, -39 + tapL, 14, 6, 3), st.skin, light, 0.7);
      drawPaperPath(ctx, (c) => roundedRectPath(c, 7, -33 + tapR, 15, 6, 3), st.skin, light, 0.7);
      // 键盘前轻快小星点
      if (!reduced && Math.sin(t * 10 + a.bobSeed) > 0.35) {
        ctx.fillStyle = "#F3C76B";
        ctx.beginPath();
        ctx.arc(24, -44 + tapL, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    if (pose === "courier") {
      // 抱着超大号白色折纸信封（呼应 纸雕-1.jpeg！）
      const bob = reduced ? 0 : Math.sin(t * 12) * 1.6;
      ctx.save();
      ctx.translate(f * 10, -34 + bob);
      drawPaperPath(ctx, (c) => roundedRectPath(c, -15, -10, 30, 20, 2.5), "#FFFDF8", light, 1);
      ctx.strokeStyle = "#D4C6B4";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-14, -9);
      ctx.lineTo(0, 2);
      ctx.lineTo(14, -9);
      ctx.stroke();
      // 红色小封蜡点
      ctx.fillStyle = "#E47E73";
      ctx.beginPath();
      ctx.arc(0, 2, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    if (pose === "water") {
      // 4F 菜地提着淡蓝小水壶浇水 + 晶莹水珠
      const tilt = reduced ? 0.25 : 0.22 + Math.sin(t * 3.0) * 0.14;
      ctx.save();
      ctx.translate(-12, -36);
      ctx.rotate(-tilt);
      drawPaperPath(ctx, (c) => roundedRectPath(c, -16, -6, 15, 12, 3), "#9AC2D1", light, 0.9);
      ctx.strokeStyle = "#81ABB9";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-15, -1);
      ctx.lineTo(-24, -7);
      ctx.stroke();
      // 小水滴
      if (!reduced) {
        ctx.fillStyle = "#7AD1E6";
        for (let i = 0; i < 3; i++) {
          const drop = (t * 28 + i * 9) % 24;
          ctx.beginPath();
          ctx.arc(-26 - drop * 0.35, -4 + drop, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
      return;
    }

    if (pose === "tea") {
      // 1F 端白瓷小茶杯慢慢喝早茶
      const sip = reduced ? 0 : Math.max(0, Math.sin(t * 1.4 + a.bobSeed));
      const cupY = -34 - sip * 9;
      drawPaperPath(ctx, (c) => roundedRectPath(c, f * 6 - 3, cupY, 9, 5.5, 2.5), st.skin, light, 0.6);
      drawPaperPath(ctx, (c) => roundedRectPath(c, f * 12 - 4, cupY - 4, 8, 7, 2.5), "#FFFDF7", light, 0.8);
      if (!reduced) {
        ctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
        ctx.lineWidth = 1.2;
        const sw = Math.sin(t * 2.5) * 2;
        ctx.beginPath();
        ctx.moveTo(f * 12, cupY - 7);
        ctx.quadraticCurveTo(f * 12 + sw, cupY - 12, f * 12 - sw, cupY - 17);
        ctx.stroke();
      }
      return;
    }

    if (pose === "clap") {
      const clap = reduced ? 0 : Math.abs(Math.sin(t * 6.5 + a.bobSeed)) * 6;
      drawPaperPath(ctx, (c) => roundedRectPath(c, f * 4 - 4, -40, 10, 6, 3), st.skin, light, 0.7);
      drawPaperPath(ctx, (c) => roundedRectPath(c, f * 9 - clap * 0.5, -43, 10, 6, 3), st.skin, light, 0.7);
      return;
    }

    if (pose === "celebrate" || pose === "celebrateSeated" || isCheering) {
      // 高举双手欢呼！
      ctx.save();
      ctx.translate(-12, -42);
      ctx.rotate(-2.2);
      drawPaperPath(ctx, (c) => roundedRectPath(c, -3, 0, 6.5, 16, 3), st.skin, light, 0.7);
      ctx.restore();
      ctx.save();
      ctx.translate(12, -42);
      ctx.rotate(2.2);
      drawPaperPath(ctx, (c) => roundedRectPath(c, -3, 0, 6.5, 16, 3), st.skin, light, 0.7);
      ctx.restore();
      return;
    }

    if (pose === "wait" || pose === "waitSeated") {
      // 举起一只小手拿便签找老板
      ctx.save();
      ctx.translate(f * 11, -41);
      ctx.rotate(f * -1.4);
      drawPaperPath(ctx, (c) => roundedRectPath(c, -3, 0, 6, 15, 3), st.skin, light, 0.7);
      drawPaperPath(ctx, (c) => roundedRectPath(c, -5, 12, 10, 12, 2), "#FFF9E2", light, 0.7);
      ctx.restore();
      drawPaperPath(ctx, (c) => roundedRectPath(c, -f * 13, -41, 6, 14, 3), st.skin, light, 0.7);
      return;
    }

    if (pose === "tablet" || pose === "meet" || pose === "workTable") {
      // 手持小纸板/稿件交流
      const g = reduced ? 0 : Math.sin(t * 3.2 + a.bobSeed) * 2.5;
      drawPaperPath(ctx, (c) => roundedRectPath(c, f * 5 - 3, -38 + g, 12, 5.5, 2.5), st.skin, light, 0.6);
      drawPaperPath(ctx, (c) => roundedRectPath(c, f * 10 - 6, -44 + g, 13, 10, 2), "#FFFBF0", light, 0.8);
      return;
    }

    // 默认自然摆臂（行走时前后摆动）
    const armSwing = pose === "walk" ? walkSin * 0.55 : 0;
    ctx.save();
    ctx.translate(-12.5, -42);
    ctx.rotate(0.18 + armSwing);
    drawPaperPath(ctx, (c) => roundedRectPath(c, -3, 0, 6, 15, 3), st.skin, light, 0.7);
    ctx.restore();
    ctx.save();
    ctx.translate(12.5, -42);
    ctx.rotate(-0.18 - armSwing);
    drawPaperPath(ctx, (c) => roundedRectPath(c, -3, 0, 6, 15, 3), st.skin, light, 0.7);
    ctx.restore();
  }

  // 绘制老板「小试AI」（微卷长发 + 珊瑚粉长裙 + 话筒唱歌）
  function drawBoss(ctx, nowSec, phase, reduced, isPlayingSong, isSelected, isHovered) {
    const light = getLightProfile(phase, boss.floor);
    const t = reduced ? 0 : nowSec;
    const isWalk = boss.pose === "walk";
    const walkSin = isWalk && !reduced ? Math.sin(boss.walkPhase || 0) : 0;
    const sway = isPlayingSong
      ? (reduced ? 0 : Math.sin(t * 4.4) * 0.08)
      : (reduced ? 0 : Math.sin(t * 2.0) * 0.03);
    const bob = isPlayingSong
      ? (reduced ? 0 : -Math.abs(Math.sin(t * 4.4)) * 3.5)
      : isWalk
        ? (reduced ? 0 : -Math.abs(walkSin) * 3.5)
        : 0;

    ctx.save();
    ctx.translate(boss.x, boss.y);

    if (isSelected || isHovered) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(0, -3, 28, 10, 0, 0, Math.PI * 2);
      ctx.fillStyle = isSelected ? "rgba(238, 141, 134, 0.36)" : "rgba(255, 245, 210, 0.45)";
      ctx.fill();
      ctx.strokeStyle = "#EE8D86";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // 脚底投影
    ctx.fillStyle = light.shadowColor;
    ctx.beginPath();
    ctx.ellipse(light.shadowDx * 0.6, 1, 17, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.scale(1.08, 1.08);
    ctx.translate(0, bob);
    ctx.rotate(sway);

    // 微卷栗棕色长发（后层）
    drawPaperPath(ctx, (c) => {
      c.beginPath();
      c.moveTo(-17, -66);
      c.bezierCurveTo(-24, -46, -24, -32, -16, -24);
      c.lineTo(16, -24);
      c.bezierCurveTo(24, -32, 24, -46, 17, -66);
      c.closePath();
    }, "#734B3C", light, 0.9);

    // 小腿与暖粉小鞋（坐喝早茶时屈膝落地，立姿/走路时自然迈步）
    const isBossSeated = boss.pose === "bossTea";
    const bf = boss.facing || 1;
    if (isBossSeated) {
      const kneeX = bf * 10;
      drawPaperPath(ctx, (c) => roundedRectPath(c, Math.min(-4, kneeX - 4), -22, 14, 8, 4), "#FDE3D1", light, 0.5);
      drawPaperPath(ctx, (c) => roundedRectPath(c, kneeX - 3.5, -18, 7, 15, 3), "#FDE3D1", light, 0.5);
      drawPaperPath(ctx, (c) => roundedRectPath(c, kneeX - 4 + bf * 2, -5, 9.5, 5, 2.5), "#D9756E", light, 0.5);
    } else {
      const legL = isWalk ? walkSin * 0.45 : -0.08;
      const legR = isWalk ? -walkSin * 0.45 : 0.08;
      ctx.save();
      ctx.translate(-5.5, -20);
      ctx.rotate(legL);
      drawPaperPath(ctx, (c) => roundedRectPath(c, -3.2, 0, 6.4, 17, 3), "#FDE3D1", light, 0.6);
      drawPaperPath(ctx, (c) => roundedRectPath(c, -4, 15, 9, 5, 2.5), "#D9756E", light, 0.6);
      ctx.restore();
      ctx.save();
      ctx.translate(5.5, -20);
      ctx.rotate(legR);
      drawPaperPath(ctx, (c) => roundedRectPath(c, -3.2, 0, 6.4, 17, 3), "#FDE3D1", light, 0.6);
      drawPaperPath(ctx, (c) => roundedRectPath(c, -4, 15, 9, 5, 2.5), "#D9756E", light, 0.6);
      ctx.restore();
    }

    // 标志珊瑚粉纸雕连衣裙（像 纸雕-1.jpeg 里的女主一样抓眼！）
    ctx.save();
    ctx.shadowColor = light.shadowColor;
    ctx.shadowBlur = 6;
    ctx.shadowOffsetX = light.shadowDx * 0.5;
    ctx.shadowOffsetY = light.shadowDy * 0.5;
    drawPaperPath(ctx, (c) => {
      c.beginPath();
      c.moveTo(-10, -47);
      c.quadraticCurveTo(0, -50, 10, -47);
      c.lineTo(19, -17);
      c.quadraticCurveTo(0, -13, -19, -17);
      c.closePath();
    }, "#EE8D86", light, 1.3);
    ctx.restore();

    // 奶白小腰带与衣领
    drawPaperPath(ctx, (c) => roundedRectPath(c, -11, -35, 22, 3.5, 1.5), "#FFF7EC", light, 0.5);

    // 双臂（唱歌时一手开心张开，一手举向话筒！）
    const armWave = isPlayingSong ? (reduced ? 0.3 : Math.sin(t * 5.2) * 0.35) : 0;
    ctx.save();
    ctx.translate(-11, -43);
    ctx.rotate(0.75 + armWave);
    drawPaperPath(ctx, (c) => roundedRectPath(c, -3, 0, 6, 16, 3), "#FDE3D1", light, 0.7);
    ctx.restore();

    ctx.save();
    ctx.translate(11, -43);
    ctx.rotate(boss.pose === "sing" ? -1.15 - armWave * 0.4 : -0.25);
    drawPaperPath(ctx, (c) => roundedRectPath(c, -3, 0, 6, 16, 3), "#FDE3D1", light, 0.7);
    ctx.restore();

    // 笑脸头部
    ctx.save();
    ctx.translate(0, -61);
    drawPaperPath(ctx, (c) => {
      c.beginPath();
      c.arc(0, 2, 15.2, 0, Math.PI * 2);
    }, "#FDE3D1", light, 1.1);
    // 柔和偏分长刘海
    drawPaperPath(ctx, (c) => {
      c.beginPath();
      c.arc(0, 0, 15.6, Math.PI * 0.92, Math.PI * 2.08);
      c.quadraticCurveTo(8, -2, 3, -8);
      c.quadraticCurveTo(-5, -1, -15.6, 0);
      c.closePath();
    }, "#734B3C", light, 0.8);
    // 暖黄小花发卡
    drawPaperPath(ctx, (c) => {
      c.beginPath();
      c.arc(-10, -8, 4.2, 0, Math.PI * 2);
    }, "#F9D66B", light, 0.7);

    // 标志弯弯笑眼 + 粉腮红 + 开怀笑嘴
    ctx.fillStyle = "rgba(238, 128, 124, 0.38)";
    ctx.beginPath();
    ctx.arc(-7.5, 6.5, 3, 0, Math.PI * 2);
    ctx.arc(7.5, 6.5, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#4A3129";
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    ctx.arc(-4.5, 4.2, 2.8, Math.PI + 0.15, Math.PI * 2 - 0.15);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(4.5, 4.2, 2.8, Math.PI + 0.15, Math.PI * 2 - 0.15);
    ctx.stroke();

    // 唱歌时嘴巴律动
    const singOpen = isPlayingSong ? (reduced ? 3.8 : 3.2 + Math.abs(Math.sin(t * 7.2)) * 2.1) : 3.4;
    ctx.fillStyle = "#D96A66";
    ctx.beginPath();
    ctx.arc(0.5, 8.2, singOpen, 0, Math.PI);
    ctx.fill();
    ctx.restore();

    ctx.restore(); // end sway/bob

    // 放歌时二楼飘出彩色纸雕音符（减少动态时不飘动，只留一枚静止小音符）
    if (isPlayingSong && boss.floor === 2) {
      const noteColors = ["#EE8D86", "#66BAC2", "#F1C453", "#B893CA"];
      const count = reduced ? 1 : 4;
      for (let i = 0; i < count; i++) {
        const prog = reduced ? 0.45 : ((t * 0.48 + i * 0.25) % 1);
        const nx = 22 + Math.sin(prog * 5 + i) * 18 + i * 7;
        const ny = -62 - prog * 56;
        ctx.save();
        ctx.globalAlpha = reduced ? 0.85 : Math.sin(prog * Math.PI) * 0.92;
        ctx.fillStyle = noteColors[i % noteColors.length];
        ctx.font = "bold 17px sans-serif";
        ctx.fillText(i % 2 === 0 ? "♪" : "♫", nx, ny);
        ctx.restore();
      }
    }

    ctx.restore();
  }

  // 绘制纸雕两只猫（小橘 & 三花）
  function drawCat(ctx, cat, nowSec, phase, reduced, isSelected, isHovered) {
    const light = getLightProfile(phase, cat.floor);
    const t = reduced ? 0 : nowSec;
    const isOrange = cat.variant === "orange";
    const isWalk = cat.pose === "catWalk";
    const happy = nowSec * 1000 < cat.happyUntil;
    const breathe = reduced ? 0 : Math.sin(t * 2.2 + cat.tailPhase) * 0.9;

    ctx.save();
    ctx.translate(cat.x, cat.y);

    if (isSelected || isHovered) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(0, 2, 24, 9, 0, 0, Math.PI * 2);
      ctx.fillStyle = isSelected ? "rgba(239, 165, 85, 0.36)" : "rgba(255, 245, 210, 0.46)";
      ctx.fill();
      ctx.strokeStyle = "#E59B4B";
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();
    }

    // 投影
    ctx.fillStyle = light.shadowColor;
    ctx.beginPath();
    ctx.ellipse(2, 4, 20, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.scale(cat.facing >= 0 ? 1 : -1, 1);
    ctx.translate(0, happy && !reduced ? -Math.abs(Math.sin(t * 7)) * 6 : breathe);

    // 摇摆猫尾巴
    const tailWag = reduced ? 0 : Math.sin(cat.tailPhase) * 0.25;
    ctx.save();
    ctx.translate(-15, -3);
    ctx.rotate(tailWag);
    ctx.strokeStyle = isOrange ? "#E5923D" : "#4A413C";
    ctx.lineWidth = 5.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-11, -6, -8, -15);
    ctx.stroke();
    ctx.restore();

    // 圆滚滚猫身
    const bodyBase = isOrange ? "#F0A754" : "#FAF5EA";
    drawPaperPath(ctx, (c) => {
      c.beginPath();
      c.ellipse(-2, -6, 17, 11.5, 0, 0, Math.PI * 2);
    }, bodyBase, light, 1.1);

    // 橘猫条纹 / 三花大色斑（手机小屏一眼分清两只猫！）
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(-2, -6, 17, 11.5, 0, 0, Math.PI * 2);
    ctx.clip();
    if (isOrange) {
      ctx.fillStyle = "#CF7A2B";
      ctx.fillRect(-10, -18, 4.2, 10);
      ctx.fillRect(-2, -18, 4.2, 11);
      ctx.fillRect(6, -18, 4.2, 9);
    } else {
      // 三花：大块黑斑 + 大块橘斑
      ctx.fillStyle = "#483F3A";
      ctx.beginPath();
      ctx.arc(-9, -11, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#E78C3C";
      ctx.beginPath();
      ctx.arc(4, -12, 7.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 走动小短腿
    if (isWalk) {
      const legStep = Math.sin(t * 10) * 3;
      drawPaperPath(ctx, (c) => roundedRectPath(c, -11 + legStep, 1, 5, 7, 2.5), bodyBase, light, 0.7);
      drawPaperPath(ctx, (c) => roundedRectPath(c, 5 - legStep, 1, 5, 7, 2.5), bodyBase, light, 0.7);
    }

    // 圆猫头 + 尖耳朵
    ctx.save();
    ctx.translate(12, -12);
    drawPaperPath(ctx, (c) => {
      c.beginPath();
      c.moveTo(-8, -6);
      c.lineTo(-10, -16);
      c.lineTo(-1, -10);
      c.closePath();
    }, isOrange ? "#E89942" : "#483F3A", light, 0.8);
    drawPaperPath(ctx, (c) => {
      c.beginPath();
      c.moveTo(2, -10);
      c.lineTo(10, -16);
      c.lineTo(9, -5);
      c.closePath();
    }, isOrange ? "#E89942" : "#E78C3C", light, 0.8);
    drawPaperPath(ctx, (c) => {
      c.beginPath();
      c.arc(0, -1, 10.5, 0, Math.PI * 2);
    }, bodyBase, light, 1);

    // 三花脸侧斑点
    if (!isOrange) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, -1, 10.5, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = "#E78C3C";
      ctx.beginPath();
      ctx.arc(7, -6, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 猫眼（打盹时眯着眼，被投喂或看蒸笼时睁开亮晶晶的眼睛！）
    ctx.strokeStyle = "#3E312B";
    ctx.fillStyle = "#3E312B";
    ctx.lineWidth = 1.4;
    if (happy || isWalk || cat.lookingAtSteamer) {
      ctx.beginPath();
      ctx.arc(-3.5, -1, 1.7, 0, Math.PI * 2);
      ctx.arc(4.5, -1, 1.7, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(-3.5, -1, 2.3, 0.2, Math.PI - 0.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(4.5, -1, 2.3, 0.2, Math.PI - 0.2);
      ctx.stroke();
    }
    // 粉鼻尖
    ctx.fillStyle = "#E48D88";
    ctx.beginPath();
    ctx.arc(0.5, 2.2, 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore(); // end facing & breathe
    ctx.restore();
  }

  function drawNameTag(ctx, text, x, y, phase) {
    ctx.save();
    ctx.font = "600 13px 'PingFang SC', 'Hiragino Sans GB', sans-serif";
    const w = Math.max(40, ctx.measureText(text).width + 16);
    const h = 23;
    ctx.fillStyle = phase === "night" ? "rgba(255, 250, 236, 0.96)" : "rgba(255, 253, 248, 0.95)";
    ctx.shadowColor = "rgba(45, 50, 58, 0.20)";
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 2;
    roundedRectPath(ctx, x - w / 2, y - h / 2, w, h, 11.5);
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.strokeStyle = "rgba(180, 165, 145, 0.35)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#3A342E";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y + 0.5);
    ctx.restore();
  }

  function drawSpeechBubbleIfAny(ctx, entity, nowSec, yOffset) {
    if (!entity.speech || nowSec * 1000 > entity.speechUntil) return;
    const remain = (entity.speechUntil - nowSec * 1000) / 1000;
    const alpha = Math.min(1, remain * 2.2);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = "600 12.5px 'PingFang SC', 'Hiragino Sans GB', sans-serif";
    const txt = entity.speech;
    const w = Math.min(210, ctx.measureText(txt).width + 18);
    const h = 26;
    // 防出画布左右边界
    let bx = 0;
    if (entity.x + w / 2 > C.W - 14) bx = C.W - 14 - (entity.x + w / 2);
    if (entity.x - w / 2 < 14) bx = 14 - (entity.x - w / 2);

    ctx.fillStyle = "rgba(255, 252, 244, 0.97)";
    ctx.shadowColor = "rgba(50, 42, 35, 0.22)";
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    roundedRectPath(ctx, bx - w / 2, yOffset - h, w, h, 12);
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.strokeStyle = "rgba(224, 154, 112, 0.45)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = "#3A312A";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(txt, bx, yOffset - h / 2 + 0.5);
    ctx.restore();
  }

  // 按楼层室内裁切框绘制单个实体（严格挡在楼板和外墙之内，上下楼梯绝不浮到楼板前面！）
  function drawWithFloorClip(ctx, floor, drawFn) {
    const clip = C.FLOOR_CLIPS[floor];
    ctx.save();
    if (clip) {
      ctx.beginPath();
      ctx.rect(clip.x, clip.y, clip.w, clip.h);
      ctx.clip();
    }
    drawFn();
    ctx.restore();
  }

  // 绘制来逛的纸雕客人（同质感棉纸微缩，半透明浅米白访客斗篷+草帽+小围巾，一眼分清是客人不是伙伴！）
  function drawVisitor(ctx, v, nowSec, phase, reduced, isSelected, isHovered) {
    const light = getLightProfile(phase, v.floor);
    const t = reduced ? 0 : nowSec;
    const isWalk = v.pose === "walk";
    const walkSin = isWalk && !reduced ? Math.sin(v.walkPhase || 0) : 0;
    const bob = isWalk ? (reduced ? 0 : -Math.abs(walkSin) * 3.2) : (reduced ? 0 : Math.sin(t * 2.0 + v.bobSeed) * 0.9);
    const pal = v.palette;

    ctx.save();
    ctx.translate(v.x, v.y);

    if (isSelected || isHovered) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(0, -3, 22, 8.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = isSelected ? "rgba(238, 155, 123, 0.34)" : "rgba(255, 248, 220, 0.44)";
      ctx.fill();
      ctx.strokeStyle = pal.scarf;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();
    }

    // 脚底投影
    ctx.fillStyle = light.shadowColor;
    ctx.beginPath();
    ctx.ellipse(light.shadowDx * 0.5, 1, 13, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.scale(0.96, 0.96); // 略比楼里常驻伙伴轻巧一点，透出「来做客」的轻盈感
    ctx.translate(0, bob);

    // 小短腿
    const legL = isWalk ? walkSin * 0.42 : 0;
    const legR = isWalk ? -walkSin * 0.42 : 0;
    ctx.save();
    ctx.translate(-4.5, -18);
    ctx.rotate(legL);
    drawPaperPath(ctx, (c) => roundedRectPath(c, -3, 0, 6, 15, 3), "#8E877E", light, 0.5);
    ctx.restore();
    ctx.save();
    ctx.translate(4.5, -18);
    ctx.rotate(legR);
    drawPaperPath(ctx, (c) => roundedRectPath(c, -3, 0, 6, 15, 3), "#8E877E", light, 0.5);
    ctx.restore();

    // 标志性「浅色棉纸访客小斗篷」（一眼区分于十位纯彩纸衣服的团队伙伴！）
    ctx.save();
    ctx.shadowColor = light.shadowColor;
    ctx.shadowBlur = 5;
    ctx.shadowOffsetX = light.shadowDx * 0.5;
    ctx.shadowOffsetY = light.shadowDy * 0.6;
    drawPaperPath(ctx, (c) => {
      c.beginPath();
      c.moveTo(-10, -42);
      c.quadraticCurveTo(0, -45, 10, -42);
      c.lineTo(16, -16);
      c.quadraticCurveTo(0, -13, -16, -16);
      c.closePath();
    }, pal.cloak, light, 0.9);
    ctx.restore();

    // 彩色小围巾（标明身份）+ 斜挎小纸相机/游览牌
    drawPaperPath(ctx, (c) => roundedRectPath(c, -9.5, -43, 19, 5.5, 2.8), pal.scarf, light, 0.5);
    drawPaperPath(ctx, (c) => roundedRectPath(c, 5, -39, 4.2, 10, 2), pal.scarf, light, 0.4);
    ctx.strokeStyle = "rgba(130, 114, 96, 0.55)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-7, -38);
    ctx.lineTo(7, -26);
    ctx.stroke();
    drawPaperPath(ctx, (c) => roundedRectPath(c, 4, -28, 7.5, 5.5, 1.5), "#6B645C", light, 0.4);

    // 柔和圆头 + 逛街小草帽
    ctx.save();
    ctx.translate(0, -54);
    drawPaperPath(ctx, (c) => {
      c.beginPath();
      c.arc(0, 2, 13.4, 0, Math.PI * 2);
    }, "#FCE4D0", light, 0.7);
    // 简约短发
    drawPaperPath(ctx, (c) => {
      c.beginPath();
      c.arc(0, 0, 13.6, Math.PI, Math.PI * 2);
      c.closePath();
    }, "#6B5A4E", light, 0.5);
    // 访客专属圆檐小草帽
    drawPaperPath(ctx, (c) => {
      c.beginPath();
      c.ellipse(0, -7, 17, 4.2, 0, 0, Math.PI * 2);
    }, pal.hat, light, 0.7);
    drawPaperPath(ctx, (c) => {
      c.beginPath();
      c.arc(0, -7, 10, Math.PI, Math.PI * 2);
      c.closePath();
    }, pal.hat, light, 0.7);
    ctx.strokeStyle = pal.scarf;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-9.5, -8.5);
    ctx.lineTo(9.5, -8.5);
    ctx.stroke();

    // 好奇亮眼睛 & 浅笑
    const lx = (v.facing || 1) * 2;
    ctx.fillStyle = "#483A32";
    ctx.beginPath();
    ctx.arc(lx - 4, 3.5, 1.8, 0, Math.PI * 2);
    ctx.arc(lx + 4, 3.5, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#8C5B50";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(lx, 7.2, 2.3, 0.2, Math.PI - 0.2);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
    ctx.restore();
  }

  // 主渲染入口：按楼层裁切绘制，先画走二楼粉楼梯经过吊床后方的人 -> 复贴吊床前景遮罩 -> 再画其余楼内角色、客人与猫
  function renderAll(ctx, bgImg, nowSec, phase, reduced, opts) {
    const selectedId = opts && opts.selectedId;
    const hoveredId = opts && opts.hoveredId;
    const isPlayingSong = !!(opts && opts.isPlayingSong);

    const list = [];
    actors.forEach((a) => {
      if (a.inHouse) list.push({ y: a.y, floor: a.floor, type: "member", obj: a });
    });
    list.push({ y: boss.y, floor: boss.floor, type: "boss", obj: boss });
    visitors.forEach((v) => list.push({ y: v.y, floor: v.floor, type: "visitor", obj: v }));
    cats.forEach((c) => list.push({ y: c.y, floor: c.floor, type: "cat", obj: c }));
    list.sort((a, b) => a.y - b.y);

    const isBehindHammock = (item) =>
      item.floor === 2 &&
      item.obj.path &&
      item.obj.path.length > 0 &&
      item.obj.x > 435 &&
      item.obj.y <= 922;

    const activeOcclusions = new Set();
    let needHammockMask = false;
    list.forEach((item) => {
      if (isBehindHammock(item)) needHammockMask = true;
      const occKey = item.obj.occlude;
      const stopped = !item.obj.path || item.obj.path.length === 0;
      if (occKey && stopped) activeOcclusions.add(occKey);
    });

    function drawItem(item) {
      drawWithFloorClip(ctx, item.floor, () => {
        if (item.type === "member") {
          drawMember(ctx, item.obj, nowSec, phase, reduced, item.obj.id === selectedId, item.obj.id === hoveredId);
        } else if (item.type === "boss") {
          drawBoss(ctx, nowSec, phase, reduced, isPlayingSong, boss.id === selectedId, boss.id === hoveredId);
        } else if (item.type === "visitor") {
          drawVisitor(ctx, item.obj, nowSec, phase, reduced, item.obj.id === selectedId, item.obj.id === hoveredId);
        } else if (item.type === "cat") {
          drawCat(ctx, item.obj, nowSec, phase, reduced, item.obj.id === selectedId, item.obj.id === hoveredId);
        }
      });
    }

    // 第一层 A：坐在桌子后或泳池里的人
    list.forEach((item) => {
      const occluded = !!(
        item.obj.occlude &&
        (item.obj.occlude === "pool" || !item.obj.path || item.obj.path.length === 0)
      );
      if (occluded) drawItem(item);
    });

    // 复贴精准前景桌面与泳池玻璃
    if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
      activeOcclusions.forEach((key) => {
        const occ = C.OCCLUSIONS[key];
        if (!occ) return;
        ctx.save();
        ctx.globalAlpha = occ.alpha;
        if (key === "pool") {
          drawBgRegion(ctx, bgImg, occ.x, occ.y, occ.w, occ.h);
        } else if (key === "table1fl" || key === "table1fr" || key === "table3f") {
          ctx.beginPath();
          ctx.ellipse(occ.x + occ.w / 2, occ.y + 24, occ.w * 0.48, 22, 0, 0, Math.PI * 2);
          ctx.rect(occ.x + occ.w * 0.25, occ.y + 22, occ.w * 0.5, occ.h - 22);
          ctx.clip();
          drawBgRegion(ctx, bgImg, occ.x, occ.y, occ.w, occ.h);
        } else if (key === "desk3f") {
          drawBgRegion(ctx, bgImg, occ.x, occ.y, occ.w, occ.h);
        }
        ctx.restore();
      });
    }

    // 第一层 B：正在走二楼粉楼梯经过吊床后方的人 -> 随后盖上吊床前景遮罩，绝不从吊床前面掠过！
    if (needHammockMask) {
      list.forEach((item) => {
        if (isBehindHammock(item)) drawItem(item);
      });
      const hm = getHammockForeground(bgImg, phase);
      if (hm) {
        ctx.drawImage(hm, C.HAMMOCK_OCC.x, C.HAMMOCK_OCC.y);
      }
    }

    // 第二层：其余所有在楼里走动、唱歌、睡觉、打盹的人、客人和猫
    list.forEach((item) => {
      const occluded = !!(
        item.obj.occlude &&
        (item.obj.occlude === "pool" || !item.obj.path || item.obj.path.length === 0)
      );
      if (occluded || isBehindHammock(item)) return;
      drawItem(item);
    });
  }

  // 独立无裁切顶层绘制：名签、「你」小标与送点心气泡
  function renderOverlays(ctx, nowSec, phase, opts) {
    const selectedId = opts && opts.selectedId;
    const hoveredId = opts && opts.hoveredId;

    function drawFor(entity, label, tagOffset, bubbleOffset, forceTag) {
      ctx.save();
      ctx.translate(entity.x, entity.y);
      if (forceTag || entity.id === selectedId || entity.id === hoveredId) {
        drawNameTag(ctx, label, 0, tagOffset, phase);
      }
      drawSpeechBubbleIfAny(ctx, entity, nowSec, bubbleOffset);
      ctx.restore();
    }

    actors.forEach((a) => {
      if (!a.inHouse) return;
      const isLow = a.pose === "swim" || a.pose === "hammock";
      drawFor(a, a.member.name, isLow ? -62 : -102, isLow ? -70 : -110, false);
    });
    drawFor(boss, boss.name, -102, -110, false);
    visitors.forEach((v) => {
      // 标出哪个纸雕客人是「你」（柔和常驻小标，不刺眼、一眼认出！）
      if (v.isSelf && !v.leaving) {
        ctx.save();
        ctx.translate(v.x, v.y - 84);
        ctx.font = "700 11.5px 'PingFang SC', 'Hiragino Sans GB', sans-serif";
        ctx.fillStyle = "rgba(255, 244, 236, 0.96)";
        ctx.shadowColor = "rgba(60, 44, 34, 0.18)";
        ctx.shadowBlur = 6;
        roundedRectPath(ctx, -15, -10, 30, 20, 10);
        ctx.fill();
        ctx.shadowColor = "transparent";
        ctx.strokeStyle = "rgba(232, 146, 114, 0.65)";
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = "#B8533B";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("你", 0, 0.5);
        ctx.restore();
      } else if (v.id === selectedId || v.id === hoveredId) {
        drawFor(v, v.name, -84, -92, true);
      }
    });
    cats.forEach((c) => {
      drawFor(c, c.name, -42, -56, false);
    });
  }

  // 点击命中检测（含小伙伴、老板、客人、两只猫）
  function hitTest(px, py) {
    let best = null;
    let bestDist = Infinity;

    function check(entity, cx, cy, radius) {
      const d = Math.hypot(px - cx, py - cy);
      if (d <= radius && d < bestDist) {
        best = entity;
        bestDist = d;
      }
    }

    actors.forEach((a) => {
      if (!a.inHouse) return;
      const cy = a.pose === "swim" ? a.y - 16 : a.pose === "hammock" ? a.y - 6 : a.y - 40;
      check(a, a.x, cy, 40);
    });

    check(boss, boss.x, boss.y - 42, 42);

    visitors.forEach((v) => {
      if (!v.leaving) check(v, v.x, v.y - 36, 36);
    });

    cats.forEach((c) => {
      check(c, c.x, c.y - 10, 34);
    });

    return best;
  }

  // 查找蒸笼送达的最近目标
  function findNearestRecipient(px, py, maxDist) {
    let best = null;
    let bestD = maxDist || 54;
    actors.forEach((a) => {
      if (!a.inHouse) return;
      const cy = a.pose === "swim" ? a.y - 18 : a.pose === "hammock" ? a.y - 10 : a.y - 42;
      const d = Math.hypot(px - a.x, py - cy);
      if (d < bestD) {
        bestD = d;
        best = a;
      }
    });
    const dBoss = Math.hypot(px - boss.x, py - (boss.y - 44));
    if (dBoss < bestD) {
      bestD = dBoss;
      best = boss;
    }
    cats.forEach((c) => {
      const dCat = Math.hypot(px - c.x, py - (c.y - 10));
      if (dCat < bestD) {
        bestD = dCat;
        best = c;
      }
    });
    return best;
  }

  function getAllEntities() {
    const members = Array.from(actors.values());
    return { members, boss, cats, visitors: visitors.filter((v) => !v.leaving) };
  }

  function getEntityById(id) {
    if (id === boss.id) return boss;
    const cat = cats.find((c) => c.id === id);
    if (cat) return cat;
    const vis = visitors.find((v) => v.id === id);
    if (vis) return vis;
    return actors.get(String(id)) || null;
  }

  return {
    syncRoster,
    syncVisitors,
    update,
    renderAll,
    renderOverlays,
    hitTest,
    findNearestRecipient,
    triggerTreatReaction,
    triggerDispatchReaction,
    triggerIncomingTreat,
    getAllEntities,
    getEntityById
  };
})();
