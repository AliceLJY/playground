using UnityEngine;

namespace XJ
{
    // 代码画的贴图：木地板、格子布、猫粮袋图案、波纹圈、软阴影
    public static class TexKit
    {
        static Texture2D New(int w, int h, bool mip = true, bool linear = false)
        {
            var t = new Texture2D(w, h, TextureFormat.RGBA32, mip, linear);
            t.wrapMode = TextureWrapMode.Repeat;
            t.filterMode = FilterMode.Bilinear;
            t.anisoLevel = 2;
            return t;
        }

        static float Hash(int x, int y, int s)
        {
            unchecked
            {
                int h = x * 374761393 + y * 668265263 + s * 1442695041;
                h = (h ^ (h >> 13)) * 1274126177;
                return ((h ^ (h >> 16)) & 0xffff) / 65535f;
            }
        }

        static float Noise(float x, float y, int s)
        {
            int ix = Mathf.FloorToInt(x), iy = Mathf.FloorToInt(y);
            float fx = x - ix, fy = y - iy;
            fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
            float a = Hash(ix, iy, s), b = Hash(ix + 1, iy, s), c = Hash(ix, iy + 1, s), d = Hash(ix + 1, iy + 1, s);
            return Mathf.Lerp(Mathf.Lerp(a, b, fx), Mathf.Lerp(c, d, fx), fy);
        }

        public static Color Hex(string hex)
        {
            Color c; ColorUtility.TryParseHtmlString(hex, out c); return c;
        }

        // 木地板：4 条板，板缝、错开的接缝、木纹
        public static Texture2D Planks(Color baseCol, int seed)
        {
            int W = 256, H = 256, planks = 4;
            var t = New(W, H);
            var px = new Color32[W * H];
            float[] shade = new float[planks]; int[] joint = new int[planks];
            for (int p = 0; p < planks; p++) { shade[p] = 0.82f + 0.3f * Hash(p, 1, seed); joint[p] = (int)(Hash(p, 2, seed) * W); }
            for (int y = 0; y < H; y++)
            {
                int p = y * planks / H; int yy = y % (H / planks);
                for (int x = 0; x < W; x++)
                {
                    float grain = Noise(x * 0.02f + p * 7f, yy * 0.35f, seed) * 0.6f + Noise(x * 0.11f, yy * 1.3f + p * 3f, seed + 1) * 0.4f;
                    float k = shade[p] * (0.86f + 0.22f * grain);
                    if (yy < 2) k *= 0.45f;
                    int dx = Mathf.Abs(x - joint[p]);
                    if (dx < 2 || dx > W - 2) k *= 0.5f;
                    Color c = baseCol * k; c.a = 1;
                    px[y * W + x] = c;
                }
            }
            t.SetPixels32(px); t.Apply(true);
            return t;
        }

        // 格子布（睡衣、被子）
        public static Texture2D Plaid(Color a, Color b, Color line, int cells)
        {
            int N = 128; var t = New(N, N);
            var px = new Color32[N * N];
            int cell = N / cells;
            for (int y = 0; y < N; y++)
                for (int x = 0; x < N; x++)
                {
                    bool sx = (x / (cell / 2)) % 2 == 0, sy = (y / (cell / 2)) % 2 == 0;
                    Color c = (sx && sy) ? Color.Lerp(a, b, 0.6f) : (sx || sy ? Color.Lerp(a, b, 0.3f) : a);
                    if (x % cell == 0 || y % cell == 0) c = Color.Lerp(c, line, 0.7f);
                    c.a = 1; px[y * N + x] = c;
                }
            t.SetPixels32(px); t.Apply(true);
            return t;
        }

