using System.Collections.Generic;
using System.Globalization;
using UnityEngine;

namespace XJ
{
    public enum Phase { Bedroom, ToKitchen, Kitchen, Eating, ToBed, End, Fail }
    public enum CatMode { Idle, Approach, Rub, Return, Eat, Eye, Sniff, Wait, Envy, Go, Steal, Shoved, Home, PawGo, Paw, Fight }
    // Eye：起身往碗边走、盯着碗（闻碗的预兆）；Sniff：头伸进碗里闻。
    // 12-09 第三轮（三花来了以后）：Wait 在自己碗边守着；Envy 盯着三花的碗；Go 过去抢；Steal 占着三花的碗吃；Shoved 被三花挤开、冲你叫；
    // Home 走回自己碗边；PawGo / Paw 饿急了跑来站起来扒袋子；Fight 打起来（输）

    // 主循环：固定步长手动推进物理（step(ms) 能同步快进），规则、小橘与三花、输入、试玩钩子
    public partial class Game : MonoBehaviour
    {
        public static Game I;
        public const float DT = 1f / 60f;

        // ---- 状态 ----
        public Phase phase;
        public float phaseT, simT, kitchenT;
        public int seed = 7;
        System.Random rng;
        public float meow, wake;
        public float noiseMeow, noiseSpill;
        public int sniffCount, headHits, eaten; public float sniffLeadMin = -1f;   // 这一局三花的噪声各来自哪：小橘叫、猫粮落地（输了告诉玩家是谁吵醒的）
        public int inBowl, bestInBowl, spilled, spawned, meows, rubs;
        float lastGainT, nextMeowT, flowAcc;
        public float resultTime; public int resultSpilled; public bool resultWon;
        // 袋子
        public float bagX = 1.4f, bagXTarget = 1.4f, tilt, tiltTarget;
        float bagXPrev, bagVelS; Vector3 bagShake; float shakeTilt;
        // 小橘
        public CatMode cat; public float catT; float catDur, nextRubT; Vector3 catFrom, catTo;
        public Vector3 catPos; bool catFaceRight; float headBiteT = -9f;
        float nextSniffT; bool lastSniff; float eyeWalk; bool startled;
        public int eatStage; float nextBiteT, chewT = -9f, eatEndT, lastBonkT = -9f;
        // 走路：起点 → （绕到碗后面的路点）→ 终点，按路程匀速、两头缓
        Vector3 wA, wB, wC; float wL1, wL, walkDur;
        string catSay = ""; float catSayT = -9f, catSayLvl;
        float bedMeowT;
        // 三花
        float hissT = -9f;
        // 落点估计（给自动驾驶）
        public float landErr; public int landSamples;
        // 输入
        bool held; Vector2 pressPos; float pressBagX; float kbTilt;
        // 页面在 pointerdown 那一刻经 SendMessage 报来的按下点（屏幕像素，y 朝上）：Unity 每帧只读一次鼠标位置，
        // 手指按下后同一帧就移动的话，按下点会记成移动后的位置，往下拉的距离被吃掉一截（12-09 测到：拉 99 px 只算到一半）
        bool jsPress; Vector2 jsPressPos; float jsPressT;
        // 12-09 第三轮：页面判定这次按下是点在猫身上（摸头），这一按不倒粮，直到松手
        bool petHold; float petPressT;
        // 自动驾驶与机位
        public string autoMode = "";
        Autopilot ap;
        string view = ""; bool viewOk; bool frozen;
        float acc;
        // 画面
        float trauma; float fade;
        float fpsT; int fpsN; float fps;
        bool ready;
        string lastJson;

        public static readonly Vector3 BedroomOrigin = new Vector3(60f, 0f, 0f);

        void Awake()
        {
            I = this;
            Application.targetFrameRate = 60;
            Physics.simulationMode = SimulationMode.Script;
            Physics.gravity = new Vector3(0, Rules.Gravity, 0);
            Physics.defaultContactOffset = 0.01f;
            Physics.bounceThreshold = 1.2f;
            Physics.defaultSolverIterations = 6;
            QualitySettings.shadows = ShadowQuality.All;
            QualitySettings.shadowResolution = ShadowResolution.Medium;
            QualitySettings.shadowDistance = 26f;
            QualitySettings.shadowCascades = 1;
            QualitySettings.pixelLightCount = 2;
        }

        void Start()
        {
            ParseUrl();
            BuildWorld();
            ResetAll();
            ApplyView();
            ready = true;
            Publish();
        }

        // ---------------- URL 参数 ----------------
        Dictionary<string, string> query = new Dictionary<string, string>();
        void ParseUrl()
        {
            string url = Application.absoluteURL ?? "";
            int q = url.IndexOf('?');
            if (q < 0) return;
            string s = url.Substring(q + 1);
            int h = s.IndexOf('#'); if (h >= 0) s = s.Substring(0, h);
            foreach (var part in s.Split('&'))
            {
                if (part.Length == 0) continue;
                int e = part.IndexOf('=');
                string k = e < 0 ? part : part.Substring(0, e);
                string v = e < 0 ? "" : System.Uri.UnescapeDataString(part.Substring(e + 1));
                query[k] = v;
            }
            string sd; if (query.TryGetValue("seed", out sd)) int.TryParse(sd, out seed);
            string a; if (query.TryGetValue("auto", out a)) autoMode = a;
            string sets; if (query.TryGetValue("set", out sets)) foreach (var kv in sets.Split(',')) { int c = kv.IndexOf(':'); if (c > 0) Rules.Set(kv.Substring(0, c), kv.Substring(c + 1)); }
            query.TryGetValue("view", out view); if (view == null) view = "";
            // 调机位用的调试参数：cam=x,y,z,lx,ly,lz（厨房）、bcam=（卧室）、hw= / bhw= 竖屏横向半宽
            CamParam("cam", ref camK, ref lookK); CamParam("bcam", ref camB, ref lookB);
            { string xs; if (query.TryGetValue("xshove", out xs)) { var q2 = xs.Split(','); float x, z; if (q2.Length == 2 && float.TryParse(q2[0], NumberStyles.Float, CultureInfo.InvariantCulture, out x) && float.TryParse(q2[1], NumberStyles.Float, CultureInfo.InvariantCulture, out z)) xShoved = new Vector3(x, 0f, z); } }
            { string bc; if (query.TryGetValue("bcat", out bc)) { var q3 = bc.Split(','); float x, y, z; if (q3.Length == 3 && float.TryParse(q3[0], NumberStyles.Float, CultureInfo.InvariantCulture, out x) && float.TryParse(q3[1], NumberStyles.Float, CultureInfo.InvariantCulture, out y) && float.TryParse(q3[2], NumberStyles.Float, CultureInfo.InvariantCulture, out z)) bedCatPos = new Vector3(x, y, z); } }
            string hw; if (query.TryGetValue("hw", out hw)) float.TryParse(hw, NumberStyles.Float, CultureInfo.InvariantCulture, out halfWK);
            if (query.TryGetValue("bhw", out hw)) float.TryParse(hw, NumberStyles.Float, CultureInfo.InvariantCulture, out halfWB);
            Physics.gravity = new Vector3(0, Rules.Gravity, 0);
        }

        void CamParam(string key, ref Vector3 pos, ref Vector3 look)
        {
            string v; if (!query.TryGetValue(key, out v)) return;
            var a = v.Split(',');
            if (a.Length != 6) return;
            var f = new float[6];
            for (int i = 0; i < 6; i++) if (!float.TryParse(a[i], NumberStyles.Float, CultureInfo.InvariantCulture, out f[i])) return;
            pos = new Vector3(f[0], f[1], f[2]); look = new Vector3(f[3], f[4], f[5]);
        }

