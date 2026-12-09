using System.Collections.Generic;
using UnityEngine;

namespace XJ
{
    // 场景全部在运行时用代码搭：厨房（碗、餐垫、猫粮袋、腿和手、沙发上的三花、橱柜、窗）与卧室（床、人、床头钟）
    public partial class Game
    {
        // 尺寸（1 单位 = 10 cm）
        public Vector3 bowlPos = new Vector3(-0.15f, 0.05f, 0f);
        public const float BowlRimY = 0.56f;
        public const float BagY = 3.5f, BagH = 1.5f, BagW = 1.0f, BagD = 0.45f;
        public const float FillY = 0.36f;
        public Vector3 legPos = new Vector3(2.05f, 0f, 1.6f);
        static readonly Vector3 Shoulder = new Vector3(4.0f, 9.4f, 0.7f);

        // 碗的车床轮廓（半径, 高度），从内底中心走到外底中心
        static readonly Vector2[] BowlProf = {
            new Vector2(0.00f, 0.14f), new Vector2(0.50f, 0.14f), new Vector2(0.60f, 0.16f), new Vector2(0.70f, 0.22f),
            new Vector2(0.80f, 0.33f), new Vector2(0.88f, 0.46f), new Vector2(0.93f, 0.56f), new Vector2(0.97f, 0.61f),
            new Vector2(1.02f, 0.62f), new Vector2(1.06f, 0.59f), new Vector2(1.065f, 0.52f), new Vector2(1.06f, 0.50f),
            new Vector2(1.03f, 0.44f), new Vector2(0.985f, 0.35f), new Vector2(0.975f, 0.335f), new Vector2(0.92f, 0.24f),
            new Vector2(0.84f, 0.12f), new Vector2(0.76f, 0.04f), new Vector2(0.74f, 0.00f), new Vector2(0.00f, 0.00f) };
        const int BowlInnerCount = 7; // 前 7 个点是内壁

        public float BowlInnerR(float y)
        {
            if (y <= BowlProf[0].y) return BowlProf[1].x;
            for (int i = 1; i < BowlInnerCount; i++)
                if (y <= BowlProf[i].y)
                {
                    var a = BowlProf[i - 1]; var b = BowlProf[i];
                    if (b.y - a.y < 1e-4f) return b.x;
                    return Mathf.Lerp(a.x, b.x, (y - a.y) / (b.y - a.y));
                }
            return BowlProf[BowlInnerCount - 1].x;
        }

        Shader toonShader, catShader, fxShader;
        Camera cam;
        Sfx sfx;
        Collider floorCol, matCol, bowlCol, bowlSlab;
        // 12-09 第三轮：三花的碗（小一号，三花来了才放下）、它下面的餐垫；两只碗的物体（打起来时打翻）
        Collider sBowlCol, sBowlSlab, matSCol;
        GameObject bowlGo, sBowlGo;
        CatCard xjPaw, shStand, shEatCard, shSwipeCard;
        Texture2D shsLook, shsWarn, shsBite, shsPurr, shsLick;
        Transform petArm, petHand, shBlob; Material sFillMat; GameObject shSofaShadow;
        PhysicsMaterial bowlPhys, floorPhys, kibblePhys;
        public int rescued;
        List<Kibble> kibbles;
        int kibCursor;
        class Ring { public Transform t; public MeshRenderer r; public float birth = -99f; public float strength; public float age = 9f; }
        List<Ring> rings = new List<Ring>();
        int ringCursor;
        MaterialPropertyBlock mpb;
        CatCard xiaoju, xjEat, sanhua;
        Texture2D xjLook, xjBite, xjPurr, xjWarn, shDrowsy, shBite;
        Transform bagPivot, arm, hand, playerHead, xjBlob, fillRing;
        Material fillMat;
        GameObject kitchenRoot, bedroomRoot;
        Light kitchenKey, kitchenFill, kitchenMoon, bedMoon, clockLight;
        GameObject eyeClosedR, eyeOpenR;
        List<GameObject[]> clockDigits = new List<GameObject[]>();
        Dictionary<string, Mesh> boxCache = new Dictionary<string, Mesh>();

        void BuildWorld()
        {
            toonShader = Resources.Load<Shader>("XJ/Shaders/Toon");
            catShader = Resources.Load<Shader>("XJ/Shaders/CatCard");
            fxShader = Resources.Load<Shader>("XJ/Shaders/Fx");
            if (toonShader == null) toonShader = Shader.Find("XJ/Toon");
            if (catShader == null) catShader = Shader.Find("XJ/CatCard");
            if (fxShader == null) fxShader = Shader.Find("XJ/Fx");
            mpb = new MaterialPropertyBlock();
            Shader.SetGlobalColor("_XJRimColor", TexKit.Hex("#6F7FC0"));

            var camGo = new GameObject("Camera");
            cam = camGo.AddComponent<Camera>();
            cam.clearFlags = CameraClearFlags.SolidColor;
            cam.backgroundColor = TexKit.Hex("#0C0E1E");
            cam.nearClipPlane = 0.3f; cam.farClipPlane = 60f;
            cam.allowMSAA = true;
            camGo.AddComponent<AudioListener>();
            sfx = gameObject.AddComponent<Sfx>();
            sfx.Init();
            RenderSettings.ambientMode = UnityEngine.Rendering.AmbientMode.Flat;
            RenderSettings.ambientLight = Color.black;

            kitchenRoot = new GameObject("Kitchen");
            bedroomRoot = new GameObject("Bedroom");
            bedroomRoot.transform.position = BedroomOrigin;
            BuildKitchen(kitchenRoot.transform);
            BuildBedroom(bedroomRoot.transform);
            BuildCats();
            BuildR4();
            BuildKibblePool();
            BuildRings();
            BuildAim();
        }

        // ---------------- 小工具 ----------------
        Material Toon(Color c, Texture tex = null, float rim = 0.12f, float spec = 0f, bool vcol = false)
        {
            var m = new Material(toonShader);
            m.SetColor("_Color", c);
            if (tex != null) m.SetTexture("_MainTex", tex);
            m.SetFloat("_Rim", rim); m.SetFloat("_Spec", spec); m.SetFloat("_VCol", vcol ? 1f : 0f);
            m.enableInstancing = true;
            return m;
        }

