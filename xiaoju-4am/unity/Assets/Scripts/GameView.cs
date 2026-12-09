using UnityEngine;

namespace XJ
{
    // 每帧把模拟状态画出来：机位、袋子与胳膊、两只猫的表情、钟、波纹、震屏。只读状态，不改规则。
    public partial class Game
    {
        static readonly Vector3 BedCam = new Vector3(-2.2f, 9.4f, -5.8f), BedLook = new Vector3(-3.8f, 3.0f, 0.8f);
        // 12-08 试玩后把碗往画面上方挪（看点放低），碗下面留出拇指按住往下拉的地方，拇指不再盖住碗
        Vector3 camK = new Vector3(0.3f, 8.4f, -9.8f), lookK = new Vector3(0.1f, 0.6f, 2.4f);
        // 12-09 第四轮：小橘挪到被面上、整只入画，镜头往右带 1.7、拉宽（原来 BedCam / BedLook、半宽 3.1）；人脸朝向仍按 BedCam 算
        Vector3 camB = new Vector3(-0.45f, 9.4f, -5.8f), lookB = new Vector3(-2.1f, 3.0f, 0.8f);
        float halfWK = 2.6f, halfWB = 3.9f;

        bool InBedroom()
        {
            return phase == Phase.Bedroom || phase == Phase.End
                || (phase == Phase.ToKitchen && phaseT < 0.45f)
                || (phase == Phase.ToBed && phaseT >= 0.45f);
        }

        // 落点圈：从袋口按平均出口速度（加上袋子在动的速度）一步步算抛物线，用和猫粮一样粗的球去扫碗、餐垫、地板，
        // 扫到哪就画在哪；圈的半径是散布的一个标准差（倒得越斜圈越大），被蹭时圈会跟着袋子抖。没倒出来时按刚开始出粮的倾斜预览。
        readonly System.Collections.Generic.List<Vector3> aimPath = new System.Collections.Generic.List<Vector3>();
        void UpdateAim()
        {
            bool holding = ap == null ? (held || kbTilt > 0f) : tiltTarget > 1f;
            bool show = phase == Phase.Kitchen && (holding || tilt > 5f);
            aimShown = show;
            if (!show)
            {
                if (aimRingR.enabled) aimRingR.enabled = false;
                foreach (var r in aimDotR) if (r.enabled) r.enabled = false;
                return;
            }
            float eff = tilt + shakeTilt;
            bool pouring = eff >= Rules.TiltStart;
            float tl = Mathf.Max(eff, Rules.TiltStart + 4f);
            Quaternion q = Quaternion.Euler(0, 0, tl);
            Vector3 dir = q * Vector3.up;
            Vector3 p = BagPivot() + q * new Vector3(0, BagH * 0.5f, 0) + dir * 0.12f;
            float k = Rules.Clamp01((tl - Rules.TiltStart) / (Rules.TiltMax - Rules.TiltStart));
            Vector3 v = dir * ExitSpeed(tl) * (1f + 0.05f * k) + new Vector3(bagVelS * 0.6f, 0f, 0f);
            Vector3 g = Physics.gravity;
            float dt = 0.01f, rimY = bowlPos.y + BowlRimY, crossX = 0f, tFall = 0f;
            bool crossed = false;
            Vector3 hitP = p, hitN = Vector3.up; Collider hitC = null; bool hitHead = false;
            int mask = ~(1 << KibbleLayer);
            bool headInBowl = cat == CatMode.Sniff; Vector3 hd = SniffHead(); float hr2 = Rules.HeadR * Rules.HeadR;
            aimPath.Clear(); aimPath.Add(p);
            for (int i = 0; i < 200; i++)
            {
                Vector3 np = p + v * dt + 0.5f * g * dt * dt;
                v += g * dt; tFall += dt;
                if (!crossed && np.y <= rimY && p.y > rimY) { float u = (p.y - rimY) / (p.y - np.y); crossX = Mathf.Lerp(p.x, np.x, u); crossed = true; }
                // 小橘头在碗里：轨迹进了它头那一圈就算砸到头（和 PostPhysics 里弹出去的判定同一个范围）
                if (headInBowl && np.y < hd.y + 0.45f && np.y > bowlPos.y + 0.15f && (np.x - hd.x) * (np.x - hd.x) + (np.z - hd.z) * (np.z - hd.z) < hr2)
                { hitP = np; hitN = Vector3.up; hitHead = true; break; }
                Vector3 seg = np - p;
                RaycastHit h;
                if (seg.sqrMagnitude > 1e-8f && Physics.SphereCast(p, 0.09f, seg.normalized, out h, seg.magnitude, mask, QueryTriggerInteraction.Ignore))
                { hitP = h.point; hitN = h.normal; hitC = h.collider; break; }
                p = np;
                if (i % 3 == 0) aimPath.Add(p);
                hitP = p;
            }
            if (!crossed) crossX = hitP.x;
            aimErr = crossX - bowlPos.x; aimErrS = crossX - sBowlPos.x;
            aimHit = hitHead ? "head" : ((hitC == bowlCol || hitC == bowlSlab) ? "bowl" : ((hitC == sBowlCol || hitC == sBowlSlab) ? "sbowl" : ((hitC == matCol || hitC == matSCol) ? "mat" : "floor")));
            float spread = Rules.Spread(tl) + (cat == CatMode.Rub ? 0.6f : 0f) + (cat == CatMode.Paw ? Rules.PawSpread : 0f);
            aimR = 0.12f + spread * tFall;
            // 绿＝进碗，橙＝餐垫，红＝地板，紫＝砸到小橘头上（一闪一闪）
            Color c = aimHit == "head" ? TexKit.Hex("#C77DFF") : ((aimHit == "bowl" || aimHit == "sbowl") ? TexKit.Hex("#7BD88F") : (aimHit == "mat" ? TexKit.Hex("#FFC27A") : TexKit.Hex("#FF6B6B")));
            c.a = pouring ? 0.95f : 0.55f;
            if (aimHit == "head") c.a *= 0.65f + 0.35f * Mathf.Abs(Mathf.Sin(simT * 9f));
            aimMat.SetColor("_Color", c);
            aimRing.position = hitP + hitN * 0.03f;
            aimRing.rotation = Quaternion.FromToRotation(Vector3.up, hitN);
            aimRing.localScale = new Vector3(aimR * 2f, 1f, aimR * 2f);
            aimRingR.enabled = true;
            Color dc = c; dc.a = pouring ? 0.7f : 0.4f;
            aimDotMat.SetColor("_Color", dc);
            int n = aimPath.Count;
            for (int i = 0; i < aimDots.Length; i++)
            {
                int idx = 1 + (int)((n - 2) * (i + 0.5f) / aimDots.Length);
                bool on = n > 3 && idx > 0 && idx < n;
                aimDotR[i].enabled = on;
                if (on) aimDots[i].position = aimPath[idx];
            }
        }

