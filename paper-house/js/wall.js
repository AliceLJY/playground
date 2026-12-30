/* 日光纸雕小楼 — 桌面壁纸模式 (?wall=1) 整幅 16:9 宽屏纸雕底图与墙上安静纸条 */
window.HOUSE_WALL = (function () {
  const C = window.HOUSE_CONFIG;
  const wallCanvas = document.getElementById("wallBackdropCanvas");
  const wctx = wallCanvas ? wallCanvas.getContext("2d") : null;

  // 原楼 (756×1344) 在整幅宽屏底图 (2544×1431) 中的像素级锁定锚点
  const ANCHOR = {
    x: 696 / 2544,
    y: 87 / 1431,
    w: 756 / 2544,
    h: 1344 / 1431
  };

  // 底图尚未到达时的柔和纸色底（绝不白屏闪一下）
  const FALLBACK_BG = {
    day: ["#c4e0ec", "#e4f0f2", "#f6eedc"],
    evening: ["#ada7d8", "#f3c5c0", "#fcd5b1"],
    night: ["#263e6b", "#395786", "#7a95be"]
  };

  // 仅在 ?wall=1 下按需加载宽屏整图，手机/普通桌面绝不下载！
  const wallImages = {};
  const wallLoadedAt = {};
  let lastKey = "";

  function getWallImage(phase) {
    const p = phase || "day";
    if (!wallImages[p]) {
      const img = new Image();
      img.decoding = "async";
      img.__wallAnchor = ANCHOR;
      img.addEventListener("load", () => {
        wallLoadedAt[p] = performance.now();
        lastKey = "";
      });
      img.src = `assets/wall-${p}.webp`;
      wallImages[p] = img;
    }
    return wallImages[p];
  }

  function isReady(phase) {
    const img = wallImages[phase || "day"];
    return !!(img && img.complete && img.naturalWidth > 0);
  }

  // 把整幅宽屏纸雕底图按锚点 1:1 对齐到 #dioramaFrame（零拼缝、零切口、零变形！）
  function renderBackdrop(phase, frameRect) {
    if (!wallCanvas || !wctx || !frameRect || !frameRect.width || !frameRect.height) return;
    const p = phase || "day";
    const img = getWallImage(p);
    const ready = !!(img && img.complete && img.naturalWidth > 0);

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const key = `${p}|${ready ? 1 : 0}|${vw}x${vh}@${dpr}|${frameRect.left.toFixed(1)},${frameRect.top.toFixed(1)},${frameRect.width.toFixed(1)},${frameRect.height.toFixed(1)}`;
    if (key === lastKey) return;
    lastKey = key;

    wallCanvas.width = Math.round(vw * dpr);
    wallCanvas.height = Math.round(vh * dpr);
    wctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    wctx.imageSmoothingEnabled = true;
    wctx.imageSmoothingQuality = "high";

    // 先铺一层柔和同色系底色，避免图加载前或超宽带鱼屏露底
    const cols = FALLBACK_BG[p] || FALLBACK_BG.day;
    const bgGrad = wctx.createLinearGradient(0, 0, 0, vh);
    bgGrad.addColorStop(0, cols[0]);
    bgGrad.addColorStop(0.68, cols[1]);
    bgGrad.addColorStop(1, cols[2]);
    wctx.fillStyle = bgGrad;
    wctx.fillRect(0, 0, vw, vh);

    if (!ready) return;

    // 数学锁死：把宽屏图里 (ANCHOR.x, ANCHOR.y, ANCHOR.w, ANCHOR.h) 原位对齐到 frameRect！
    const drawW = frameRect.width / ANCHOR.w;
    const drawH = frameRect.height / ANCHOR.h;
    const drawX = frameRect.left - drawW * ANCHOR.x;
    const drawY = frameRect.top - drawH * ANCHOR.y;

    const iw = img.naturalWidth;
    const ih = img.naturalHeight;

    // 极端超宽屏（如 21:9）保底延展边缘像素，1470×956 / 1280×832 / 1920×1080 全部天然满铺无需用到
    if (drawX > 0) {
      wctx.drawImage(img, 0, 0, 4, ih, 0, drawY, drawX + 2, drawH);
    }
    if (drawX + drawW < vw) {
      wctx.drawImage(img, iw - 4, 0, 4, ih, drawX + drawW - 2, drawY, vw - (drawX + drawW) + 4, drawH);
    }
    if (drawY > 0) {
      wctx.drawImage(img, 0, 0, iw, 4, drawX, 0, drawW, drawY + 2);
    }

    wctx.drawImage(img, 0, 0, iw, ih, drawX, drawY, drawW, drawH);
  }

  // 更新墙上安静小纸条（不重复系统大钟，把版面让给人名，「正忙」一眼跳出来、「歇着」柔和清秀）
  function updateWallNote(snap) {
    const note = document.getElementById("wallNote");
    if (!note) return;

    const greetEl = document.getElementById("wallClockGreet");
    const badgeEl = document.getElementById("wallModeBadge");
    const busyEl = document.getElementById("wallBusyList");
    const restEl = document.getElementById("wallRestList");
    const visEl = document.getElementById("wallVisitorLine");

    if (greetEl) {
      greetEl.textContent = `${snap.greeting || "早安"} · 小楼动态`;
    }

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

    function renderGroup(container, list, emptyText, isBusyGroup) {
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
        item.className = isBusyGroup ? "wall-person is-busy-pill" : "wall-person is-rest-item";
        const suffix = m.status === "waiting" ? "·等拍板" : m.status === "off" ? "·睡了" : m.status === "done" ? "·刚交活" : "";
        item.innerHTML = `<i class="wall-dot" style="background:${m.color || "#8DA66F"}"></i><span></span>`;
        item.querySelector("span").textContent = m.name + suffix;
        container.appendChild(item);
      });
    }

    renderGroup(busyEl, [...busy, ...waiting], "这会儿没人忙", true);
    renderGroup(restEl, resting, "都在忙活呢", false);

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
    ANCHOR,
    getWallImage,
    isReady,
    renderBackdrop,
    updateWallNote,
    scheduleSafeReload,
    invalidate: () => { lastKey = ""; }
  };
})();
