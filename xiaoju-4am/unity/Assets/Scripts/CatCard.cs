using UnityEngine;

namespace XJ
{
    // 面向镜头的猫卡片：底图 + 可换的头。脚底对齐 transform 原点。
    public class CatCard : MonoBehaviour
    {
        public Material mat;
        public float width, height, floorV;   // floorV：脚底在图里离底边的比例
        public Vector2 headUV;                 // 头顶（字泡锚点）在图里的位置，u 从左、v 从下
        public float[] footU = { 0.18f, 0.32f, 0.62f, 0.85f };   // 前爪、后爪两组在图里的左右范围（u），量脚用
        public bool flip;
        public float roll;                     // 绕视线的小幅摆动（度）
        public Texture2D baseTex, maskTex;
        Texture2D head;
        // 12-09 第四轮：动作帧卡片（图集里的一格）没有底图，宽高比与中心（对齐静态卡片的那一列）单独给
        public float aspectOverride, pivotU = 0.5f;
        public Anim anim; public int frame = -1;

        public static CatCard Create(string name, Transform parent, Shader shader, Texture2D baseTex, Texture2D maskTex, float width, float floorFromTop, Vector2 headUV)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            var cc = go.AddComponent<CatCard>();
            cc.baseTex = baseTex; cc.maskTex = maskTex;
            cc.width = width;
            cc.height = width * baseTex.height / (float)baseTex.width;
            cc.floorV = 1f - floorFromTop;
            cc.headUV = headUV;
            var mf = go.AddComponent<MeshFilter>();
            mf.sharedMesh = MeshKit.Card(cc.width, -cc.floorV * cc.height, (1f - cc.floorV) * cc.height);
            var mr = go.AddComponent<MeshRenderer>();
            mr.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            mr.receiveShadows = false;
            cc.mat = new Material(shader);
            cc.mat.SetTexture("_MainTex", baseTex);
            cc.mat.SetTexture("_MaskTex", maskTex);
            cc.mat.SetFloat("_HeadOn", 0f);
            mr.sharedMaterial = cc.mat;
            return cc;
        }

