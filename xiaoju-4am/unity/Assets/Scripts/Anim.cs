using UnityEngine;

namespace XJ
{
    // 12-09 第四轮：一条动作（走路、弓背哈气、拍爪、扭打、伸懒腰）。帧来自 Grok 图生视频、video2dsprite 抠图对位，
    // art-r4/pack4.py 打成图集：颜色 JPEG（XJ/Anim/<名>-rgb.bytes）、透明度灰度 PNG（<名>-a.bytes）、说明 <名>.json。
    // 不走 Unity 的贴图导入：导入后的贴图在网页包里是不压缩的 RGBA，几十帧就把包撑爆；JPEG 在运行时解码
    [System.Serializable]
    public class Anim
    {
        public string name; public int count, cols, rows, cellW, cellH, pad, atlasW, atlasH;
        public float fps; public string loop; public int loopFrom;
        public float worldW, floorV, pivotU, headU, headV, stride;
        public float[] extU0, extU1;   // 每一格猫身不透明区的左右边（u），量出画用
        [System.NonSerialized] public Texture2D rgb, alpha;

        public static Anim Load(string name)
        {
            var meta = Resources.Load<TextAsset>("XJ/Anim/" + name);
            var rgbB = Resources.Load<TextAsset>("XJ/Anim/" + name + "-rgb");
            var aB = Resources.Load<TextAsset>("XJ/Anim/" + name + "-a");
            if (meta == null || rgbB == null || aB == null) { Debug.LogError("[XJ] 缺动作 " + name); return null; }
            var a = JsonUtility.FromJson<Anim>(meta.text);
            a.rgb = new Texture2D(2, 2, TextureFormat.RGB24, false, false);
            a.rgb.LoadImage(rgbB.bytes, true);
            a.rgb.wrapMode = TextureWrapMode.Clamp; a.rgb.filterMode = FilterMode.Bilinear; a.rgb.name = name + "-rgb";
            // 透明度：先解成临时贴图，取 r 通道放进单通道贴图（省显存），临时的扔掉
            var tmp = new Texture2D(2, 2, TextureFormat.RGBA32, false, true);
            tmp.LoadImage(aB.bytes, false);
            var px = tmp.GetPixels32();
            var r8 = new byte[px.Length];
            for (int i = 0; i < px.Length; i++) r8[i] = px[i].r;
            a.alpha = new Texture2D(tmp.width, tmp.height, TextureFormat.R8, false, true);
            a.alpha.LoadRawTextureData(r8);
            a.alpha.wrapMode = TextureWrapMode.Clamp; a.alpha.filterMode = FilterMode.Bilinear; a.alpha.name = name + "-a";
            a.alpha.Apply(false, true);
            Object.Destroy(tmp);
            return a;
        }

        // 静态猫图：颜色 JPEG＋透明度灰度 PNG 合成一张带 mipmap 的 RGBA（和原来导入的贴图一样：sRGB、双线性、夹边）；
        // 遮罩图（-masks）是数据不是颜色，按线性读，原样 PNG。原来是 Unity 导入的 PNG，网页包里是不压缩的 RGBA 加 mipmap，19 张占了两兆多
        public static Texture2D LoadStatic(string n)
        {
            Texture2D o;
            if (n.EndsWith("-masks"))
            {
                var mb = Resources.Load<TextAsset>("XJ/CatsB/" + n);
                if (mb == null) { Debug.LogError("[XJ] 缺猫图 " + n); return null; }
                o = new Texture2D(2, 2, TextureFormat.RGBA32, true, true);
                o.LoadImage(mb.bytes, false);
            }
            else
            {
                var rb = Resources.Load<TextAsset>("XJ/CatsB/" + n + "-rgb");
                var ab = Resources.Load<TextAsset>("XJ/CatsB/" + n + "-a");
                if (rb == null || ab == null) { Debug.LogError("[XJ] 缺猫图 " + n); return null; }
                var t = new Texture2D(2, 2, TextureFormat.RGB24, false, false); t.LoadImage(rb.bytes, false);
                var ta = new Texture2D(2, 2, TextureFormat.RGBA32, false, true); ta.LoadImage(ab.bytes, false);
                var c = t.GetPixels32(); var a = ta.GetPixels32();
                for (int i = 0; i < c.Length && i < a.Length; i++) c[i].a = a[i].r;
                o = new Texture2D(t.width, t.height, TextureFormat.RGBA32, true, false);
                o.SetPixels32(c);
                Object.Destroy(t); Object.Destroy(ta);
            }
            o.name = n; o.wrapMode = TextureWrapMode.Clamp; o.filterMode = FilterMode.Bilinear; o.anisoLevel = 1;
            o.Apply(true, true);
            return o;
        }

        // 播放到 t 秒时是第几格：loop 循环；pingpong 从 loopFrom 起来回；once 播完停在最后一格
        public int FrameAt(float t)
        {
            int n = Mathf.Max(1, count);
            int f = Mathf.FloorToInt(Mathf.Max(0f, t) * fps);
            if (loop == "once") return Mathf.Min(f, n - 1);
            if (loop == "pingpong")
            {
                if (f < loopFrom) return f;
                int m = n - loopFrom; if (m <= 1) return n - 1;
                int k = (f - loopFrom) % (2 * m - 2);
                return loopFrom + (k < m ? k : 2 * m - 2 - k);
            }
            return f % n;
        }

        public float Duration() { return count / Mathf.Max(1f, fps); }
    }
}