        void ApplyView()
        {
            if (view == "") { if (autoMode != "") ap = new Autopilot(autoMode, seed); return; }
            if (!query.ContainsKey("seed")) seed = 7;
            ResetAll();
            int guard = 0;
            switch (view)
            {
                case "hero":
                    while (simT < 1.25f && guard++ < 1000) Tick(DT);
                    viewOk = phase == Phase.Bedroom;
                    break;
                case "pour":
                    // 第 9 s 以后、袋子正斜着往外倒的那一刻（12-09 加了闻碗，精准档第 9 s 可能正停手等小橘）
                    ap = new Autopilot("good", seed); autoMode = "good";
                    while (!(phase == Phase.Kitchen && kitchenT >= 9f && tilt >= Rules.TiltStart + 20f) && guard++ < 60 * 60) Tick(DT);
                    viewOk = phase == Phase.Kitchen && kitchenT >= 9f && tilt >= Rules.TiltStart + 20f;
                    break;
                case "wake":
                    ap = new Autopilot("reckless", seed); autoMode = "reckless";
                    while (!(phase == Phase.Fail && phaseT >= FailCardAt() + 0.2f) && guard++ < 60 * 150) Tick(DT);   // 12-09 第四轮：打起来先扭打完才出失败卡
                    viewOk = phase == Phase.Fail;
                    break;
                case "eat":
                    ap = new Autopilot("good", seed); autoMode = "good";
                    while (!(phase == Phase.Eating && eatStage == 1 && eaten >= Rules.EatCount / 2) && guard++ < 60 * 150) Tick(DT);
                    viewOk = phase == Phase.Eating && eatStage == 1;
                    break;
                case "end":
                    ap = new Autopilot("good", seed); autoMode = "good";
                    while (!(phase == Phase.End && phaseT >= 1.5f) && guard++ < 60 * 150) Tick(DT);
                    viewOk = phase == Phase.End;
                    break;
                // ---- 12-09 第三轮 ----
                case "arrive":   // 三花刚走到自己碗边（地上多了她的碗）
                    ap = new Autopilot("good", seed); autoMode = "good";
                    while (!(sAwake && (sh == ShMode.Wait || sh == ShMode.Envy) && SBowlReady()) && phase != Phase.Fail && phase != Phase.End && guard++ < 60 * 150) Tick(DT);
                    viewOk = phase == Phase.Kitchen && sAwake && (sh == ShMode.Wait || sh == ShMode.Envy);
                    break;
                case "duo":      // 两只碗都在倒：小橘碗 ≥ 35、三花碗 ≥ 12，袋子正斜着
                    ap = new Autopilot("good", seed); autoMode = "good";
                    while (!(phase == Phase.Kitchen && sAwake && inBowl >= 35 && sIn >= 12 && tilt >= Rules.TiltStart + 20f) && phase != Phase.End && phase != Phase.Fail && guard++ < 60 * 150) Tick(DT);
                    viewOk = phase == Phase.Kitchen && sAwake && sIn >= 12 && tilt >= Rules.TiltStart + 20f;
                    break;
                case "steal":    // 三花占着小橘的碗吃、小橘被挤开（「只倒小橘碗」的人设）
                case "steal2":   // 小橘占着三花的碗吃、三花被挤开拍爪（「只倒三花碗」的人设）
                    {
                        // 只为拍到「正在抢」：这段临时让火气消得快（每秒 30），免得还没抢上就先打起来；拍完改回去
                        float keep = Rules.FightDecay; Rules.FightDecay = 30f;
                        bool s1 = view == "steal";
                        ap = new Autopilot(s1 ? "xonly" : "sonly", seed); autoMode = s1 ? "xonly" : "sonly";
                        while (!(s1 ? (sh == ShMode.Steal && shT >= 1.2f) : (cat == CatMode.Steal && catT >= 1.2f)) && phase != Phase.Fail && phase != Phase.End && guard++ < 60 * 150) Tick(DT);
                        viewOk = phase == Phase.Kitchen && (s1 ? sh == ShMode.Steal : cat == CatMode.Steal);
                        Rules.FightDecay = keep;
                    }
                    break;
                case "paw":      // 小橘站起来扒袋子（「磨蹭」人设）
                    ap = new Autopilot("slow", seed); autoMode = "slow";
                    while (!(cat == CatMode.Paw && catT >= 0.8f) && phase != Phase.Fail && phase != Phase.End && guard++ < 60 * 150) Tick(DT);
                    viewOk = phase == Phase.Kitchen && cat == CatMode.Paw;
                    break;
                case "pet":      // 摸小橘的头（扒袋子时摸一下）
                    ap = new Autopilot("slow", seed); autoMode = "slow";
                    while (!(cat == CatMode.Paw && catT >= 0.5f) && phase != Phase.Fail && phase != Phase.End && guard++ < 60 * 150) Tick(DT);
                    ap = null; autoMode = "";
                    Pet(1);
                    for (int i = 0; i < 21; i++) Tick(DT);
                    viewOk = phase == Phase.Kitchen && Petting() && petWho == 1;
                    break;
                // ---- 12-09 第四轮 ----
                case "stretch":  // 三花闻着味醒来、在沙发上伸懒腰（预兆）的中段
                    ap = new Autopilot("good", seed); autoMode = "good";
                    while (!(sAwake && sh == ShMode.Wake && shT >= ShWakeDur() * 0.55f) && phase != Phase.Fail && phase != Phase.End && guard++ < 60 * 150) Tick(DT);
                    viewOk = phase == Phase.Kitchen && sh == ShMode.Wake;
                    break;
                case "walk":     // 小橘在走（第一次往碗边走的半路上）
                    ap = new Autopilot("good", seed); autoMode = "good";
                    while (!(phase == Phase.Kitchen && (cat == CatMode.Approach || cat == CatMode.Eye || cat == CatMode.Return) && catT > 0.3f && (cat != CatMode.Eye || catT < eyeWalk - 0.1f)) && phase != Phase.Fail && phase != Phase.End && guard++ < 60 * 150) Tick(DT);
                    viewOk = phase == Phase.Kitchen && XjWalkingNow();
                    break;
                case "shwalk":   // 三花从沙发走到自己碗边的半路上
                    ap = new Autopilot("good", seed); autoMode = "good";
                    while (!(sh == ShMode.Walk && shT > sWalk.dur * 0.4f) && phase != Phase.Fail && phase != Phase.End && guard++ < 60 * 150) Tick(DT);
                    viewOk = phase == Phase.Kitchen && sh == ShMode.Walk;
                    break;
                case "stage1":   // 火气低：被挤开的小橘盯着、哈气
                case "stage2":   // 火气中：弓背炸毛
                case "stage3":   // 火气高：前爪连拍
                    {
                        int want = view[5] - '0';
                        float lo = want == 1 ? Rules.StageLow : (want == 2 ? Rules.StageMid : Rules.StageHigh), hi = want == 1 ? Rules.StageMid : (want == 2 ? Rules.StageHigh : 100f);
                        ap = new Autopilot("xonly", seed); autoMode = "xonly";
                        // 这一段只为拍到「正在这个阶段」：火气按阶段停在中间（拍完改回去），等动作播了 1 s 再定格
                        float keepS = Rules.FightShove, keepD = Rules.FightDecay, keepW = Rules.FightSwipe, keepN = Rules.FightNoise, keepE = Rules.FightEnvy;
                        while (!(cat == CatMode.Shoved && FightStage() == want) && phase != Phase.Fail && phase != Phase.End && guard++ < 60 * 150) Tick(DT);
                        Rules.FightShove = 0f; Rules.FightDecay = 0f; Rules.FightSwipe = 0f; Rules.FightNoise = 0f; Rules.FightEnvy = 0f;
                        for (int i = 0; i < 60 && phase == Phase.Kitchen; i++) Tick(DT);
                        Rules.FightShove = keepS; Rules.FightDecay = keepD; Rules.FightSwipe = keepW; Rules.FightNoise = keepN; Rules.FightEnvy = keepE;
                        viewOk = phase == Phase.Kitchen && cat == CatMode.Shoved && FightStage() == want;
                    }
                    break;
                case "tussle":   // 火气满了扑上去扭打（打到一半）
                case "flee":     // 打完小橘跑开、三花还炸着毛
                    ap = new Autopilot("xonly", seed); autoMode = "xonly";
                    {
                        float at = view == "tussle" ? 1.2f : aTussle.Duration() + 0.35f;
                        while (!(phase == Phase.Fail && failCause != "" && phaseT >= at) && guard++ < 60 * 150) Tick(DT);
                        viewOk = phase == Phase.Fail && (view == "tussle" ? TussleOn() : !TussleOn());
                    }
                    break;
                case "fight":    // 打起来（输）
                    ap = new Autopilot("xonly", seed); autoMode = "xonly";
                    while (!(phase == Phase.Fail && phaseT >= FailCardAt() + 0.2f) && guard++ < 60 * 150) Tick(DT);   // 失败卡在扭打放完后才出来（12-09 第四轮；原来 0.7 s）
                    viewOk = phase == Phase.Fail && failCause != "";
                    break;
            }
            ap = null; autoMode = "";
            frozen = true;
            UpdateView(0f);
        }