        public static CatCard CreateAnim(string name, Transform parent, Shader shader, Anim a)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            var cc = go.AddComponent<CatCard>();
            cc.anim = a; cc.aspectOverride = a.cellW / (float)a.cellH; cc.pivotU = a.pivotU;
            cc.width = a.worldW; cc.height = a.worldW * a.cellH / a.cellW;
            cc.floorV = a.floorV; cc.headUV = new Vector2(a.headU, a.headV);
            var mf = go.AddComponent<MeshFilter>();
            var mesh = new Mesh { name = "AnimCard" };
            float x0 = -a.pivotU * cc.width, x1 = (1f - a.pivotU) * cc.width, y0 = -cc.floorV * cc.height, y1 = (1f - cc.floorV) * cc.height;
            mesh.vertices = new[] { new Vector3(x0, y0, 0), new Vector3(x1, y0, 0), new Vector3(x0, y1, 0), new Vector3(x1, y1, 0) };
            mesh.uv = new[] { new Vector2(0, 0), new Vector2(1, 0), new Vector2(0, 1), new Vector2(1, 1) };
            mesh.normals = new[] { Vector3.back, Vector3.back, Vector3.back, Vector3.back };
            mesh.triangles = new[] { 0, 3, 1, 3, 0, 2 };
            mesh.RecalculateBounds();
            mf.sharedMesh = mesh;
            var mr = go.AddComponent<MeshRenderer>();
            mr.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            mr.receiveShadows = false;
            cc.mat = new Material(shader);
            cc.mat.SetTexture("_MainTex", a.rgb);
            cc.mat.SetTexture("_AlphaTex", a.alpha);
            mr.sharedMaterial = cc.mat;
            cc.SetFrame(0);
            go.SetActive(false);
            return cc;
        }

        // 换到图集里的第 i 格
        public void SetFrame(int i)
        {
            if (anim == null) return;
            i = Mathf.Clamp(i, 0, anim.count - 1);
            if (i == frame) return;
            frame = i;
            int r = i / anim.cols, c = i % anim.cols;
            float cw = anim.cellW + 2 * anim.pad, ch = anim.cellH + 2 * anim.pad;
            float u0 = (c * cw + anim.pad) / anim.atlasW, v1 = 1f - (r * ch + anim.pad) / anim.atlasH;   // 图集第 0 行在最上面
            mat.SetVector("_Rect", new Vector4(u0, v1 - anim.cellH / (float)anim.atlasH, anim.cellW / (float)anim.atlasW, anim.cellH / (float)anim.atlasH));
        }

        public void SetHead(Texture2D h)
        {
            if (h == head) return;
            head = h;
            if (h == null) mat.SetFloat("_HeadOn", 0f);
            else { mat.SetTexture("_HeadTex", h); mat.SetFloat("_HeadOn", 1f); }
        }

        public void SetTint(Color c) { mat.SetColor("_Tint", c); }

        // 朝镜头（只绕竖轴），flip 时左右翻
        public void Face(Camera cam)
        {
            Vector3 d = transform.position - cam.transform.position; d.y = 0;
            if (d.sqrMagnitude < 1e-6f) d = Vector3.forward;
            transform.rotation = Quaternion.LookRotation(d) * Quaternion.Euler(0, 0, roll);
            transform.localScale = new Vector3(flip ? -1f : 1f, 1f, 1f);
            // 卡片是竖着立的，镜头从上往下看会把它压扁，猫就显得身子太长（12-08 试玩：「小橘身体太长」，卧室偏 31%、厨房偏 20%）。
            // 先按原尺寸量一次屏幕上的宽高比，再把高度按比例拉回原图比例；量法和验收 A11 同一个函数
            // 透视下高度和屏幕上的长度不是严格正比，量—改迭代三次（卧室俯角大，只改一次还差 3.9%）
            float img = ImageAspect(), sy = 1f;
            for (int it = 0; it < 3; it++)
            {
                float a = ScreenAspect(cam);
                if (a <= 0f) break;
                sy = Mathf.Clamp(sy * a / img, 1f, 2f);
                transform.localScale = new Vector3(flip ? -1f : 1f, sy, 1f);
            }
        }

        // 屏幕上看到的宽高比：把卡片左右边中点、上下边中点投到屏幕量距离（含镜头俯角造成的压缩）
        public float ScreenAspect(Camera cam)
        {
            float y0 = -floorV * height, y1 = (1f - floorV) * height, ym = (y0 + y1) * 0.5f;
            Vector3 l = cam.WorldToScreenPoint(transform.TransformPoint(new Vector3(-pivotU * width, ym, 0)));
            Vector3 r = cam.WorldToScreenPoint(transform.TransformPoint(new Vector3((1f - pivotU) * width, ym, 0)));
            Vector3 b = cam.WorldToScreenPoint(transform.TransformPoint(new Vector3(0, y0, 0)));
            Vector3 t = cam.WorldToScreenPoint(transform.TransformPoint(new Vector3(0, y1, 0)));
            float w = Vector2.Distance(l, r), h = Vector2.Distance(b, t);
            return h > 1e-3f ? w / h : 0f;
        }

        public float ImageAspect() { return aspectOverride > 0f ? aspectOverride : baseTex.width / (float)baseTex.height; }

        // 图上一点（u 从左、v 从下，0..1）在世界里的位置，翻转与拉伸都算进去
        public Vector3 WorldAt(float u, float v)
        {
            return transform.TransformPoint(new Vector3((u - pivotU) * width, (v - floorV) * height, 0));
        }

        public Vector3 HeadWorld()
        {
            float x = (headUV.x - pivotU) * width;
            float y = (headUV.y - floorV) * height;
            return transform.TransformPoint(new Vector3(x, y, 0));
        }
    }
}
