using System.Collections.Generic;
using UnityEngine;

namespace XJ
{
    // 程序生成的网格：圆角盒、车床旋转体（碗）、猫粮小块、虚线圈、朝镜头的卡片
    public static class MeshKit
    {
        static void AddQuad(List<int> tris, List<Vector3> v, int a, int b, int c, int d, Vector3 want)
        {
            Vector3 n = Vector3.Cross(v[b] - v[a], v[c] - v[a]);
            if (n.sqrMagnitude < 1e-14f) n = Vector3.Cross(v[c] - v[a], v[d] - v[a]);
            if (Vector3.Dot(n, want) >= 0f) { tris.Add(a); tris.Add(b); tris.Add(c); tris.Add(a); tris.Add(c); tris.Add(d); }
            else { tris.Add(a); tris.Add(c); tris.Add(b); tris.Add(a); tris.Add(d); tris.Add(c); }
        }

        static List<float> Axis(float h, float r, int k, int m)
        {
            float inner = h - r;
            var list = new List<float>();
            for (int i = 0; i < k; i++) list.Add(-inner - r * Mathf.Tan(Mathf.Deg2Rad * 45f * (1f - i / (float)k)));
            for (int j = 0; j <= m; j++) list.Add(-inner + 2f * inner * j / m);
            for (int i = k - 1; i >= 0; i--) list.Add(inner + r * Mathf.Tan(Mathf.Deg2Rad * 45f * (1f - i / (float)k)));
            return list;
        }

        public static Mesh RoundedBox(Vector3 size, float r, int k = 3, int m = 2)
        {
            Vector3 h = size * 0.5f;
            r = Mathf.Clamp(r, 0.001f, Mathf.Min(h.x, Mathf.Min(h.y, h.z)) - 0.001f);
            Vector3 inner = h - Vector3.one * r;
            var verts = new List<Vector3>(); var norms = new List<Vector3>(); var uvs = new List<Vector2>(); var tris = new List<int>();
            Vector3[] fn = { Vector3.right, Vector3.left, Vector3.up, Vector3.down, Vector3.forward, Vector3.back };
            foreach (var n in fn)
            {
                Vector3 u = Mathf.Abs(n.y) > 0.5f ? Vector3.right : Vector3.up;
                Vector3 w = Vector3.Cross(n, u);
                float hu = Mathf.Abs(Vector3.Dot(h, u)), hw = Mathf.Abs(Vector3.Dot(h, w)), hn = Mathf.Abs(Vector3.Dot(h, n));
                var au = Axis(hu, r, k, m); var aw = Axis(hw, r, k, m);
                int cu = au.Count, cw = aw.Count, start = verts.Count;
                for (int i = 0; i < cu; i++)
                    for (int j = 0; j < cw; j++)
                    {
                        Vector3 p = n * hn + u * au[i] + w * aw[j];
                        Vector3 c = new Vector3(Mathf.Clamp(p.x, -inner.x, inner.x), Mathf.Clamp(p.y, -inner.y, inner.y), Mathf.Clamp(p.z, -inner.z, inner.z));
                        Vector3 d = p - c;
                        Vector3 nn = d.sqrMagnitude > 1e-12f ? d.normalized : n;
                        verts.Add(c + nn * r); norms.Add(nn);
                        float uu, vv;
                        if (Mathf.Abs(n.y) > 0.5f) { uu = p.x / (2f * h.x) + 0.5f; vv = p.z / (2f * h.z) + 0.5f; }
                        else if (Mathf.Abs(n.x) > 0.5f) { uu = p.z / (2f * h.z) + 0.5f; vv = p.y / (2f * h.y) + 0.5f; }
                        else { uu = p.x / (2f * h.x) + 0.5f; vv = p.y / (2f * h.y) + 0.5f; }
                        uvs.Add(new Vector2(uu, vv));
                    }
                for (int i = 0; i < cu - 1; i++)
                    for (int j = 0; j < cw - 1; j++)
                    {
                        int a = start + i * cw + j, b = start + (i + 1) * cw + j, c = start + (i + 1) * cw + j + 1, d = start + i * cw + j + 1;
                        AddQuad(tris, verts, a, b, c, d, n);
                    }
            }
            var mesh = new Mesh { name = "RoundedBox" };
            mesh.SetVertices(verts); mesh.SetNormals(norms); mesh.SetUVs(0, uvs); mesh.SetTriangles(tris, 0);
            mesh.RecalculateBounds();
            return mesh;
        }