        // ---------------- 页面调进来的命令 ----------------
        public void Cmd(string s)
        {
            string name = s, arg = "";
            int i = s.IndexOf(':');
            if (i >= 0) { name = s.Substring(0, i); arg = s.Substring(i + 1); }
            float f;
            switch (name)
            {
                case "wake": if (phase == Phase.Bedroom) Wake(); break;
                case "press":
                    {
                        var xy = arg.Split(',');
                        float px, py;
                        if (xy.Length == 2 && float.TryParse(xy[0], NumberStyles.Float, CultureInfo.InvariantCulture, out px) && float.TryParse(xy[1], NumberStyles.Float, CultureInfo.InvariantCulture, out py))
                        { jsPress = true; jsPressPos = new Vector2(px, py); jsPressT = Time.unscaledTime; }
                    }
                    return;
                case "pet":
                    {
                        int who; if (int.TryParse(arg, out who)) { petPressT = Time.unscaledTime; petHold = true; held = false; Pet(who); }
                    }
                    break;
                case "retry":
                case "again": EnterKitchen(); break;
                case "reset": ResetAll(); break;
                case "seed": int sd; if (int.TryParse(arg, out sd)) seed = sd; ResetAll(); break;
                case "auto": autoMode = arg; ap = arg == "" ? null : new Autopilot(arg, seed); break;
                case "freeze": frozen = arg != "0"; break;
                case "mute": AudioListener.volume = arg == "1" ? 0f : 1f; break;
                case "set": int e = arg.IndexOf('='); if (e > 0) Rules.Set(arg.Substring(0, e), arg.Substring(e + 1)); Physics.gravity = new Vector3(0, Rules.Gravity, 0); break;
                case "step":
                    if (float.TryParse(arg, NumberStyles.Float, CultureInfo.InvariantCulture, out f))
                    {
                        int n = Mathf.Clamp(Mathf.RoundToInt(f / 1000f / DT), 0, 60 * 240);
                        for (int k = 0; k < n; k++) Tick(DT);
                        UpdateView(0f);
                    }
                    break;
            }
            Publish();
        }

        // ---------------- 阶段 ----------------
        void SetPhase(Phase p) { phase = p; phaseT = 0f; }

        public void ResetAll()
        {
            rng = new System.Random(seed);
            if (autoMode != "") ap = new Autopilot(autoMode, seed);
            ClearKibble();
            meow = 0; wake = 0; inBowl = 0; bestInBowl = 0; spilled = 0; spawned = 0; meows = 0; rubs = 0;
            simT = 0; kitchenT = 0; trauma = 0; fade = 0; hissT = -9f; headBiteT = -9f; catSay = ""; catSayT = -9f;
            resultTime = 0; resultSpilled = 0; resultWon = false;
            sniffCount = 0; headHits = 0; eaten = 0; sniffLeadMin = -1f; eatStage = 0; chewT = -9f; lastBonkT = -9f;
            bedMeowT = 0.8f;
            held = false; kbTilt = 0; petHold = false;
            ResetDuo(); ResetR4();
            SetPhase(Phase.Bedroom);
            if (sfx != null) sfx.StopLoops();
        }

        public void Wake()
        {
            if (phase != Phase.Bedroom) return;
            SetPhase(Phase.ToKitchen);
        }

        void EnterKitchen()
        {
            rng = new System.Random(seed * 131 + 17);
            if (autoMode != "") ap = new Autopilot(autoMode, seed);
            ClearKibble();
            meow = Rules.MeowStart; wake = 0; inBowl = 0; bestInBowl = 0; spilled = 0; spawned = 0; meows = 0; rubs = 0;
            kitchenT = 0; lastGainT = 0; flowAcc = 0; hissT = -9f; headBiteT = -9f; catSay = ""; catSayT = -9f;
            landErr = 0; landSamples = 0; rescued = 0; noiseMeow = 0; noiseSpill = 0; overflowX = 0; overflowS = 0;
            if (bowlPhys != null)
            {
                bowlPhys.bounciness = Rules.BowlBounce; kibblePhys.bounciness = Rules.KibbleBounce;
                floorPhys.bounciness = Rules.FloorBounce; floorPhys.dynamicFriction = Rules.FloorFriction; floorPhys.staticFriction = Rules.FloorFriction + 0.15f;
                foreach (var kb in kibbles) kb.rb.linearDamping = Rules.KibbleDrag;
            }
            bagX = bagXTarget = bagXPrev = bowlPos.x + 1.6f; tilt = tiltTarget = 0; bagShake = Vector3.zero; shakeTilt = 0;
            cat = CatMode.Idle; catT = 0; catPos = CatIdlePos(); catFaceRight = true;
            nextMeowT = simT + 1.2f;
            nextRubT = simT + 5f + 2f * (float)rng.NextDouble();
            nextSniffT = simT + Rules.SniffFirst + 2f * (float)rng.NextDouble();
            sniffCount = 0; headHits = 0; eaten = 0; sniffLeadMin = -1f; eatStage = 0; chewT = -9f; lastBonkT = -9f; lastSniff = false;
            resultWon = false; held = false; kbTilt = 0; petHold = false;
            ResetDuo(); ResetR4();
            SetPhase(Phase.Kitchen);
            if (sfx != null) sfx.StopLoops();
        }

        // 12-09 第二轮：待着的地方挪到碗的左后方，四只脚都在碗外（原来在碗左边 1.5，前爪踩进碗的范围、被碗里的猫粮盖住）
        Vector3 CatIdlePos() { return bowlPos + new Vector3(-1.7f, 0f, 1.5f); }
        Vector3 CatRubPos() { return legPos + new Vector3(-0.55f, 0f, -0.5f); }
        // 埋头吃 / 闻碗的位置：碗的右边、人的拖鞋前面，脸朝左把头伸进碗的右后半边，前爪在碗外。
        // 放右边是因为左边地方不够：卡片朝镜头转，猫身子和碗边一斜，左边后爪会出画（竖屏算过：左边差 0.3、右边余 0.14）
        Vector3 CatEatPos() { return bowlPos + new Vector3(1.92f, 0f, 0.25f); }
        // 头在碗里时头的中心、嘴（模拟里用的常数，和卡片渲染出来的位置对过，见 st.headX/headZ）
        Vector3 SniffHead() { return bowlPos + new Vector3(0.61f, 0.6f, 0.44f); }
        Vector3 MouthPos() { return bowlPos + new Vector3(0.50f, 0.3f, 0.42f); }
        // 站姿卡片在碗边（盯碗、吃完打呼噜）时往右让一点：站姿前爪比埋头那张更靠前，不让就踩进碗里
        static readonly Vector3 StandOff = new Vector3(0.25f, 0f, 0.05f);

        void SetWalk(Vector3 from, Vector3 to, float speed, float minDur, float maxDur)
        {
            // 12-09 第三轮：绕碗的路点交给 MakeWalk（两只碗都绕）
            var w = MakeWalk(from, to, speed, minDur, maxDur);
            wA = w.a; wB = w.b; wC = w.c; wL1 = w.l1; wL = w.l; walkDur = w.dur;
        }

        Vector3 WalkAt(float k)
        {
            float d = Smooth(k) * wL;
            if (wL < 1e-4f) return wC;
            if (d < wL1) return Vector3.Lerp(wA, wB, wL1 > 1e-4f ? d / wL1 : 1f);
            return Vector3.Lerp(wB, wC, (wL - wL1) > 1e-4f ? (d - wL1) / (wL - wL1) : 1f);
        }

        bool WalkRight(float k)
        {
            float d = Smooth(k) * wL;
            Vector3 dir = d < wL1 ? wB - wA : wC - wB;
            return Mathf.Abs(dir.x) < 1e-3f ? catFaceRight : dir.x > 0f;
        }

        void StartSniff()
        {
            cat = CatMode.Eye; catT = 0; sniffCount++; startled = false;
            SetWalk(catPos, CatEatPos(), Rules.CatRun, 0.5f, 1.1f);
            eyeWalk = walkDur;
            catDur = Mathf.Max(walkDur + Rules.SniffStare, Rules.SniffWarn);
            Say("盯——", 0.2f);
        }

        void Win()
        {
            resultWon = true; resultTime = kitchenT; resultSpilled = spilled; winX = inBowl; winS = sIn;
            SetPhase(Phase.Eating);
            bool there = cat == CatMode.Sniff || (cat == CatMode.Eye && catT >= eyeWalk) || cat == CatMode.Wait || cat == CatMode.Envy;
            cat = CatMode.Eat; catT = 0; eatStage = 0; eaten = 0; petT = -99f;
            SetWalk(catPos, CatEatPos(), Rules.CatRun, there ? 0f : 0.4f, 1.0f);
            if (there || Vector3.Distance(catPos, CatEatPos()) < 0.05f) walkDur = 0f;
            Say("喵！", 0.3f);
            if (sAwake) StartShEat();
        }

