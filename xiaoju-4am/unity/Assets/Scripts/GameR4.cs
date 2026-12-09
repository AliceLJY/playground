using System.Collections.Generic;
using UnityEngine;

namespace XJ
{
    // 12-09 第四轮（Alice：「怎么开屏的猫咪脚脚就被埋在被子里啊。。。。然后他们打架和真实打架差太多了，
    // 而且他们不是走动，是移动哈哈哈哈，难度还有点大的，两边的碗要兼顾」）：
    // 开屏小橘四只脚踩在被面上、整只入画；走路换成真的步态帧；打架按火气分阶段；三花醒来先伸懒腰（预兆）；难度往回调。
    public partial class Game
    {
        // 开屏小橘站的位置（相对卧室原点；调机位用 ?bcat=x,y,z）
        Vector3 bedCatPos = new Vector3(-0.8f, 3.2f, 1.2f);

        // ---------------- 开屏：量小橘的四只脚 ----------------
        // 卧室里会挡住猫脚的东西（床、被子、枕头、床头柜……）在世界里的外框；人头按球算
        readonly List<Bounds> bedBlockers = new List<Bounds>();
        static readonly string[] BedBlockerNames = { "Headboard", "Frame", "Mattress", "Pillow", "Quilt", "Body", "Fold", "Nightstand", "Shelf" };

        void CollectBedBlockers()
        {
            bedBlockers.Clear();
            foreach (var n in BedBlockerNames)
            {
                var t = bedroomRoot.transform.Find(n);
                if (t == null) continue;
                var r = t.GetComponent<MeshRenderer>();
                if (r != null) bedBlockers.Add(r.bounds);
            }
        }

        // 线段从 a 到 b 有没有穿过外框（只算 b 之前 0.02 以外的部分）
        static bool SegHitsBox(Vector3 a, Vector3 b, Bounds box)
        {
            Vector3 d = b - a; float len = d.magnitude; if (len < 1e-4f) return false;
            float hit;
            if (!box.IntersectRay(new Ray(a, d / len), out hit)) return false;
            return hit < len - 0.02f;
        }

        // 每只脚：屏幕位置（视口坐标、y 朝下）与状态 0 看得见、1 被挡住、2 陷进被子里、3 出了画面
        // 采样点：每只爪子脚底往上 3% 和 8% 图高两处，都看得见才算这只脚看得见
        public float[] heroFeet = new float[12];
        public float[] heroBox = new float[4];
        public int heroFeetOk;

        void MeasureHero()
        {
            heroFeetOk = 0;
            for (int i = 0; i < 12; i++) heroFeet[i] = -1f;
            for (int i = 0; i < 4; i++) heroBox[i] = -1f;
            if (!InBedroom() || !xiaoju.gameObject.activeInHierarchy) return;
            if (bedBlockers.Count == 0) CollectBedBlockers();
            CatCard c = xiaoju;
            Vector3 camP = cam.transform.position;
            Vector3 headC = playerHead.position; float headR = 0.68f;
            for (int f = 0; f < 4; f++)
            {
                int state = 0; Vector3 vpMain = Vector3.zero;
                foreach (float dv in new[] { 0.03f, 0.08f })
                {
                    Vector3 p = c.WorldAt(c.footU[f], c.floorV + dv);
                    Vector3 vp = cam.WorldToViewportPoint(p);
                    if (dv < 0.05f) vpMain = vp;
                    if (vp.z <= 0f || vp.x < 0f || vp.x > 1f || vp.y < 0f || vp.y > 1f) { state = Mathf.Max(state, 3); continue; }
                    bool sunk = false, blocked = false;
                    foreach (var bb in bedBlockers)
                    {
                        Bounds inner = bb; inner.Expand(-0.06f);
                        if (inner.Contains(p)) sunk = true;
                        else if (SegHitsBox(camP, p, bb)) blocked = true;
                    }
                    // 人头（球）
                    Vector3 d = p - camP; float len = d.magnitude; Vector3 u = d / len;
                    float tc = Vector3.Dot(headC - camP, u);
                    if (tc > 0f && tc < len - 0.02f && (camP + u * tc - headC).sqrMagnitude < headR * headR) blocked = true;
                    if (sunk) state = Mathf.Max(state, 2); else if (blocked) state = Mathf.Max(state, 1);
                }
                heroFeet[f * 3] = vpMain.x; heroFeet[f * 3 + 1] = 1f - vpMain.y; heroFeet[f * 3 + 2] = state;
                if (state == 0) heroFeetOk++;
            }
            // 整只猫在屏幕上的外框：按 xj-base 不透明区的几个最外点量（鼻尖、尾巴尖、耳尖、尾巴最高处、四只脚）
            float x0 = 9, y0 = 9, x1 = -9, y1 = -9;
            Vector2[] ext = { new Vector2(0.033f, 0.634f), new Vector2(0.977f, 0.913f), new Vector2(0.879f, 0.989f), new Vector2(0.129f, 0.842f),
                              new Vector2(c.footU[0], c.floorV), new Vector2(c.footU[3], c.floorV) };
            foreach (var e in ext)
            {
                Vector3 vp = cam.WorldToViewportPoint(c.WorldAt(e.x, e.y));
                x0 = Mathf.Min(x0, vp.x); x1 = Mathf.Max(x1, vp.x); y0 = Mathf.Min(y0, 1f - vp.y); y1 = Mathf.Max(y1, 1f - vp.y);
            }
            heroBox[0] = x0; heroBox[1] = y0; heroBox[2] = x1; heroBox[3] = y1;
        }

