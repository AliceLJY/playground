using System.Collections.Generic;
using System.Globalization;
using UnityEngine;

namespace XJ
{
    public enum Phase { Bedroom, ToKitchen, Kitchen, Eating, ToBed, End, Fail }
    public enum CatMode { Idle, Approach, Rub, Return, Eat }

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
        public float noiseMeow, noiseSpill;   // 这一局三花的噪声各来自哪：小橘叫、猫粮落地（输了告诉玩家是谁吵醒的）
        public int inBowl, bestInBowl, spilled, spawned, meows, rubs;
        float lastGainT, nextMeowT, flowAcc;
        public float resultTime; public int resultSpilled; public bool resultWon;
        // 袋子
        public float bagX = 1.4f, bagXTarget = 1.4f, tilt, tiltTarget;
        float bagXPrev, bagVelS; Vector3 bagShake; float shakeTilt;
        // 小橘
        public CatMode cat; public float catT; float catDur, nextRubT; Vector3 catFrom, catTo;
        public Vector3 catPos; bool catFaceRight; float headBiteT = -9f;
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
                    ap = new Autopilot("good", seed); autoMode = "good";
                    while (!(phase == Phase.Kitchen && kitchenT >= 9f) && guard++ < 60 * 60) Tick(DT);
                    viewOk = phase == Phase.Kitchen && kitchenT >= 9f;
                    break;
                case "wake":
                    ap = new Autopilot("reckless", seed); autoMode = "reckless";
                    while (!(phase == Phase.Fail && phaseT >= 0.9f) && guard++ < 60 * 150) Tick(DT);
                    viewOk = phase == Phase.Fail;
                    break;
                case "end":
                    ap = new Autopilot("good", seed); autoMode = "good";
                    while (!(phase == Phase.End && phaseT >= 1.5f) && guard++ < 60 * 150) Tick(DT);
                    viewOk = phase == Phase.End;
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
            bedMeowT = 0.8f;
            held = false; kbTilt = 0;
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
            landErr = 0; landSamples = 0; rescued = 0; noiseMeow = 0; noiseSpill = 0;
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
            resultWon = false; held = false; kbTilt = 0;
            SetPhase(Phase.Kitchen);
            if (sfx != null) sfx.StopLoops();
        }

        Vector3 CatIdlePos() { return bowlPos + new Vector3(-1.5f, 0f, 0.55f); }
        Vector3 CatRubPos() { return legPos + new Vector3(-0.55f, 0f, -0.5f); }
        Vector3 CatEatPos() { return bowlPos + new Vector3(-0.95f, 0f, 0.3f); }

        void Win()
        {
            resultWon = true; resultTime = kitchenT; resultSpilled = spilled;
            SetPhase(Phase.Eating);
            cat = CatMode.Eat; catT = 0; catFrom = catPos; catTo = CatEatPos(); catFaceRight = true;
            Say("呼噜呼噜", 0.3f);
        }

        void Fail()
        {
            resultWon = false; resultTime = kitchenT; resultSpilled = spilled;
            SetPhase(Phase.Fail);
            hissT = simT;
            trauma = Mathf.Min(1f, trauma + 0.7f);
            if (sfx != null) { sfx.Hiss(); sfx.StopLoops(); }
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
                    tiltTarget = 0; StepBag(dt);
                    if (phaseT > 3.2f) SetPhase(Phase.ToBed);
                    break;
                case Phase.ToBed:
                    fade = phaseT < 0.45f ? phaseT / 0.45f : Mathf.Max(0f, 1f - (phaseT - 0.45f) / 0.45f);
                    if (phaseT >= 0.9f) { fade = 0; SetPhase(Phase.End); }
                    break;
                case Phase.Fail:
                    tiltTarget = 0; StepBag(dt);
                    break;
            }
            if (phase == Phase.Kitchen || phase == Phase.Eating || phase == Phase.Fail || (phase == Phase.ToBed && phaseT < 0.45f))
            {
                Physics.Simulate(dt);
                PostPhysics();
            }
            trauma = Mathf.Max(0f, trauma - dt * 1.6f);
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
            bagXTarget = Mathf.Clamp(bagXTarget, bowlPos.x - 1.6f, bowlPos.x + 3.2f);
            TickCat(dt);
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
                wake += mn; noiseMeow += mn;
                trauma = Mathf.Min(1f, trauma + 0.1f + 0.4f * lvl * lvl);
                if (sfx != null) sfx.Meow(lvl, false);
                nextMeowT = simT + Rules.MeowInterval(meow) * (0.85f + 0.3f * (float)rng.NextDouble());
            }
            wake = Mathf.Max(0f, wake - Rules.WakeDecay * dt);
            if (wake >= Rules.WakeLimit) Fail();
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
            if (cat == CatMode.Rub && phase == Phase.Kitchen)
            {
                float s = simT * 13f;
                bagShake = new Vector3(Mathf.PerlinNoise(s, 0.3f) - 0.5f, (Mathf.PerlinNoise(0.7f, s) - 0.5f) * 0.6f, 0f) * (2f * Rules.ShakeAmp);
                shakeTilt = (Mathf.PerlinNoise(s * 1.3f, 4.1f) - 0.5f) * 2f * Rules.ShakeTilt;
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
                    if (phase == Phase.Kitchen && simT >= nextRubT)
                    {
                        cat = CatMode.Approach; catT = 0; catFrom = catPos; catTo = CatRubPos(); catDur = Rules.RubApproach;
                        rubs++;
                        Say("蹭蹭～", 0.2f);
                    }
                    break;
                case CatMode.Approach:
                    catPos = Vector3.Lerp(catFrom, catTo, Smooth(catT / catDur)); catFaceRight = true;
                    if (catT >= catDur) { cat = CatMode.Rub; catT = 0; catDur = Mathf.Lerp(Rules.RubMin, Rules.RubMax, (float)rng.NextDouble()); }
                    break;
                case CatMode.Rub:
                    catPos = catTo + new Vector3(Mathf.Sin(catT * 2.2f * Mathf.PI * 2f) * 0.18f, 0f, 0f);
                    catFaceRight = Mathf.Cos(catT * 2.2f * Mathf.PI * 2f) > 0f;
                    if (catT >= catDur) { cat = CatMode.Return; catT = 0; catFrom = catPos; catTo = CatIdlePos(); catDur = Rules.RubReturn; }
                    break;
                case CatMode.Return:
                    catPos = Vector3.Lerp(catFrom, catTo, Smooth(catT / catDur)); catFaceRight = false;
                    if (catT >= catDur)
                    {
                        cat = CatMode.Idle; catT = 0;
                        nextRubT = simT + Rules.RubInterval(meow, (float)rng.NextDouble());
                    }
                    break;
                case CatMode.Eat:
                    catPos = Vector3.Lerp(catFrom, catTo, Smooth(catT / 0.8f)); catFaceRight = true;
                    break;
            }
        }

        static float Smooth(float t) { t = Mathf.Clamp01(t); return t * t * (3 - 2 * t); }

        // ---------------- 猫粮 ----------------
        public Vector3 BagPivot() { return new Vector3(bagX, BagY, bowlPos.z) + bagShake; }

        public Vector3 MouthPoint(float bx, float tiltDeg)
        {
            Quaternion q = Quaternion.Euler(0, 0, tiltDeg);
            return new Vector3(bx, BagY, bowlPos.z) + q * new Vector3(0, BagH * 0.5f, 0);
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
            float spread = Rules.Spread(tiltDeg) + (cat == CatMode.Rub ? 0.6f : 0f);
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
            k.hits = 0; k.spilled = false; k.onMat = false; k.touchedBowl = false; k.crossed = false; k.spawnT = simT; k.noise = 0;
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
            if (other == floorCol || other == matCol)
            {
                bool mat = other == matCol;
                if (!k.spilled) { k.spilled = true; spilled++; }
                k.onMat = mat;
                if (k.hits < 3 && speed > 0.8f)
                {
                    if (phase == Phase.Kitchen) { float nz = Rules.ImpactNoise(speed, k.hits, mat); wake += nz; k.noise += nz; noiseSpill += nz; }
                    k.hits++;
                    Vector3 p = c.contactCount > 0 ? c.GetContact(0).point : k.transform.position;
                    SpawnRing(p, Mathf.Clamp01(speed / 10f) * (mat ? 0.45f : 1f));
                    if (sfx != null) sfx.FloorTick(speed, mat);
                }
            }
            else if (other == bowlCol || other == bowlSlab)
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
            int n = 0;
            float rim = bowlPos.y + BowlRimY + 0.15f;
            foreach (var k in kibbles)
            {
                if (!k.gameObject.activeSelf) continue;
                Vector3 p = k.rb.position;
                if (p.y < -3f || Mathf.Abs(p.x - bowlPos.x) > 30f) { k.gameObject.SetActive(false); continue; }
                // 保险：穿进碗底或钻到碗下面的，捞回碗里，撤销它记过的撒和噪声
                Vector3 dd = p - bowlPos;
                if (dd.x * dd.x + dd.z * dd.z < 0.7f * 0.7f && dd.y < 0.1f && dd.y > -0.6f)
                {
                    k.rb.position = bowlPos + new Vector3(dd.x * 0.6f, 0.32f, dd.z * 0.6f);
                    k.rb.linearVelocity = Vector3.zero;
                    if (k.spilled) { k.spilled = false; spilled--; wake = Mathf.Max(0f, wake - k.noise); noiseSpill -= k.noise; }
                    k.noise = 0; k.hits = 0; rescued++;
                    p = k.rb.position;
                }
                if (!k.crossed && p.y < rim && k.rb.linearVelocity.y < 0f && !k.spilled)
                {
                    k.crossed = true;
                    landErr = Mathf.Lerp(landErr, p.x - bowlPos.x, 0.2f); landSamples++;
                }
                if (!k.spilled && k.rb.linearVelocity.sqrMagnitude < 9f && InBowl(p)) n++;
            }
            inBowl = n;
            if (phase == Phase.Kitchen)
            {
                if (n > bestInBowl)
                {
                    meow = Rules.StepMeow(meow, 0f, n - bestInBowl, false);
                    bestInBowl = n; lastGainT = kitchenT;
                }
                if (n >= Rules.Target) Win();
            }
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
            Vector3 a = cam.WorldToViewportPoint(xiaoju.HeadWorld());
            st.xjx = a.x; st.xjy = a.z > 0 ? a.y : -1f;
            Vector3 b = cam.WorldToViewportPoint(sanhua.HeadWorld());
            st.shx = b.x; st.shy = b.z > 0 ? b.y : -1f;
            Vector3 c = cam.WorldToViewportPoint(playerHead.position + Vector3.up * 0.9f);
            st.plx = c.x; st.ply = c.z > 0 ? c.y : -1f;
            bool showCatSay = simT - catSayT < (phase == Phase.Eating ? 9f : 1.0f) && (phase == Phase.Bedroom || phase == Phase.Kitchen || phase == Phase.Eating);
            st.xjSay = showCatSay ? catSay : ""; st.xjLvl = catSayLvl;
            st.shSay = phase == Phase.Fail ? "哈——！" : ((phase == Phase.Kitchen || phase == Phase.Eating) ? (wake >= Rules.DrowsyAt ? "……？" : "Zzz") : "");
            st.hint = phase == Phase.Kitchen && kitchenT < 12f && bestInBowl < 6;
            st.resultTime = resultTime; st.resultSpilled = resultSpilled; st.resultWon = resultWon;
            st.clock = ClockText();
            st.screenW = Screen.width; st.screenH = Screen.height;
            st.xjAsp = xiaoju.gameObject.activeInHierarchy ? xiaoju.ScreenAspect(cam) : 0f; st.xjImg = xiaoju.ImageAspect();
            st.shAsp = sanhua.ScreenAspect(cam); st.shImg = sanhua.ImageAspect();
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
            string json = JsonUtility.ToJson(st);
            if (json == lastJson && frozen) return;
            lastJson = json;
            Bridge.Publish(json);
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
