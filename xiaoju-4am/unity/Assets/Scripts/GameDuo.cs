using UnityEngine;

namespace XJ
{
    // 三花在厨房里的动作：Sleep 沙发上睡；Wake 醒来（0.7 s）；Hop 跳下沙发；Walk 走到自己碗边；Wait 守着自己的碗；
    // Envy 盯着小橘的碗（眼红的预兆）；Go 过去抢；Steal 占着小橘的碗吃；Shoved 被小橘挤开、冲它拍爪哈气；Home 走回自己碗边；
    // Eat 赢了以后的结局（埋头吃→去舔小橘碗里剩的→舔爪）；Fight 打起来（输）
    public enum ShMode { Sleep, Wake, Hop, Walk, Wait, Envy, Go, Steal, Shoved, Home, Eat, Fight }

    // 12-09 第三轮（Alice：「人和猫互动偏少，或者猫咪之间互动也少，比如争抢猫粮」；玩法是 CC 提议、等她试玩确认）：
    // 三花闻着味来厨房、地上多一只三花的碗、两只抢碗；点猫摸头；小橘饿急了站起来扒袋子
    public partial class Game
    {
        // ---- 三花与第二只碗 ----
        public bool sAwake; public float fight; public bool arriveNoisy; public float arriveT = -99f; public int arriveIn, arriveWhy;
        public ShMode sh; public float shT; public Vector3 shPos; bool shFaceRight;
        public int sIn, sBest; public Vector3 sBowlPos = new Vector3(-1.9f, 0.05f, 2.4f);
        public int stealsSh, stealsXj, stolen, shoves, pets, petsXj, petsSh, paws, hisses, swipes;
        float calmXj = -9f, calmSh = -9f, lastPetSh = -99f;
        public int petWho; public float petT = -99f;
        float shSwipeT = -9f, nextSwipeT, nextShovedMeowT, shoveEndX = -9f, shoveEndS = -9f, lastStealT = -99f;
        float stealBiteT, shNextBite, catShoveK;
        Vector3 catShoveFrom, shShoveFrom;
        public int shEaten, shEatStage; float shStageT;
        public string failCause = "";
        public int winX, winS;
        string shSayText = ""; float shSayT = -9f;
        public string tip = ""; float tipT = -9f; bool tipArriveDone, tipPawDone, tipStealDone;
        float xjRubEndT;

        // 三花的走路（和小橘的同一套：起点 → 绕开碗的路点 → 终点）
        public class Walk { public Vector3 a, b, c; public float l1, l, dur; }
        Walk sWalk = new Walk();

        float SS { get { return Rules.SBowlScale; } }
        public bool SBowlReady() { return sAwake && simT - arriveT >= 0.85f; }
        float SBowlDrop() { return sAwake ? Smooth((simT - arriveT - 0.5f) / 0.35f) : 0f; }
        public float FracX() { return inBowl / (float)Mathf.Max(1, Rules.Target); }
        public float FracS() { return sIn / (float)Mathf.Max(1, Rules.TargetS); }
        public int NeedX() { return Mathf.Max(0, Rules.Target - inBowl); }
        public int NeedS() { return Mathf.Max(0, Rules.TargetS - sIn); }
        public bool Petting() { return simT - petT < Rules.PetDur; }
        public bool CanPet() { return phase == Phase.Kitchen && !Petting(); }

        // 三花碗里头的中心（埋头吃时）、嘴：和小橘碗的同一套常数按碗的大小缩
        Vector3 SHead() { return sBowlPos + new Vector3(0.61f, 0.6f, 0.44f) * SS; }
        Vector3 SMouth() { return sBowlPos + new Vector3(0.50f, 0.3f, 0.42f) * SS; }
        // 三花守碗、吃饭的位置：自己碗的右边（脸朝左），和小橘在自己碗边的相对位置一样（按头对齐）
        Vector3 SStation() { Vector3 off = CatEatPos() - SniffHead(); off.y = 0; Vector3 h = SHead(); h.y = 0; return h + off; }
        Vector3 XStation() { return CatEatPos(); }
        // 被挤开的位置：小橘退到你脚边冲你叫；三花退到自己碗的后面，冲占了她碗的小橘拍爪哈气
        // 小橘被挤开：退到碗的左前方，脸朝右冲占了它碗的三花和你叫（放右后方会被袋子挡住）
        // 12-09 第四轮：原来 (-2.05, -1.0)，脸朝右时尾巴出了画面左边（第三轮隐患）；挪到碗的左后方（两只碗之间）：竖屏里整只看得见，也不挡碗
        public Vector3 xShoved = new Vector3(-0.6f, 0f, 1.5f);   // 调位置用 ?xshove=x,z
        Vector3 XShovedPos() { return xShoved; }
        Vector3 SShovedPos() { return SStation() + new Vector3(0.95f, 0f, 1.0f); }
        // 扒袋子：站在袋子右前方（比袋子离镜头近，不被袋子挡住），往左上够袋子
        Vector3 PawPos() { return new Vector3(2.25f, 0f, -0.45f); }
        static readonly Vector3 SofaSeat = new Vector3(-2.45f, 1.86f, 6.15f);
        static readonly Vector3 SofaFloor = new Vector3(-1.6f, 0f, 4.7f);