        // 吃一口：碗里离嘴最近的那粒没了
        bool Bite()
        {
            Vector3 m = MouthPos(); Kibble best = null; float bd = 1e9f;
            foreach (var k in kibbles)
            {
                if (!k.gameObject.activeSelf || k.spilled) continue;
                Vector3 p = k.rb.position;
                if (!InBowl(p)) continue;
                float d = (p - m).sqrMagnitude;
                if (d < bd) { bd = d; best = k; }
            }
            if (best == null) return false;
            best.gameObject.SetActive(false); eaten++; chewT = simT;
            Say("咔嚓咔嚓", 0.25f);
            if (sfx != null) sfx.Crunch();
            return true;
        }


        void Say(string text, float lvl) { catSay = text; catSayT = simT; catSayLvl = lvl; }

        // ---------------- 一步 ----------------
        void Tick(float dt)
        {
            simT += dt; phaseT += dt;
            bool apHeld = false; float apBag = bagXTarget, apTilt = 0;
            if (ap != null) ap.Drive(this, dt, out apHeld, out apBag, out apTilt);

            switch (phase)
            {
                case Phase.Bedroom:
                    if (simT >= bedMeowT)
                    {
                        bedMeowT = simT + 1.5f;
                        meows++; headBiteT = simT; Say("喵！", 0.45f);
                        trauma = Mathf.Min(1f, trauma + 0.35f);
                        if (sfx != null) sfx.Meow(0.5f, true);
                    }
                    break;
                case Phase.ToKitchen:
                    fade = phaseT < 0.45f ? phaseT / 0.45f : Mathf.Max(0f, 1f - (phaseT - 0.45f) / 0.45f);
                    if (phaseT >= 0.45f && phaseT - dt < 0.45f) EnterKitchenKeepFade();
                    if (phaseT >= 0.9f) { fade = 0f; SetPhase(Phase.Kitchen); }
                    break;
                case Phase.Kitchen:
                    TickKitchen(dt, ap != null, apHeld, apBag, apTilt);
                    break;
                case Phase.Eating:
                    TickCat(dt);
                    if (sAwake) TickSanhua(dt);
                    tiltTarget = 0; StepBag(dt);
                    // 12-09 第三轮：吃完小橘回来蹭你（蹭 1.8 s）、三花去舔小橘碗里剩的，再切回卧室
                    if ((eatStage == 4 && simT - xjRubEndT >= 0f && (!sAwake || shEatStage >= 4)) || (!sAwake && eatStage == 2 && simT - eatEndT >= Rules.EatPurr) || phaseT > 16f) SetPhase(Phase.ToBed);
                    break;
                case Phase.ToBed:
                    fade = phaseT < 0.45f ? phaseT / 0.45f : Mathf.Max(0f, 1f - (phaseT - 0.45f) / 0.45f);
                    if (phaseT >= 0.9f) { fade = 0; SetPhase(Phase.End); }
                    break;
                case Phase.Fail:
                    TickCat(dt); if (sAwake) TickSanhua(dt);
                    tiltTarget = 0; StepBag(dt);
                    break;
            }
            if (phase == Phase.Kitchen || phase == Phase.Eating || phase == Phase.Fail || (phase == Phase.ToBed && phaseT < 0.45f))
            {
                SimBowls();   // 三花的碗放下来、打起来时碗打翻：碰撞体跟着动，算模拟的一部分（不能只在画面里做）
                Physics.Simulate(dt);
                PostPhysics();
            }
            trauma = Mathf.Max(0f, trauma - dt * 1.6f);
            TickR4();
        }

        void EnterKitchenKeepFade()
        {
            float f = fade; Phase keep = Phase.ToKitchen; float pt = phaseT;
            EnterKitchen();
            // 淡入后半段仍算过场，但厨房已经摆好
            phase = keep; phaseT = pt; fade = f;
        }

        void TickKitchen(float dt, bool auto, bool apHeld, float apBag, float apTilt)
        {
            kitchenT += dt;
            // 输入 → 袋子
            if (auto) { bagXTarget = apHeld ? apBag : bagXTarget; tiltTarget = apHeld ? apTilt : 0f; }
            if (Petting()) tiltTarget = 0f;   // 摸猫的时候手腾不出来，袋子立回去
            bagXTarget = Mathf.Clamp(bagXTarget, bowlPos.x - 1.6f, bowlPos.x + 3.2f);
            TickCat(dt);
            if (sAwake) TickSanhua(dt);
            StepBag(dt);

            // 出粮
            float effTilt = tilt + shakeTilt;
            float rate = Rules.FlowRate(effTilt);
            flowAcc += rate * dt;
            int guard = 0;
            while (flowAcc >= 1f && guard++ < 8) { flowAcc -= 1f; SpawnKibble(effTilt); }
            if (effTilt > Rules.ClumpTilt && rng.NextDouble() < Rules.ClumpChance * dt)
            {
                int n = 3 + rng.Next(3);
                for (int k = 0; k < n; k++) SpawnKibble(effTilt);
            }
            if (sfx != null) sfx.SetRustle(Mathf.Clamp01(rate / Rules.FlowMax));

            // 小橘叫
            bool hungry = kitchenT - lastGainT > Rules.HungryAfter;
            meow = Rules.StepMeow(meow, dt, 0, hungry);
            if (simT >= nextMeowT)
            {
                float lvl = meow / 100f;
                meows++; headBiteT = simT;
                Say(meow >= 85f ? "喵——！！" : (meow >= 55f ? "喵！" : "喵"), lvl);
                float mn = Rules.MeowNoise(meow);
                // 三花醒着以后，小橘叫声按比例算进火气
                if (!sAwake) { wake += mn; noiseMeow += mn; } else { fight += mn * Rules.FightNoise; noiseMeow += mn * Rules.FightNoise; }
                trauma = Mathf.Min(1f, trauma + 0.1f + 0.4f * lvl * lvl);
                if (sfx != null) sfx.Meow(lvl, false);
                nextMeowT = simT + Rules.MeowInterval(meow) * (0.85f + 0.3f * (float)rng.NextDouble());
            }
            if (!sAwake)
            {
                wake = Mathf.Max(0f, wake - Rules.WakeDecay * dt);
                // 12-09 第三轮：三花被吵醒不再直接输，而是提早、带着火气进厨房
                if (wake >= Rules.WakeLimit) Arrive(1);
            }
            else TickFight(dt);
            if (tip != "" && simT - tipT > 4.5f) tip = "";
        }

        void StepBag(float dt)
        {
            bagXPrev = bagX;
            bagX = Mathf.Lerp(bagX, bagXTarget, 1f - Mathf.Exp(-dt * 14f));
            bagVelS = Mathf.Lerp(bagVelS, (bagX - bagXPrev) / dt, 0.25f);
            float maxStep = 260f * dt;
            tilt += Mathf.Clamp(tiltTarget - tilt, -maxStep * 1.6f, maxStep);
            tilt = Mathf.Clamp(tilt, 0f, Rules.TiltMax);
            // 被蹭：袋子抖
            if ((cat == CatMode.Rub || cat == CatMode.Paw) && phase == Phase.Kitchen)
            {
                // 扒袋子（12-09 第三轮）抖得比蹭腿厉害
                float s = simT * (cat == CatMode.Paw ? 16f : 13f), amp = cat == CatMode.Paw ? Rules.PawShake : 1f;
                bagShake = new Vector3(Mathf.PerlinNoise(s, 0.3f) - 0.5f, (Mathf.PerlinNoise(0.7f, s) - 0.5f) * 0.6f, 0f) * (2f * Rules.ShakeAmp * amp);
                shakeTilt = (Mathf.PerlinNoise(s * 1.3f, 4.1f) - 0.5f) * 2f * Rules.ShakeTilt * amp;
            }
            else { bagShake = Vector3.Lerp(bagShake, Vector3.zero, 1f - Mathf.Exp(-dt * 10f)); shakeTilt *= Mathf.Exp(-dt * 10f); }
        }