        // 车床：profile 是 (半径, 高度) 点列，按顺序走，法线取 (-t.y, t.x) 朝外
        public static Mesh Lathe(Vector2[] prof, Color[] cols, int seg)
        {
            int n = prof.Length;
            var verts = new List<Vector3>(); var norms = new List<Vector3>(); var uvs = new List<Vector2>(); var tris = new List<int>(); var vc = new List<Color>();
            for (int i = 0; i < n; i++)
            {
                Vector2 t = prof[Mathf.Min(i + 1, n - 1)] - prof[Mathf.Max(i - 1, 0)];
                Vector2 n2 = new Vector2(-t.y, t.x).normalized;
                for (int j = 0; j <= seg; j++)
                {
                    float a = j * Mathf.PI * 2f / seg;
                    float ca = Mathf.Cos(a), sa = Mathf.Sin(a);
                    verts.Add(new Vector3(prof[i].x * ca, prof[i].y, prof[i].x * sa));
                    norms.Add(new Vector3(n2.x * ca, n2.y, n2.x * sa));
                    uvs.Add(new Vector2(j / (float)seg, i / (float)(n - 1)));
                    vc.Add(cols != null ? cols[i] : Color.white);
                }
            }
            for (int i = 0; i < n - 1; i++)
                for (int j = 0; j < seg; j++)
                {
                    int a = i * (seg + 1) + j, b = (i + 1) * (seg + 1) + j, c = (i + 1) * (seg + 1) + j + 1, d = i * (seg + 1) + j + 1;
                    Vector3 want = norms[a] + norms[b] + norms[c] + norms[d];
                    AddQuad(tris, verts, a, b, c, d, want);
                }
            var mesh = new Mesh { name = "Lathe" };
            mesh.SetVertices(verts); mesh.SetNormals(norms); mesh.SetUVs(0, uvs); mesh.SetColors(vc); mesh.SetTriangles(tris, 0);
            mesh.RecalculateBounds();
            return mesh;
        }

        // 猫粮：一次细分的二十面体，顶点按种子随机推拉，压扁一点
        public static Mesh Nugget(int seed, float radius)
        {
            float t = (1f + Mathf.Sqrt(5f)) / 2f;
            var v = new List<Vector3> {
                new Vector3(-1, t, 0), new Vector3(1, t, 0), new Vector3(-1, -t, 0), new Vector3(1, -t, 0),
                new Vector3(0, -1, t), new Vector3(0, 1, t), new Vector3(0, -1, -t), new Vector3(0, 1, -t),
                new Vector3(t, 0, -1), new Vector3(t, 0, 1), new Vector3(-t, 0, -1), new Vector3(-t, 0, 1) };
            int[] f = { 0,11,5, 0,5,1, 0,1,7, 0,7,10, 0,10,11, 1,5,9, 5,11,4, 11,10,2, 10,7,6, 7,1,8,
                        3,9,4, 3,4,2, 3,2,6, 3,6,8, 3,8,9, 4,9,5, 2,4,11, 6,2,10, 8,6,7, 9,8,1 };
            for (int i = 0; i < v.Count; i++) v[i] = v[i].normalized;
            var mid = new Dictionary<long, int>();
            var tris = new List<int>();
            System.Func<int, int, int> M = (a, b) =>
            {
                long key = a < b ? ((long)a << 32) | (uint)b : ((long)b << 32) | (uint)a;
                int idx;
                if (mid.TryGetValue(key, out idx)) return idx;
                v.Add(((v[a] + v[b]) * 0.5f).normalized); idx = v.Count - 1; mid[key] = idx; return idx;
            };
            for (int i = 0; i < f.Length; i += 3)
            {
                int a = f[i], b = f[i + 1], c = f[i + 2];
                int ab = M(a, b), bc = M(b, c), ca = M(c, a);
                tris.AddRange(new[] { a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca });
            }
            var rnd = new System.Random(seed);
            for (int i = 0; i < v.Count; i++)
            {
                float k = 1f + ((float)rnd.NextDouble() - 0.5f) * 0.28f;
                Vector3 p = v[i] * k;
                v[i] = new Vector3(p.x * radius, p.y * radius * 0.72f, p.z * radius * 0.9f);
            }
            var mesh = new Mesh { name = "Nugget" };
            mesh.SetVertices(v);
            // 这组面的 cross(b-a, c-a) 朝外，正好是 Unity 的正面，不用翻
            mesh.SetTriangles(tris, 0);
            mesh.RecalculateNormals(); mesh.RecalculateBounds();
            return mesh;
        }

