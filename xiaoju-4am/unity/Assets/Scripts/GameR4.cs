using System.Collections.Generic;
using UnityEngine;

namespace XJ
{
    // 12-09 第四轮（Alice：「怎么开屏的猫咪脚脚就被埋在被子里啊。。。。然后他们打架和真实打架差太多了，
    // 而且他们不是走动，是移动哈哈哈哈，难度还有点大的，两边的碗要兼顾」）：
    // 开屏小橘四只脚踩在被面上、整只入画；走路换成真的步态帧；打架按火气分阶段；三花醒来先伸懒腰（预兆）；难度往回调。
    public partial class Game
    {
        // 开屏小橘站的位置（相对卧室原点；调机位用 ?bcat=x,y,z）
        Vector3 bedCatPos = new Vector3(-0.8f, 3.2f, 1.2f);

        // ---------------- 开屏：量小橘的四只脚 ----------------
        // 卧室里会挡住猫脚的东西（床、被子、枕头、床头柜……）在世界里的外框；人头按球算
        readonly List<Bounds> bedBlockers = new List<Bounds>();
        static readonly string[] BedBlockerNames = { "Headboard", "Frame", "Mattress", "Pillow", "Quilt", "Body", "Fold", "Nightstand", "Shelf" };

        void CollectBedBlockers()
        {
            bedBlockers.Clear();
            foreach (var n in BedBlockerNames)
            {
                var t = bedroomRoot.transform.Find(n);
                if (t == null) continue;
                var r = t.GetComponent<MeshRenderer>();
                if (r != null) bedBlockers.Add(r.bounds);
            }
        }

        // 线段从 a 到 b 有没有穿过外框（只算 b 之前 0.02 以外的部分）
        static bool SegHitsBox(Vector3 a, Vector3 b, Bounds box)
        {
            Vector3 d = b - a; float len = d.magnitude; if (len < 1e-4f) return false;
            float hit;
            if (!box.IntersectRay(new Ray(a, d / len), out hit)) return false;
            return hit < len - 0.02f;
        }

        // 每只脚：屏幕位置（视口坐标、y 朝下）与状态 0 看得见、1 被挡住、2 陷进被子里、3 出了画面
        // 采样点：每只爪子脚底往上 3% 和 8% 图高两处，都看得见才算这只脚看得见
        public float[] heroFeet = new float[12];
        public float[] heroBox = new float[4];
        public int heroFeetOk;

        void MeasureHero()
        {
            heroFeetOk = 0;
            for (int i = 0; i < 12; i++) heroFeet[i] = -1f;
            for (int i = 0; i < 4; i++) heroBox[i] = -1f;
            if (!InBedroom() || !xiaoju.gameObject.activeInHierarchy) return;
            if (bedBlockers.Count == 0) CollectBedBlockers();
            CatCard c = xiaoju;
            Vector3 camP = cam.transform.position;
            Vector3 headC = playerHead.position; float headR = 0.68f;
            for (int f = 0; f < 4; f++)
            {
                int state = 0; Vector3 vpMain = Vector3.zero;
                foreach (float dv in new[] { 0.03f, 0.08f })
                {
                    Vector3 p = c.WorldAt(c.footU[f], c.floorV + dv);
                    Vector3 vp = cam.WorldToViewportPoint(p);
                    if (dv < 0.05f) vpMain = vp;
                    if (vp.z <= 0f || vp.x < 0f || vp.x > 1f || vp.y < 0f || vp.y > 1f) { state = Mathf.Max(state, 3); continue; }
                    bool sunk = false, blocked = false;
                    foreach (var bb in bedBlockers)
                    {
                        Bounds inner = bb; inner.Expand(-0.06f);
                        if (inner.Contains(p)) sunk = true;
                        else if (SegHitsBox(camP, p, bb)) blocked = true;
                    }
                    // 人头（球）
                    Vector3 d = p - camP; float len = d.magnitude; Vector3 u = d / len;
                    float tc = Vector3.Dot(headC - camP, u);
                    if (tc > 0f && tc < len - 0.02f && (camP + u * tc - headC).sqrMagnitude < headR * headR) blocked = true;
                    if (sunk) state = Mathf.Max(state, 2); else if (blocked) state = Mathf.Max(state, 1);
                }
                heroFeet[f * 3] = vpMain.x; heroFeet[f * 3 + 1] = 1f - vpMain.y; heroFeet[f * 3 + 2] = state;
                if (state == 0) heroFeetOk++;
            }
            // 整只猫在屏幕上的外框：按 xj-base 不透明区的几个最外点量（鼻尖、尾巴尖、耳尖、尾巴最高处、四只脚）
            float x0 = 9, y0 = 9, x1 = -9, y1 = -9;
            Vector2[] ext = { new Vector2(0.033f, 0.634f), new Vector2(0.977f, 0.913f), new Vector2(0.879f, 0.989f), new Vector2(0.129f, 0.842f),
                              new Vector2(c.footU[0], c.floorV), new Vector2(c.footU[3], c.floorV) };
            foreach (var e in ext)
            {
                Vector3 vp = cam.WorldToViewportPoint(c.WorldAt(e.x, e.y));
                x0 = Mathf.Min(x0, vp.x); x1 = Mathf.Max(x1, vp.x); y0 = Mathf.Min(y0, 1f - vp.y); y1 = Mathf.Max(y1, 1f - vp.y);
            }
            heroBox[0] = x0; heroBox[1] = y0; heroBox[2] = x1; heroBox[3] = y1;
        }

        void PublishR4()
        {
            MeasureHero();
            st.heroFeet = heroFeet; st.heroBox = heroBox; st.heroFeetOk = heroFeetOk;
        }
    }
}