        void TickCat(float dt)
        {
            catT += dt;
            switch (cat)
            {
                case CatMode.Idle:
                    catPos = CatIdlePos(); catFaceRight = true;
                    if (phase == Phase.Kitchen)
                    {
                        bool rubDue = simT >= nextRubT, sniffDue = simT >= nextSniffT;
                        if (PawDue()) StartPaw();   // 12-09 第三轮：饿急了先扒袋子
                        else if (sniffDue && (!rubDue || nextSniffT <= nextRubT)) StartSniff();
                        else if (rubDue)
                        {
                            cat = CatMode.Approach; catT = 0; catFrom = catPos; catTo = CatRubPos(); catDur = Rules.RubApproach;
                            rubs++;
                            Say("蹭蹭～", 0.2f);
                        }
                    }
                    break;
                case CatMode.Approach:
                    catPos = Vector3.Lerp(catFrom, catTo, Smooth(catT / catDur)); catFaceRight = true;
                    if (catT >= catDur) { cat = CatMode.Rub; catT = 0; catDur = Mathf.Lerp(Rules.RubMin, Rules.RubMax, (float)rng.NextDouble()); }
                    break;
                case CatMode.Rub:
                    catPos = catTo + new Vector3(Mathf.Sin(catT * 2.2f * Mathf.PI * 2f) * 0.18f, 0f, 0f);
                    catFaceRight = Mathf.Cos(catT * 2.2f * Mathf.PI * 2f) > 0f;
                    if (catT >= catDur)
                    {
                        cat = CatMode.Return; catT = 0; lastSniff = false;
                        SetWalk(catPos, CatIdlePos(), 1f, Rules.RubReturn, Rules.RubReturn); catDur = Rules.RubReturn;
                    }
                    break;
                case CatMode.Return:
                    {
                        float k = catDur > 0f ? catT / catDur : 1f;
                        catPos = WalkAt(k); catFaceRight = WalkRight(k);
                    }
                    if (catT >= catDur)
                    {
                        cat = CatMode.Idle; catT = 0;
                        catPos = CatIdlePos(); catFaceRight = true;   // 到了就转回去朝着碗（不然到达那一帧还朝左，头和字泡出左边框）
                        if (lastSniff)
                        {
                            nextSniffT = simT + Mathf.Lerp(Rules.SniffEveryMin, Rules.SniffEveryMax, (float)rng.NextDouble());
                            nextRubT = Mathf.Max(nextRubT, simT + 1.5f);
                        }
                        else
                        {
                            nextRubT = simT + Rules.RubInterval(meow, (float)rng.NextDouble());
                            nextSniffT = Mathf.Max(nextSniffT, simT + 1.5f);
                        }
                    }
                    break;
                case CatMode.Eye:
                    if (catT < eyeWalk) { float k = catT / eyeWalk; catPos = WalkAt(k); catFaceRight = WalkRight(k); }
                    else { catPos = CatEatPos(); catFaceRight = false; }
                    if (catT >= catDur)
                    {
                        sniffLeadMin = sniffLeadMin < 0f ? catT : Mathf.Min(sniffLeadMin, catT);
                        cat = CatMode.Sniff; catT = 0;
                        catDur = Mathf.Lerp(Rules.SniffMin, Rules.SniffMax, (float)rng.NextDouble());
                        Say("嗅嗅", 0.2f);
                    }
                    break;
                case CatMode.Sniff:
                    catPos = CatEatPos(); catFaceRight = false;
                    if (catT >= catDur)
                    {
                        cat = CatMode.Return; catT = 0; lastSniff = true;
                        SetWalk(catPos, CatIdlePos(), Rules.CatRun * 0.7f, 0.8f, 1.6f); catDur = walkDur;
                    }
                    break;
                case CatMode.Eat:
                    if (eatStage == 0)
                    {
                        float k = walkDur > 0f ? catT / walkDur : 1f;
                        catPos = WalkAt(k); catFaceRight = WalkRight(k);
                        if (catT >= walkDur) { eatStage = 1; catPos = CatEatPos(); catFaceRight = false; nextBiteT = simT + 0.2f; }
                    }
                    else if (eatStage <= 2)
                    {
                        catPos = CatEatPos(); catFaceRight = false;
                        if (eatStage == 1 && simT >= nextBiteT)
                        {
                            if (eaten < Rules.EatCount && Bite()) nextBiteT = simT + Rules.EatEach;
                            else { eatStage = 2; eatEndT = simT; Say("呼噜呼噜", 0.3f); }
                        }
                        // 12-09 第三轮：三花在的时候，小橘吃完打一会儿呼噜，走到你脚边蹭你
                        if (sAwake && eatStage == 2 && simT - eatEndT >= 1.0f)
                        {
                            eatStage = 3; catT = 0; SetWalk(CatEatPos() + StandOff, CatRubPos(), 2.4f, 0.6f, 1.2f); catDur = walkDur;
                        }
                    }
                    if (eatStage == 3)
                    {
                        float k = catDur > 0f ? catT / catDur : 1f;
                        catPos = WalkAt(k); catFaceRight = WalkRight(k);
                        if (catT >= catDur) { eatStage = 4; catT = 0; xjRubEndT = simT + 1.8f; Say("蹭蹭～", 0.25f); }
                    }
                    else if (eatStage == 4)
                    {
                        catPos = CatRubPos() + new Vector3(Mathf.Sin(catT * 2.2f * Mathf.PI * 2f) * 0.18f, 0f, 0f);
                        catFaceRight = Mathf.Cos(catT * 2.2f * Mathf.PI * 2f) > 0f;
                    }
                    break;
                default:
                    TickCatDuo(dt);
                    break;
            }
        }

        static float Smooth(float t) { t = Mathf.Clamp01(t); return t * t * (3 - 2 * t); }

        // ---------------- 猫粮 ----------------
        public Vector3 BagPivot() { return new Vector3(bagX, BagY, BagZ(bagX)) + bagShake; }

        public Vector3 MouthPoint(float bx, float tiltDeg)
        {
            Quaternion q = Quaternion.Euler(0, 0, tiltDeg);
            return new Vector3(bx, BagY, BagZ(bx)) + q * new Vector3(0, BagH * 0.5f, 0);
        }

        Vector3 MouthDir(float tiltDeg) { return Quaternion.Euler(0, 0, tiltDeg) * Vector3.up; }

        float ExitSpeed(float tiltDeg)
        {
            float k = Rules.Clamp01((tiltDeg - Rules.TiltStart) / (Rules.TiltMax - Rules.TiltStart));
            return Rules.ExitSpeed + Rules.ExitSpeedTilt * k;
        }

        // 不带随机的落点：从袋口抛出，落到碗沿高度时的 x
        public float PredictLanding(float bx, float tiltDeg)
        {
            Vector3 p = MouthPoint(bx, tiltDeg) + MouthDir(tiltDeg) * 0.12f;
            Vector3 v = MouthDir(tiltDeg) * ExitSpeed(tiltDeg);
            float g = -Physics.gravity.y;
            float h = p.y - (bowlPos.y + BowlRimY);
            float tt = (v.y + Mathf.Sqrt(Mathf.Max(0f, v.y * v.y + 2f * g * h))) / g;
            return p.x + v.x * tt;
        }

        // 要让落点在 targetX，袋子该放哪（落点随袋子平移 1:1）
        public float AimBagX(float targetX, float tiltDeg)
        {
            return targetX - (PredictLanding(0f, tiltDeg) - 0f);
        }

        void SpawnKibble(float tiltDeg)
        {
            Kibble k = TakeKibble();
            if (k == null) return;
            Quaternion q = Quaternion.Euler(0, 0, tiltDeg);
            Vector3 dir = MouthDir(tiltDeg), side = q * Vector3.right;
            Vector3 p = BagPivot() + q * new Vector3(0, BagH * 0.5f, 0) + dir * 0.12f
                        + side * ((float)rng.NextDouble() - 0.5f) * BagW * 0.55f
                        + Vector3.forward * ((float)rng.NextDouble() - 0.5f) * 0.3f;
            float spread = Rules.Spread(tiltDeg) + (cat == CatMode.Rub ? 0.6f : 0f) + (cat == CatMode.Paw ? Rules.PawSpread : 0f);
            Vector3 bagVel = new Vector3((bagX - bagXPrev) / DT, 0, 0) * 0.6f;
            float kk = Rules.Clamp01((tiltDeg - Rules.TiltStart) / (Rules.TiltMax - Rules.TiltStart));
            Vector3 v = dir * ExitSpeed(tiltDeg) * (0.85f - 0.15f * kk + (0.3f + 0.4f * kk) * (float)rng.NextDouble())
                        + new Vector3(Gauss() * spread, Gauss() * spread * 0.25f, Gauss() * spread * 0.6f) + bagVel;   // 散布按水平方向算，袋口朝下时也会撒开
            k.transform.position = p;
            k.transform.rotation = Quaternion.Euler((float)rng.NextDouble() * 360f, (float)rng.NextDouble() * 360f, 0);
            k.gameObject.SetActive(true);
            k.rb.position = p; k.rb.rotation = k.transform.rotation;
            k.rb.linearVelocity = v;
            k.rb.angularVelocity = new Vector3(Gauss(), Gauss(), Gauss()) * 6f;
            k.hits = 0; k.spilled = false; k.onMat = false; k.touchedBowl = false; k.crossed = false; k.spawnT = simT; k.noise = 0; k.bonked = false;
            spawned++;
        }