        // 虚线圈：水平的细圆环，每隔一段空一段
        public static Mesh DashedRing(float R, float r, int dashes, int segPerDash, int tube)
        {
            var verts = new List<Vector3>(); var norms = new List<Vector3>(); var tris = new List<int>();
            for (int d = 0; d < dashes; d++)
            {
                float a0 = (d * 2f) * Mathf.PI / dashes, a1 = (d * 2f + 1.15f) * Mathf.PI / dashes;
                int start = verts.Count;
                for (int s = 0; s <= segPerDash; s++)
                {
                    float a = Mathf.Lerp(a0, a1, s / (float)segPerDash);
                    Vector3 c = new Vector3(Mathf.Cos(a) * R, 0, Mathf.Sin(a) * R);
                    Vector3 out1 = new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a));
                    for (int k = 0; k <= tube; k++)
                    {
                        float b = k * Mathf.PI * 2f / tube;
                        Vector3 n = out1 * Mathf.Cos(b) + Vector3.up * Mathf.Sin(b);
                        verts.Add(c + n * r); norms.Add(n);
                    }
                }
                for (int s = 0; s < segPerDash; s++)
                    for (int k = 0; k < tube; k++)
                    {
                        int a = start + s * (tube + 1) + k, b = start + (s + 1) * (tube + 1) + k, c = b + 1, e = a + 1;
                        AddQuad(tris, verts, a, b, c, e, norms[a] + norms[c]);
                    }
            }
            var mesh = new Mesh { name = "DashedRing" };
            mesh.SetVertices(verts); mesh.SetNormals(norms); mesh.SetTriangles(tris, 0); mesh.RecalculateBounds();
            return mesh;
        }

        // 卡片：法线朝 -z（朝镜头），x 从 -w/2 到 w/2，y 从 y0 到 y1
        public static Mesh Card(float w, float y0, float y1)
        {
            var mesh = new Mesh { name = "Card" };
            mesh.vertices = new[] { new Vector3(-w / 2, y0, 0), new Vector3(w / 2, y0, 0), new Vector3(-w / 2, y1, 0), new Vector3(w / 2, y1, 0) };
            mesh.uv = new[] { new Vector2(0, 0), new Vector2(1, 0), new Vector2(0, 1), new Vector2(1, 1) };
            mesh.normals = new[] { Vector3.back, Vector3.back, Vector3.back, Vector3.back };
            mesh.triangles = new[] { 0, 3, 1, 3, 0, 2 };
            mesh.RecalculateBounds();
            return mesh;
        }

        // 平放在地上的方片（法线朝上）
        public static Mesh FlatQuad(float w, float d)
        {
            var mesh = new Mesh { name = "Flat" };
            mesh.vertices = new[] { new Vector3(-w / 2, 0, -d / 2), new Vector3(w / 2, 0, -d / 2), new Vector3(-w / 2, 0, d / 2), new Vector3(w / 2, 0, d / 2) };
            mesh.uv = new[] { new Vector2(0, 0), new Vector2(1, 0), new Vector2(0, 1), new Vector2(1, 1) };
            mesh.normals = new[] { Vector3.up, Vector3.up, Vector3.up, Vector3.up };
            mesh.triangles = new[] { 0, 2, 3, 0, 3, 1 };
            mesh.RecalculateBounds();
            return mesh;
        }
    }
}
