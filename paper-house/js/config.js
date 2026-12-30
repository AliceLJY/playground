/* 日光纸雕小楼 — 建筑坐标、楼层裁切区、真实楼梯路径、歌曲清单与角色特征 */
window.HOUSE_CONFIG = (function () {
  const W = 756;
  const H = 1344;

  // 状态、打招呼与送点心 API 配置
  const API_URL = "https://mac-mini.tail791fb9.ts.net:8443/office/api/state";
  const VISIT_URL = "https://mac-mini.tail791fb9.ts.net:8443/office/visit";
  const TREAT_URL = "https://mac-mini.tail791fb9.ts.net:8443/office/treat";
  const POLL_INTERVAL_MS = 10000;
  const FETCH_TIMEOUT_MS = 6000;
  const DEMO_FAIL_THRESHOLD = 3;

  // 别人送来点心时的中文称呼
  const TREAT_KIND_NAMES = {
    dimsum: "早茶点心",
    melon: "冰西瓜",
    milktea: "奶茶",
    coffee: "咖啡",
    cake: "小蛋糕"
  };

  // 二楼吊床前景遮罩坐标（匹配 assets/hammock-mask.png，走楼梯从背后掠过）
  const HAMMOCK_OCC = { x: 442, y: 788, w: 206, h: 134 };

  // 来逛小楼的纸雕客人漫步点位（避开中柱、外柱、茶桌与吊床）
  const VISITOR_SPOTS = [
    { id: "vis-1f-l", floor: 1, x: 140, y: 1246, facing: 1, label: "在一楼左骑楼廊下逛逛" },
    { id: "vis-1f-r", floor: 1, x: 610, y: 1246, facing: -1, label: "在一楼右骑楼廊下看早茶" },
    { id: "vis-2f-l", floor: 2, x: 146, y: 926, facing: 1, label: "在二楼窗边听歌看热闹" },
    { id: "vis-2f-m", floor: 2, x: 442, y: 926, facing: -1, label: "在二楼立灯旁串门" },
    { id: "vis-3f-m", floor: 3, x: 378, y: 656, facing: -1, label: "在三楼办公区转一圈" },
    { id: "vis-4f-d", floor: 4, x: 546, y: 356, facing: -1, label: "上四楼天台吹吹风" },
    { id: "vis-3f-r", floor: 3, x: 544, y: 654, facing: -1, label: "在三楼楼梯旁探头看大家" },
    { id: "vis-2f-r", floor: 2, x: 332, y: 926, facing: -1, label: "在二楼客厅跟着节拍晃悠" }
  ];

  // 二楼唱K 7首歌（点歌时才加载）
  const SONGS = [
    { key: "yuyange", title: "《欲言又止》", note: "粤语 · 小试AI 唱" },
    { key: "yuyan", title: "《欲言又止》", note: "纯音乐" },
    { key: "huanzhao", title: "《还招》", note: "" },
    { key: "chiyibu", title: "《迟一步》", note: "" },
    { key: "chunshan", title: "《春山可望》", note: "" },
    { key: "toudaitang", title: "《头啖汤》", note: "" },
    { key: "buxiang", title: "《我不想》", note: "" }
  ].map((s) => ({
    ...s,
    url: `https://aliceljy.xyz/songs/${s.key}.m4a`
  }));

  // 每层内部可视裁切框（严格挡在楼板和外墙以内，上下楼时绝不浮到楼板前面！）
  const FLOOR_CLIPS = {
    4: { x: 102, y: 120, w: 550, h: 266 }, // 4F 露台与小屋门（下沿 y=386，不越过四楼楼板）
    3: { x: 102, y: 406, w: 550, h: 262 }, // 3F 办公室内腔（上沿 y=406，下沿 y=668）
    2: { x: 102, y: 690, w: 550, h: 260 }, // 2F 客厅内腔（上沿 y=690，下沿 y=950）
    1: { x: 102, y: 988, w: 550, h: 274 }  // 1F 骑楼拱门下（上沿 y=988，不浮到骑楼雕花门楣上）
  };

  // 每层地面基线
  const FLOORS = {
    4: { y: 348, minX: 468, maxX: 604, label: "四楼露台" },
    3: { y: 650, minX: 146, maxX: 608, label: "三楼办公层" },
    2: { y: 924, minX: 152, maxX: 590, label: "二楼客厅" },
    1: { y: 1230, minX: 142, maxX: 608, label: "一楼骑楼" }
  };

  // 真实跨层路径：走楼梯消失在楼板后 -> portal 切换楼层 -> 从小屋门/楼梯口/骑楼绿门走出来！
  // portal: true 表示这一步是在墙后/楼板后的不可见切换，直接落到目标层入口再现身
  const STAIR_ROUTES = {
    // 3F -> 4F：上三楼粉楼梯没入天花板 -> 从四楼薄荷绿小屋门走出来！
    "3-4": [
      { x: 546, y: 644, floor: 3 },
      { x: 560, y: 530, floor: 3 },
      { x: 452, y: 424, floor: 3 },
      { x: 426, y: 392, floor: 3 }, // 在 3F 裁切顶边 y=406 处自然没入楼板后！
      { x: 510, y: 278, floor: 4, portal: true }, // 切到 4F 小屋门内
      { x: 510, y: 342, floor: 4 }  // 从薄荷绿小屋门走上天台木地板
    ],
    // 4F -> 3F：走回四楼小屋门进去 -> 从三楼楼梯口上方走下来！
    "4-3": [
      { x: 510, y: 342, floor: 4 },
      { x: 510, y: 278, floor: 4 }, // 走进四楼小屋门
      { x: 426, y: 392, floor: 3, portal: true }, // 从 3F 楼板后梯口出现
      { x: 452, y: 424, floor: 3 },
      { x: 560, y: 530, floor: 3 },
      { x: 546, y: 644, floor: 3 }
    ],
    // 2F -> 3F：上二楼粉楼梯没入天花板 -> 从三楼楼梯底口出来！
    "2-3": [
      { x: 540, y: 916, floor: 2 },
      { x: 562, y: 798, floor: 2 },
      { x: 454, y: 704, floor: 2 },
      { x: 430, y: 676, floor: 2 }, // 在 2F 裁切顶边 y=690 处没入楼板后！
      { x: 546, y: 644, floor: 3, portal: true }
    ],
    // 3F -> 2F：走到三楼楼梯口下楼 -> 从二楼天花板梯口走下来！
    "3-2": [
      { x: 546, y: 644, floor: 3 },
      { x: 430, y: 676, floor: 2, portal: true },
      { x: 454, y: 704, floor: 2 },
      { x: 562, y: 798, floor: 2 },
      { x: 540, y: 916, floor: 2 }
    ],
    // 1F -> 2F：走进一楼骑楼敞开的薄荷绿门 -> 从二楼室内梯廊走出来（绝不穿墙浮过骑楼拱门！）
    "1-2": [
      { x: 434, y: 1178, floor: 1 }, // 走向右骑楼敞开的薄荷绿门
      { x: 434, y: 1146, floor: 1 }, // 步入门洞内
      { x: 468, y: 916, floor: 2, portal: true } // 从二楼楼梯廊走出
    ],
    // 2F -> 1F：走进二楼楼梯廊 -> 从一楼骑楼敞开的薄荷绿门走出来！
    "2-1": [
      { x: 468, y: 916, floor: 2 },
      { x: 434, y: 1146, floor: 1, portal: true },
      { x: 434, y: 1184, floor: 1 }
    ]
  };

  // 各功能区的精确站位/坐位（所有点位避开柱子、椅子前沿，且任意两位间距 >= 58px 绝不挡脸！）
  const SPOTS = {
    // 4F 泳池（2位左右分开，漂浮范围不交叉）& 菜地 & 天台
    pool: [
      { id: "pool-1", floor: 4, x: 286, y: 336, driftMin: 266, driftMax: 304, pose: "swim", facing: -1, occlude: "pool", label: "在四楼泳池游泳" },
      { id: "pool-2", floor: 4, x: 184, y: 338, driftMin: 168, driftMax: 204, pose: "swim", facing: 1, occlude: "pool", label: "在四楼泳池戏水" }
    ],
    garden: [
      { id: "garden-1", floor: 4, x: 486, y: 348, pose: "water", facing: -1, label: "在四楼菜地浇水" },
      { id: "garden-2", floor: 4, x: 548, y: 356, pose: "stand", facing: -1, label: "在四楼天台吹风晒太阳" }
    ],
    catOrangeBench: { floor: 4, x: 598, y: 318 },

    // 3F 办公（覆盖 10 人同时在忙也不叠脸、不挡桌椅！）
    work: [
      { id: "desk-1", floor: 3, x: 166, y: 636, pose: "type", facing: 1, occlude: "desk3f", label: "在三楼书桌前敲键盘" },
      { id: "meet-l", floor: 3, x: 316, y: 636, pose: "workTable", facing: 1, occlude: "table3f", label: "在三楼圆桌前忙碌" },
      { id: "meet-r", floor: 3, x: 436, y: 636, pose: "workTable", facing: -1, occlude: "table3f", label: "在三楼圆桌前整理方案" },
      { id: "work-3f-a", floor: 3, x: 504, y: 652, pose: "tablet", facing: -1, label: "在三楼楼梯旁核对进度" },
      { id: "work-3f-b", floor: 3, x: 572, y: 652, pose: "tablet", facing: -1, label: "在三楼窗边查资料" },
      { id: "work-2f-a", floor: 2, x: 184, y: 924, pose: "tablet", facing: 1, label: "在二楼客厅安静赶活" },
      { id: "work-2f-b", floor: 2, x: 392, y: 924, pose: "tablet", facing: -1, label: "在二楼客厅整理文档" },
      { id: "work-1f-a", floor: 1, x: 166, y: 1230, pose: "workTable", facing: 1, occlude: "table1fl", label: "在一楼骑楼边喝茶边忙活" },
      { id: "work-1f-b", floor: 1, x: 582, y: 1230, pose: "workTable", facing: -1, occlude: "table1fr", label: "在一楼骑楼专心处理事务" },
      { id: "work-1f-c", floor: 1, x: 444, y: 1230, pose: "workTable", facing: 1, occlude: "table1fr", label: "在一楼骑楼圆桌办公" },
      { id: "work-1f-d", floor: 1, x: 308, y: 1230, pose: "workTable", facing: -1, occlude: "table1fl", label: "在一楼骑楼专心写方案" },
      { id: "work-4f-a", floor: 4, x: 510, y: 352, pose: "tablet", facing: -1, label: "在四楼天台换个脑子继续忙" }
    ],
    meeting: [
      { id: "huddle-1", floor: 3, x: 316, y: 636, pose: "meet", facing: 1, occlude: "table3f", label: "在三楼圆桌开小会" },
      { id: "huddle-2", floor: 3, x: 436, y: 636, pose: "meet", facing: -1, occlude: "table3f", label: "在三楼圆桌开小会" },
      { id: "huddle-3", floor: 3, x: 376, y: 656, pose: "meet", facing: -1, label: "在三楼圆桌旁一起讨论" },
      { id: "huddle-4", floor: 3, x: 504, y: 652, pose: "meet", facing: -1, label: "在三楼圆桌旁旁听讨论" }
    ],
    courier: [
      { id: "mail-1", floor: 3, x: 504, y: 652, pose: "courier", facing: -1, label: "抱着大信封在三楼送信" }
    ],

    // 2F 客厅、唱K、等老板（10人同时等拍板也有序排开、绝不叠脸不踩吊床！）
    bossMic: { floor: 2, x: 264, y: 924, pose: "sing", facing: 1, label: "在二楼客厅举着话筒唱歌" },
    ktvAudience: [
      { id: "ktv-1", floor: 2, x: 384, y: 924, pose: "clap", facing: -1, label: "在二楼客厅拍手听歌" },
      { id: "ktv-2", floor: 2, x: 182, y: 924, pose: "clap", facing: 1, label: "在二楼客厅跟着哼唱" }
    ],
    waiting: [
      { id: "wait-2f-1", floor: 2, x: 364, y: 924, pose: "wait", facing: -1, label: "在二楼等着老板拍板" },
      { id: "wait-2f-2", floor: 2, x: 184, y: 924, pose: "wait", facing: 1, label: "在二楼找老板拿主意" },
      { id: "wait-2f-3", floor: 2, x: 428, y: 924, pose: "wait", facing: -1, label: "在二楼灯旁排队等老板回复" },
      { id: "wait-3f-1", floor: 3, x: 508, y: 652, pose: "wait", facing: -1, label: "在三楼楼梯口排队等老板" },
      { id: "wait-3f-2", floor: 3, x: 574, y: 652, pose: "wait", facing: -1, label: "在三楼窗旁拿着方案等拍板" },
      { id: "wait-3f-3", floor: 3, x: 316, y: 636, pose: "waitSeated", facing: 1, occlude: "table3f", label: "在三楼圆桌坐着整理材料等老板" },
      { id: "wait-3f-4", floor: 3, x: 436, y: 636, pose: "waitSeated", facing: -1, occlude: "table3f", label: "在三楼圆桌等着下楼找老板" },
      { id: "wait-1f-1", floor: 1, x: 444, y: 1230, pose: "waitSeated", facing: 1, occlude: "table1fr", label: "在一楼骑楼喝口茶等老板" },
      { id: "wait-1f-2", floor: 1, x: 308, y: 1230, pose: "waitSeated", facing: -1, occlude: "table1fl", label: "在一楼骑楼坐着等老板拍板" },
      { id: "wait-1f-3", floor: 1, x: 582, y: 1230, pose: "waitSeated", facing: -1, occlude: "table1fr", label: "在一楼骑楼等候消息" },
      { id: "wait-1f-4", floor: 1, x: 166, y: 1230, pose: "waitSeated", facing: 1, occlude: "table1fl", label: "在一楼骑楼边等边歇脚" },
      { id: "wait-4f-1", floor: 4, x: 510, y: 352, pose: "wait", facing: -1, label: "在四楼天台等老板消息" }
    ],
    sleep: [
      { id: "hammock", floor: 2, x: 544, y: 874, pose: "hammock", facing: -1, label: "在二楼吊床盖着薄毯睡觉" },
      { id: "sofa-nap", floor: 2, x: 224, y: 882, pose: "nap", facing: 1, label: "靠在二楼沙发打盹" },
      { id: "sofa-nap-2", floor: 2, x: 344, y: 882, pose: "nap", facing: -1, label: "窝在二楼沙发眯一会儿" }
    ],
    catCalicoSofa: { floor: 2, x: 312, y: 818 },

    // 1F 骑楼早茶（严格坐进 4 把木椅，身入桌后，绝不挡椅子或中柱！）
    tea: [
      { id: "tea-r1", floor: 1, x: 444, y: 1230, pose: "tea", facing: 1, occlude: "table1fr", label: "在一楼骑楼喝早茶" },
      { id: "tea-r2", floor: 1, x: 582, y: 1230, pose: "tea", facing: -1, occlude: "table1fr", label: "在一楼骑楼吃点心聊天" },
      { id: "tea-l1", floor: 1, x: 166, y: 1230, pose: "tea", facing: 1, occlude: "table1fl", label: "在一楼骑楼悠闲品茶" },
      { id: "tea-l2", floor: 1, x: 308, y: 1230, pose: "tea", facing: -1, occlude: "table1fl", label: "在一楼骑楼等一笼热虾饺" }
    ],

    // 刚交完活庆祝（1F 坐进茶椅举手庆祝，绝不站在椅子前挡着！）
    done: [
      { id: "done-1", floor: 1, x: 444, y: 1230, pose: "celebrateSeated", facing: 1, occlude: "table1fr", label: "刚交完活，在一楼骑楼喝早茶庆祝" },
      { id: "done-2", floor: 2, x: 388, y: 924, pose: "celebrate", facing: -1, label: "刚交完活，在二楼开心挥手" },
      { id: "done-3", floor: 4, x: 526, y: 354, pose: "celebrate", facing: -1, label: "刚交完活，上天台伸个大懒腰" },
      { id: "done-4", floor: 1, x: 582, y: 1230, pose: "celebrateSeated", facing: -1, occlude: "table1fr", label: "刚交完活，在一楼骑楼开心歇脚" }
    ],

    // 信号不明（绝不装成闲着，且和三楼送信员保持 >= 64px 间距绝不重叠！）
    unknown: [
      { id: "unk-1", floor: 3, x: 608, y: 652, pose: "unknown", facing: -1, label: "信号不明，暂时联系不上" },
      { id: "unk-2", floor: 2, x: 448, y: 924, pose: "unknown", facing: -1, label: "信号不明，正在找信号" },
      { id: "unk-3", floor: 4, x: 512, y: 344, pose: "unknown", facing: -1, label: "信号不明，暂时联系不上" }
    ],

    // 额外闲逛兜底位（确保 10 人同时闲着绝不重叠）
    idleExtra: [
      { id: "idle-3f-a", floor: 3, x: 380, y: 654, pose: "stand", facing: 1, label: "在三楼伸懒腰歇口气" }
    ]
  };

  // 一楼蒸笼原点（精确落在左骑楼圆桌中央偏左）
  const STEAMER_HOME = { x: 222, y: 1164 };

  // 二楼话筒互动热区
  const MIC_SPOT = { x: 302, y: 866, r: 34 };

  // 前景遮挡裁切区（直接从当前底图复贴，白天/傍晚/夜里零色差！）
  const OCCLUSIONS = {
    pool: { x: 126, y: 344, w: 234, h: 42, alpha: 0.72 },
    desk3f: { x: 186, y: 598, w: 92, h: 66, alpha: 1.0 },
    table3f: { x: 336, y: 576, w: 90, h: 78, alpha: 1.0 },
    table1fl: { x: 182, y: 1152, w: 112, h: 98, alpha: 1.0 },
    table1fr: { x: 458, y: 1140, w: 112, h: 110, alpha: 1.0 }
  };

  // 每位小伙伴独一无二的纸雕头饰剪影（手机小屏一眼分清 10 个人！）
  const KNOWN_STYLES = {
    cc: { headgear: "crown", hair: "shortSide", hairColor: "#544136", accent: "#F2C65C", skin: "#FCE1CC" },
    codex: { headgear: "glasses", hair: "neat", hairColor: "#4A3F3A", accent: "#A8D5C7", skin: "#FADDC7" },
    kimi: { headgear: "headphones", hair: "fluffy", hairColor: "#463D49", accent: "#DCE6FF", skin: "#FDE2CE" },
    agy: { headgear: "sprout", hair: "fluffy", hairColor: "#4B4438", accent: "#88C97A", skin: "#FCE0C8" },
    etwin: { headgear: "bow", hair: "bob", hairColor: "#5A3F42", accent: "#F6B5BC", skin: "#FDE3D1" },
    grok: { headgear: "clapper", hair: "spiky", hairColor: "#3D474A", accent: "#A5C0C2", skin: "#FADCC5" },
    muse: { headgear: "beret", hair: "wavyShort", hairColor: "#534057", accent: "#E7C9EC", skin: "#FDE2CF" },
    doubao: { headgear: "chef", hair: "round", hairColor: "#5A4735", accent: "#FFF9EE", skin: "#FCE0C7" },
    duet: { headgear: "twinBuns", hair: "twinBuns", hairColor: "#553844", accent: "#F29CB8", skin: "#FDE2CE" },
    cobbler: { headgear: "mailCap", hair: "shortSide", hairColor: "#544032", accent: "#FFFDF7", skin: "#FBDDC5" }
  };

  const FALLBACK_HEADGEAR = ["starPin", "strawHat", "catEars", "visor", "ribbon", "beanie", "antenna", "flower"];
  const FALLBACK_HAIR = ["shortSide", "bob", "fluffy", "neat", "wavyShort"];

  function hashId(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
  }

  function getCharacterStyle(member) {
    const id = String(member.id || member.name || "guest").toLowerCase();
    if (KNOWN_STYLES[id]) {
      return {
        ...KNOWN_STYLES[id],
        shirt: member.color || "#8DA66F"
      };
    }
    const h = hashId(id);
    return {
      headgear: FALLBACK_HEADGEAR[h % FALLBACK_HEADGEAR.length],
      hair: FALLBACK_HAIR[(h >> 3) % FALLBACK_HAIR.length],
      hairColor: "#4E3E36",
      accent: "#FFF4D6",
      skin: "#FCE1CC",
      shirt: member.color || `hsl(${h % 360}, 44%, 64%)`
    };
  }

  // 来自 材料/state-样例.json 的 10 人初始演示名册（仅在接口连续 3 次取不到或 ?demo=1 时使用）
  const SAMPLE_STATE = {
    updatedAt: "2026-12-30T01:24:21.750Z",
    roster: [
      { id: "cc", desk: 0, name: "CC", role: "总监", color: "#D18A65", status: "busy", workedToday: 10920000 },
      { id: "codex", desk: 1, awayLabel: "休假中 · 12-02 起", name: "Codex", role: "工程审查部 · 休假中", color: "#6D9D8E", status: "away", workedToday: 0 },
      { id: "kimi", desk: 2, name: "Kimi", role: "工程审查部 · 审查", color: "#7F91BC", status: "busy", workedToday: 420000 },
      { id: "agy", desk: 3, name: "Agy", role: "工程审查部 · 审查", color: "#8DA66F", status: "unknown", workedToday: 300000 },
      { id: "etwin", desk: 7, name: "etwin-cc", role: "前台 · 陪伴热线", color: "#D69A9E", status: "off", workedToday: 0 },
      { id: "grok", desk: 6, awayLabel: "休假中 · 12-13 起", name: "Grok Bot", role: "制片室 · 休假中", color: "#6F8585", status: "away", workedToday: 0 },
      { id: "muse", desk: 8, name: "Muse", role: "制片室 · 出片", color: "#B397B8", status: "done", workedToday: 480000 },
      { id: "doubao", awayPost: "kitchen", desk: 10, awayLabel: "后勤主厨", name: "豆包", role: "志愿者 · 选题雷达", color: "#C6A160", status: "away", workedToday: 0 },
      { id: "duet", desk: 5, name: "Duet", role: "巡检 · 补测试与调研", color: "#B84A78", status: "idle", workedToday: 900000 },
      { id: "cobbler", desk: 4, courier: true, name: "Cobbler", role: "收发室 · 送信", color: "#BD8955", status: "idle", workedToday: 0 }
    ],
    scene: {
      meeting: null
    },
    visitors: 3,
    demo: true
  };

  const STATUS_TEXT = {
    busy: { short: "在忙", full: "正在专心干活", dot: "#E07B67" },
    idle: { short: "歇着", full: "正闲着过日子", dot: "#5EA58B" },
    waiting: { short: "等拍板", full: "正找老板小试AI拍板", dot: "#E4A83B" },
    done: { short: "刚交活", full: "刚交完活，开心着呢", dot: "#C878B6" },
    away: { short: "不在楼里", full: "出差或休假中", dot: "#9AA5A3" },
    off: { short: "睡觉", full: "正在休息睡觉", dot: "#7A8EB8" },
    unknown: { short: "信号不明", full: "信号不明，暂时联系不上", dot: "#A69E95" }
  };

  return {
    W,
    H,
    API_URL,
    VISIT_URL,
    TREAT_URL,
    POLL_INTERVAL_MS,
    FETCH_TIMEOUT_MS,
    DEMO_FAIL_THRESHOLD,
    TREAT_KIND_NAMES,
    HAMMOCK_OCC,
    VISITOR_SPOTS,
    SONGS,
    FLOOR_CLIPS,
    FLOORS,
    STAIR_ROUTES,
    SPOTS,
    STEAMER_HOME,
    MIC_SPOT,
    OCCLUSIONS,
    SAMPLE_STATE,
    STATUS_TEXT,
    getCharacterStyle
  };
})();
