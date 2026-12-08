using System;
using System.Globalization;

namespace XJ
{
    // 规则数值：纯逻辑，不依赖场景。网页里可以用 cmd('set:名字=值') 临时改，调好再写回这里。
    public static class Rules
    {
        public static int Target = 60;            // 碗里多少粒算倒够
        public static float MeowStart = 35f;       // 进厨房时小橘叫声
        public static float MeowGrow = 6f;         // 叫声每秒涨
        public static float MeowHungry = 4f;       // 超过 HungryAfter 秒没有粮进碗，再额外涨
        public static float HungryAfter = 3f;
        public static float MeowPerKibble = 3.0f;  // 每粒进碗叫声降
        public static float WakeDecay = 4f;        // 三花噪声每秒消退
        public static float WakeLimit = 100f;
        public static float DrowsyAt = 65f;
        public static float SpillFirst = 5.5f;     // 第一次落地的噪声（参考速度下）
        public static float SpillBounce = 0.6f;    // 之后每次弹跳
        public static float RefImpact = 8f;        // 参考撞击速度（单位/秒）
        public static float MatSoft = 0.35f;       // 落在餐垫上的噪声倍数
        public static float TiltStart = 38f;       // 倾斜多少度开始出粮
        public static float TiltMax = 125f;
        public static float FlowMin = 1f;          // 每秒粒数
        public static float FlowMax = 8f;
        public static float ClumpTilt = 100f;      // 超过这个倾斜可能一坨倒出来
        public static float ClumpChance = 0.6f;    // 每秒概率
        public static float RubEveryMin = 6f, RubEveryMax = 10f;
        public static float RubEveryAngryMin = 4f, RubEveryAngryMax = 6f;
        public static float RubAngryAt = 70f;
        public static float RubApproach = 1f, RubMin = 1.5f, RubMax = 2.5f, RubReturn = 0.8f;
        public static float ShakeAmp = 0.25f, ShakeTilt = 15f;
        public static float Gravity = -55f;
        public static float ExitSpeed = 1.0f, ExitSpeedTilt = 1.6f;
        public static float SpreadBase = 0.15f, SpreadK = 4f, SpreadPow = 3f;   // 出口横向速度标准差 = base + K·k^pow
        public static float BowlBounce = 0.15f, KibbleBounce = 0.3f, FloorBounce = 0.12f;
        public static float KibbleDrag = 0.6f, FloorFriction = 0.7f;
        // 拖动手感（12-08 试玩「有点难倒准盘子」后）：横向灵敏度 0.6（手指挪 100 px，袋子挪的距离是原来的六成）；拉到底的距离占屏高 20%
        public static float DragSens = 0.6f, TiltDragFrac = 0.20f;   // 空气阻力与地板摩擦：撒出去的猫粮滚多远
        // 自动驾驶「手抖」档的人设（只给测试用）：想倒多斜、倾斜抖多少、瞄准抖多少、多少比例的蹭腿没理会
        public static float HandTilt = 95f, HandTiltSd = 18f, HandAimSd = 0.45f, HandIgnore = 0.4f, HandDelay = 0.35f;

        public static float Clamp01(float v) { return v < 0f ? 0f : (v > 1f ? 1f : v); }
        public static float Lerp(float a, float b, float t) { return a + (b - a) * Clamp01(t); }

        public static float FlowRate(float tiltDeg)
        {
            if (tiltDeg < TiltStart) return 0f;
            float k = Clamp01((tiltDeg - TiltStart) / (TiltMax - TiltStart));
            return FlowMin + (FlowMax - FlowMin) * (float)Math.Pow(k, 1.3);
        }

        // 出口横向速度的标准差：倒得越猛撒得越开
        public static float Spread(float tiltDeg)
        {
            float k = Clamp01((tiltDeg - TiltStart) / (TiltMax - TiltStart));
            return SpreadBase + SpreadK * (float)Math.Pow(k, SpreadPow);
        }

        public static float MeowInterval(float meow) { return Lerp(3.2f, 0.9f, meow / 100f); }

        public static float MeowNoise(float meow)
        {
            float m = Clamp01(meow / 100f);
            return 0.5f + 7.5f * m * m;
        }

        public static float ImpactNoise(float speed, int nth, bool onMat)
        {
            float k = speed / RefImpact;
            if (k < 0.25f) k = 0.25f;
            if (k > 1.5f) k = 1.5f;
            float n = (nth == 0 ? SpillFirst : SpillBounce) * k;
            return onMat ? n * MatSoft : n;
        }

        public static float RubInterval(float meow, float r01)
        {
            return meow >= RubAngryAt ? Lerp(RubEveryAngryMin, RubEveryAngryMax, r01) : Lerp(RubEveryMin, RubEveryMax, r01);
        }

        // 小橘叫声一步：dt 秒内有 gained 粒新进碗，hungry 表示已经超过 HungryAfter 秒没进粮
        public static float StepMeow(float meow, float dt, int gained, bool hungry)
        {
            meow += (MeowGrow + (hungry ? MeowHungry : 0f)) * dt - gained * MeowPerKibble;
            return meow < 0f ? 0f : (meow > 100f ? 100f : meow);
        }

        public static bool Set(string name, string value)
        {
            float v;
            if (!float.TryParse(value, NumberStyles.Float, CultureInfo.InvariantCulture, out v)) return false;
            switch (name)
            {
                case "Target": Target = (int)v; return true;
                case "MeowStart": MeowStart = v; return true;
                case "MeowGrow": MeowGrow = v; return true;
                case "MeowHungry": MeowHungry = v; return true;
                case "MeowPerKibble": MeowPerKibble = v; return true;
                case "WakeDecay": WakeDecay = v; return true;
                case "SpillFirst": SpillFirst = v; return true;
                case "SpillBounce": SpillBounce = v; return true;
                case "MatSoft": MatSoft = v; return true;
                case "TiltStart": TiltStart = v; return true;
                case "FlowMin": FlowMin = v; return true;
                case "FlowMax": FlowMax = v; return true;
                case "ClumpChance": ClumpChance = v; return true;
                case "ShakeAmp": ShakeAmp = v; return true;
                case "ShakeTilt": ShakeTilt = v; return true;
                case "Gravity": Gravity = v; return true;
                case "ExitSpeed": ExitSpeed = v; return true;
                case "ExitSpeedTilt": ExitSpeedTilt = v; return true;
                case "RubEveryMin": RubEveryMin = v; return true;
                case "RubEveryMax": RubEveryMax = v; return true;
                case "SpreadBase": SpreadBase = v; return true;
                case "HandTilt": HandTilt = v; return true;
                case "HandTiltSd": HandTiltSd = v; return true;
                case "HandAimSd": HandAimSd = v; return true;
                case "HandIgnore": HandIgnore = v; return true;
                case "HandDelay": HandDelay = v; return true;
                case "SpreadK": SpreadK = v; return true;
                case "SpreadPow": SpreadPow = v; return true;
                case "BowlBounce": BowlBounce = v; return true;
                case "KibbleBounce": KibbleBounce = v; return true;
                case "FloorBounce": FloorBounce = v; return true;
                case "KibbleDrag": KibbleDrag = v; return true;
                case "DragSens": DragSens = v; return true;
                case "TiltDragFrac": TiltDragFrac = v; return true;
                case "FloorFriction": FloorFriction = v; return true;
                
                case "HungryAfter": HungryAfter = v; return true;
                case "RubAngryAt": RubAngryAt = v; return true;
            }
            return false;
        }
    }
}
