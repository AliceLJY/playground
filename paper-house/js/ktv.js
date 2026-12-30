/* 日光纸雕小楼 — 二楼唱K 懒加载放歌器（点了才加载，再点能停） */
window.HOUSE_KTV = (function () {
  const C = window.HOUSE_CONFIG;
  const listeners = new Set();

  let audio = null;
  let activeKey = null;
  let status = "idle"; // "idle" | "loading" | "playing" | "error"
  let errorMsg = "";

  function emit() {
    const snap = getState();
    listeners.forEach((fn) => {
      try {
        fn(snap);
      } catch (e) {
        console.error("ktv listener error:", e);
      }
    });
  }

  function ensureAudio() {
    if (audio) return audio;
    audio = new Audio();
    audio.preload = "none"; // 绝不提前拉取音频！
    audio.addEventListener("playing", () => {
      status = "playing";
      errorMsg = "";
      emit();
    });
    audio.addEventListener("waiting", () => {
      if (activeKey) {
        status = "loading";
        emit();
      }
    });
    audio.addEventListener("ended", () => {
      activeKey = null;
      status = "idle";
      emit();
    });
    audio.addEventListener("error", () => {
      if (!activeKey) return;
      status = "error";
      errorMsg = "这首歌暂时连不上，待会儿再试";
      emit();
    });
    return audio;
  }

  function stop() {
    if (audio) {
      audio.pause();
      try {
        audio.currentTime = 0;
      } catch (_e) {}
    }
    activeKey = null;
    status = "idle";
    errorMsg = "";
    emit();
  }

  function toggleSong(key) {
    const song = C.SONGS.find((s) => s.key === key);
    if (!song) return;

    // 再点正在唱的歌 → 立刻停下
    if (activeKey === key && (status === "playing" || status === "loading")) {
      stop();
      return;
    }

    const el = ensureAudio();
    activeKey = key;
    status = "loading";
    errorMsg = "";
    emit();

    if (el.src !== song.url) {
      el.src = song.url;
    }
    el.play().catch(() => {
      if (activeKey === key) {
        status = "error";
        errorMsg = "浏览器拦了声音或暂时连不上，再点一下试试";
        emit();
      }
    });
  }

  function getState() {
    const song = C.SONGS.find((s) => s.key === activeKey) || null;
    return {
      songs: C.SONGS,
      activeKey,
      activeSong: song,
      status,
      isPlaying: status === "playing",
      errorMsg
    };
  }

  function subscribe(fn) {
    listeners.add(fn);
    fn(getState());
    return () => listeners.delete(fn);
  }

  return {
    toggleSong,
    stop,
    getState,
    subscribe
  };
})();
