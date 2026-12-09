namespace XJ
{
    // 自动驾驶：给测试和固定机位用，正常游玩不走这里。
    // good 精准：中等倾斜、按弹道预测对准碗、小橘来蹭或往碗边走（闻碗预兆）就停手；
    //            12-09 第三轮：三花来了以后往「按刻度算更空」的那只碗倒，有猫扒袋子、去抢或正在抢就摸它，有猫眼红而它的碗差得多也先摸
    // hand 手抖：同上但瞄准和倾斜带噪声、反应慢 0.35 秒、四成的事件没理会
    // reckless 莽撞：一直倒到最斜、瞄得马虎、从不停、从不摸猫
    // slow 磨蹭：只敢细细地倒、从不摸猫
    // xonly / sonly（只给测试和机位用）：三花来了以后只往小橘的碗 / 只往三花的碗倒，瞄得准，从不摸猫——用来稳定复现两只抢碗
    public class Autopilot
    {
        public readonly string mode;
        readonly System.Random r;
        float aimNoise, tiltNoise, nextAim, nextTilt, bias;
        int seenEvents = -1, seenSamples, lastTarget;
        bool ignoreRub;

        public Autopilot(string mode, int seed)
        {
            this.mode = mode;
            r = new System.Random(seed * 7919 + mode.Length * 31);
        }

        float Gauss()
        {
            double u1 = 1.0 - r.NextDouble(), u2 = r.NextDouble();
            return (float)(System.Math.Sqrt(-2.0 * System.Math.Log(u1)) * System.Math.Cos(2.0 * System.Math.PI * u2));
        }

        public void Drive(Game g, float dt, out bool held, out float bagX, out float tilt)
        {
            held = false; bagX = g.bagXTarget; tilt = 0f;
            if (g.phase == Phase.Bedroom)
            {
                if (g.phaseT >= 1.6f) g.Wake();
                return;
            }
            if (g.phase != Phase.Kitchen) return;

            float t = g.simT;
            bool hand = mode == "hand", reckless = mode == "reckless", slow = mode == "slow", good = mode == "good";
            bool xonly = mode == "xonly", sonly = mode == "sonly";
            if (t >= nextAim) { aimNoise = hand ? Gauss() * Rules.HandAimSd : (reckless ? Gauss() * 0.35f : 0f); nextAim = t + 0.8f; }
            if (t >= nextTilt) { tiltNoise = hand ? Gauss() * Rules.HandTiltSd : 0f; nextTilt = t + 0.6f; }

            int ev = g.rubs + g.sniffCount * 1000 + g.paws * 7 + g.stealsSh * 13 + g.stealsXj * 17 + (g.sAwake ? 100000 : 0)
                     + (g.sh == ShMode.Envy ? 31 : 0) + (g.cat == CatMode.Envy ? 37 : 0);
            if (ev != seenEvents)
            {
                seenEvents = ev;
                ignoreRub = reckless || xonly || sonly || (hand && r.NextDouble() < Rules.HandIgnore);
            }

            // 摸猫（精准、手抖）：反应时间精准 0.2 s、手抖 HandDelay
            if ((good || hand) && !ignoreRub && g.CanPet())
            {
                float react = hand ? Rules.HandDelay : 0.2f;
                int who = 0;
                if ((g.cat == CatMode.Paw || g.cat == CatMode.PawGo) && g.catT >= react) who = 1;
                else if ((g.cat == CatMode.Go || g.cat == CatMode.Steal) && g.catT >= react) who = 1;
                else if ((g.sh == ShMode.Go || g.sh == ShMode.Steal) && g.shT >= react) who = 2;
                else if (g.sh == ShMode.Envy && g.shT >= react && g.NeedS() > 6 && g.FracS() + 0.12f < g.FracX()) who = 2;
                else if (g.cat == CatMode.Envy && g.catT >= react && g.NeedX() > 6 && g.FracX() + 0.12f < g.FracS()) who = 1;
                if (who != 0) { g.Pet(who); return; }
            }
            if (g.Petting()) return;

            // 看见小橘来蹭、或起身往碗边走要闻碗：手抖档晚 0.35 秒才反应、它走开也晚 0.35 秒才回神
            bool busy;
            if (hand) busy = ((g.cat == CatMode.Approach || g.cat == CatMode.Eye) && g.catT >= Rules.HandDelay) || g.cat == CatMode.Rub || g.cat == CatMode.Sniff || (g.cat == CatMode.Return && g.catT < Rules.HandDelay);
            else busy = g.cat == CatMode.Approach || g.cat == CatMode.Rub || g.cat == CatMode.Eye || g.cat == CatMode.Sniff;
            if (busy && !ignoreRub) return;

            // 往哪只碗倒：三花的碗放好以后，按刻度算哪只更空就倒哪只（差不多时不来回换）；有猫眼红就先补它的碗
            int target = 0;
            if (g.SBowlReady())
            {
                if (xonly) target = 0;
                else if (sonly) target = 1;
                else
                {
                    float fx = g.FracX(), fs = g.FracS();
                    if (g.inBowl >= Rules.Target) target = 1;
                    else if (g.sIn >= Rules.TargetS) target = 0;
                    else target = fs < fx - 0.06f ? 1 : (fx < fs - 0.06f ? 0 : lastTarget);
                    if (g.sh == ShMode.Envy && g.sIn < Rules.TargetS) target = 1;
                    if (g.cat == CatMode.Envy && g.inBowl < Rules.Target) target = 0;
                }
            }
            lastTarget = target;

            float want = reckless ? 118f : (slow ? 47f : (hand ? Rules.HandTilt : 78f));
            if ((good || xonly || sonly) && g.meow > 80f) want = 90f;
            tilt = want + tiltNoise;

            // 按弹道预测对准碗，再用实际落点慢慢修偏
            if (g.landSamples != seenSamples)
            {
                int n = g.landSamples - seenSamples; seenSamples = g.landSamples;
                if (!reckless) bias -= g.landErr * 0.1f * n;
                if (bias > 1f) bias = 1f; if (bias < -1f) bias = -1f;
            }
            float tx = target == 1 ? g.sBowlPos.x : g.bowlPos.x;
            bagX = g.AimBagX(tx + bias, tilt) + aimNoise;
            // 换碗时袋子还在半路就先立着，别边挪边倒（莽撞档照倒）
            if (!reckless && System.Math.Abs(g.bagX - bagX) > 0.45f) tilt = 0f;
            held = true;
        }
    }
}
