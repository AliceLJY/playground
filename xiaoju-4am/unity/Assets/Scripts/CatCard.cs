using UnityEngine;

namespace XJ
{
    // 面向镜头的猫卡片：底图 + 可换的头。脚底对齐 transform 原点。
    public class CatCard : MonoBehaviour
    {
        public Material mat;
        public float width, height, floorV;   // floorV：脚底在图里离底边的比例
        public Vector2 headUV;                 // 头顶（字泡锚点）在图里的位置，u 从左、v 从下
        public bool flip;
        public float roll;                     // 绕视线的小幅摆动（度）
        public Texture2D baseTex, maskTex;
        Texture2D head;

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
        }

        public Vector3 HeadWorld()
        {
            float x = (headUV.x - 0.5f) * width;
            float y = (headUV.y - floorV) * height;
            return transform.TransformPoint(new Vector3(x, y, 0));
        }
    }
}
