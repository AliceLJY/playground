/* 日光纸雕小楼 — 桌面壁纸模式 (?wall=1) 全屏无缝延展背景与墙上安静纸条 */
window.HOUSE_WALL = (function () {
  const C = window.HOUSE_CONFIG;
  const wallCanvas = document.getElementById("wallBackdropCanvas");
  const wctx = wallCanvas ? wallCanvas.getContext("2d") : null;

  // 实测提取自 house-day / house-evening / house-night 左右边缘的精确色值（保证左右翼与顶部零拼缝！）
  const PALETTES = {
    day: {
      skyL: [
        [0.0, "#c8e2ee"],
        [0.06, "#c5e1ec"],
        [0.22, "#cbe1ee"],
        [0.37, "#d4e7ec"],
        [0.52, "#e0eeee"],
        [0.77, "#eef6f5"]
      ],
      skyR: [
        [0.0, "#bfdceb"],
        [0.06, "#c0dce7"],
        [0.22, "#c4e0e9"],
        [0.37, "#d0e4ee"],
        [0.52, "#e2edee"],
        [0.77, "#ecf4f4"]
      ],
      wallTopL: "#eae0c7",
      wallTopR: "#cfc3a7",
      wallEdgeL: "#ddc6a9",
      wallEdgeR: "#cdb393",
      wallFaceL: "#eddcbd",
      wallFaceR: "#d6be9f",
      wallBaseL: "#f6ead6",
      wallBaseR: "#d8c9b2",
      groundShadowL: "#faf1df",
      groundShadowR: "#ddceb7",
      groundL: "#f8f0df",
      groundR: "#f3e8d7",
      leafBack: "#92b782",
      leafMid: "#77a16b",
      leafFront: "#5e8a5a",
      leafVein: "rgba(235, 245, 224, 0.35)",
      leafShadow: "rgba(86, 114, 112, 0.16)",
      cloud: "rgba(255, 253, 248, 0.72)",
      cloudShadow: "rgba(155, 192, 206, 0.18)"
    },
    evening: {
      skyL: [
        [0.0, "#aea8dc"],
        [0.06, "#b9acd5"],
        [0.12, "#c9b2d1"],
        [0.22, "#e2c0ce"],
        [0.37, "#f2c8c4"],
        [0.52, "#f4c3ad"],
        [0.77, "#fad0af"]
      ],
      skyR: [
        [0.0, "#aba5d7"],
        [0.06, "#b7a9d2"],
        [0.12, "#c4accd"],
        [0.22, "#dab2c6"],
        [0.37, "#f0b9b9"],
        [0.52, "#f4bda7"],
        [0.77, "#f8ccaa"]
      ],
      wallTopL: "#efca9f",
      wallTopR: "#d4a47d",
      wallEdgeL: "#e6b487",
      wallEdgeR: "#d19b70",
      wallFaceL: "#f3c497",
      wallFaceR: "#dda47a",
      wallBaseL: "#fad3ad",
      wallBaseR: "#ddaf8a",
      groundShadowL: "#fdd6af",
      groundShadowR: "#e1b08c",
      groundL: "#fed7b0",
      groundR: "#f7c7a3",
      leafBack: "#94a678",
      leafMid: "#798c62",
      leafFront: "#5f734f",
      leafVein: "rgba(250, 222, 186, 0.28)",
      leafShadow: "rgba(116, 72, 82, 0.20)",
      cloud: "rgba(255, 238, 222, 0.62)",
      cloudShadow: "rgba(176, 118, 128, 0.18)"
    },
    night: {
      skyL: [
        [0.0, "#273f6b"],
        [0.06, "#27406e"],
        [0.22, "#304876"],
        [0.37, "#354f7f"],
        [0.52, "#3a5786"],
        [0.77, "#456493"]
      ],
      skyR: [
        [0.0, "#253d6a"],
        [0.06, "#27406e"],
        [0.22, "#2e4876"],
        [0.37, "#334f7d"],
        [0.52, "#3a5786"],
        [0.77, "#466594"]
      ],
      wallTopL: "#778cab",
      wallTopR: "#6b7b91",
      wallEdgeL: "#6f7d96",
      wallEdgeR: "#687289",
      wallFaceL: "#7789a7",
      wallFaceR: "#6b7991",
      wallBaseL: "#7b93be",
      wallBaseR: "#6d80a0",
      groundShadowL: "#7b96bf",
      groundShadowR: "#6f81a4",
      groundL: "#7c96c0",
      groundR: "#7891b9",
      leafBack: "#4e7a7d",
      leafMid: "#3d666e",
      leafFront: "#2f535f",
      leafVein: "rgba(176, 212, 230, 0.22)",
      leafShadow: "rgba(18, 30, 54, 0.26)",
      cloud: null,
      cloudShadow: null
    }
  };

  // 离屏棉纸细纹图案（和纸雕小楼统一触感）
  let grainPat = null;
  function getGrain(ctx) {
    if (grainPat) return grainPat;
    const p = document.createElement("canvas");
    p.width = 64;
    p.height = 64;
    const g = p.getContext("2d");
    for (let i = 0; i < 240; i++) {
      const x = (i * 37) % 64;
      const y = (i * 23 + Math.floor(i / 6) * 11) % 64;
      g.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.06)" : "rgba(70,58,48,0.035)";
      g.fillRect(x, y, 1.5, 1.5);
    }
    grainPat = ctx.createPattern(p, "repeat");
    return grainPat;
  }

  // 固定夜空小纸星星种子（避开顶部 44px 菜单栏区）
  const STARS = [
    [0.05, 0.11, 2.0], [0.11, 0.18, 1.5], [0.16, 0.09, 2.3], [0.23, 0.16, 1.6],
    [0.28, 0.26, 1.4], [0.07, 0.32, 1.7], [0.19, 0.36, 1.5], [0.32, 0.11, 1.8],
    [0.64, 0.10, 2.1], [0.71, 0.19, 1.6], [0.77, 0.09, 2.4], [0.85, 0.14, 1.7],
    [0.93, 0.11, 2.0], [0.69, 0.31, 1.5], [0.81, 0.28, 1.8], [0.91, 0.26, 1.5],
    [0.14, 0.48, 1.4], [0.26, 0.44, 1.3], [0.74, 0.43, 1.4], [0.88, 0.40, 1.6],
    [0.04, 0.22, 1.3], [0.95, 0.34, 1.8], [0.61, 0.22, 1.4], [0.34, 0.31, 1.5]
  ];

  // 画一片带中脉与纸雕投影的芭蕉叶
  function drawBananaLeaf(ctx, bx, by, len, wid, angle, fill, pal) {
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(angle);

    // 柔和纸雕投影
    ctx.save();
    ctx.shadowColor = pal.leafShadow;
    ctx.shadowBlur = 9;
    ctx.shadowOffsetX = 4;
    ctx.shadowOffsetY = 5;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(len * 0.28, -wid * 0.95, len * 0.78, -wid * 0.85, len, 0);
    ctx.bezierCurveTo(len * 0.78, wid * 0.85, len * 0.28, wid * 0.95, 0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 中脉与几道纸刻叶纹
    ctx.strokeStyle = pal.leafVein;
    ctx.lineWidth = 1.6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(len * 0.08, 0);
    ctx.lineTo(len * 0.92, 0);
    ctx.stroke();

    ctx.lineWidth = 1.0;
    for (let i = 1; i <= 4; i++) {
      const t = i * 0.18 + 0.06;
      const sx = len * t;
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx + len * 0.08, -wid * 0.45);
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx + len * 0.08, wid * 0.45);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 画一簇贴着矮围墙脚的纸雕小青草
  function drawGrassTuft(ctx, gx, gy, scale, pal) {
    ctx.save();
    ctx.translate(gx, gy);
    ctx.scale(scale, scale);
    const blades = [
      [-14, -22, -6, 0, pal.leafBack],
      [-5, -28, 3, 0, pal.leafMid],
      [6, -24, 14, 0, pal.leafFront],
      [14, -17, 20, 0, pal.leafMid]
    ];
    blades.forEach(([tx, ty, bx, by, col]) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(bx - 5, by);
      ctx.quadraticCurveTo((bx + tx) * 0.5, ty * 0.6, tx, ty);
      ctx.quadraticCurveTo((bx + tx) * 0.5 + 4, ty * 0.5, bx + 5, by);
      ctx.closePath();
      ctx.fill();
    });
    ctx.restore();
  }

  // 画一朵柔滑纸雕白云（白天与傍晚轻轻衬托宽屏天空）
  function drawPaperCloud(ctx, cx, cy, s, pal) {
    if (!pal.cloud) return;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s, s);
    ctx.shadowColor = pal.cloudShadow;
    ctx.shadowBlur = 10;
    ctx.shadowOffsetX = 3;
    ctx.shadowOffsetY = 5;
    ctx.fillStyle = pal.cloud;
    ctx.beginPath();
    ctx.arc(-28, 4, 18, 0, Math.PI * 2);
    ctx.arc(-6, -4, 24, 0, Math.PI * 2);
    ctx.arc(22, 0, 20, 0, Math.PI * 2);
    ctx.arc(40, 8, 14, 0, Math.PI * 2);
    ctx.rect(-32, 6, 74, 16);
    ctx.fill();
    ctx.restore();
  }

  let lastKey = "";

  // 渲染全屏无缝纸雕延展世界（与小楼画框严格像素对齐，看不出一丝拼缝！）
  function renderBackdrop(phase, frameRect) {
    if (!wallCanvas || !wctx || !frameRect) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const key = `${phase}|${vw}x${vh}@${dpr}|${Math.round(frameRect.left)},${Math.round(frameRect.top)},${Math.round(frameRect.width)},${Math.round(frameRect.height)}`;
    if (key === lastKey) return;
    lastKey = key;

    wallCanvas.width = Math.round(vw * dpr);
    wallCanvas.height = Math.round(vh * dpr);
    wctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const pal = PALETTES[phase] || PALETTES.day;
    const fTop = frameRect.top;
    const fH = frameRect.height;
    const fLeft = frameRect.left;
    const fRight = frameRect.right;
    const midX = fLeft + frameRect.width * 0.5;

    // 关键垂直地平线（严格对应 756×1344 底图里围墙顶/影/地面的精确百分比！）
    const wallTopY = fTop + fH * (1039 / C.H);
    const wallLipY = fTop + fH * (1052 / C.H);
    const wallBotY = fTop + fH * (1196 / C.H);

    // 1. 连续平滑天空：左侧取 skyL、右侧取 skyR，在小楼宽度内水平柔和过渡，顶部 44px 菜单栏区也绝无中线拼缝！
    const skyH = Math.ceil(wallTopY + 14);
    const gL = wctx.createLinearGradient(0, fTop, 0, fTop + fH);
    pal.skyL.forEach(([pos, col]) => gL.addColorStop(pos, col));
    wctx.fillStyle = gL;
    wctx.fillRect(0, 0, vw, skyH);

    // 用离屏层把右侧天空 skyR 从 fLeft→fRight 水平渐变叠加上去，彻底消除任何中线跳变
    const skyOff = document.createElement("canvas");
    skyOff.width = Math.max(1, Math.ceil(vw));
    skyOff.height = Math.max(1, skyH);
    const sctx = skyOff.getContext("2d");
    const gR = sctx.createLinearGradient(0, fTop, 0, fTop + fH);
    pal.skyR.forEach(([pos, col]) => gR.addColorStop(pos, col));
    sctx.fillStyle = gR;
    sctx.fillRect(0, 0, vw, skyH);
    sctx.globalCompositeOperation = "destination-in";
    const hMask = sctx.createLinearGradient(fLeft, 0, fRight, 0);
    hMask.addColorStop(0, "rgba(0,0,0,0)");
    hMask.addColorStop(1, "rgba(0,0,0,1)");
    sctx.fillStyle = hMask;
    sctx.fillRect(0, 0, vw, skyH);
    wctx.drawImage(skyOff, 0, 0, vw, skyH);

    // 2. 宽屏天空点缀：白天/傍晚极轻纸云，夜里细腻纸星星（避开顶部 44px 菜单栏）
    if (phase === "night") {
      STARS.forEach(([sx, sy, sr]) => {
        const px = sx * vw;
        const py = Math.max(54, sy * wallTopY);
        // 不画在小楼正背后
        if (px > fLeft - 12 && px < fRight + 12) return;
        wctx.fillStyle = "rgba(252, 245, 220, 0.85)";
        wctx.beginPath();
        wctx.arc(px, py, sr, 0, Math.PI * 2);
        wctx.fill();
        if (sr >= 2.0) {
          wctx.strokeStyle = "rgba(252, 245, 220, 0.45)";
          wctx.lineWidth = 1;
          wctx.beginPath();
          wctx.moveTo(px - sr * 2.3, py);
          wctx.lineTo(px + sr * 2.3, py);
          wctx.moveTo(px, py - sr * 2.3);
          wctx.lineTo(px, py + sr * 2.3);
          wctx.stroke();
        }
      });
    } else {
      const sScale = Math.max(0.75, Math.min(1.25, fH / 880));
      if (fLeft > 140) {
        drawPaperCloud(wctx, fLeft * 0.44, Math.max(108, fTop + fH * 0.14), 1.05 * sScale, pal);
        drawPaperCloud(wctx, fLeft * 0.72, Math.max(175, fTop + fH * 0.28), 0.72 * sScale, pal);
      }
      if (vw - fRight > 180) {
        drawPaperCloud(wctx, fRight + (vw - fRight) * 0.26, Math.max(120, fTop + fH * 0.17), 0.85 * sScale, pal);
      }
    }

    // 3. 围墙后方层叠芭蕉叶（桥接小楼左右边缘的芭蕉叶，并向屏幕两侧舒展，完全融成一座大院子！）
    const leafUnit = fH / 900;
    // 左翼：紧挨小楼左墙缘 + 远左侧院角
    const lJoinX = fLeft + 10;
    const lJoinY = wallTopY + 12;
    drawBananaLeaf(wctx, lJoinX, lJoinY, 150 * leafUnit, 30 * leafUnit, -2.55, pal.leafBack, pal);
    drawBananaLeaf(wctx, lJoinX - 18 * leafUnit, lJoinY + 4, 175 * leafUnit, 34 * leafUnit, -2.18, pal.leafMid, pal);
    drawBananaLeaf(wctx, lJoinX - 42 * leafUnit, lJoinY + 8, 138 * leafUnit, 28 * leafUnit, -2.75, pal.leafFront, pal);
    drawBananaLeaf(wctx, lJoinX - 74 * leafUnit, lJoinY + 14, 128 * leafUnit, 26 * leafUnit, -1.92, pal.leafBack, pal);

    // 屏幕最左侧柔和芭蕉框景
    drawBananaLeaf(wctx, -18, lJoinY + 6, 170 * leafUnit, 35 * leafUnit, -0.58, pal.leafBack, pal);
    drawBananaLeaf(wctx, -10, lJoinY + 12, 148 * leafUnit, 30 * leafUnit, -0.95, pal.leafMid, pal);
    drawBananaLeaf(wctx, 18 * leafUnit, lJoinY + 16, 120 * leafUnit, 26 * leafUnit, -1.35, pal.leafFront, pal);

    // 右翼：紧挨小楼右墙缘 + 屏幕最右侧舒展芭蕉（避开右侧纸条区，保持留白舒朗！）
    const rJoinX = fRight - 10;
    const rJoinY = wallTopY + 12;
    drawBananaLeaf(wctx, rJoinX, rJoinY, 154 * leafUnit, 30 * leafUnit, -0.60, pal.leafBack, pal);
    drawBananaLeaf(wctx, rJoinX + 18 * leafUnit, rJoinY + 4, 172 * leafUnit, 33 * leafUnit, -0.98, pal.leafMid, pal);
    drawBananaLeaf(wctx, rJoinX + 46 * leafUnit, rJoinY + 10, 132 * leafUnit, 27 * leafUnit, -0.38, pal.leafFront, pal);
    drawBananaLeaf(wctx, rJoinX + 76 * leafUnit, rJoinY + 14, 118 * leafUnit, 24 * leafUnit, -1.24, pal.leafBack, pal);

    // 屏幕最右侧低矮芭蕉点缀
    drawBananaLeaf(wctx, vw + 18, rJoinY + 8, 162 * leafUnit, 34 * leafUnit, -2.56, pal.leafBack, pal);
    drawBananaLeaf(wctx, vw + 6, rJoinY + 14, 136 * leafUnit, 28 * leafUnit, -2.18, pal.leafMid, pal);

    // 4. 左右无缝延展的低矮暖色纸雕围墙（精确对齐小楼 y=1039..1196 的墙檐与阴影线！）
    function fillWallBand(x0, w, topCol, edgeCol, faceCol, baseCol) {
      // 顶檐受光边
      wctx.fillStyle = topCol;
      wctx.fillRect(x0, wallTopY, w, wallLipY - wallTopY);
      // 檐下细投影带
      wctx.fillStyle = edgeCol;
      wctx.fillRect(x0, wallLipY, w, Math.max(4, fH * 0.006));
      // 围墙墙面
      const wg = wctx.createLinearGradient(0, wallLipY, 0, wallBotY);
      wg.addColorStop(0, faceCol);
      wg.addColorStop(1, baseCol);
      wctx.fillStyle = wg;
      wctx.fillRect(x0, wallLipY + Math.max(4, fH * 0.006), w, wallBotY - wallLipY);
    }
    fillWallBand(0, midX + 2, pal.wallTopL, pal.wallEdgeL, pal.wallFaceL, pal.wallBaseL);
    fillWallBand(midX - 2, vw - midX + 4, pal.wallTopR, pal.wallEdgeR, pal.wallFaceR, pal.wallBaseR);

    // 围墙脚点缀几簇轻盈纸雕小草
    const gScale = Math.max(0.75, leafUnit * 1.05);
    if (fLeft > 120) {
      drawGrassTuft(wctx, fLeft * 0.28, wallBotY - 2, gScale, pal);
      drawGrassTuft(wctx, fLeft * 0.68, wallBotY - 1, gScale * 0.88, pal);
    }
    if (vw - fRight > 140) {
      drawGrassTuft(wctx, fRight + (vw - fRight) * 0.28, wallBotY - 1, gScale * 0.9, pal);
      drawGrassTuft(wctx, fRight + (vw - fRight) * 0.78, wallBotY - 2, gScale * 1.02, pal);
    }

    // 5. 无缝延展庭院地面（精确区分左受光面与右微影面，对齐小楼底部每一点明暗）
    const gGradL = wctx.createLinearGradient(0, wallBotY, 0, vh);
    gGradL.addColorStop(0, pal.groundShadowL);
    gGradL.addColorStop(0.28, pal.groundL);
    gGradL.addColorStop(1, pal.groundL);
    wctx.fillStyle = gGradL;
    wctx.fillRect(0, wallBotY, midX + 2, vh - wallBotY + 2);

    const gGradR = wctx.createLinearGradient(0, wallBotY, 0, vh);
    gGradR.addColorStop(0, pal.groundShadowR);
    gGradR.addColorStop(0.42, pal.groundR);
    gGradR.addColorStop(1, pal.groundR);
    wctx.fillStyle = gGradR;
    wctx.fillRect(midX - 2, wallBotY, vw - midX + 4, vh - wallBotY + 2);

    // 6. 全屏轻铺一层棉纸纤维细纹，和中间纸雕小楼材质融为一体！
    const pat = getGrain(wctx);
    if (pat) {
      wctx.fillStyle = pat;
      wctx.fillRect(0, 0, vw, vh);
    }
  }

  // 更新墙上安静小纸条（字大清秀、隔一臂距离一眼看清，不抢小楼风头）
  function updateWallNote(snap) {
    const note = document.getElementById("wallNote");
    if (!note) return;

    const timeEl = document.getElementById("wallClockTime");
    const greetEl = document.getElementById("wallClockGreet");
    const badgeEl = document.getElementById("wallModeBadge");
    const busyEl = document.getElementById("wallBusyList");
    const restEl = document.getElementById("wallRestList");
    const visEl = document.getElementById("wallVisitorLine");

    timeEl.textContent = snap.timeLabel || "09:00";
    greetEl.textContent = snap.greeting || "早安";

    if (snap.isDemo) {
      badgeEl.textContent = "演示";
      badgeEl.className = "wall-badge is-demo";
      badgeEl.hidden = false;
    } else if (snap.isConnecting) {
      badgeEl.textContent = "连线中";
      badgeEl.className = "wall-badge is-conn";
      badgeEl.hidden = false;
    } else {
      badgeEl.hidden = true;
    }

    const roster = Array.isArray(snap.data && snap.data.roster) ? snap.data.roster : [];
    const busy = roster.filter((m) => m.status === "busy");
    const waiting = roster.filter((m) => m.status === "waiting");
    const resting = roster.filter((m) => m.status === "idle" || m.status === "done" || m.status === "off");

    function renderGroup(container, list, emptyText) {
      container.innerHTML = "";
      if (snap.isConnecting) {
        const s = document.createElement("span");
        s.className = "wall-muted";
        s.textContent = "正在读取…";
        container.appendChild(s);
        return;
      }
      if (!list.length) {
        const s = document.createElement("span");
        s.className = "wall-muted";
        s.textContent = emptyText;
        container.appendChild(s);
        return;
      }
      list.forEach((m) => {
        const item = document.createElement("span");
        item.className = "wall-person";
        const suffix = m.status === "waiting" ? "·等拍板" : m.status === "off" ? "·睡了" : m.status === "done" ? "·刚交活" : "";
        item.innerHTML = `<i class="wall-dot" style="background:${m.color || "#8DA66F"}"></i><span></span>`;
        item.querySelector("span").textContent = m.name + suffix;
        container.appendChild(item);
      });
    }

    renderGroup(busyEl, [...busy, ...waiting], "这会儿没人忙");
    renderGroup(restEl, resting, "都在忙活呢");

    const vCount = typeof snap.data.visitors === "number" ? snap.data.visitors : 0;
    if (!snap.isConnecting && vCount > 0) {
      visEl.textContent = `此刻有 ${vCount} 位客人在楼里逛`;
      visEl.hidden = false;
    } else {
      visEl.hidden = true;
    }
  }

  // 每 6 小时安全自动刷新一次（先探测页面自身可达，断网绝不刷成一片空白！）
  let reloadTimer = null;
  function scheduleSafeReload() {
    if (reloadTimer) clearInterval(reloadTimer);
    const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
    reloadTimer = window.setInterval(async () => {
      if (navigator.onLine === false) return;
      try {
        const controller = new AbortController();
        const tid = window.setTimeout(() => controller.abort(), 5000);
        let resp = await fetch(location.href, {
          method: "HEAD",
          cache: "no-store",
          signal: controller.signal
        });
        clearTimeout(tid);
        if (resp.status === 405) {
          const c2 = new AbortController();
          const tid2 = window.setTimeout(() => c2.abort(), 5000);
          resp = await fetch(location.href, { method: "GET", cache: "no-store", signal: c2.signal });
          clearTimeout(tid2);
        }
        if (resp && resp.ok) {
          location.reload();
        }
      } catch (_e) {
        // 断网或服务暂不可达时保持当前壁纸安稳运行，绝不刷出空白报错页！
      }
    }, SIX_HOURS_MS);
  }

  return {
    renderBackdrop,
    updateWallNote,
    scheduleSafeReload,
    invalidate: () => { lastKey = ""; }
  };
})();