        // 车道：三花的碗在小橘碗的左后方。三花来了以后，袋子往左挪到 LaneLo 以左就跟着挪到三花碗的那一排（往后），
        // 往右挪过 LaneHi 就回到小橘碗那一排；中间平滑过渡（这时倒下去的会落在两只碗中间）
        const float LaneLo = -0.1f, LaneHi = 0.6f;
        public float BagZ(float bx)
        {
            if (!sAwake) return bowlPos.z;
            float k = Smooth((bx - LaneLo) / (LaneHi - LaneLo));
            float zs = Mathf.Lerp(bowlPos.z, sBowlPos.z, SBowlDrop());
            return Mathf.Lerp(zs, bowlPos.z, k);
        }

        bool InBowlS(Vector3 p)
        {
            if (!SBowlReady()) return false;
            Vector3 d = p - sBowlPos;
            float y = d.y / SS;
            if (y < 0.05f || y > BowlRimY + 0.12f) return false;
            float rr = Mathf.Sqrt(d.x * d.x + d.z * d.z) / SS;
            return rr < BowlInnerR(y) - 0.04f;
        }

        Walk MakeWalk(Vector3 from, Vector3 to, float speed, float minDur, float maxDur)
        {
            var w = new Walk { a = from, c = to, b = (from + to) * 0.5f };
            // 直线要从哪只碗上穿过去就从碗外绕一下
            Vector3[] cs = { bowlPos, sBowlPos }; float[] rs = { 1.25f, 1.05f };
            for (int i = 0; i < 2; i++)
            {
                if (i == 1 && !SBowlReady()) continue;
                Vector3 a = from - cs[i], d = to - from; a.y = 0; d.y = 0;
                float t = d.sqrMagnitude > 1e-6f ? Mathf.Clamp01(-Vector3.Dot(a, d) / d.sqrMagnitude) : 0f;
                Vector3 q = a + d * t;
                if (q.magnitude < rs[i])
                {
                    Vector3 dir = q.sqrMagnitude > 1e-4f ? q.normalized : Vector3.forward;
                    // 小橘的碗沿用第二轮的路点（绕到碗后面），第一阶段的走位和第二轮一样
                    if (i == 0) w.b = bowlPos + new Vector3(0.6f, 0f, 1.45f); else { w.b = cs[i] + dir * (rs[i] + 0.3f); w.b.y = 0f; }
                    break;
                }
            }
            w.l1 = Vector3.Distance(w.a, w.b); w.l = w.l1 + Vector3.Distance(w.b, w.c);
            w.dur = w.l < 0.02f ? 0f : Mathf.Clamp(w.l / speed, minDur, maxDur);
            return w;
        }

        Vector3 WalkPos(Walk w, float k)
        {
            float d = Smooth(k) * w.l;
            if (w.l < 1e-4f) return w.c;
            if (d < w.l1) return Vector3.Lerp(w.a, w.b, w.l1 > 1e-4f ? d / w.l1 : 1f);
            return Vector3.Lerp(w.b, w.c, (w.l - w.l1) > 1e-4f ? (d - w.l1) / (w.l - w.l1) : 1f);
        }

        bool WalkFacesRight(Walk w, float k, bool cur)
        {
            float d = Smooth(k) * w.l;
            Vector3 dir = d < w.l1 ? w.b - w.a : w.c - w.b;
            return Mathf.Abs(dir.x) < 1e-3f ? cur : dir.x > 0f;
        }

