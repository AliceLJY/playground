// Unity → 页面：每帧把游戏状态（JSON）交给页面里的 window.__xjState，页面据此画中文界面并给试玩钩子读
mergeInto(LibraryManager.library, {
  XJ_Publish: function (ptr) {
    var s = UTF8ToString(ptr);
    try {
      if (typeof window !== 'undefined' && typeof window.__xjState === 'function') window.__xjState(s);
    } catch (e) {
      console.error('xj state handler failed', e);
    }
  }
});