        void UpdateView(float rdt)
        {
            if (cam == null) return;
            bool bed = InBedroom();

            // 灯与环境光
            kitchenKey.enabled = !bed; kitchenFill.enabled = !bed; kitchenMoon.enabled = !bed;
            bedMoon.enabled = bed; clockLight.enabled = bed;
            Shader.SetGlobalColor("_XJAmbTop", bed ? TexKit.Hex("#2A3360") : TexKit.Hex("#2E3863"));
            Shader.SetGlobalColor("_XJAmbBot", bed ? TexKit.Hex("#15132A") : TexKit.Hex("#1A1730"));

            // 机位：竖屏时按横向宽度反推视角，宽屏时保持最小视角、两侧多露出来
            Vector3 pos = bed ? BedroomOrigin + camB : camK;
            Vector3 look = bed ? BedroomOrigin + lookB : lookK;
            float halfW = bed ? halfWB : halfWK;
            // 赢了以后镜头往右带一点、稍微拉开：小橘在碗右边埋头吃，竖屏里整只猫（连尾巴）都留在画面里
            // 12-09 第三轮：三花来了以后同样带开（三花的碗在左后方、小橘守在自己碗右边，两只都要在画面里）
            if (!bed && (phase == Phase.Eating || phase == Phase.ToBed || sAwake))
            {
                float k = Smooth(phase == Phase.Eating && !sAwake ? phaseT / 0.9f : 1f);
                if (sAwake) k = Smooth((simT - arriveT) / 1.0f);
                pos += new Vector3(0.45f * k, 0f, 0f); look += new Vector3(0.45f * k, 0f, 0f);
                halfW = Mathf.Lerp(halfW, Mathf.Max(halfW, 3.55f), k);
            }
            float dist = (look - pos).magnitude;
            float aspect = Mathf.Max(0.3f, cam.aspect);
            float vfov = 2f * Mathf.Atan(halfW / dist / aspect) * Mathf.Rad2Deg;
            cam.fieldOfView = Mathf.Clamp(vfov, bed ? 46f : 42f, 74f);
            float s = trauma * trauma;
            Quaternion rot = Quaternion.LookRotation(look - pos) * Quaternion.Euler(0, 0, (Mathf.PerlinNoise(simT * 18f, 7.3f) - 0.5f) * 7f * s);
            cam.transform.rotation = rot;
            cam.transform.position = pos + rot * new Vector3(Mathf.PerlinNoise(simT * 21f, 1.7f) - 0.5f, Mathf.PerlinNoise(3.1f, simT * 21f) - 0.5f, 0f) * 0.6f * s;

            // 袋子与胳膊
            bagPivot.position = BagPivot();
            bagPivot.rotation = Quaternion.Euler(0, 0, tilt + shakeTilt);
            Vector3 grip = bagPivot.TransformPoint(new Vector3(BagW * 0.5f + 0.1f, BagH * 0.12f, 0f));
            hand.position = grip; hand.rotation = bagPivot.rotation;
            Vector3 d = grip - Shoulder;
            arm.position = (Shoulder + grip) * 0.5f;
            arm.rotation = Quaternion.FromToRotation(Vector3.up, d);
            arm.localScale = new Vector3(0.62f, d.magnitude * 0.5f + 0.2f, 0.62f);

            // 小橘：埋头的那张（闻碗、吃、抢三花的碗）、站起来扒袋子的那张、站着的那张，同一时刻只画一张
            bool catShown = phase != Phase.End && !(phase == Phase.ToBed && phaseT >= 0.45f);
            bool headDown = !bed && (cat == CatMode.Sniff || (cat == CatMode.Eat && eatStage == 1) || cat == CatMode.Steal);
            bool pawUp = !bed && cat == CatMode.Paw;
            xiaoju.gameObject.SetActive(catShown && !headDown && !pawUp);
            xjEat.gameObject.SetActive(catShown && headDown);
            xjPaw.gameObject.SetActive(catShown && pawUp);
            xjWalkingView = false; xjBobView = 0f;
            if (bed)
            {
                float since = simT - headBiteT;
                float step = since < 0.5f ? Mathf.Sin(since / 0.5f * Mathf.PI) : 0f;
                // 12-09 第四轮：原来站在 (-1.85, 2.55) 脚陷在被子和被子折边里、身子右半出画（Alice：「开屏的猫咪脚脚就被埋在被子里」）；
                // 改成站在被子盖着的身子上（被面顶 y≈3.2），四只脚都在被面上、脸朝你
                xiaoju.transform.position = BedroomOrigin + bedCatPos + new Vector3(-0.35f * step, 0f, 0f);
                xiaoju.flip = false; xiaoju.roll = 0f;
                xiaoju.SetHead(since < 0.55f ? xjBite : xjLook);
                xiaoju.SetTint(TexKit.Hex("#C9D2FF"));
                // 12-09 第四轮：被面上加接触影（脚踩在被子上，不是悬着）
                xjBlob.gameObject.SetActive(true);
                xjBlob.position = xiaoju.transform.position + new Vector3(0.05f, 0.03f, 0.1f);
                eyeOpenR.SetActive(meows >= 2 && phase == Phase.Bedroom);
                eyeClosedR.SetActive(!eyeOpenR.activeSelf);
            }
            else
            {
                float bob = 0f, roll = 0f; Vector3 lean = Vector3.zero;
                bool walking = cat == CatMode.Approach || cat == CatMode.Return || (cat == CatMode.Eye && catT < eyeWalk) || (cat == CatMode.Eat && (eatStage == 0 || eatStage == 3))
                               || cat == CatMode.Home || cat == CatMode.Go || cat == CatMode.PawGo;
                bool rubbing = cat == CatMode.Rub || (cat == CatMode.Eat && eatStage == 4);
                if (rubbing) roll = Mathf.Sin(catT * 2.2f * Mathf.PI * 2f) * 5f;
                if (walking) bob = Mathf.Abs(Mathf.Sin(catT * Mathf.PI * 4f)) * 0.06f;
                xjWalkingView = walking && !headDown && !pawUp; xjBobView = bob;
                // 闻碗的预兆：到了碗边盯着碗、身子往碗那边探、头往下压；眼红（盯着三花的碗）同样往左探
                if (cat == CatMode.Eye && catT >= eyeWalk)
                {
                    float k = Smooth((catT - eyeWalk) / Mathf.Max(0.1f, catDur - eyeWalk));
                    lean = new Vector3(-0.08f * k, -0.05f * k, 0f); roll = 7f * k;
                }
                if (cat == CatMode.Envy) { float k = Smooth(catT / 0.5f); lean = new Vector3(-0.12f * k, 0f, 0.05f * k); roll = 5f * k; }
                if (cat == CatMode.Shoved) roll = (simT - headBiteT < 0.4f ? -8f : -3f);
                if (cat == CatMode.Fight) roll = Mathf.Sin(simT * 31f) * 14f;
                if (headDown)
                {
                    // 埋头：只在咬一口时往下点一下（嚼），身子不走不晃
                    float since = simT - chewT;
                    float chew = (cat == CatMode.Eat || cat == CatMode.Steal) && since < 0.22f ? Mathf.Sin(since / 0.22f * Mathf.PI) : 0f;
                    xjEat.transform.position = catPos + new Vector3(0f, -0.035f * chew, 0f);
                    xjEat.flip = false; xjEat.roll = 0f;
                    xjEat.SetTint(TexKit.Hex("#FFF1DE"));
                    xjEat.Face(cam);
                }
                if (pawUp)
                {
                    // 站起来扒：前爪一下一下往上够，身子跟着颠
                    float s2 = Mathf.Abs(Mathf.Sin(catT * Mathf.PI * 3.2f));
                    xjPaw.transform.position = catPos + new Vector3(0f, 0.05f * s2, 0f);
                    xjPaw.flip = false; xjPaw.roll = -4f + 7f * s2;
                    xjPaw.SetTint(TexKit.Hex("#FFF1DE"));
                    xjPaw.Face(cam);
                }
                // 站姿在碗边：往右让 StandOff，走过去的路上逐渐让开
                float so = 0f;
                if (cat == CatMode.Eye) so = catT < eyeWalk ? Smooth(catT / Mathf.Max(0.01f, eyeWalk)) : 1f;
                else if (cat == CatMode.Eat) so = eatStage == 0 ? Smooth(walkDur > 0f ? catT / walkDur : 1f) : (eatStage <= 2 ? 1f : 0f);
                else if (cat == CatMode.Return && lastSniff) so = 1f - Smooth(catDur > 0f ? catT / catDur : 1f);   // 闻完往回走：从让开的位置起步，前爪不踩进碗
                else if (cat == CatMode.Wait || cat == CatMode.Envy) so = 1f;
                else if (cat == CatMode.Home) so = Smooth(catDur > 0f ? catT / catDur : 1f);
                else if (cat == CatMode.Go || cat == CatMode.PawGo) so = Vector3.Distance(wA, XStation()) < 0.1f ? 1f - Smooth(catDur > 0f ? catT / catDur : 1f) : 0f;
                xiaoju.transform.position = catPos + StandOff * so + lean + new Vector3(0, bob, 0);
                xiaoju.flip = catFaceRight; xiaoju.roll = catFaceRight ? -roll : roll;
                Texture2D h = xjLook;
                if (rubbing || (cat == CatMode.Eat && eatStage == 2) || (Petting() && petWho == 1)) h = xjPurr;
                else if (cat == CatMode.Eye || cat == CatMode.Envy) h = xjLook;
                else if (simT - headBiteT < 0.5f || cat == CatMode.Fight) h = xjBite;
                else if (meow > 75f || cat == CatMode.Shoved) h = xjWarn;
                xiaoju.SetHead(h);
                xiaoju.SetTint(TexKit.Hex("#FFF1DE"));
                xjBlob.gameObject.SetActive(true);
                xjBlob.position = new Vector3(catPos.x + (headDown ? -0.25f : 0f), 0.03f, catPos.z + 0.1f);
            }
            if (xiaoju.gameObject.activeSelf) xiaoju.Face(cam);

            UpdateSanhuaView(bed);
            UpdateR4View(bed);   // 12-09 第四轮：走路、弓背、拍爪、扭打、伸懒腰换成动作帧

            // 钟
            SetClock(ClockText());

            // 刻度线：快满时变亮（两只碗各算各的）
            float fillK = Mathf.Clamp01(inBowl / (float)Mathf.Max(1, Rules.Target));
            fillMat.SetColor("_Emission", Color.Lerp(TexKit.Hex("#9C2F2A"), TexKit.Hex("#FF7A63"), fillK));
            sFillMat.SetColor("_Emission", Color.Lerp(TexKit.Hex("#9C2F2A"), TexKit.Hex("#FF7A63"), Mathf.Clamp01(FracS())));
            UpdatePetView();

            // 落地波纹：0.7 秒扩散变淡
            foreach (var r in rings)
            {
                float age = simT - r.birth;
                if (age < 0f || age > 0.7f) { if (r.r.enabled) r.r.enabled = false; continue; }
                r.r.enabled = true;
                float k = age / 0.7f;
                float size = 0.35f + (0.6f + 1.4f * r.strength) * Mathf.Sqrt(k);
                r.t.localScale = new Vector3(size, 1f, size);
                mpb.SetColor("_Color", new Color(1f, 0.93f, 0.8f, (1f - k) * 0.85f * r.strength));
                r.r.SetPropertyBlock(mpb);
            }

            UpdateAim();

            if (sfx != null) sfx.SetPurr(phase == Phase.Eating ? 1f : (Petting() && phase == Phase.Kitchen ? 0.8f : 0f));
            if (phase != Phase.Kitchen && sfx != null) sfx.SetRustle(0f);
        }
    }
}