        void ResetDuo()
        {
            sAwake = false; fight = 0; arriveNoisy = false; arriveT = -99f; arriveIn = 0; arriveWhy = 0;
            sh = ShMode.Sleep; shT = 0; shPos = SofaSeat; shFaceRight = false;
            sIn = 0; sBest = 0; stealsSh = 0; stealsXj = 0; stolen = 0; shoves = 0; pets = 0; petsXj = 0; petsSh = 0; paws = 0; hisses = 0; swipes = 0;
            calmXj = -9f; calmSh = -9f; lastPetSh = -99f; petWho = 0; petT = -99f;
            shSwipeT = -9f; nextSwipeT = 0; nextShovedMeowT = 0; shoveEndX = -9f; shoveEndS = -9f; lastStealT = -99f;
            shEaten = 0; shEatStage = 0; failCause = ""; winX = 0; winS = 0; shSayText = ""; shSayT = -9f;
            tip = ""; tipT = -9f; tipArriveDone = false; tipPawDone = false; tipStealDone = false;
            if (sBowlGo != null) { sBowlGo.SetActive(false); sBowlGo.transform.localRotation = Quaternion.identity; }
            if (bowlGo != null) { bowlGo.transform.localPosition = bowlPos; bowlGo.transform.localRotation = Quaternion.identity; }
        }

        void SaySh(string t) { shSayText = t; shSayT = simT; }
        void Tip(string t) { if (ap != null && autoMode != "") return; tip = t; tipT = simT; }

        // ---------------- 三花来了 ----------------
        // why：0 闻着味（小橘碗里到 ArriveAt 粒）；1 被吵醒（三花在睡条满）；2 被你摸醒
        void Arrive(int why)
        {
            if (sAwake) return;
            sAwake = true; arriveT = simT; arriveIn = inBowl; arriveWhy = why; arriveNoisy = why == 1;
            fight = Mathf.Min(Rules.AngerMax, Rules.AngerBase + Rules.AngerWake * Mathf.Min(wake, Rules.WakeLimit) + (why == 2 ? 25f : 0f));
            sh = ShMode.Wake; shT = 0; shPos = SofaSeat;
            SaySh(why == 0 ? "……（闻闻）" : "哈——！");
            if (why != 0) { trauma = Mathf.Min(1f, trauma + 0.4f); if (sfx != null) sfx.HissSoft(); }
            // 小橘回到自己碗边等着（扒袋子的扒完再回）
            if (cat == CatMode.Idle || cat == CatMode.Return || cat == CatMode.Approach || cat == CatMode.Rub || cat == CatMode.Eye || cat == CatMode.Sniff) GoHomeXj();
            if (!tipArriveDone) { tipArriveDone = true; Tip("arrive"); }
        }

        void GoHomeXj()
        {
            cat = CatMode.Home; catT = 0;
            SetWalk(catPos, XStation(), Rules.CatRun * 0.8f, 0.4f, 1.6f); catDur = walkDur;
        }

        void GoHomeSh(float speed = 2.6f)
        {
            sh = ShMode.Home; shT = 0;
            sWalk = MakeWalk(shPos, SStation(), speed, 0.4f, 1.6f);
        }

        // ---------------- 眼红与抢 ----------------
        bool XjAtHome() { return cat == CatMode.Wait || cat == CatMode.Envy; }
        bool ShAtHome() { return sh == ShMode.Wait || sh == ShMode.Envy; }
        bool EnvyXj()
        {
            return sAwake && phase == Phase.Kitchen && simT >= calmXj && ShAtHome() && sIn >= Rules.EnvyMin && inBowl < Rules.Target && FracX() + Rules.EnvyGap < FracS();
        }
        bool EnvySh()
        {
            return sAwake && phase == Phase.Kitchen && simT >= calmSh && cat != CatMode.Go && cat != CatMode.Steal && inBowl >= Rules.EnvyMin && sIn < Rules.TargetS && FracS() + Rules.EnvyGap < FracX();
        }

        void StartStealXj()
        {
            cat = CatMode.Go; catT = 0; stealsXj++;
            SetWalk(catPos, SStation(), Rules.CatRun * 0.75f, 0.6f, 1.6f); catDur = walkDur;
            Say("我的！", 0.4f);
        }

        void StartStealSh()
        {
            sh = ShMode.Go; shT = 0; stealsSh++;
            sWalk = MakeWalk(shPos, XStation(), 3.0f, 0.6f, 1.6f);
            SaySh("我的！");
            if (!tipStealDone && ap == null) { tipStealDone = true; Tip("steal"); }
        }

