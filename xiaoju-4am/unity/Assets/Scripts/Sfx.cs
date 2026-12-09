using UnityEngine;

namespace XJ
{
    // 声音：猫叫和哈气用 lumao 的真猫录音（公有领域 / CC0），猫粮落地、碰碗、袋子沙沙、呼噜由代码合成
    public class Sfx : MonoBehaviour
    {
        AudioSource[] pool;
        int next;
        AudioSource rustle, purr;
        AudioClip[] floorTicks, bowlTicks;
        AudioClip meowAsk, meowCute, meowWake, meowBite, hiss, crunch, bonk;
        System.Random rnd = new System.Random(3);
        float tickBudget;   // 每秒最多 18 声落地声，免得糊成一片
        const int Rate = 22050;

        public void Init()
        {
            pool = new AudioSource[10];
            for (int i = 0; i < pool.Length; i++) { pool[i] = gameObject.AddComponent<AudioSource>(); pool[i].playOnAwake = false; pool[i].spatialBlend = 0f; }
            meowAsk = Resources.Load<AudioClip>("XJ/Sfx/meow-ask");
            meowCute = Resources.Load<AudioClip>("XJ/Sfx/meow-cute");
            meowWake = Resources.Load<AudioClip>("XJ/Sfx/meow-wake");
            meowBite = Resources.Load<AudioClip>("XJ/Sfx/meow-bite");
            hiss = Resources.Load<AudioClip>("XJ/Sfx/hiss");
            floorTicks = new AudioClip[3]; bowlTicks = new AudioClip[3];
            for (int i = 0; i < 3; i++) { floorTicks[i] = Tick("floor" + i, 900 + i * 260, 0.05f, 0.7f, i); bowlTicks[i] = Tick("bowl" + i, 2500 + i * 380, 0.16f, 0.25f, i + 10); }
            crunch = MakeCrunch(); bonk = Tick("bonk", 210, 0.14f, 0.45f, 21);
            rustle = gameObject.AddComponent<AudioSource>(); rustle.clip = Rustle(); rustle.loop = true; rustle.volume = 0; rustle.playOnAwake = false;
            purr = gameObject.AddComponent<AudioSource>(); purr.clip = Purr(); purr.loop = true; purr.volume = 0; purr.playOnAwake = false;
        }

        float R() { return (float)rnd.NextDouble(); }

        static AudioClip Make(string name, float[] data)
        {
            var c = AudioClip.Create(name, data.Length, 1, Rate, false);
            c.SetData(data, 0);
            return c;
        }

        // 一声「嗒」：衰减的正弦加一点噪声，noiseMix 越大越闷
        AudioClip Tick(string name, float freq, float len, float noiseMix, int seed)
        {
            int n = (int)(Rate * len); var d = new float[n]; var r = new System.Random(seed); float lp = 0;
            for (int i = 0; i < n; i++)
            {
                float t = i / (float)Rate;
                float env = Mathf.Exp(-t / (len * 0.18f));
                float noise = (float)r.NextDouble() * 2 - 1; lp += (noise - lp) * 0.35f;
                float tone = Mathf.Sin(2 * Mathf.PI * freq * t) * 0.6f + Mathf.Sin(2 * Mathf.PI * freq * 1.61f * t) * 0.3f;
                d[i] = (tone * (1 - noiseMix) + lp * noiseMix * 2.2f) * env * 0.8f;
            }
            return Make(name, d);
        }

        AudioClip Rustle()
        {
            int n = Rate; var d = new float[n]; var r = new System.Random(5); float hp = 0, prev = 0;
            for (int i = 0; i < n; i++)
            {
                float x = (float)r.NextDouble() * 2 - 1; hp = 0.82f * (hp + x - prev); prev = x;
                float grain = 0.5f + 0.5f * Mathf.Sin(i * 0.0021f) * Mathf.Sin(i * 0.00071f + 1.3f);
                d[i] = hp * 0.25f * (0.4f + 0.6f * grain * grain);
            }
            return Make("rustle", d);
        }