        // 猫粮袋正面：红底、黄色横带、一条鱼和一个猫头
        public static Texture2D BagPrint()
        {
            int W = 128, H = 192; var t = New(W, H);
            t.wrapMode = TextureWrapMode.Clamp;
            var px = new Color32[W * H];
            Color red = Hex("#D9573B"), yellow = Hex("#F6D77A"), cream = Hex("#FFF4DC"), dark = Hex("#6A2418");
            for (int y = 0; y < H; y++)
                for (int x = 0; x < W; x++)
                {
                    float u = x / (float)W, v = y / (float)H;
                    Color c = red * (0.92f + 0.08f * Noise(x * 0.1f, y * 0.1f, 5));
                    if (v > 0.55f && v < 0.72f) c = yellow;
                    // 猫头：圆脸加两只三角耳
                    float cx = u - 0.5f, cy = (v - 0.36f) * 1.5f;
                    float r = Mathf.Sqrt(cx * cx + cy * cy);
                    bool ear = (v > 0.42f && v < 0.56f) && (Mathf.Abs(Mathf.Abs(cx) - 0.2f) < (0.56f - v) * 0.9f);
                    if (r < 0.24f || ear) c = cream;
                    if (r < 0.24f)
                    {
                        if (Mathf.Abs(Mathf.Abs(cx) - 0.09f) < 0.025f && Mathf.Abs(cy - 0.04f) < 0.04f) c = dark;
                        if (Mathf.Abs(cx) < 0.03f && Mathf.Abs(cy + 0.04f) < 0.02f) c = Hex("#E98AA0");
                    }
                    // 小鱼在黄带上
                    float fx = (u - 0.45f) / 0.22f, fy = (v - 0.635f) / 0.06f;
                    if (fx * fx + fy * fy < 1f) c = Hex("#4D74B8");
                    if (u > 0.64f && u < 0.76f && Mathf.Abs(v - 0.635f) < (u - 0.64f) * 0.6f) c = Hex("#4D74B8");
                    if (v > 0.93f) c = Color.Lerp(c, dark, 0.35f);
                    c.a = 1; px[y * W + x] = c;
                }
            t.SetPixels32(px); t.Apply(true);
            return t;
        }

        // 波纹：一圈软边的环（白色，透明度在环上）
        public static Texture2D Ring()
        {
            int N = 128; var t = New(N, N, true, true); t.wrapMode = TextureWrapMode.Clamp;
            var px = new Color32[N * N];
            for (int y = 0; y < N; y++)
                for (int x = 0; x < N; x++)
                {
                    float dx = (x + 0.5f) / N * 2 - 1, dy = (y + 0.5f) / N * 2 - 1;
                    float r = Mathf.Sqrt(dx * dx + dy * dy);
                    float a = Mathf.Clamp01(1f - Mathf.Abs(r - 0.82f) / 0.1f);
                    px[y * N + x] = new Color(1, 1, 1, a * a);
                }
            t.SetPixels32(px); t.Apply(true);
            return t;
        }

        // 落点圈：外圈实线、圈内淡淡填一层、中心一个点（白色，颜色由材质给）
        public static Texture2D AimRing()
        {
            int N = 128; var t = New(N, N, true, true); t.wrapMode = TextureWrapMode.Clamp;
            var px = new Color32[N * N];
            for (int y = 0; y < N; y++)
                for (int x = 0; x < N; x++)
                {
                    float dx = (x + 0.5f) / N * 2 - 1, dy = (y + 0.5f) / N * 2 - 1;
                    float r = Mathf.Sqrt(dx * dx + dy * dy);
                    float ring = Mathf.Clamp01(1f - Mathf.Abs(r - 0.88f) / 0.07f);
                    float fill = r < 0.88f ? 0.2f : 0f;
                    float dot = Mathf.Clamp01(1f - r / 0.12f);
                    px[y * N + x] = new Color(1, 1, 1, Mathf.Clamp01(Mathf.Max(ring, Mathf.Max(fill, dot))));
                }
            t.SetPixels32(px); t.Apply(true);
            return t;
        }

        // 软阴影：中间黑、边缘透明
        public static Texture2D Blob()
        {
            int N = 64; var t = New(N, N, true, true); t.wrapMode = TextureWrapMode.Clamp;
            var px = new Color32[N * N];
            for (int y = 0; y < N; y++)
                for (int x = 0; x < N; x++)
                {
                    float dx = (x + 0.5f) / N * 2 - 1, dy = (y + 0.5f) / N * 2 - 1;
                    float r = Mathf.Sqrt(dx * dx + dy * dy);
                    float a = Mathf.Clamp01(1f - r); a = a * a * (3 - 2 * a);
                    px[y * N + x] = new Color(0, 0, 0, a);
                }
            t.SetPixels32(px); t.Apply(true);
            return t;
        }

        // 月亮窗外的夜空：上深下浅，加几颗星
        public static Texture2D NightSky()
        {
            int W = 64, H = 96; var t = New(W, H); t.wrapMode = TextureWrapMode.Clamp;
            var px = new Color32[W * H];
            Color top = Hex("#141C3D"), bot = Hex("#34488A");
            for (int y = 0; y < H; y++)
                for (int x = 0; x < W; x++)
                {
                    Color c = Color.Lerp(bot, top, y / (float)H);
                    if (Hash(x, y, 9) > 0.992f) c = Hex("#DDE4FF");
                    c.a = 1; px[y * W + x] = c;
                }
            t.SetPixels32(px); t.Apply(true);
            return t;
        }
    }
}