        // 被占了碗：挤开
        void ShoveXj() { cat = CatMode.Shoved; catT = 0; catShoveFrom = catPos; nextShovedMeowT = simT + 0.3f; shoves++; trauma = Mathf.Min(1f, trauma + 0.35f); Say("喵！？", 0.8f); }
        void ShoveSh() { sh = ShMode.Shoved; shT = 0; shShoveFrom = shPos; nextSwipeT = simT + 0.5f; shoves++; trauma = Mathf.Min(1f, trauma + 0.35f); SaySh("哈！"); if (sfx != null) sfx.HissSoft(); }

        void EndStealXj(bool petted)
        {
            calmXj = simT + (petted ? Rules.CalmDur : 2f); lastStealT = simT;
            GoHomeXj();
            shoveEndS = simT + 0.5f;
        }

        void EndStealSh(bool petted)
        {
            calmSh = simT + (petted ? Rules.CalmDur : 2f); lastStealT = simT;
            GoHomeSh(3.0f);
            shoveEndX = simT + 0.5f;
        }

        // 从某只碗里吃掉离嘴最近的一粒：which 0 小橘的碗、1 三花的碗
        bool BiteFrom(int which, Vector3 mouth)
        {
            Kibble best = null; float bd = 1e9f;
            foreach (var k in kibbles)
            {
                if (!k.gameObject.activeSelf || k.spilled) continue;
                Vector3 p = k.rb.position;
                if (which == 0 ? !InBowl(p) : !InBowlS(p)) continue;
                float d = (p - mouth).sqrMagnitude;
                if (d < bd) { bd = d; best = k; }
            }
            if (best == null) return false;
            best.gameObject.SetActive(false);
            if (which == 0 && bestInBowl > 0) bestInBowl--;   // 被抢走的不算小橘「吃到过」：再倒回来照样让它消气
            if (which == 1 && sBest > 0) sBest--;
            if (sfx != null) sfx.Crunch();
            return true;
        }

        // ---------------- 摸头 ----------------
        // who：1 小橘、2 三花。页面在手指点到猫身上时调进来（cmd pet:1 / pet:2），自动驾驶直接调
        public void Pet(int who)
        {
            if (!CanPet()) return;
            petWho = who; petT = simT; pets++;
            if (who == 1)
            {
                petsXj++;
                meow = Mathf.Max(0f, meow - Rules.PetMeow); calmXj = simT + Rules.CalmDur;
                Say("呼噜～", 0.25f);
                if (cat == CatMode.Paw || cat == CatMode.PawGo) EndPaw();
                else if (cat == CatMode.Go || cat == CatMode.Steal) EndStealXj(true);
                else if (cat == CatMode.Envy) { cat = CatMode.Wait; catT = 0; }
            }
            else
            {
                petsSh++;
                if (!sAwake) { Arrive(2); lastPetSh = simT; return; }   // 摸醒睡着的三花：起床气
                if (simT - lastPetSh < Rules.PetAgain)
                {
                    // 刚摸过又摸：哈你
                    hisses++; fight = Mathf.Min(100f, fight + Rules.PetHiss); SaySh("哈！别碰！");
                    shSwipeT = simT; if (sfx != null) sfx.HissSoft();
                }
                else
                {
                    fight = Mathf.Max(0f, fight - Rules.PetFight); calmSh = simT + Rules.CalmDur; SaySh("呼噜…");
                    if (sh == ShMode.Go || sh == ShMode.Steal) EndStealSh(true);
                    else if (sh == ShMode.Envy) { sh = ShMode.Wait; shT = 0; }
                }
                lastPetSh = simT;
            }
        }

        // ---------------- 扒袋子 ----------------
        bool PawDue()
        {
            return phase == Phase.Kitchen && (cat == CatMode.Idle || cat == CatMode.Wait) && meow >= Rules.PawAt && simT >= calmXj && kitchenT >= 5f && !(Petting() && petWho == 1);
        }

        void StartPaw()
        {
            cat = CatMode.PawGo; catT = 0; paws++;
            SetWalk(catPos, PawPos(), Rules.CatRun * 0.8f, 0.35f, 1.2f); catDur = walkDur;
            Say("喵！！", 0.7f);
            if (!tipPawDone) { tipPawDone = true; Tip("paw"); }
        }

        void EndPaw()
        {
            if (sAwake) { GoHomeXj(); return; }
            cat = CatMode.Return; catT = 0; lastSniff = false;
            SetWalk(catPos, CatIdlePos(), 2.5f, 0.6f, 1.2f); catDur = walkDur;
        }