        Material Glow(Color c)
        {
            var m = Toon(Color.black, null, 0f);
            m.SetColor("_Emission", c);
            return m;
        }

        Mesh BoxMesh(Vector3 size, float r)
        {
            string key = size.x.ToString("F3") + "," + size.y.ToString("F3") + "," + size.z.ToString("F3") + "," + r.ToString("F3");
            Mesh m;
            if (!boxCache.TryGetValue(key, out m)) { m = MeshKit.RoundedBox(size, r); boxCache[key] = m; }
            return m;
        }

        GameObject Box(string name, Transform parent, Vector3 localPos, Vector3 size, float r, Material mat, bool cast = true, Quaternion? rot = null)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            go.transform.localPosition = localPos;
            if (rot.HasValue) go.transform.localRotation = rot.Value;
            go.AddComponent<MeshFilter>().sharedMesh = BoxMesh(size, r);
            var mr = go.AddComponent<MeshRenderer>();
            mr.sharedMaterial = mat;
            mr.shadowCastingMode = cast ? UnityEngine.Rendering.ShadowCastingMode.On : UnityEngine.Rendering.ShadowCastingMode.Off;
            return go;
        }

        GameObject Prim(PrimitiveType type, string name, Transform parent, Vector3 localPos, Vector3 scale, Material mat, Quaternion? rot = null, bool keepCollider = false)
        {
            var go = GameObject.CreatePrimitive(type);
            go.name = name;
            if (!keepCollider) { var c = go.GetComponent<Collider>(); if (c != null) Destroy(c); }
            go.transform.SetParent(parent, false);
            go.transform.localPosition = localPos;
            go.transform.localScale = scale;
            if (rot.HasValue) go.transform.localRotation = rot.Value;
            go.GetComponent<MeshRenderer>().sharedMaterial = mat;
            return go;
        }