        // ---------------- 动作帧：走路、弓背哈气、拍爪、扭打、伸懒腰 ----------------
        Shader animShader;
        Anim aXjWalk, aShWalk, aXjArch, aShArch, aXjSwat, aShSwat, aTussle, aShStretch;
        CatCard cXjWalk, cShWalk, cXjArch, cShArch, cXjSwat, cShSwat, cTussle, cShStretch;
        // 走路：按走过的路程推帧（不是按时间），一个循环走 stride 那么远，脚踩在地上不打滑
        float xjWalkPhase, shWalkPhase; Vector3 xjLastPos, shLastPos; bool xjLastValid, shLastValid;
        public float xjWalkDist, shWalkDist; public int xjWalkFrames, shWalkFrames;   // 测量：走了多远、换了几次帧（验收看步频和位移对不对得上）
        // 现在画的是哪条动作、第几格（验收用）
        public string xjAnimNow = "", shAnimNow = ""; public int xjAnimFrame = -1, shAnimFrame = -1;
        string xjAnimPrev = "", shAnimPrev = ""; float xjAnimT0, shAnimT0;
        // 由 UpdateView / UpdateSanhuaView 记下：这一帧在不在走、上下颠了多少（换成走路帧时去掉颠）
        bool xjWalkingView, shWalkingView; float xjBobView, shBobView;

        void BuildR4()
        {
            animShader = Resources.Load<Shader>("XJ/Shaders/CatAnim");
            if (animShader == null) animShader = Shader.Find("XJ/CatAnim");
            Transform root = kitchenRoot.transform;
            CatCard Make(string n, out Anim a) { a = Anim.Load(n); return a == null ? null : CatCard.CreateAnim("Anim-" + n, root, animShader, a); }
            cXjWalk = Make("xj-walk", out aXjWalk); cShWalk = Make("sh-walk", out aShWalk);
            cXjArch = Make("xj-arch", out aXjArch); cShArch = Make("sh-arch", out aShArch);
            cXjSwat = Make("xj-swat", out aXjSwat); cShSwat = Make("sh-swat", out aShSwat);
            cTussle = Make("tussle", out aTussle); cShStretch = Make("sh-stretch", out aShStretch);
        }

        void ResetR4()
        {
            xjWalkPhase = 0; shWalkPhase = 0; xjLastValid = false; shLastValid = false;
            xjWalkDist = 0; shWalkDist = 0; xjWalkFrames = 0; shWalkFrames = 0;
            xjAnimNow = ""; shAnimNow = ""; xjAnimPrev = ""; shAnimPrev = ""; xjAnimFrame = -1; shAnimFrame = -1;
        }

        // 火气分阶段（SPEC 第四轮）：0 平静；1 低——盯着、耳朵往后压、哈气；2 中——侧身弓背炸毛低吼；3 高——前爪连拍；4 满——扑上去扭打
        public int FightStage()
        {
            if (!sAwake) return 0;
            if (phase == Phase.Fail && failCause != "") return 4;
            if (fight >= Rules.StageHigh) return 3;
            if (fight >= Rules.StageMid) return 2;
            if (fight >= Rules.StageLow) return 1;
            return 0;
        }