        // 嚼猫粮：0.2 秒里三下短促的高频碎响
        AudioClip MakeCrunch()
        {
            int n = (int)(Rate * 0.22f); var d = new float[n]; var r = new System.Random(17); float hp = 0, prev = 0;
            float[] at = { 0f, 0.07f, 0.15f };
            for (int i = 0; i < n; i++)
            {
                float t = i / (float)Rate, env = 0f;
                foreach (var a in at) if (t >= a) env += Mathf.Exp(-(t - a) / 0.012f);
                float x = (float)r.NextDouble() * 2 - 1; hp = 0.7f * (hp + x - prev); prev = x;
                d[i] = hp * env * 0.55f;
            }
            return Make("crunch", d);
        }

        AudioClip Purr()
        {
            int n = (int)(Rate * 1.2f); var d = new float[n]; var r = new System.Random(7); float lp = 0;
            for (int i = 0; i < n; i++)
            {
                float t = i / (float)Rate;
                float x = (float)r.NextDouble() * 2 - 1; lp += (x - lp) * 0.04f;
                float pulse = Mathf.Pow(0.5f + 0.5f * Mathf.Sin(2 * Mathf.PI * 25f * t), 3f);
                float breath = 0.6f + 0.4f * Mathf.Sin(2 * Mathf.PI * t / 1.2f);
                d[i] = lp * 3.2f * pulse * breath;
            }
            return Make("purr", d);
        }

        void Play(AudioClip c, float vol, float pitch)
        {
            if (c == null) return;
            var s = pool[next]; next = (next + 1) % pool.Length;
            s.pitch = pitch; s.volume = vol; s.clip = c; s.Play();
        }

        public void Update()
        {
            tickBudget = Mathf.Min(18f, tickBudget + Time.unscaledDeltaTime * 18f);
        }

        // 小橘叫：level 0..1，越高越凶
        public void Meow(float level, bool bedroom)
        {
            AudioClip c = bedroom ? meowCute : (level < 0.4f ? meowAsk : (level < 0.75f ? meowCute : (R() < 0.5f ? meowWake : meowBite)));
            Play(c, 0.45f + 0.5f * level, 0.94f + 0.12f * R());
        }

        public void Hiss() { Play(hiss, 1f, 0.97f + 0.06f * R()); }
        public void HissSoft() { Play(hiss, 0.5f, 1.08f + 0.08f * R()); }   // 12-09 第三轮：三花拍爪、刚摸过又摸时的短哈

        public void FloorTick(float speed, bool onMat)
        {
            if (tickBudget < 1f) return; tickBudget -= 1f;
            float v = Mathf.Clamp01(speed / 10f) * (onMat ? 0.35f : 0.9f);
            Play(floorTicks[rnd.Next(3)], v, (onMat ? 0.7f : 1f) * (0.92f + 0.16f * R()));
        }

        public void BowlTick(float speed)
        {
            if (tickBudget < 1f) return; tickBudget -= 1f;
            Play(bowlTicks[rnd.Next(3)], Mathf.Clamp01(speed / 10f) * 0.5f, 0.94f + 0.12f * R());
        }

        public void Crunch() { Play(crunch, 0.55f, 0.92f + 0.16f * R()); }
        public void Bonk() { Play(bonk, 0.8f, 0.94f + 0.12f * R()); }

        public void SetRustle(float flow01) { Loop(rustle, flow01 * 0.6f); }
        public void SetPurr(float v) { Loop(purr, v * 0.8f); }

        static void Loop(AudioSource s, float v)
        {
            s.volume = v;
            if (v > 0.01f && !s.isPlaying) s.Play();
            else if (v <= 0.01f && s.isPlaying) s.Stop();
        }

        public void StopLoops() { Loop(rustle, 0); Loop(purr, 0); }
    }
}