        // ---------------- 小橘：第二阶段的几种模式（TickCat 里调） ----------------
        void TickCatDuo(float dt)
        {
            switch (cat)
            {
                case CatMode.Wait:
                    catPos = XStation(); catFaceRight = false;
                    if (phase == Phase.Kitchen)
                    {
                        // 三花碗里比自己多得多时先眼红去抢，顾不上扒袋子
                        if (EnvyXj()) { cat = CatMode.Envy; catT = 0; Say("盯——", 0.3f); }
                        else if (PawDue()) StartPaw();
                    }
                    break;
                case CatMode.Envy:
                    catPos = XStation(); catFaceRight = false;
                    if (!EnvyXj()) { cat = CatMode.Wait; catT = 0; }
                    else if (catT >= Rules.EnvyWarn) StartStealXj();
                    break;
                case CatMode.Home:
                case CatMode.Go:
                case CatMode.PawGo:
                    {
                        float k = catDur > 0f ? catT / catDur : 1f;
                        catPos = WalkAt(k); catFaceRight = WalkRight(k);
                        if (catT >= catDur)
                        {
                            catT = 0;
                            if (cat == CatMode.PawGo) { cat = CatMode.Paw; catPos = PawPos(); trauma = Mathf.Min(1f, trauma + 0.2f); }
                            else if (cat == CatMode.Go)
                            {
                                cat = CatMode.Steal; catPos = SStation(); stealBiteT = simT + 0.35f;
                                if (ShAtHome()) ShoveSh();
                            }
                            else
                            {
                                catPos = XStation();
                                if (sh == ShMode.Steal) ShoveXj(); else cat = CatMode.Wait;
                            }
                        }
                    }
                    break;
                case CatMode.Steal:
                    catPos = SStation(); catFaceRight = false;
                    if (phase == Phase.Kitchen && simT >= stealBiteT)
                    {
                        if (BiteFrom(1, SMouth())) { stolen++; Say("咔嚓", 0.25f); chewT = simT; }
                        stealBiteT = simT + Rules.StealEach;
                    }
                    if (phase == Phase.Kitchen && (FracX() >= FracS() - 0.05f || catT >= Rules.StealMax)) EndStealXj(false);
                    break;
                case CatMode.Shoved:
                    {
                        float k = Smooth(catT / 0.3f);
                        catPos = Vector3.Lerp(catShoveFrom, XShovedPos(), k); catFaceRight = true;
                        if (phase == Phase.Kitchen && simT >= nextShovedMeowT)
                        {
                            // 被挤开：冲你叫（叫声涨，三花听着火气也涨）
                            nextShovedMeowT = simT + 1.0f; meows++; headBiteT = simT;
                            meow = Mathf.Min(100f, meow + 6f);
                            Say("喵——！！", 0.95f); trauma = Mathf.Min(1f, trauma + 0.2f);
                            fight += Rules.MeowNoise(meow) * Rules.FightNoise; noiseMeow += Rules.MeowNoise(meow) * Rules.FightNoise;
                            if (sfx != null) sfx.Meow(1f, false);
                        }
                        if (sh != ShMode.Steal && sh != ShMode.Go && simT >= shoveEndX) GoHomeXj();
                    }
                    break;
                case CatMode.Paw:
                    catPos = PawPos(); catFaceRight = false;
                    if (phase == Phase.Kitchen && (meow < Rules.PawStop || catT >= Rules.PawMax)) EndPaw();
                    break;
                case CatMode.Fight:
                    {
                        Vector3 mid = (bowlPos + sBowlPos) * 0.5f + new Vector3(0.9f, 0f, 0.2f); mid.y = 0;
                        catPos = mid + new Vector3(0.55f + Mathf.Sin(simT * 23f) * 0.18f, 0f, Mathf.Cos(simT * 17f) * 0.12f);
                        catFaceRight = false;
                    }
                    break;
            }
        }