        GameObject Flat(string name, Transform parent, Vector3 localPos, float w, float d, Material mat)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            go.transform.localPosition = localPos;
            go.AddComponent<MeshFilter>().sharedMesh = MeshKit.FlatQuad(w, d);
            var mr = go.AddComponent<MeshRenderer>();
            mr.sharedMaterial = mat;
            mr.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            mr.receiveShadows = false;
            return go;
        }

        Material FxMat(Texture tex, Color c)
        {
            var m = new Material(fxShader);
            m.SetTexture("_MainTex", tex);
            m.SetColor("_Color", c);
            m.enableInstancing = true;
            return m;
        }

        Light MakeLight(string name, Transform parent, LightType type, Color c, float intensity, Vector3 pos, Quaternion rot, float range, bool shadows)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            go.transform.localPosition = pos; go.transform.rotation = rot;
            var l = go.AddComponent<Light>();
            l.type = type; l.color = c; l.intensity = intensity; l.range = range;
            l.shadows = shadows ? LightShadows.Soft : LightShadows.None;
            l.shadowStrength = 0.75f;
            l.renderMode = LightRenderMode.ForcePixel;
            return l;
        }

        void Window(Transform parent, Vector3 c, float w, float h, Texture sky)
        {
            var frameMat = Toon(TexKit.Hex("#CFC6B5"), null, 0.05f);
            Flat("Sky", parent, c + new Vector3(0, 0, 0.02f), w, h, FxMat(sky, Color.white)).transform.localRotation = Quaternion.Euler(-90, 0, 0);
            var moon = Prim(PrimitiveType.Sphere, "Moon", parent, c + new Vector3(w * 0.22f, h * 0.22f, 0.01f), new Vector3(0.55f, 0.55f, 0.05f), Glow(TexKit.Hex("#F3F0D8")));
            moon.GetComponent<MeshRenderer>().shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            float t = 0.16f;
            Box("FrameT", parent, c + new Vector3(0, h / 2, -0.05f), new Vector3(w + t * 2, t, 0.25f), 0.04f, frameMat);
            Box("FrameB", parent, c + new Vector3(0, -h / 2, -0.1f), new Vector3(w + t * 3, t * 1.4f, 0.45f), 0.05f, frameMat);
            Box("FrameL", parent, c + new Vector3(-w / 2, 0, -0.05f), new Vector3(t, h, 0.25f), 0.04f, frameMat);
            Box("FrameR", parent, c + new Vector3(w / 2, 0, -0.05f), new Vector3(t, h, 0.25f), 0.04f, frameMat);
            Box("Mullion", parent, c + new Vector3(0, 0, -0.03f), new Vector3(0.08f, h, 0.12f), 0.02f, frameMat);
            Box("Transom", parent, c + new Vector3(0, h * 0.12f, -0.03f), new Vector3(w, 0.08f, 0.12f), 0.02f, frameMat);
            var curtain = Toon(TexKit.Hex("#4B4470"), null, 0.1f);
            Box("CurtainL", parent, c + new Vector3(-w / 2 - 0.35f, -0.2f, -0.3f), new Vector3(0.75f, h + 1.2f, 0.3f), 0.14f, curtain);
            Box("CurtainR", parent, c + new Vector3(w / 2 + 0.35f, -0.2f, -0.3f), new Vector3(0.75f, h + 1.2f, 0.3f), 0.14f, curtain);
        }

        // ---------------- 厨房 ----------------
        void BuildKitchen(Transform root)
        {
            // 地板
            var floorMat = Toon(Color.white, TexKit.Planks(TexKit.Hex("#7A5338"), 1), 0.04f);
            floorMat.mainTextureScale = new Vector2(40f / 4.8f, 40f / 4.8f);
            var floor = Box("Floor", root, new Vector3(0, -0.5f, 6f), new Vector3(40, 1, 40), 0.02f, floorMat, false);
            var fc = floor.AddComponent<BoxCollider>(); fc.size = new Vector3(40, 1, 40);
            fc.sharedMaterial = new PhysicsMaterial("floor") { bounciness = 0.12f, dynamicFriction = 0.7f, staticFriction = 0.85f, bounceCombine = PhysicsMaterialCombine.Average, frictionCombine = PhysicsMaterialCombine.Average };
            floorCol = fc;

            // 墙、踢脚线
            Box("Wall", root, new Vector3(0, 8f, 9.3f), new Vector3(40, 16, 0.6f), 0.02f, Toon(TexKit.Hex("#3A3F5C"), null, 0.03f), false);
            Box("Baseboard", root, new Vector3(0, 0.25f, 8.95f), new Vector3(40, 0.5f, 0.2f), 0.03f, Toon(TexKit.Hex("#CFC6B5"), null, 0.03f));

            // 沙发（左后）
            Transform sofa = new GameObject("Sofa").transform; sofa.SetParent(root, false); sofa.localPosition = new Vector3(-2.1f, 0, 6.3f);
            var sofaMat = Toon(TexKit.Hex("#3F6E6B"), null, 0.15f);
            var cushMat = Toon(TexKit.Hex("#5B8C87"), null, 0.18f);
            var legMat = Toon(TexKit.Hex("#4A3426"), null, 0.05f);
            Box("Base", sofa, new Vector3(0, 0.8f, 0), new Vector3(4.6f, 1.1f, 2.0f), 0.18f, sofaMat);
            Box("SeatL", sofa, new Vector3(-1.1f, 1.58f, -0.1f), new Vector3(2.15f, 0.55f, 1.75f), 0.22f, cushMat);
            Box("SeatR", sofa, new Vector3(1.1f, 1.58f, -0.1f), new Vector3(2.15f, 0.55f, 1.75f), 0.22f, cushMat);
            Box("Back", sofa, new Vector3(0, 2.35f, 0.78f), new Vector3(4.6f, 2.0f, 0.55f), 0.25f, sofaMat);
            Box("ArmL", sofa, new Vector3(-2.55f, 1.4f, 0), new Vector3(0.55f, 1.6f, 2.05f), 0.22f, sofaMat);
            Box("ArmR", sofa, new Vector3(2.55f, 1.4f, 0), new Vector3(0.55f, 1.6f, 2.05f), 0.22f, sofaMat);
            for (int i = 0; i < 4; i++) Box("Leg" + i, sofa, new Vector3(i % 2 == 0 ? -2.5f : 2.5f, 0.12f, i < 2 ? -0.8f : 0.8f), new Vector3(0.22f, 0.25f, 0.22f), 0.05f, legMat);
            Box("Pillow", sofa, new Vector3(1.6f, 2.25f, 0.42f), new Vector3(1.05f, 0.95f, 0.32f), 0.25f, Toon(TexKit.Hex("#E3B04B"), null, 0.15f), true, Quaternion.Euler(0, 0, -12f));
            Box("Throw", sofa, new Vector3(-1.9f, 1.95f, 0.1f), new Vector3(0.9f, 0.12f, 1.8f), 0.05f, Toon(TexKit.Hex("#B5768C"), null, 0.1f));

            // 窗（沙发上方）
            Window(root, new Vector3(-2.1f, 6.2f, 8.95f), 3.4f, 2.8f, TexKit.NightSky());

            // 橱柜（右后）
            Transform kit = new GameObject("Counter").transform; kit.SetParent(root, false); kit.localPosition = new Vector3(4.4f, 0, 8.25f);
            var cabMat = Toon(TexKit.Hex("#E6DCCB"), null, 0.06f);
            var doorMat = Toon(TexKit.Hex("#EFE7D8"), null, 0.06f);
            var handleMat = Toon(TexKit.Hex("#8A8F99"), null, 0.2f, 0.6f);
            Box("Lower", kit, new Vector3(0, 1.75f, 0), new Vector3(6.0f, 3.1f, 1.5f), 0.04f, cabMat);
            Box("Kick", kit, new Vector3(0, 0.1f, -0.1f), new Vector3(6.0f, 0.2f, 1.3f), 0.02f, Toon(TexKit.Hex("#2C2A33"), null, 0f));
            for (int i = 0; i < 3; i++)
            {
                float x = -2f + i * 2f;
                Box("Door" + i, kit, new Vector3(x, 1.8f, -0.78f), new Vector3(1.85f, 2.8f, 0.1f), 0.05f, doorMat);
                Box("Handle" + i, kit, new Vector3(x + 0.65f, 2.75f, -0.86f), new Vector3(0.08f, 0.6f, 0.08f), 0.035f, handleMat);
            }
            Box("Top", kit, new Vector3(0, 3.42f, -0.1f), new Vector3(6.3f, 0.24f, 1.8f), 0.05f, Toon(TexKit.Hex("#BDB5A6"), null, 0.08f, 0.3f));
            Box("Upper", kit, new Vector3(0, 7.7f, 0.45f), new Vector3(6.0f, 2.4f, 0.9f), 0.04f, cabMat);
            for (int i = 0; i < 3; i++) Box("UDoor" + i, kit, new Vector3(-2f + i * 2f, 7.7f, -0.02f), new Vector3(1.85f, 2.2f, 0.08f), 0.04f, doorMat);
            Box("Strip", kit, new Vector3(0, 6.45f, 0.1f), new Vector3(5.6f, 0.08f, 0.25f), 0.03f, Glow(TexKit.Hex("#FFD9A0")), false);
            var kettle = Prim(PrimitiveType.Cylinder, "Kettle", kit, new Vector3(-1.6f, 4.0f, -0.2f), new Vector3(0.8f, 0.55f, 0.8f), Toon(TexKit.Hex("#C9D3DD"), null, 0.2f, 0.7f));
            Prim(PrimitiveType.Sphere, "KettleLid", kit, new Vector3(-1.6f, 4.55f, -0.2f), new Vector3(0.6f, 0.25f, 0.6f), Toon(TexKit.Hex("#C9D3DD"), null, 0.2f, 0.7f));
            Prim(PrimitiveType.Cylinder, "Mug", kit, new Vector3(0.7f, 3.85f, -0.4f), new Vector3(0.38f, 0.3f, 0.38f), Toon(TexKit.Hex("#E98AA0"), null, 0.15f, 0.3f));
            Box("Fridge", root, new Vector3(8.6f, 3.8f, 7.9f), new Vector3(2.3f, 7.6f, 2.1f), 0.12f, Toon(TexKit.Hex("#DADDE3"), null, 0.12f, 0.4f));

            // 餐垫与碗
            var mat = Box("Mat", root, bowlPos + new Vector3(0.1f, -0.025f, 0.05f), new Vector3(3.4f, 0.05f, 2.4f), 0.02f, Toon(TexKit.Hex("#C8553D"), null, 0.05f), false);
            var mc = mat.AddComponent<BoxCollider>(); mc.size = new Vector3(3.4f, 0.05f, 2.4f);
            mc.sharedMaterial = new PhysicsMaterial("mat") { bounciness = 0.05f, dynamicFriction = 0.9f, staticFriction = 1f, bounceCombine = PhysicsMaterialCombine.Minimum, frictionCombine = PhysicsMaterialCombine.Maximum };
            matCol = mc;
            Color cream = TexKit.Hex("#F3EAD8"), inner = TexKit.Hex("#FBF5EA"), blue = TexKit.Hex("#4D74B8");
            var cols = new Color[BowlProf.Length];
            for (int i = 0; i < cols.Length; i++) cols[i] = i < BowlInnerCount ? inner : cream;
            cols[11] = blue; cols[12] = blue; cols[13] = blue;
            var bowlMesh = MeshKit.Lathe(BowlProf, cols, 40);
            var bowl = new GameObject("Bowl");
            bowl.transform.SetParent(root, false); bowl.transform.localPosition = bowlPos;
            bowl.AddComponent<MeshFilter>().sharedMesh = bowlMesh; bowlGo = bowl;
            bowl.AddComponent<MeshRenderer>().sharedMaterial = Toon(Color.white, null, 0.08f, 0.55f, true);
            var bmc = bowl.AddComponent<MeshCollider>(); bmc.sharedMesh = bowlMesh;
            bmc.sharedMaterial = new PhysicsMaterial("bowl") { bounciness = 0.3f, dynamicFriction = 0.35f, staticFriction = 0.45f, bounceCombine = PhysicsMaterialCombine.Average, frictionCombine = PhysicsMaterialCombine.Average };
            bowlCol = bmc;
            // 碗底加一块厚的盒子碰撞体：高速落下的猫粮会穿过车床网格薄薄的底（12-08 实测会卡在碗底下面）
            var slab = new GameObject("BowlBottom"); slab.transform.SetParent(bowl.transform, false);
            var sbc = slab.AddComponent<BoxCollider>(); sbc.center = new Vector3(0, 0.14f - 0.25f, 0); sbc.size = new Vector3(1.05f, 0.5f, 1.05f);
            sbc.sharedMaterial = bmc.sharedMaterial;
            bowlSlab = sbc;
            bowlPhys = bmc.sharedMaterial; floorPhys = fc.sharedMaterial;
            fillMat = Glow(TexKit.Hex("#E8504A"));
            var ring = new GameObject("FillLine");
            ring.transform.SetParent(root, false); ring.transform.localPosition = bowlPos + new Vector3(0, FillY, 0);
            ring.AddComponent<MeshFilter>().sharedMesh = MeshKit.DashedRing(BowlInnerR(FillY) - 0.012f, 0.018f, 18, 3, 5);
            var rmr = ring.AddComponent<MeshRenderer>(); rmr.sharedMaterial = fillMat; rmr.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            fillRing = ring.transform;

            // 三花的碗：同一个车床网格缩到 SBowlScale，粉边（和小橘的蓝边分开），刻度线跟着缩；三花来了才放下（见 GameDuo）
            var sCols = new Color[BowlProf.Length];
            for (int i = 0; i < sCols.Length; i++) sCols[i] = i < BowlInnerCount ? inner : cream;
            Color pink = TexKit.Hex("#D9708F"); sCols[11] = pink; sCols[12] = pink; sCols[13] = pink;
            var sMesh = MeshKit.Lathe(BowlProf, sCols, 40);
            sBowlGo = new GameObject("BowlSanhua");
            sBowlGo.transform.SetParent(root, false); sBowlGo.transform.localPosition = sBowlPos; sBowlGo.transform.localScale = Vector3.one * Rules.SBowlScale;
            sBowlGo.AddComponent<MeshFilter>().sharedMesh = sMesh;
            sBowlGo.AddComponent<MeshRenderer>().sharedMaterial = Toon(Color.white, null, 0.08f, 0.55f, true);
            var smc = sBowlGo.AddComponent<MeshCollider>(); smc.sharedMesh = sMesh; smc.sharedMaterial = bmc.sharedMaterial; sBowlCol = smc;
            var sslab = new GameObject("BowlSanhuaBottom"); sslab.transform.SetParent(sBowlGo.transform, false);
            var ssb = sslab.AddComponent<BoxCollider>(); ssb.center = new Vector3(0, 0.14f - 0.25f, 0); ssb.size = new Vector3(1.05f, 0.5f, 1.05f); ssb.sharedMaterial = bmc.sharedMaterial; sBowlSlab = ssb;
            var sring = new GameObject("FillLineSanhua"); sring.transform.SetParent(sBowlGo.transform, false); sring.transform.localPosition = new Vector3(0, FillY, 0);
            sring.AddComponent<MeshFilter>().sharedMesh = MeshKit.DashedRing(BowlInnerR(FillY) - 0.012f, 0.018f, 18, 3, 5);
            sFillMat = Glow(TexKit.Hex("#E8504A"));
            var srmr = sring.AddComponent<MeshRenderer>(); srmr.sharedMaterial = sFillMat; srmr.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            sBowlGo.SetActive(false);
            var matS = Box("MatSanhua", root, sBowlPos + new Vector3(0.05f, -0.025f, 0.05f), new Vector3(2.8f, 0.05f, 2.0f), 0.02f, Toon(TexKit.Hex("#5B8C87"), null, 0.05f), false);
            var msc = matS.AddComponent<BoxCollider>(); msc.size = new Vector3(2.8f, 0.05f, 2.0f); msc.sharedMaterial = mc.sharedMaterial; matSCol = msc;

            // 人：两条睡裤腿、拖鞋、伸过来的胳膊和手
            var pj = Toon(Color.white, TexKit.Plaid(TexKit.Hex("#7C93C9"), TexKit.Hex("#A9B8E0"), TexKit.Hex("#5B6FA3"), 4), 0.12f);
            var skin = Toon(TexKit.Hex("#F0C4A0"), null, 0.15f);
            var slipper = Toon(TexKit.Hex("#E98AA0"), null, 0.2f);
            Vector3 lA = legPos + new Vector3(-0.38f, 0, 0), lB = legPos + new Vector3(0.42f, 0, 0.4f);
            Prim(PrimitiveType.Capsule, "LegL", root, lA + new Vector3(0, 5.0f, 0), new Vector3(0.66f, 4.6f, 0.66f), pj);
            Prim(PrimitiveType.Capsule, "LegR", root, lB + new Vector3(0, 5.0f, 0), new Vector3(0.66f, 4.6f, 0.66f), pj);
            Prim(PrimitiveType.Cylinder, "AnkleL", root, lA + new Vector3(0, 0.55f, 0), new Vector3(0.42f, 0.25f, 0.42f), skin);
            Prim(PrimitiveType.Cylinder, "AnkleR", root, lB + new Vector3(0, 0.55f, 0), new Vector3(0.42f, 0.25f, 0.42f), skin);
            Box("SlipperL", root, lA + new Vector3(0, 0.2f, -0.35f), new Vector3(0.78f, 0.4f, 1.4f), 0.18f, slipper);
            Box("SlipperR", root, lB + new Vector3(0, 0.2f, -0.35f), new Vector3(0.78f, 0.4f, 1.4f), 0.18f, slipper);
            Prim(PrimitiveType.Sphere, "PomL", root, lA + new Vector3(0, 0.45f, -0.85f), Vector3.one * 0.32f, Toon(Color.white, null, 0.2f));
            Prim(PrimitiveType.Sphere, "PomR", root, lB + new Vector3(0, 0.45f, -0.85f), Vector3.one * 0.32f, Toon(Color.white, null, 0.2f));
            arm = Prim(PrimitiveType.Capsule, "Arm", root, Shoulder, new Vector3(0.62f, 2f, 0.62f), pj).transform;
            hand = Prim(PrimitiveType.Sphere, "Hand", root, Vector3.zero, new Vector3(0.5f, 0.44f, 0.48f), skin).transform;
            // 摸猫的另一只手（12-09 第三轮）：平时藏着，摸的时候从上面伸下来
            petArm = Prim(PrimitiveType.Capsule, "PetArm", root, Vector3.zero, new Vector3(0.58f, 2f, 0.58f), pj).transform;
            // 12-09 第四轮：摸猫的手放大、颜色调浅、加亮边（第三轮在小橘橘色背上看不出来），手腕套一圈睡衣袖口（蓝）
            var handSkin = Toon(TexKit.Hex("#FFE2CC"), null, 0.45f);
            petHand = Prim(PrimitiveType.Sphere, "PetHand", root, Vector3.zero, new Vector3(1.0f, 0.5f, 0.78f), handSkin).transform;
            var cuff = Prim(PrimitiveType.Cylinder, "PetCuff", petHand, new Vector3(0f, 0.55f, 0f), new Vector3(0.62f, 0.5f, 0.62f), pj);
            cuff.GetComponent<MeshRenderer>().shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            petArm.gameObject.SetActive(false); petHand.gameObject.SetActive(false);

            // 猫粮袋
            bagPivot = new GameObject("BagPivot").transform; bagPivot.SetParent(root, false);
            Box("BagBody", bagPivot, Vector3.zero, new Vector3(BagW, BagH, BagD), 0.16f, Toon(Color.white, TexKit.BagPrint(), 0.1f, 0.25f));
            Box("BagRim", bagPivot, new Vector3(0, BagH * 0.5f - 0.03f, 0), new Vector3(BagW * 0.98f, 0.14f, BagD * 1.04f), 0.05f, Toon(TexKit.Hex("#B8432C"), null, 0.1f));
            Box("BagMouth", bagPivot, new Vector3(0, BagH * 0.5f + 0.02f, 0), new Vector3(BagW * 0.82f, 0.06f, BagD * 0.55f), 0.02f, Toon(TexKit.Hex("#3A2416"), null, 0f), false);

            // 灯：厨房顶灯（带阴影）、橱柜下的暖灯、窗边的月光
            kitchenKey = MakeLight("KitchenKey", root, LightType.Directional, TexKit.Hex("#FFDDB0"), 1.05f, Vector3.zero, Quaternion.Euler(58f, -28f, 0f), 0, true);
            kitchenFill = MakeLight("KitchenFill", root, LightType.Point, TexKit.Hex("#FFC98A"), 1.4f, new Vector3(4.2f, 5.6f, 7.0f), Quaternion.identity, 9f, false);
            kitchenMoon = MakeLight("KitchenMoon", root, LightType.Point, TexKit.Hex("#7F95FF"), 1.8f, new Vector3(-2.1f, 5.0f, 7.2f), Quaternion.identity, 8f, false);
        }

        // ---------------- 卧室 ----------------
        void BuildBedroom(Transform root)
        {
            var floorMat = Toon(Color.white, TexKit.Planks(TexKit.Hex("#5A4030"), 2), 0.04f);
            floorMat.mainTextureScale = new Vector2(40f / 4.8f, 40f / 4.8f);
            Box("Floor", root, new Vector3(0, -0.5f, 4f), new Vector3(40, 1, 40), 0.02f, floorMat, false);
            Box("Wall", root, new Vector3(0, 8f, 7.3f), new Vector3(40, 16, 0.6f), 0.02f, Toon(TexKit.Hex("#2C3150"), null, 0.03f), false);
            Window(root, new Vector3(-1.4f, 6.4f, 6.95f), 3.6f, 3.0f, TexKit.NightSky());

            var wood = Toon(TexKit.Hex("#6B4A3A"), null, 0.08f);
            Box("Headboard", root, new Vector3(-5.4f, 2.3f, 0.6f), new Vector3(0.5f, 4.6f, 6.6f), 0.2f, wood);
            Box("Frame", root, new Vector3(-0.2f, 0.7f, 0.6f), new Vector3(10.2f, 1.0f, 6.4f), 0.15f, wood);
            Box("Mattress", root, new Vector3(-0.2f, 1.65f, 0.6f), new Vector3(9.9f, 0.9f, 6.1f), 0.3f, Toon(TexKit.Hex("#E9E4F2"), null, 0.1f));
            Box("Pillow", root, new Vector3(-3.8f, 2.4f, 0.8f), new Vector3(2.4f, 0.65f, 3.6f), 0.3f, Toon(TexKit.Hex("#F6F2FB"), null, 0.12f));
            var quilt = Toon(Color.white, TexKit.Plaid(TexKit.Hex("#7C93C9"), TexKit.Hex("#6A80B8"), TexKit.Hex("#AFC0E8"), 3), 0.12f);
            quilt.mainTextureScale = new Vector2(2.5f, 2.5f);
            Box("Quilt", root, new Vector3(1.25f, 2.3f, 0.55f), new Vector3(6.8f, 0.6f, 6.35f), 0.28f, quilt);
            Box("Body", root, new Vector3(1.0f, 2.7f, 0.75f), new Vector3(5.4f, 1.0f, 2.3f), 0.45f, quilt);
            Box("Fold", root, new Vector3(-1.95f, 2.55f, 0.55f), new Vector3(0.7f, 0.8f, 6.35f), 0.3f, Toon(TexKit.Hex("#93A6D6"), null, 0.12f));

            // 人：躺着，头朝床头（画面左），脸侧向镜头
            var skin = Toon(TexKit.Hex("#F0C4A0"), null, 0.15f);
            var hair = Toon(TexKit.Hex("#3B2A26"), null, 0.15f, 0.2f);
            var dark = Toon(TexKit.Hex("#3B2A26"), null, 0f);
            Vector3 hp = new Vector3(-3.05f, 2.95f, 0.75f);
            Vector3 fN = (BedCam - BedLook).normalized;                       // 脸朝向：对着镜头
            Vector3 fU = (Vector3.left - Vector3.Dot(Vector3.left, fN) * fN).normalized;  // 头顶方向：朝床头
            Vector3 fR = Vector3.Cross(fU, fN).normalized;
            playerHead = Prim(PrimitiveType.Sphere, "Head", root, hp, new Vector3(1.25f, 1.25f, 1.25f), skin).transform;
            Prim(PrimitiveType.Sphere, "Hair", root, hp - fN * 0.16f + fU * 0.16f, new Vector3(1.36f, 1.36f, 1.36f), hair);
            Prim(PrimitiveType.Sphere, "Bangs", root, hp + fU * 0.36f + fN * 0.22f, new Vector3(0.95f, 0.95f, 0.95f) * 0.62f, hair, Quaternion.LookRotation(fN, fU));
            Quaternion along = Quaternion.FromToRotation(Vector3.up, fR);
            Prim(PrimitiveType.Capsule, "EyeL", root, hp + fN * 0.6f - fR * 0.24f + fU * 0.02f, new Vector3(0.07f, 0.12f, 0.07f), dark, along);
            eyeClosedR = Prim(PrimitiveType.Capsule, "EyeR", root, hp + fN * 0.6f + fR * 0.24f + fU * 0.02f, new Vector3(0.07f, 0.12f, 0.07f), dark, along);
            eyeOpenR = Prim(PrimitiveType.Sphere, "EyeOpenR", root, hp + fN * 0.6f + fR * 0.24f + fU * 0.02f, new Vector3(0.16f, 0.16f, 0.1f), dark, Quaternion.LookRotation(fN, fU));
            eyeOpenR.SetActive(false);
            var blush = Toon(TexKit.Hex("#F29A9A"), null, 0.1f);
            Prim(PrimitiveType.Sphere, "BlushL", root, hp + fN * 0.56f - fR * 0.38f - fU * 0.14f, new Vector3(0.2f, 0.12f, 0.05f), blush, Quaternion.LookRotation(fN, fU));
            Prim(PrimitiveType.Sphere, "BlushR", root, hp + fN * 0.56f + fR * 0.38f - fU * 0.14f, new Vector3(0.2f, 0.12f, 0.05f), blush, Quaternion.LookRotation(fN, fU));
            Prim(PrimitiveType.Capsule, "Mouth", root, hp + fN * 0.6f - fU * 0.26f, new Vector3(0.045f, 0.07f, 0.045f), dark, along);

            // 床头柜与电子钟
            Box("Nightstand", root, new Vector3(-6.9f, 1.2f, 0.9f), new Vector3(1.9f, 2.4f, 1.7f), 0.12f, Toon(TexKit.Hex("#5A3E30"), null, 0.08f));
            Box("Shelf", root, new Vector3(-5.25f, 4.66f, 0.6f), new Vector3(0.9f, 0.14f, 6.8f), 0.05f, wood);
            Quaternion clockRot = Quaternion.Euler(0, -34f, 0);
            // 12-09 第四轮：镜头往右带以后钟只剩半截，沿架子往里挪 2.3（画面上往右）
            Vector3 clockPos = new Vector3(-5.2f, 5.08f, 1.9f);
            Box("Clock", root, clockPos, new Vector3(1.5f, 0.72f, 0.5f), 0.14f, Toon(TexKit.Hex("#22252F"), null, 0.15f, 0.4f), true, clockRot);
            var segOff = Glow(TexKit.Hex("#2A1410"));
            var segOn = Glow(TexKit.Hex("#FF6A3D") * 1.6f);
            Transform face = new GameObject("ClockFace").transform; face.SetParent(root, false); face.localPosition = clockPos + clockRot * new Vector3(0, 0, -0.26f); face.localRotation = clockRot; face.localScale = Vector3.one * 0.85f;
            float[] dx = { -0.55f, -0.02f, 0.42f };
            for (int d = 0; d < 3; d++) clockDigits.Add(Digit(face, new Vector3(dx[d], 0, 0), segOn, segOff));
            Box("Colon1", face, new Vector3(-0.29f, 0.1f, 0), new Vector3(0.06f, 0.06f, 0.03f), 0.01f, segOn, false);
            Box("Colon2", face, new Vector3(-0.29f, -0.1f, 0), new Vector3(0.06f, 0.06f, 0.03f), 0.01f, segOn, false);
            segOnMat = segOn; segOffMat = segOff;

            bedMoon = MakeLight("BedMoon", root, LightType.Directional, TexKit.Hex("#8FA6FF"), 0.7f, Vector3.zero, Quaternion.LookRotation(new Vector3(0.35f, -0.75f, -0.55f)), 0, true);
            clockLight = MakeLight("ClockLight", root, LightType.Point, TexKit.Hex("#FF6A3D"), 1.3f, new Vector3(-4.7f, 5.1f, 1.3f), Quaternion.identity, 3.8f, false);
        }

        Material segOnMat, segOffMat;

        // 七段数码管：a 上 b 右上 c 右下 d 下 e 左下 f 左上 g 中
        GameObject[] Digit(Transform face, Vector3 c, Material on, Material off)
        {
            float w = 0.3f, h = 0.5f, t = 0.055f;
            Vector3[] pos = { new Vector3(0, h / 2, 0), new Vector3(w / 2, h / 4, 0), new Vector3(w / 2, -h / 4, 0), new Vector3(0, -h / 2, 0), new Vector3(-w / 2, -h / 4, 0), new Vector3(-w / 2, h / 4, 0), Vector3.zero };
            bool[] horiz = { true, false, false, true, false, false, true };
            var segs = new GameObject[7];
            for (int i = 0; i < 7; i++)
                segs[i] = Box("Seg" + i, face, c + pos[i], horiz[i] ? new Vector3(w - t, t, 0.03f) : new Vector3(t, h / 2 - t, 0.03f), 0.01f, off, false);
            return segs;
        }

        static readonly string[] SegMap = { "abcdef", "bc", "abdeg", "abcdg", "bcfg", "acdfg", "acdefg", "abc", "abcdefg", "abcdfg" };
        string shownClock = "";
        void SetClock(string text)
        {
            if (text == shownClock) return;
            shownClock = text;
            string digits = text.Replace(":", "");
            for (int d = 0; d < clockDigits.Count && d < digits.Length; d++)
            {
                int v = digits[d] - '0';
                string on = (v >= 0 && v <= 9) ? SegMap[v] : "";
                for (int s = 0; s < 7; s++)
                    clockDigits[d][s].GetComponent<MeshRenderer>().sharedMaterial = on.IndexOf((char)('a' + s)) >= 0 ? segOnMat : segOffMat;
            }
        }

        // ---------------- 猫 ----------------
        void BuildCats()
        {
            // 12-09 第四轮：猫图改成运行时解码（XJ/CatsB：颜色 JPEG＋透明度 PNG，遮罩原样 PNG），见 Anim.LoadStatic
            Texture2D L(string n) { return Anim.LoadStatic(n); }
            xjLook = L("xj-look"); xjBite = L("xj-bite"); xjPurr = L("xj-purr"); xjWarn = L("xj-warn");
            shDrowsy = L("sh-drowsy"); shBite = L("sh-bite");
            // lumao data.json：小橘站姿 floor 0.97656、头约在 (0.17, 0.27)（从上往下量）；三花睡姿 floor 0.76623、头约在 (0.14, 0.42)
            xiaoju = CatCard.Create("Xiaoju", kitchenRoot.transform, catShader, L("xj-base"), L("xj-masks"), 3.0f, 0.97656f, new Vector2(0.17f, 1f - 0.20f));
            // 埋头吃的姿势：Gemini 网页版照 lumao 小橘站姿重画的同一只猫（12-09，art-eat/），没有换头层。
            // 宽 3.3：按前后爪间距和站姿对齐（站姿 0.493×3.0，这张 0.43×3.3≈1.42）；脚底在 411/414；头的中心约在 (0.10, 0.20)
            xjEat = CatCard.Create("XiaojuEat", kitchenRoot.transform, catShader, L("xj-eat"), null, 3.3f, 411f / 414f, new Vector2(0.10f, 0.20f));
            xjEat.footU = new[] { 0.242f, 0.396f, 0.648f, 0.85f };
            xjEat.gameObject.SetActive(false);
            sanhua = CatCard.Create("Sanhua", kitchenRoot.transform, catShader, L("sh-base"), L("sh-masks"), 2.9f, 0.76623f, new Vector2(0.13f, 1f - 0.30f));
            sanhua.transform.position = new Vector3(-2.45f, 1.86f, 6.15f);
            sanhua.flip = true;   // 头朝画面中间，字泡不出屏
            // 12-09 第三轮：三花站姿（lumao 三花站姿图层，带换头）、埋头吃、拍爪哈气（后两张 Gemini 网页版照 lumao 三花站姿重画，art-r3/）；
            // 小橘站起来扒袋子（Gemini 网页版照 lumao 小橘站姿重画，art-r3/）
            // 换头层只带 warn / bite / purr：平时用底图自己的脸，舔爪用 purr（眯眼）——每张图约 0.24 MB（gzip 后），体积预算卡在 8 MB
            shsLook = null; shsWarn = L("shs-warn"); shsBite = L("shs-bite"); shsPurr = L("shs-purr"); shsLick = shsPurr;
            // lumao 三花站姿 data.json：floor 0.98828（从上往下量）、头约在 (0.15, 0.30)；前爪 u 0.20–0.32、后爪 0.65–0.86
            shStand = CatCard.Create("SanhuaStand", kitchenRoot.transform, catShader, L("shs-base"), L("shs-masks"), 2.8f, 0.98828f, new Vector2(0.15f, 1f - 0.24f));
            shStand.footU = new[] { 0.20f, 0.32f, 0.65f, 0.86f };
            shStand.gameObject.SetActive(false);
            // 埋头吃：抠图后 512×395，脚底 0.9899，头约在 (0.11, 0.20)，前爪 u 0.246–0.379、后爪 0.73–0.80
            shEatCard = CatCard.Create("SanhuaEat", kitchenRoot.transform, catShader, L("sh-eat"), null, 3.1f, 0.9899f, new Vector2(0.11f, 0.20f));
            shEatCard.footU = new[] { 0.246f, 0.379f, 0.73f, 0.80f };
            shEatCard.gameObject.SetActive(false);
            // 拍爪哈气：512×439，脚底 0.9909，头约在 (0.20, 0.72)，前爪 u 0.25–0.334、后爪 0.779–0.859
            shSwipeCard = CatCard.Create("SanhuaSwipe", kitchenRoot.transform, catShader, L("sh-swipe"), null, 2.9f, 0.9909f, new Vector2(0.20f, 0.72f));
            shSwipeCard.footU = new[] { 0.25f, 0.334f, 0.779f, 0.859f };
            shSwipeCard.gameObject.SetActive(false);
            // 扒袋子：355×512，脚底 0.9922，头约在 (0.42, 0.84)，两只后脚 u 0.538–0.637
            xjPaw = CatCard.Create("XiaojuPaw", kitchenRoot.transform, catShader, L("xj-paw"), null, 2.4f, 0.9922f, new Vector2(0.42f, 0.84f));
            xjPaw.footU = new[] { 0.538f, 0.585f, 0.59f, 0.637f };
            xjPaw.gameObject.SetActive(false);
            var blob = FxMat(TexKit.Blob(), new Color(0, 0, 0, 0.45f));
            xjBlob = Flat("XiaojuShadow", kitchenRoot.transform, Vector3.zero, 2.4f, 0.9f, blob).transform;
            shSofaShadow = Flat("SanhuaShadow", kitchenRoot.transform, new Vector3(-2.4f, 1.87f, 6.05f), 2.6f, 0.8f, blob);
            shBlob = Flat("SanhuaFloorShadow", kitchenRoot.transform, Vector3.zero, 2.3f, 0.85f, blob).transform; shBlob.gameObject.SetActive(false);
        }

        // ---------------- 猫粮池 ----------------
        void BuildKibblePool()
        {
            kibbles = new List<Kibble>();
            var parent = new GameObject("Kibbles").transform; parent.SetParent(kitchenRoot.transform, false);
            Mesh[] meshes = { MeshKit.Nugget(1, 0.11f), MeshKit.Nugget(2, 0.11f), MeshKit.Nugget(3, 0.105f) };
            Material[] mats = { Toon(TexKit.Hex("#8A5A2B"), null, 0.1f, 0.25f), Toon(TexKit.Hex("#A8743A"), null, 0.1f, 0.25f), Toon(TexKit.Hex("#6E4521"), null, 0.1f, 0.25f) };
            var pm = kibblePhys = new PhysicsMaterial("kibble") { bounciness = 0.35f, dynamicFriction = 0.45f, staticFriction = 0.6f, bounceCombine = PhysicsMaterialCombine.Average, frictionCombine = PhysicsMaterialCombine.Average };
            for (int i = 0; i < 300; i++)
            {
                var go = new GameObject("K" + i);
                go.transform.SetParent(parent, false);
                go.AddComponent<MeshFilter>().sharedMesh = meshes[i % 3];
                var mr = go.AddComponent<MeshRenderer>(); mr.sharedMaterial = mats[(i / 3) % 3];
                var sc = go.AddComponent<SphereCollider>(); sc.radius = 0.09f; sc.sharedMaterial = pm;
                var rb = go.AddComponent<Rigidbody>();
                rb.mass = 0.02f; rb.linearDamping = 0.6f; rb.angularDamping = 3f;
                rb.collisionDetectionMode = CollisionDetectionMode.ContinuousDynamic;
                rb.interpolation = RigidbodyInterpolation.None;
                var k = go.AddComponent<Kibble>(); k.rb = rb; k.id = i;
                go.layer = KibbleLayer;   // 落点预测的射线不打猫粮
                go.SetActive(false);
                kibbles.Add(k);
            }
        }

        void BuildRings()
        {
            var tex = TexKit.Ring();
            var m = FxMat(tex, new Color(1, 0.95f, 0.85f, 0f));
            var parent = new GameObject("Rings").transform; parent.SetParent(kitchenRoot.transform, false);
            for (int i = 0; i < 28; i++)
            {
                var go = Flat("Ring" + i, parent, Vector3.zero, 1f, 1f, m);
                var r = new Ring { t = go.transform, r = go.GetComponent<MeshRenderer>() };
                r.r.enabled = false;
                rings.Add(r);
            }
        }

        // ---------------- 落点圈 ----------------
        public const int KibbleLayer = 8;
        Transform aimRing; MeshRenderer aimRingR; Material aimMat, aimDotMat;
        Transform[] aimDots; MeshRenderer[] aimDotR;
        public bool aimShown; public float aimErr, aimErrS, aimR; public string aimHit = "";

        void BuildAim()
        {
            aimMat = FxMat(TexKit.AimRing(), Color.white); aimMat.SetFloat("_ZTest", 8f); aimMat.renderQueue = 3100;
            var go = Flat("AimRing", kitchenRoot.transform, Vector3.zero, 1f, 1f, aimMat);
            aimRing = go.transform; aimRingR = go.GetComponent<MeshRenderer>(); aimRingR.enabled = false;
            aimDotMat = FxMat(Texture2D.whiteTexture, Color.white); aimDotMat.SetFloat("_ZTest", 8f); aimDotMat.renderQueue = 3100;
            aimDots = new Transform[9]; aimDotR = new MeshRenderer[9];
            for (int i = 0; i < aimDots.Length; i++)
            {
                var d = Prim(PrimitiveType.Sphere, "AimDot" + i, kitchenRoot.transform, Vector3.zero, Vector3.one * 0.07f, aimDotMat);
                aimDots[i] = d.transform; aimDotR[i] = d.GetComponent<MeshRenderer>();
                aimDotR[i].shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off; aimDotR[i].receiveShadows = false; aimDotR[i].enabled = false;
            }
        }

        void SpawnRing(Vector3 p, float strength)
        {
            var r = rings[ringCursor]; ringCursor = (ringCursor + 1) % rings.Count;
            r.birth = simT; r.strength = Mathf.Clamp(strength, 0.25f, 1f);
            r.t.position = new Vector3(p.x, Mathf.Max(0.02f, p.y - 0.06f), p.z);
        }
    }
}
