namespace XJ
{
    // 自动驾驶：给测试和固定机位用，正常游玩不走这里。
    // good 精准：中等倾斜、按弹道预测对准碗、小橘来蹭或往碗边走（闻碗预兆）就停手
    // hand 手抖：同上但瞄准和倾斜带噪声、反应慢 0.35 秒、四成的蹭腿和闻碗没理会
    // reckless 莽撞：一直倒到最斜、瞄得马虎、从不停
    // slow 磨蹭：只敢细细地倒
    public class Autopilot
    {
        public readonly string mode;
        readonly System.Random r;
        float aimNoise, tiltNoise, nextAim, nextTilt, bias;
        int seenEvents = -1, seenSamples;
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
            bool hand = mode == "hand", reckless = mode == "reckless", slow = mode == "slow";
            if (t >= nextAim) { aimNoise = hand ? Gauss() * Rules.HandAimSd : (reckless ? Gauss() * 0.35f : 0f); nextAim = t + 0.8f; }
            if (t >= nextTilt) { tiltNoise = hand ? Gauss() * Rules.HandTiltSd : 0f; nextTilt = t + 0.6f; }

            int ev = g.rubs + g.sniffCount * 1000;
            if (ev != seenEvents)
            {
                seenEvents = ev;
                ignoreRub = reckless || (hand && r.NextDouble() < Rules.HandIgnore);
            }

            // 看见小橘来蹭、或起身往碗边走要闻碗：手抖档晚 0.35 秒才反应、它走开也晚 0.35 秒才回神
            bool busy;
            if (hand) busy = ((g.cat == CatMode.Approach || g.cat == CatMode.Eye) && g.catT >= Rules.HandDelay) || g.cat == CatMode.Rub || g.cat == CatMode.Sniff || (g.cat == CatMode.Return && g.catT < Rules.HandDelay);
            else busy = g.cat == CatMode.Approach || g.cat == CatMode.Rub || g.cat == CatMode.Eye || g.cat == CatMode.Sniff;
            if (busy && !ignoreRub) return;

            float want = reckless ? 118f : (slow ? 47f : (hand ? Rules.HandTilt : 78f));
            if (mode == "good" && g.meow > 80f) want = 90f;
            tilt = want + tiltNoise;

            // 按弹道预测对准碗，再用实际落点慢慢修偏
            if (g.landSamples != seenSamples)
            {
                int n = g.landSamples - seenSamples; seenSamples = g.landSamples;
                if (!reckless) bias -= g.landErr * 0.1f * n;
                if (bias > 1f) bias = 1f; if (bias < -1f) bias = -1f;
            }
            bagX = g.AimBagX(g.bowlPos.x + bias, tilt) + aimNoise;
            held = true;
        }
    }
}