        // 小橘这一帧该放哪条动作："" 用静态卡片
        string XjAnimWanted()
        {
            if (InBedroom() || phase == Phase.End) return "";
            if (phase == Phase.Fail && cat == CatMode.Fight) return TussleOn() ? "tussle" : "walk";   // 打完跑开
            if (XjWalkingNow()) return "walk";
            int stg = FightStage();
            if (cat == CatMode.Shoved) return stg >= 3 ? "swat" : (stg >= 2 ? "arch" : "");
            if ((cat == CatMode.Wait || cat == CatMode.Envy) && stg >= 2) return "arch";
            return "";
        }

        string ShAnimWanted()
        {
            if (InBedroom() || phase == Phase.End || !sAwake) return "";
            if (sh == ShMode.Wake) return "stretch";
            if (phase == Phase.Fail && sh == ShMode.Fight) return TussleOn() ? "tussle" : "arch";
            if (ShWalkingNow()) return "walk";
            int stg = FightStage();
            if (sh == ShMode.Shoved) return stg >= 3 ? "swat" : (stg >= 2 ? "arch" : "");
            if ((sh == ShMode.Wait || sh == ShMode.Envy) && stg >= 2) return "arch";
            return "";
        }

        public bool TussleOn() { return phase == Phase.Fail && failCause != "" && cTussle != null && phaseT < aTussle.Duration(); }
        public float FailCardAt() { return phase == Phase.Fail && failCause != "" && aTussle != null ? aTussle.Duration() + 0.5f : 0.7f; }

        // 扭打的位置：两只碗之间稍偏右（竖屏里两只猫连尾巴都在画面里）
        Vector3 TusslePos() { Vector3 m = (bowlPos + sBowlPos) * 0.5f + new Vector3(0.95f, 0f, 0.2f); m.y = 0f; return m; }

        void HideAnims(params CatCard[] cs) { foreach (var c in cs) if (c != null && c.gameObject.activeSelf) c.gameObject.SetActive(false); }

        void ShowAnim(CatCard c, Vector3 pos, bool faceRight, int frame, Color tint)
        {
            if (!c.gameObject.activeSelf) c.gameObject.SetActive(true);
            c.transform.position = pos; c.flip = faceRight; c.roll = 0f;
            c.SetFrame(frame); c.SetTint(tint);
            c.Face(cam);
        }

        // 走路推帧：这一帧从上一帧走了多远，按步幅换算成循环里的位置
        int WalkFrame(Anim a, ref float ph, ref Vector3 last, ref bool valid, Vector3 now, ref float dist, ref int changes, int prevFrame)
        {
            if (valid)
            {
                Vector3 d = now - last; d.y = 0f;
                float m = d.magnitude;
                if (m < 2f) { ph += m / Mathf.Max(0.05f, a.stride); dist += m; }
            }
            last = now; valid = true;
            int f = ((int)Mathf.Floor(ph * a.count) % a.count + a.count) % a.count;
            if (f != prevFrame) changes++;
            return f;
        }

