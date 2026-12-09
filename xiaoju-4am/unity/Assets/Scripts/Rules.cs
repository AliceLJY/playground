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
        // 12-09 第二轮（CC 提议、等 Alice 试玩确认）：小橘时不时绕到碗边把头伸进碗里闻。预兆＝它起身往碗边走、到了盯着碗，
        // 从起身到头伸进碗至少 SniffWarn 秒；头在碗里时占住碗口一圈（HeadR），这时倒下去的猫粮砸到它头上会弹出碗外
        public static float SniffFirst = 4f, SniffEveryMin = 6f, SniffEveryMax = 9f;
        public static float SniffWarn = 1.4f, SniffStare = 0.4f, SniffMin = 1.6f, SniffMax = 2.4f;
        public static float HeadR = 0.85f, HeadKick = 6f, HeadUp = 5f, HeadNoise = 7f;
        // 头被砸到的第一下：小橘吓一跳、把头从碗里抽出来、冲你大叫一声（一次性的大噪声），这一次闻碗就结束
        public static float StartleNoise = 65f;
        public static float CatRun = 4.5f;         // 小橘跑向碗的速度（单位/秒）
        // 赢了以后吃：每口间隔、吃几口、吃完打呼噜多久再切结局
        public static float EatEach = 0.28f, EatPurr = 1.4f; public static int EatCount = 14;
        public static float HandTilt = 95f, HandTiltSd = 18f, HandAimSd = 0.45f, HandIgnore = 0.4f, HandDelay = 0.35f;

        // 12-09 第三轮（Alice：「人和猫互动偏少，或者猫咪之间互动也少，比如争抢猫粮」；下面全是 CC 提议、等她试玩确认）
        // 三花：小橘碗里到 ArriveAt 粒就闻着味醒来；被吵醒（三花在睡条满）就提早来、带着火气来。来了以后地上多一只三花的碗（小一号）
        public static int ArriveAt = 30, TargetS = 36;
        public static float SBowlScale = 0.85f;
        public static float AngerBase = 15f, AngerWake = 0.5f, AngerMax = 70f;   // 进厨房时的火气 = 15 ＋ 当时三花被吵的程度 × 0.5
        // 火气（0–100，满了两只打起来、碗打翻，输）：没在抢时每秒消；有猫盯着别人的碗时每秒涨；一只占了另一只的碗时每秒涨得快；
        // 三花醒着时落地声和小橘叫声按 FightNoise 算进火气；三花拍一爪加 FightSwipe
        // 12-09 第四轮往回调（Alice：「难度还有点大的，两边的碗要兼顾」）：消退 1.5 → 2.0、被挤开时每秒 24 → 18
        public static float FightDecay = 2.0f, FightEnvy = 3f, FightShove = 18f, FightNoise = 0.5f, FightSwipe = 5f;   // 火气消得慢：一局里几回小摩擦会攒起来
        // 眼红：自己碗（按刻度算的比例）比对方少 EnvyGap 以上、对方碗里至少 EnvyMin 粒，就盯着对方的碗，EnvyWarn 秒后过去抢
        public static float EnvyGap = 0.2f, EnvyWarn = 1.2f; public static int EnvyMin = 5;   // 12-09 第四轮：盯 0.9 → 1.2 s
        public static float StealEach = 0.45f, StealMax = 4.5f;   // 抢着吃：每口间隔、最长赖多久
        // 摸头：手指点在猫身上。摸一下 PetDur 秒（这期间手腾不出来、不倒粮），之后 CalmDur 秒不眼红、不扒袋子；小橘叫声降 PetMeow；
        // 三花火气降 PetFight，但 PetAgain 秒内再摸她就哈你（火气加 PetHiss）——lumao 里三花「脾气大，摸几下就哈你」
        public static float PetDur = 0.9f, CalmDur = 4.5f, PetMeow = 12f, PetFight = 10f, PetAgain = 4f, PetHiss = 12f;
        // 扒袋子：小橘叫声到 PawAt（倒得太慢）就跑来站起来扒袋子，袋子抖得比蹭腿厉害；摸它一下就坐回去；叫声降到 PawStop 或扒满 PawMax 秒自己回去
        public static float PawAt = 72f, PawStop = 45f, PawMax = 6f, PawShake = 1.8f, PawSpread = 0.9f;
        // 12-09 第四轮（Alice：「打架和真实打架差太多了」「难度还有点大的，两边的碗要兼顾」）：
        // 火气分阶段的门槛：到 StageLow 盯着哈气、StageMid 弓背炸毛、StageHigh 前爪连拍，满了扑上去扭打；打完小橘以 FleeSpeed 跑开
        public static float StageLow = 30f, StageMid = 55f, StageHigh = 80f, FleeSpeed = 4.5f;
        // 三花醒来的预兆：闻着味醒来先在沙发上伸懒腰 ShWakeSmell 秒（被吵醒、被摸醒的带着气，ShWakeAngry 秒）再跳下来；
        // 她的碗在醒来 0.5 s 后就放下，伸懒腰这段可以先往她碗里倒。走到自己碗边后 EnvyGrace 秒内先闻自己的碗、不眼红
        public static float ShWakeSmell = 2.6f, ShWakeAngry = 1.3f, EnvyGrace = 1.5f;
        // 碗满了会溢出来：碗里比刻度多 OverX（小橘碗）/ OverS（三花碗）粒以后，再落进去的从碗边滚出去（算撒）
        public static int OverX = 8, OverS = 5;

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
                
                case "SniffFirst": SniffFirst = v; return true;
                case "SniffEveryMin": SniffEveryMin = v; return true;
                case "SniffEveryMax": SniffEveryMax = v; return true;
                case "SniffWarn": SniffWarn = v; return true;
                case "SniffStare": SniffStare = v; return true;
                case "SniffMin": SniffMin = v; return true;
                case "SniffMax": SniffMax = v; return true;
                case "HeadR": HeadR = v; return true;
                case "HeadKick": HeadKick = v; return true;
                case "HeadUp": HeadUp = v; return true;
                case "HeadNoise": HeadNoise = v; return true;
                case "StartleNoise": StartleNoise = v; return true;
                case "WakeLimit": WakeLimit = v; return true;
                case "HungryAfter": HungryAfter = v; return true;
                case "RubAngryAt": RubAngryAt = v; return true;
                case "ArriveAt": ArriveAt = (int)v; return true;
                case "TargetS": TargetS = (int)v; return true;
                case "AngerBase": AngerBase = v; return true;
                case "AngerWake": AngerWake = v; return true;
                case "AngerMax": AngerMax = v; return true;
                case "FightDecay": FightDecay = v; return true;
                case "FightEnvy": FightEnvy = v; return true;
                case "FightShove": FightShove = v; return true;
                case "FightNoise": FightNoise = v; return true;
                case "FightSwipe": FightSwipe = v; return true;
                case "EnvyGap": EnvyGap = v; return true;
                case "EnvyWarn": EnvyWarn = v; return true;
                case "EnvyMin": EnvyMin = (int)v; return true;
                case "StealEach": StealEach = v; return true;
                case "StealMax": StealMax = v; return true;
                case "PetDur": PetDur = v; return true;
                case "CalmDur": CalmDur = v; return true;
                case "PetMeow": PetMeow = v; return true;
                case "PetFight": PetFight = v; return true;
                case "PetAgain": PetAgain = v; return true;
                case "PetHiss": PetHiss = v; return true;
                case "PawAt": PawAt = v; return true;
                case "PawStop": PawStop = v; return true;
                case "PawMax": PawMax = v; return true;
                case "PawShake": PawShake = v; return true;
                case "PawSpread": PawSpread = v; return true;
                case "StageLow": StageLow = v; return true;
                case "StageMid": StageMid = v; return true;
                case "StageHigh": StageHigh = v; return true;
                case "FleeSpeed": FleeSpeed = v; return true;
                case "ShWakeSmell": ShWakeSmell = v; return true;
                case "ShWakeAngry": ShWakeAngry = v; return true;
                case "EnvyGrace": EnvyGrace = v; return true;
                case "OverX": OverX = (int)v; return true;
                case "OverS": OverS = (int)v; return true;
            }
            return false;
        }
    }
}