        // ---------------- 三花：每一步 ----------------
        void TickSanhua(float dt)
        {
            shT += dt;
            switch (sh)
            {
                case ShMode.Sleep: shPos = SofaSeat; break;
                case ShMode.Wake:
                    shPos = SofaSeat;
                    // 12-09 第四轮：醒来先伸懒腰（预兆），原来 0.7 s 就跳下来
                    if (shT >= ShWakeDur()) { sh = ShMode.Hop; shT = 0; }
                    break;
                case ShMode.Hop:
                    {
                        float k = Mathf.Clamp01(shT / 0.45f);
                        shPos = Vector3.Lerp(SofaSeat, SofaFloor, k) + Vector3.up * Mathf.Sin(k * Mathf.PI) * 0.7f; shFaceRight = true;
                        if (k >= 1f) { sh = ShMode.Walk; shT = 0; sWalk = MakeWalk(SofaFloor, SStation(), 2.6f, 1.0f, 2.0f); }
                    }
                    break;
                case ShMode.Walk:
                case ShMode.Home:
                case ShMode.Go:
                    {
                        float k = sWalk.dur > 0f ? shT / sWalk.dur : 1f;
                        shPos = WalkPos(sWalk, k); shFaceRight = WalkFacesRight(sWalk, k, shFaceRight);
                        if (shT >= sWalk.dur)
                        {
                            shT = 0;
                            if (sh == ShMode.Go)
                            {
                                sh = ShMode.Steal; shPos = XStation(); shNextBite = simT + 0.35f; shFaceRight = false;
                                if (XjAtHome()) ShoveXj();
                            }
                            else
                            {
                                // 12-09 第四轮：刚从沙发走过来的那一下先闻自己的碗，EnvyGrace 秒内不眼红
                                if (sh == ShMode.Walk) calmSh = Mathf.Max(calmSh, simT + Rules.EnvyGrace);
                                shPos = SStation(); shFaceRight = false;
                                if (cat == CatMode.Steal) ShoveSh(); else sh = ShMode.Wait;
                            }
                        }
                    }
                    break;
                case ShMode.Wait:
                    shPos = SStation(); shFaceRight = false;
                    if (EnvySh()) { sh = ShMode.Envy; shT = 0; SaySh("盯——"); }
                    break;
                case ShMode.Envy:
                    shPos = SStation(); shFaceRight = false;
                    if (!EnvySh()) { sh = ShMode.Wait; shT = 0; }
                    else if (shT >= Rules.EnvyWarn) StartStealSh();
                    break;
                case ShMode.Steal:
                    shPos = XStation(); shFaceRight = false;
                    if (phase == Phase.Kitchen && simT >= shNextBite)
                    {
                        if (BiteFrom(0, MouthPos())) { stolen++; SaySh("咔嚓"); }
                        shNextBite = simT + Rules.StealEach;
                    }
                    if (phase == Phase.Kitchen && (FracS() >= FracX() - 0.05f || shT >= Rules.StealMax)) EndStealSh(false);
                    break;
                case ShMode.Shoved:
                    {
                        float k = Smooth(shT / 0.3f);
                        shPos = Vector3.Lerp(shShoveFrom, SShovedPos(), k); shFaceRight = false;
                        if (phase == Phase.Kitchen && cat == CatMode.Steal && simT >= nextSwipeT)
                        {
                            // 冲占了她碗的小橘拍一爪、哈一声
                            nextSwipeT = simT + 1.1f; swipes++; shSwipeT = simT;
                            fight += Rules.FightSwipe; SaySh("哈！");
                            trauma = Mathf.Min(1f, trauma + 0.25f);
                            if (sfx != null) { sfx.HissSoft(); sfx.Bonk(); }
                        }
                        if (cat != CatMode.Steal && cat != CatMode.Go && simT >= shoveEndS) GoHomeSh();
                    }
                    break;
                case ShMode.Eat: TickShEat(); break;
                case ShMode.Fight:
                    {
                        Vector3 mid = (bowlPos + sBowlPos) * 0.5f + new Vector3(0.9f, 0f, 0.2f); mid.y = 0;
                        shPos = mid + new Vector3(-0.55f + Mathf.Cos(simT * 21f) * 0.18f, 0f, Mathf.Sin(simT * 19f) * 0.12f);
                        shFaceRight = true;
                    }
                    break;
            }
        }

        // 火气：一只占了另一只的碗涨得快；有猫盯着别人的碗慢慢涨；否则慢慢消。满了打起来
        void TickFight(float dt)
        {
            bool shove = (sh == ShMode.Steal && cat == CatMode.Shoved) || (cat == CatMode.Steal && sh == ShMode.Shoved);
            bool steal = sh == ShMode.Steal || cat == CatMode.Steal;
            bool envy = sh == ShMode.Envy || cat == CatMode.Envy || sh == ShMode.Go || cat == CatMode.Go;
            if (shove) fight += Rules.FightShove * dt;
            else if (steal) fight += Rules.FightEnvy * 2f * dt;
            else if (envy) fight += Rules.FightEnvy * dt;
            else fight -= Rules.FightDecay * dt;
            fight = Mathf.Clamp(fight, 0f, 100f);
            if (fight >= 100f) FailFight();
        }