        void UpdateR4View(bool bed)
        {
            if (cXjWalk == null) return;
            Color tint = TexKit.Hex("#FFF1DE");
            // ---- 扭打：两只猫都藏起来，放两只猫抱成一团的那条 ----
            bool tussle = TussleOn();
            if (tussle)
            {
                xiaoju.gameObject.SetActive(false); xjEat.gameObject.SetActive(false); xjPaw.gameObject.SetActive(false);
                shStand.gameObject.SetActive(false); shEatCard.gameObject.SetActive(false); shSwipeCard.gameObject.SetActive(false);
                HideAnims(cXjWalk, cXjArch, cXjSwat, cShWalk, cShArch, cShSwat, cShStretch);
                int f = aTussle.FrameAt(phaseT);
                ShowAnim(cTussle, TusslePos(), false, f, tint);
                xjAnimNow = "tussle"; shAnimNow = "tussle"; xjAnimFrame = f; shAnimFrame = f;
                xjBlob.position = TusslePos() + new Vector3(-0.9f, 0.03f, 0.1f); shBlob.position = TusslePos() + new Vector3(0.9f, 0.03f, 0.1f);
                return;
            }
            HideAnims(cTussle);

            // ---- 小橘 ----
            string xw = xjAnimPrev;
            HideAnims(xw == "walk" ? null : cXjWalk, xw == "arch" ? null : cXjArch, xw == "swat" ? null : cXjSwat);
            if (xw == "")
            {
                xjLastValid = false; xjAnimNow = ""; xjAnimFrame = -1;
            }
            else
            {
                xiaoju.gameObject.SetActive(false); xjEat.gameObject.SetActive(false); xjPaw.gameObject.SetActive(false);
                Vector3 p; bool right;
                if (phase == Phase.Fail && cat == CatMode.Fight)
                {
                    // 打完：小橘从扭打的左边往左跑开（跑出画面）
                    float t = phaseT - aTussle.Duration();
                    p = TusslePos() + new Vector3(-1.6f - Rules.FleeSpeed * Mathf.Max(0f, t), 0f, -0.3f); right = false;
                }
                else { p = xiaoju.transform.position - new Vector3(0f, xjBobView, 0f); right = catFaceRight; }
                int f;
                CatCard c;
                if (xw == "walk") { c = cXjWalk; f = WalkFrame(aXjWalk, ref xjWalkPhase, ref xjLastPos, ref xjLastValid, p, ref xjWalkDist, ref xjWalkFrames, xjAnimFrame); }
                else { xjLastValid = false; c = xw == "arch" ? cXjArch : cXjSwat; f = (xw == "arch" ? aXjArch : aXjSwat).FrameAt(simT - xjAnimT0); }
                ShowAnim(c, p, right, f, tint);
                xjAnimNow = xw; xjAnimFrame = f;
                xjBlob.position = new Vector3(p.x, 0.03f, p.z + 0.1f);
            }

            // ---- 三花 ----
            string sw = shAnimPrev;
            HideAnims(sw == "walk" ? null : cShWalk, sw == "arch" ? null : cShArch, sw == "swat" ? null : cShSwat, sw == "stretch" ? null : cShStretch);
            if (sw == "")
            {
                shLastValid = false; shAnimNow = ""; shAnimFrame = -1;
            }
            else
            {
                Vector3 p; bool right; int f; CatCard c;
                if (sw == "stretch")
                {
                    // 沙发上醒来伸懒腰：和睡着那张同一个位置、同样头朝画面中间
                    sanhua.gameObject.SetActive(false);
                    float dur = ShWakeDur();
                    f = aShStretch.FrameAt(shT * aShStretch.Duration() / Mathf.Max(0.1f, dur));
                    ShowAnim(cShStretch, SofaSeat, true, f, TexKit.Hex("#E2E4F6"));
                    shAnimNow = sw; shAnimFrame = f;
                }
                else
                {
                    shStand.gameObject.SetActive(false); shEatCard.gameObject.SetActive(false); shSwipeCard.gameObject.SetActive(false); sanhua.gameObject.SetActive(false);
                    if (phase == Phase.Fail && sh == ShMode.Fight) { p = TusslePos() + new Vector3(0.45f, 0f, 0.05f); right = false; }   // 打完留在原地炸着毛，冲小橘跑走的方向
                    else
                    {
                        p = shPos + new Vector3(0f, -shBobView, 0f); right = shFaceRight;
                        if (sw == "arch" && (sh == ShMode.Wait || sh == ShMode.Envy)) right = true;   // 守在自己碗边炸毛：转过来冲着小橘
                        if (sh == ShMode.Wait || sh == ShMode.Envy) p += StandOff * 0.6f;
                    }
                    if (sw == "walk") { c = cShWalk; f = WalkFrame(aShWalk, ref shWalkPhase, ref shLastPos, ref shLastValid, p, ref shWalkDist, ref shWalkFrames, shAnimFrame); }
                    else { shLastValid = false; c = sw == "arch" ? cShArch : cShSwat; f = (sw == "arch" ? aShArch : aShSwat).FrameAt(simT - shAnimT0); }
                    ShowAnim(c, p, right, f, tint);
                    shAnimNow = sw; shAnimFrame = f;
                    shBlob.position = new Vector3(p.x, 0.03f, p.z + 0.1f);
                }
            }
        }

        bool ShWalkingNow() { return sh == ShMode.Walk || sh == ShMode.Home || sh == ShMode.Go || (sh == ShMode.Eat && (shEatStage == 0 || shEatStage == 3)); }