        float Gauss()
        {
            double u1 = 1.0 - rng.NextDouble(), u2 = rng.NextDouble();
            return (float)(System.Math.Sqrt(-2.0 * System.Math.Log(u1)) * System.Math.Cos(2.0 * System.Math.PI * u2));
        }

        Kibble TakeKibble()
        {
            for (int i = 0; i < kibbles.Count; i++)
            {
                int j = (kibCursor + i) % kibbles.Count;
                if (!kibbles[j].gameObject.activeSelf) { kibCursor = (j + 1) % kibbles.Count; return kibbles[j]; }
            }
            // 池子满了：回收最早撒在地上的那粒
            Kibble oldest = null;
            foreach (var k in kibbles) if (k.spilled && (oldest == null || k.spawnT < oldest.spawnT)) oldest = k;
            if (oldest != null) oldest.gameObject.SetActive(false);
            return oldest;
        }

        void ClearKibble()
        {
            if (kibbles == null) return;
            foreach (var k in kibbles) { k.gameObject.SetActive(false); }
            foreach (var r in rings) r.age = 9f;
        }

        public void OnKibbleHit(Kibble k, Collision c)
        {
            if (phase != Phase.Kitchen && phase != Phase.Eating && phase != Phase.Fail) return;
            float speed = c.relativeVelocity.magnitude;
            Collider other = c.collider;
            if (other == floorCol || other == matCol || other == matSCol)
            {
                bool mat = other == matCol || other == matSCol;
                if (!k.spilled) { k.spilled = true; spilled++; }
                k.onMat = mat;
                if (k.hits < 3 && speed > 0.8f)
                {
                    if (phase == Phase.Kitchen)
                    {
                        float nz = Rules.ImpactNoise(speed, k.hits, mat);
                        // 三花醒着以后落地声按比例算进火气（三花在睡时照旧吵她）
                        if (sAwake) nz *= Rules.FightNoise;
                        if (sAwake) fight += nz; else wake += nz;
                        k.noise += nz; noiseSpill += nz;
                    }
                    k.hits++;
                    Vector3 p = c.contactCount > 0 ? c.GetContact(0).point : k.transform.position;
                    SpawnRing(p, Mathf.Clamp01(speed / 10f) * (mat ? 0.45f : 1f));
                    if (sfx != null) sfx.FloorTick(speed, mat);
                }
            }
            else if (other == bowlCol || other == bowlSlab || other == sBowlCol || other == sBowlSlab)
            {
                if (!k.touchedBowl && speed > 1f && sfx != null) sfx.BowlTick(speed);
                k.touchedBowl = true;
            }
        }

        bool InBowl(Vector3 p)
        {
            Vector3 d = p - bowlPos;
            if (d.y < 0.05f || d.y > BowlRimY + 0.12f) return false;
            float rr = Mathf.Sqrt(d.x * d.x + d.z * d.z);
            return rr < BowlInnerR(d.y) - 0.04f;
        }

        void PostPhysics()
        {
            int n = 0, ns = 0;
            bool sReady = SBowlReady();
            float rim = bowlPos.y + BowlRimY + 0.15f;
            bool headInBowl = phase == Phase.Kitchen && cat == CatMode.Sniff;
            Vector3 hd = SniffHead();
            foreach (var k in kibbles)
            {
                if (!k.gameObject.activeSelf) continue;
                Vector3 p = k.rb.position;
                // 小橘头在碗里：往下掉、进了它头那一圈的猫粮砸到头上，弹出碗外
                if (headInBowl && !k.bonked && !k.spilled && p.y < hd.y + 0.45f && p.y > bowlPos.y + 0.15f && k.rb.linearVelocity.y < -1f)
                {
                    float dx = p.x - hd.x, dz = p.z - hd.z;
                    if (dx * dx + dz * dz < Rules.HeadR * Rules.HeadR)
                    {
                        Vector3 dir = new Vector3(dx, 0f, dz);
                        dir = dir.sqrMagnitude < 1e-4f ? new Vector3(-0.7f, 0f, -0.7f) : dir.normalized;
                        k.rb.linearVelocity = dir * Rules.HeadKick + Vector3.up * Rules.HeadUp;
                        k.bonked = true; k.crossed = true; headHits++;
                        wake += Rules.HeadNoise; noiseSpill += Rules.HeadNoise; k.noise += Rules.HeadNoise;
                        if (sfx != null) sfx.Bonk();
                        lastBonkT = simT;
                        if (!startled)
                        {
                            // 第一下就把它吓着了：抽头、冲你大叫一声，这次闻碗结束
                            startled = true;
                            wake += Rules.StartleNoise; noiseSpill += Rules.StartleNoise;
                            meows++; headBiteT = simT; Say("喵——！！", 1f);
                            trauma = Mathf.Min(1f, trauma + 0.55f);
                            if (sfx != null) sfx.Meow(1f, false);
                        }
                    }
                }
                if (p.y < -3f || Mathf.Abs(p.x - bowlPos.x) > 30f) { k.gameObject.SetActive(false); continue; }
                // 保险：穿进碗底或钻到碗下面的，捞回碗里，撤销它记过的撒和噪声
                Vector3 dd = p - bowlPos;
                if (dd.x * dd.x + dd.z * dd.z < 0.7f * 0.7f && dd.y < 0.1f && dd.y > -0.6f)
                {
                    k.rb.position = bowlPos + new Vector3(dd.x * 0.6f, 0.32f, dd.z * 0.6f);
                    k.rb.linearVelocity = Vector3.zero;
                    if (k.spilled) { k.spilled = false; spilled--; if (sAwake) fight = Mathf.Max(0f, fight - k.noise); else wake = Mathf.Max(0f, wake - k.noise); noiseSpill -= k.noise; }
                    k.noise = 0; k.hits = 0; rescued++;
                    p = k.rb.position;
                }
                // 三花的碗同样兜底
                if (sReady)
                {
                    Vector3 ds = p - sBowlPos;
                    if (ds.x * ds.x + ds.z * ds.z < (0.7f * SS) * (0.7f * SS) && ds.y < 0.1f && ds.y > -0.6f)
                    {
                        k.rb.position = sBowlPos + new Vector3(ds.x * 0.6f, 0.32f * SS, ds.z * 0.6f);
                        k.rb.linearVelocity = Vector3.zero;
                        if (k.spilled) { k.spilled = false; spilled--; fight = Mathf.Max(0f, fight - k.noise); noiseSpill -= k.noise; }
                        k.noise = 0; k.hits = 0; rescued++;
                        p = k.rb.position;
                    }
                }
                if (!k.crossed && p.y < rim && k.rb.linearVelocity.y < 0f && !k.spilled)
                {
                    k.crossed = true;
                    // 落点偏差按它那一排的碗算（三花碗那一排在后面）
                    float bx = (sAwake && p.z > (bowlPos.z + sBowlPos.z) * 0.5f) ? sBowlPos.x : bowlPos.x;
                    landErr = Mathf.Lerp(landErr, p.x - bx, 0.2f); landSamples++;
                }
                if (!k.spilled && k.rb.linearVelocity.sqrMagnitude < 9f)
                {
                    if (InBowl(p)) { n++; inX.Add(k); }
                    else if (sReady && InBowlS(p)) { ns++; inS.Add(k); }
                }
            }
            // 12-09 第四轮：碗满了会溢出来（第三轮三花的碗过了 36 还一直往里装）。比刻度多出 OverX / OverS 粒以后，
            // 堆在最上面的那几粒从碗边滚出去——落到餐垫或地上照常算撒、算噪声
            if (phase == Phase.Kitchen)
            {
                n -= Overflow(inX, Rules.Target + Rules.OverX, bowlPos, ref overflowX);
                ns -= Overflow(inS, Rules.TargetS + Rules.OverS, sBowlPos, ref overflowS);
            }
            inX.Clear(); inS.Clear();
            inBowl = n; sIn = ns;
            if (startled && cat == CatMode.Sniff)
            {
                cat = CatMode.Return; catT = 0; lastSniff = true;
                SetWalk(catPos, CatIdlePos(), Rules.CatRun * 0.7f, 0.8f, 1.6f); catDur = walkDur;
            }
            if (phase == Phase.Kitchen)
            {
                if (n > bestInBowl)
                {
                    meow = Rules.StepMeow(meow, 0f, n - bestInBowl, false);
                    bestInBowl = n; lastGainT = kitchenT;
                }
                if (ns > sBest) sBest = ns;
                // 12-09 第三轮：小橘碗里到 ArriveAt 粒，三花闻着味来；两只碗都到线、没有猫在抢，才算倒完
                if (!sAwake && (bestInBowl >= Rules.ArriveAt || n >= Rules.Target)) Arrive(0);
                if (WinReady()) Win();
            }
        }