        bool WinReady()
        {
            return sAwake && SBowlReady() && inBowl >= Rules.Target && sIn >= Rules.TargetS
                && cat != CatMode.Go && cat != CatMode.Steal && sh != ShMode.Go && sh != ShMode.Steal
                && (sh == ShMode.Wait || sh == ShMode.Envy || sh == ShMode.Home || sh == ShMode.Shoved);
        }

        void FailFight()
        {
            if (phase != Phase.Kitchen) return;
            resultWon = false; resultTime = kitchenT; resultSpilled = spilled; winX = inBowl; winS = sIn;
            failCause = simT - lastStealT < 6f || sh == ShMode.Steal || cat == CatMode.Steal ? "steal" : (arriveNoisy ? "noise" : "fight");
            SetPhase(Phase.Fail);
            hissT = simT; trauma = 1f;
            cat = CatMode.Fight; catT = 0; sh = ShMode.Fight; shT = 0; petT = -99f;
            Say("喵嗷！！", 1f); SaySh("哈——！！");
            if (sfx != null) { sfx.Hiss(); sfx.Meow(1f, false); sfx.StopLoops(); }
            // 碗打翻：碗里的猫粮往外飞
            foreach (var k in kibbles)
            {
                if (!k.gameObject.activeSelf) continue;
                Vector3 p = k.rb.position;
                if (InBowl(p) || InBowlS(p))
                {
                    Vector3 c = InBowl(p) ? bowlPos : sBowlPos;
                    Vector3 dir = p - c; dir.y = 0; dir = dir.sqrMagnitude < 1e-4f ? Vector3.left : dir.normalized;
                    k.rb.linearVelocity = dir * (2.5f + 2f * (float)rng.NextDouble()) + Vector3.up * (3f + 2f * (float)rng.NextDouble());
                }
            }
        }

        // ---------------- 结局：两只并排埋头吃 → 小橘回来蹭你，三花去舔小橘碗里剩的 ----------------
        void StartShEat()
        {
            sh = ShMode.Eat; shT = 0; shEatStage = 0; shEaten = 0; shStageT = simT;
            sWalk = MakeWalk(shPos, SStation(), 3.0f, sh == ShMode.Wait ? 0f : 0.3f, 1.2f);
            if (Vector3.Distance(shPos, SStation()) < 0.05f) sWalk.dur = 0f;
        }

        void TickShEat()
        {
            switch (shEatStage)
            {
                case 0:
                    {
                        float k = sWalk.dur > 0f ? (simT - shStageT) / sWalk.dur : 1f;
                        shPos = WalkPos(sWalk, k); shFaceRight = WalkFacesRight(sWalk, k, shFaceRight);
                        if (k >= 1f) { shEatStage = 1; shStageT = simT; shPos = SStation(); shFaceRight = false; shNextBite = simT + 0.25f; }
                    }
                    break;
                case 1:
                    shPos = SStation(); shFaceRight = false;
                    if (simT >= shNextBite)
                    {
                        if (shEaten < 10 && BiteFrom(1, SMouth())) { shEaten++; shNextBite = simT + 0.32f; SaySh("咔嚓咔嚓"); }
                        else { shEatStage = 2; shStageT = simT; }
                    }
                    break;
                case 2:
                    // 等小橘吃完走开
                    shPos = SStation();
                    if (eatStage >= 3) { shEatStage = 3; shStageT = simT; sWalk = MakeWalk(shPos, XStation(), 2.4f, 0.6f, 1.4f); SaySh("（那碗还有）"); }
                    break;
                case 3:
                    {
                        float k = sWalk.dur > 0f ? (simT - shStageT) / sWalk.dur : 1f;
                        shPos = WalkPos(sWalk, k); shFaceRight = WalkFacesRight(sWalk, k, shFaceRight);
                        if (k >= 1f) { shEatStage = 4; shStageT = simT; shPos = XStation(); shFaceRight = false; shNextBite = simT + 0.2f; shEaten = 0; }
                    }
                    break;
                case 4:
                    shPos = XStation(); shFaceRight = false;
                    if (simT >= shNextBite)
                    {
                        if (shEaten < 3 && BiteFrom(0, MouthPos())) { shEaten++; shNextBite = simT + 0.35f; SaySh("舔舔"); }
                        else { shEatStage = 5; shStageT = simT; SaySh("舔爪～"); }
                    }
                    break;
                case 5: shPos = XStation() + StandOff; shFaceRight = false; break;
            }
        }