        // 每一步（模拟里）记下两只猫换到哪条动作、什么时候换的：弓背、拍爪按换上去以后的时间播（固定机位快进时也对）
        void TickR4()
        {
            string xw = XjAnimWanted(), sw = ShAnimWanted();
            if (xw != xjAnimPrev) { xjAnimT0 = simT; xjAnimPrev = xw; }
            if (sw != shAnimPrev) { shAnimT0 = simT; shAnimPrev = sw; }
        }

        // 小橘现在算不算在走（和 UpdateView 里的判断一样，给机位用）
        bool XjWalkingNow()
        {
            return cat == CatMode.Approach || cat == CatMode.Return || (cat == CatMode.Eye && catT < eyeWalk) || (cat == CatMode.Eat && (eatStage == 0 || eatStage == 3))
                   || cat == CatMode.Home || cat == CatMode.Go || cat == CatMode.PawGo;
        }

        // 卡片上猫身真正不透明的左右边在屏幕上的位置（视口 x）：动作帧按每格记下的范围，静态卡片按底图量过的范围
        void VisX(CatCard c, float u0, float u1, float[] o)
        {
            if (c == null || !c.gameObject.activeInHierarchy || InBedroom()) { o[0] = -1f; o[1] = -1f; return; }
            if (c.anim != null && c.anim.extU0 != null && c.frame >= 0 && c.frame < c.anim.extU0.Length) { u0 = c.anim.extU0[c.frame]; u1 = c.anim.extU1[c.frame]; }
            float x0 = 9f, x1 = -9f;
            foreach (float u in new[] { u0, u1 })
                foreach (float v in new[] { c.floorV, 0.5f, 0.9f })
                {
                    Vector3 vp = cam.WorldToViewportPoint(c.WorldAt(u, v));
                    x0 = Mathf.Min(x0, vp.x); x1 = Mathf.Max(x1, vp.x);
                }
            o[0] = x0; o[1] = x1;
        }
        public float[] xjVis = new float[2], shVis = new float[2], tusVis = new float[2];

        float ShWakeDur() { return arriveWhy == 0 ? Rules.ShWakeSmell : Rules.ShWakeAngry; }

        void PublishR4()
        {
            MeasureHero();
            st.heroFeet = heroFeet; st.heroBox = heroBox; st.heroFeetOk = heroFeetOk;
            st.stage = FightStage(); st.xjAnim = xjAnimNow; st.shAnim = shAnimNow; st.xjFrame = xjAnimFrame; st.shFrame = shAnimFrame;
            st.xjWalkDist = xjWalkDist; st.shWalkDist = shWalkDist; st.xjWalkFrames = xjWalkFrames; st.shWalkFrames = shWalkFrames;
            st.xjStride = aXjWalk != null ? aXjWalk.stride : 0f; st.shStride = aShWalk != null ? aShWalk.stride : 0f;
            st.xjWalkPhase = xjWalkPhase; st.shWalkPhase = shWalkPhase;
            st.failCardAt = FailCardAt(); st.tussle = TussleOn();
            st.xjWalkN = aXjWalk != null ? aXjWalk.count : 0; st.shWalkN = aShWalk != null ? aShWalk.count : 0;
            st.overflowX = overflowX; st.overflowS = overflowS;
            CatCard xc = ActiveCat(), sc = ActiveSh();
            VisX(xc, xc == xiaoju ? 0.033f : 0.02f, xc == xiaoju ? 0.977f : 0.98f, xjVis);
            VisX(sc, sc == shStand ? 0.029f : 0.02f, sc == shStand ? 0.982f : 0.98f, shVis);
            VisX(cTussle, 0f, 1f, tusVis);
            st.xjVis = xjVis; st.shVis = shVis; st.tusVis = tusVis;
            // 摸猫的手在屏幕上的位置（视口、y 朝下），没在摸时 -1
            if (petHand != null && petHand.gameObject.activeInHierarchy) { Vector3 hv = cam.WorldToViewportPoint(petHand.position); st.petHand[0] = hv.x; st.petHand[1] = 1f - hv.y; }
            else { st.petHand[0] = -1f; st.petHand[1] = -1f; }
            st.shWakeT = sh == ShMode.Wake ? shT : -1f; st.shWakeDur = ShWakeDur();
        }
    }
}