        readonly List<Kibble> inX = new List<Kibble>(), inS = new List<Kibble>();
        public int overflowX, overflowS;
        int Overflow(List<Kibble> inside, int cap, Vector3 center, ref int counter)
        {
            int extra = inside.Count - cap;
            if (extra <= 0) return 0;
            inside.Sort((a, b) => b.rb.position.y.CompareTo(a.rb.position.y));
            for (int i = 0; i < extra; i++)
            {
                var k = inside[i];
                Vector3 d = k.rb.position - center; d.y = 0f;
                // 往外、偏向镜头这边滚（看得见），别往碗后面
                Vector3 dir = d.sqrMagnitude < 1e-3f ? new Vector3(-0.6f, 0f, -0.8f) : (d.normalized + new Vector3(0f, 0f, -0.6f)).normalized;
                k.rb.linearVelocity = dir * 6f + Vector3.up * 5f;
                k.crossed = true; counter++;
            }
            return extra;
        }

        // ---------------- 每帧 ----------------
        void Update()
        {
            ReadInput();
            if (!frozen)
            {
                acc += Mathf.Min(Time.unscaledDeltaTime, 0.1f);
                int guard = 0;
                while (acc >= DT && guard++ < 6) { Tick(DT); acc -= DT; }
                if (guard >= 6) acc = 0f;
            }
            fpsN++; fpsT += Time.unscaledDeltaTime;
            if (fpsT >= 1f) { fps = fpsN / fpsT; fpsN = 0; fpsT = 0; }
        }

        void LateUpdate()
        {
            UpdateView(Time.unscaledDeltaTime);
            Publish();
        }

        void ReadInput()
        {
            if (ap != null || frozen) return;
            if (petHold)
            {
                // 这一按是摸猫：不倒粮，松手才结束
                held = false;
                if (!Input.GetMouseButton(0) && Time.unscaledTime - petPressT > 0.1f) petHold = false;
                if (phase == Phase.Kitchen) tiltTarget = 0f;
                return;
            }
            if (Input.GetMouseButtonDown(0))
            {
                held = true; pressBagX = bagXTarget;
                pressPos = (jsPress && Time.unscaledTime - jsPressT < 0.5f) ? jsPressPos : (Vector2)Input.mousePosition;
                jsPress = false;
                if (phase == Phase.Bedroom && phaseT > 0.3f) Wake();
            }
            if (!Input.GetMouseButton(0)) held = false;
            float touchTilt = 0f;
            if (held && phase == Phase.Kitchen)
            {
                Vector2 p = Input.mousePosition;
                bagXTarget = pressBagX + (p.x - pressPos.x) * WorldPerPixel() * Rules.DragSens;
                float down = pressPos.y - p.y;
                touchTilt = Mathf.Clamp01(down / (Rules.TiltDragFrac * Screen.height)) * Rules.TiltMax;
            }
            float dt = Time.unscaledDeltaTime;
            if (Input.GetKey(KeyCode.LeftArrow)) bagXTarget -= 3f * dt;
            if (Input.GetKey(KeyCode.RightArrow)) bagXTarget += 3f * dt;
            bool kb = Input.GetKey(KeyCode.DownArrow) || Input.GetKey(KeyCode.Space);
            kbTilt = kb ? Mathf.Min(Rules.TiltMax, Mathf.Max(kbTilt, Rules.TiltStart - 5f) + 70f * dt) : 0f;
            if ((Input.GetKeyDown(KeyCode.Space) || Input.GetKeyDown(KeyCode.Return)) && phase == Phase.Bedroom && phaseT > 0.3f) Wake();
            if (phase == Phase.Kitchen) tiltTarget = Mathf.Max(touchTilt, kbTilt);
        }

        float WorldPerPixel()
        {
            float dist = Vector3.Distance(cam.transform.position, BagPivot());
            float vh = 2f * dist * Mathf.Tan(cam.fieldOfView * 0.5f * Mathf.Deg2Rad);
            return vh / Mathf.Max(1, Screen.height);
        }

        // ---------------- 发给页面的状态 ----------------
        [System.Serializable]
        class State
        {
            public bool ready; public string phase; public float phaseT, simT, t;
            public int inBowl, target, spilled, spawned, meows, rubs, seed, kibble, rescued, landSamples;
            public float landErr, noiseMeow, noiseSpill;
            public float meow, wake, tilt, bagX; public bool held;
            public string cat; public string auto; public string view; public bool viewOk, frozen;
            public float fade, fps;
            public float xjx, xjy, shx, shy, plx, ply;
            public string xjSay; public float xjLvl; public string shSay;
            public bool hint;
            public float resultTime; public int resultSpilled; public bool resultWon;
            public string clock;
            public int screenW, screenH;
            // 测量用（不影响玩法）：两只猫卡片在屏幕上的宽高比与原图宽高比；碗口、袋子在屏幕上的位置（视口坐标，y 朝下）
            public float xjAsp, xjImg, shAsp, shImg; public int xjTexW, xjTexH;
            public float bowlX0, bowlY0, bowlX1, bowlY1, bagSX, bagSY;
            // 落点圈：是否显示、预测落点在碗沿高度时离碗心的横向偏差、落在哪（bowl/mat/floor）、圈半径；拉到底的屏高比例
            public bool aimShown; public float aimErr, aimR; public string aimHit; public float tiltDrag;
            // 测量（12-09 第二轮）：小橘位置、头在不在碗里、脚离碗边多远（负数＝脚在碗里）、脚被碗里猫粮盖住的比例；
            // 闻碗次数、预兆最短提前量、砸到头的粒数、吃掉的粒数
            public float catX, catZ; public bool headIn; public float feetMinR, feetCover;
            public int sniffs, headHits, eaten; public float sniffLeadMin;
            public float headX, headZ; public int eatStage; public bool sniffTip;
            // 12-09 第三轮：三花与第二只碗、火气、抢、摸、扒袋子；两只猫在屏幕上的外框（视口坐标、y 朝下，页面点猫摸头用）
            public bool sAwake, sReady; public int sIn, targetS, arriveIn, arriveWhy; public float fight, arriveT, aimErrS;
            public string sh; public float shT; public int stealsSh, stealsXj, stolen, shoves, pets, petsXj, petsSh, paws, hisses, swipes;
            public int petWho; public bool petting; public float catT, shakeTilt, calmXjLeft, calmShLeft;
            public float[] xjBox = new float[4], shBox = new float[4];
            public string failCause, tip; public int winX, winS, shEatStage;
            public float shX, shZ; public bool shHeadIn; public float shFeetMinR;
            // 12-09 第四轮：开屏小橘四只脚（每只 x、y、状态：0 看得见 1 被挡 2 陷进被子 3 出画）、整只猫的屏幕外框、看得见的脚数
            public float[] heroFeet = new float[12], heroBox = new float[4]; public int heroFeetOk;
            // 12-09 第四轮：火气阶段、两只猫现在放的动作和第几格、走路走了多远换了几次帧、步幅；失败卡几秒后出来、在不在扭打
            public int stage; public string xjAnim, shAnim; public int xjFrame, shFrame, xjWalkFrames, shWalkFrames, xjWalkN, shWalkN;
            public float xjWalkDist, shWalkDist, xjStride, shStride, xjWalkPhase, shWalkPhase, failCardAt; public bool tussle;
            public int overflowX, overflowS;
            public float[] xjVis = new float[2], shVis = new float[2], tusVis = new float[2];   // 猫身真正的左右边（视口 x），出画检查用
            public float[] petHand = new float[2]; public float shWakeT, shWakeDur;
        }
        State st = new State();