        // ---------------- 发给页面 ----------------
        CatCard ActiveSh()
        {
            foreach (var c in new[] { cShWalk, cShArch, cShSwat, cShStretch }) if (c != null && c.gameObject.activeInHierarchy) return c;
            if (shSwipeCard != null && shSwipeCard.gameObject.activeInHierarchy) return shSwipeCard;
            if (shEatCard != null && shEatCard.gameObject.activeInHierarchy) return shEatCard;
            if (shStand != null && shStand.gameObject.activeInHierarchy) return shStand;
            return sanhua;
        }

        // 卡片在屏幕上的外框（视口坐标，y 朝下），四周往里收一点（图四周是透明的）
        void CardBox(CatCard c, float[] box)
        {
            if (c == null || !c.gameObject.activeInHierarchy || InBedroom()) { box[0] = box[1] = box[2] = box[3] = -1f; return; }
            float x0 = 9, y0 = 9, x1 = -9, y1 = -9;
            for (int i = 0; i < 4; i++)
            {
                Vector3 vp = cam.WorldToViewportPoint(c.WorldAt(i % 2 == 0 ? 0.08f : 0.92f, i < 2 ? c.floorV : 0.95f));
                x0 = Mathf.Min(x0, vp.x); x1 = Mathf.Max(x1, vp.x); y0 = Mathf.Min(y0, 1f - vp.y); y1 = Mathf.Max(y1, 1f - vp.y);
            }
            box[0] = x0; box[1] = y0; box[2] = x1; box[3] = y1;
        }

        string ShSayNow()
        {
            if (phase == Phase.Fail) return "哈——！！";
            if (!sAwake) return (phase == Phase.Kitchen || phase == Phase.Eating) ? (wake >= Rules.DrowsyAt ? "……？" : "Zzz") : "";
            if (phase != Phase.Kitchen && phase != Phase.Eating) return "";
            if (simT - shSayT < 1.1f) return shSayText;
            switch (sh)
            {
                case ShMode.Envy: return "盯——";
                case ShMode.Steal: return "嚼嚼";
                case ShMode.Shoved: return "哈！";
                case ShMode.Go: return "我的！";
            }
            return "";
        }

        void PublishDuo()
        {
            st.sAwake = sAwake; st.sReady = SBowlReady(); st.sIn = sIn; st.targetS = Rules.TargetS; st.arriveIn = arriveIn; st.arriveWhy = arriveWhy;
            st.fight = fight; st.arriveT = sAwake ? arriveT : -1f; st.aimErrS = aimErrS;
            st.sh = sh.ToString(); st.shT = shT;
            st.stealsSh = stealsSh; st.stealsXj = stealsXj; st.stolen = stolen; st.shoves = shoves; st.pets = pets; st.petsXj = petsXj; st.petsSh = petsSh;
            st.paws = paws; st.hisses = hisses; st.swipes = swipes;
            st.petWho = Petting() ? petWho : 0; st.petting = Petting(); st.catT = catT; st.shakeTilt = shakeTilt;
            st.calmXjLeft = Mathf.Max(0f, calmXj - simT); st.calmShLeft = Mathf.Max(0f, calmSh - simT);
            CardBox(ActiveCat(), st.xjBox); CardBox(ActiveSh(), st.shBox);
            st.failCause = failCause; st.tip = tip; st.winX = winX; st.winS = winS; st.shEatStage = shEatStage;
            st.shX = shPos.x; st.shZ = shPos.z;
            // 三花：头在不在她自己的碗里（埋头吃）、前爪离她碗外沿多远
            CatCard sc = ActiveSh();
            st.shHeadIn = false; st.shFeetMinR = 99f;
            if (sAwake && sc != sanhua && sc.gameObject.activeInHierarchy && !InBedroom())
            {
                Vector3 h = sc.HeadWorld() - sBowlPos;
                st.shHeadIn = Mathf.Sqrt(h.x * h.x + h.z * h.z) < (BowlInnerR(BowlRimY) + 0.05f) * SS && h.y < (BowlRimY + 0.35f) * SS + 0.1f;
                for (int i = 0; i < 4; i++)
                {
                    Vector3 f = sc.WorldAt(sc.footU[i], sc.floorV) - sBowlPos;
                    st.shFeetMinR = Mathf.Min(st.shFeetMinR, Mathf.Sqrt(f.x * f.x + f.z * f.z) - 1.07f * SS);
                }
            }
        }
    }
}