        void Publish()
        {
            if (!ready) return;
            st.ready = true; st.phase = PhaseName(phase); st.phaseT = phaseT; st.simT = simT; st.t = kitchenT;
            st.inBowl = inBowl; st.target = Rules.Target; st.spilled = spilled; st.spawned = spawned; st.meows = meows; st.rubs = rubs; st.seed = seed;
            int act = 0; foreach (var k in kibbles) if (k.gameObject.activeSelf) act++; st.kibble = act;
            st.rescued = rescued; st.landSamples = landSamples; st.landErr = landErr; st.noiseMeow = noiseMeow; st.noiseSpill = noiseSpill;
            st.meow = meow; st.wake = wake; st.tilt = tilt; st.bagX = bagX; st.held = held || tiltTarget > 1f;
            st.cat = cat.ToString(); st.auto = autoMode; st.view = view; st.viewOk = viewOk; st.frozen = frozen;
            st.fade = fade; st.fps = fps;
            CatCard xc = ActiveCat();
            Vector3 a = cam.WorldToViewportPoint(xc.HeadWorld());
            st.xjx = a.x; st.xjy = a.z > 0 ? a.y : -1f;
            Vector3 b = cam.WorldToViewportPoint(ActiveSh().HeadWorld());
            st.shx = b.x; st.shy = b.z > 0 ? b.y : -1f;
            Vector3 c = cam.WorldToViewportPoint(playerHead.position + Vector3.up * 0.9f);
            st.plx = c.x; st.ply = c.z > 0 ? c.y : -1f;
            bool showCatSay = simT - catSayT < (phase == Phase.Eating ? 9f : 1.0f) && (phase == Phase.Bedroom || phase == Phase.Kitchen || phase == Phase.Eating);
            st.xjSay = showCatSay ? catSay : ""; st.xjLvl = catSayLvl;
            // 闻碗的整段都挂着字泡（中间叫一声会盖掉一秒，过了再换回来）
            if (!showCatSay && phase == Phase.Kitchen && (cat == CatMode.Eye || cat == CatMode.Sniff)) { st.xjSay = cat == CatMode.Eye ? "盯——" : "嗅嗅"; st.xjLvl = 0.2f; }
            st.shSay = ShSayNow();
            st.hint = phase == Phase.Kitchen && kitchenT < 12f && bestInBowl < 6;
            st.resultTime = resultTime; st.resultSpilled = resultSpilled; st.resultWon = resultWon;
            st.clock = ClockText();
            st.screenW = Screen.width; st.screenH = Screen.height;
            st.xjAsp = xc.gameObject.activeInHierarchy ? xc.ScreenAspect(cam) : 0f; st.xjImg = xc.ImageAspect();
            st.shAsp = ActiveSh().ScreenAspect(cam); st.shImg = ActiveSh().ImageAspect();
            st.xjTexW = xiaoju.baseTex.width; st.xjTexH = xiaoju.baseTex.height;
            float bx0 = 9, by0 = 9, bx1 = -9, by1 = -9;
            for (int i = 0; i < 24; i++)
            {
                float ang = i * Mathf.PI * 2f / 24f;
                for (int k = 0; k < 2; k++)
                {
                    Vector3 wp = bowlPos + new Vector3(Mathf.Cos(ang) * 1.06f, k == 0 ? 0f : BowlRimY + 0.06f, Mathf.Sin(ang) * 1.06f);
                    Vector3 vp = cam.WorldToViewportPoint(wp);
                    bx0 = Mathf.Min(bx0, vp.x); bx1 = Mathf.Max(bx1, vp.x); by0 = Mathf.Min(by0, 1f - vp.y); by1 = Mathf.Max(by1, 1f - vp.y);
                }
            }
            st.bowlX0 = bx0; st.bowlY0 = by0; st.bowlX1 = bx1; st.bowlY1 = by1;
            Vector3 bg = cam.WorldToViewportPoint(BagPivot());
            st.bagSX = bg.x; st.bagSY = 1f - bg.y;
            st.aimShown = aimShown; st.aimErr = aimErr; st.aimR = aimR; st.aimHit = aimHit; st.tiltDrag = Rules.TiltDragFrac;
            st.catX = catPos.x; st.catZ = catPos.z;
            MeasureFeet(out st.headIn, out st.feetMinR, out st.feetCover);
            st.sniffs = sniffCount; st.headHits = headHits; st.eaten = eaten; st.sniffLeadMin = sniffLeadMin;
            Vector3 hw = xc.HeadWorld() - bowlPos; st.headX = hw.x; st.headZ = hw.z; st.eatStage = eatStage;
            st.sniffTip = phase == Phase.Kitchen && sniffCount == 1 && (cat == CatMode.Eye || cat == CatMode.Sniff) && ap == null;
            PublishDuo();
            PublishR4();
            string json = JsonUtility.ToJson(st);
            if (json == lastJson && frozen) return;
            lastJson = json;
            Bridge.Publish(json);
        }

        // 现在画着的是哪张小橘：埋头姿势（闻碗、吃）还是站姿
        CatCard ActiveCat()
        {
            foreach (var c in new[] { cXjWalk, cXjArch, cXjSwat }) if (c != null && c.gameObject.activeInHierarchy) return c;
            if (xjPaw != null && xjPaw.gameObject.activeInHierarchy) return xjPaw; return xjEat != null && xjEat.gameObject.activeInHierarchy ? xjEat : xiaoju;
        }

        // 脚的两组（前爪、后爪）在图里的位置：每张卡片自己的 footU（站姿按 lumao 小橘量，埋头那张按 xj-eat 量）
        void MeasureFeet(out bool headIn, out float feetMinR, out float feetCover)
        {
            headIn = false; feetMinR = 99f; feetCover = 0f;
            CatCard xiaoju = ActiveCat(); float[] FootU = xiaoju.footU;
            if (InBedroom() || !xiaoju.gameObject.activeInHierarchy) return;
            Vector3 h = xiaoju.HeadWorld() - bowlPos;
            headIn = Mathf.Sqrt(h.x * h.x + h.z * h.z) < BowlInnerR(BowlRimY) + 0.05f && h.y < BowlRimY + 0.35f;
            const float BowlOuter = 1.07f;
            for (int i = 0; i < 4; i++)
            {
                Vector3 f = xiaoju.WorldAt(FootU[i], xiaoju.floorV) - bowlPos;
                feetMinR = Mathf.Min(feetMinR, Mathf.Sqrt(f.x * f.x + f.z * f.z) - BowlOuter);
            }
            // 脚区域（每组爪子 u 范围 × 脚底往上 12% 图高）投到屏幕；碗里的猫粮（没撒的）在卡片前面、投影落进去就算盖住
            Vector3 camP = cam.transform.position;
            Plane card = new Plane(xiaoju.transform.forward, xiaoju.transform.position);
            float cover = 0f, area = 0f;
            for (int g = 0; g < 2; g++)
            {
                float u0 = FootU[g * 2], u1 = FootU[g * 2 + 1];
                Vector3[] cs = { xiaoju.WorldAt(u0, xiaoju.floorV - 0.01f), xiaoju.WorldAt(u1, xiaoju.floorV - 0.01f), xiaoju.WorldAt(u0, xiaoju.floorV + 0.12f), xiaoju.WorldAt(u1, xiaoju.floorV + 0.12f) };
                float x0 = 1e9f, y0 = 1e9f, x1 = -1e9f, y1 = -1e9f;
                foreach (var c in cs) { Vector3 sp = cam.WorldToScreenPoint(c); x0 = Mathf.Min(x0, sp.x); x1 = Mathf.Max(x1, sp.x); y0 = Mathf.Min(y0, sp.y); y1 = Mathf.Max(y1, sp.y); }
                area += (x1 - x0) * (y1 - y0);
                foreach (var k in kibbles)
                {
                    if (!k.gameObject.activeSelf || k.spilled) continue;
                    Vector3 kp = k.transform.position;
                    Vector3 sp = cam.WorldToScreenPoint(kp);
                    if (sp.z <= 0f) continue;
                    Vector3 dir = kp - camP; float dist = dir.magnitude, d;
                    if (card.Raycast(new Ray(camP, dir / dist), out d) && dist > d) continue;   // 在卡片后面，被猫挡住
                    float r = (cam.WorldToScreenPoint(kp + cam.transform.right * 0.1f) - sp).magnitude;
                    float ox = Mathf.Max(0f, Mathf.Min(x1, sp.x + r) - Mathf.Max(x0, sp.x - r));
                    float oy = Mathf.Max(0f, Mathf.Min(y1, sp.y + r) - Mathf.Max(y0, sp.y - r));
                    cover += ox * oy * 0.785f;
                }
            }
            feetCover = area > 1f ? Mathf.Min(1f, cover / area) : 0f;
        }

        static string PhaseName(Phase p)
        {
            switch (p)
            {
                case Phase.Bedroom: return "bedroom";
                case Phase.ToKitchen: return "toKitchen";
                case Phase.Kitchen: return "kitchen";
                case Phase.Eating: return "eating";
                case Phase.ToBed: return "toBed";
                case Phase.End: return "end";
                default: return "fail";
            }
        }

        string ClockText()
        {
            if (phase == Phase.End) { int m = 12 + 1 + Mathf.CeilToInt(resultTime / 30f); return "4:" + m.ToString("00"); }
            return simT < 6f ? "4:12" : "4:13";
        }
    }
}
