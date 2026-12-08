using UnityEngine;

namespace XJ
{
    // 每帧把模拟状态画出来：机位、袋子与胳膊、两只猫的表情、钟、波纹、震屏。只读状态，不改规则。
    public partial class Game
    {
        static readonly Vector3 BedCam = new Vector3(-2.2f, 9.4f, -5.8f), BedLook = new Vector3(-3.8f, 3.0f, 0.8f);
        Vector3 camK = new Vector3(0.3f, 8.4f, -9.8f), lookK = new Vector3(0.1f, 1.7f, 2.4f);
        Vector3 camB = BedCam, lookB = BedLook;
        float halfWK = 2.6f, halfWB = 3.1f;

        bool InBedroom()
        {
            return phase == Phase.Bedroom || phase == Phase.End
                || (phase == Phase.ToKitchen && phaseT < 0.45f)
                || (phase == Phase.ToBed && phaseT >= 0.45f);
        }

        void UpdateView(float rdt)
        {
            if (cam == null) return;
            bool bed = InBedroom();

            // 灯与环境光
            kitchenKey.enabled = !bed; kitchenFill.enabled = !bed; kitchenMoon.enabled = !bed;
            bedMoon.enabled = bed; clockLight.enabled = bed;
            Shader.SetGlobalColor("_XJAmbTop", bed ? TexKit.Hex("#2A3360") : TexKit.Hex("#2E3863"));
            Shader.SetGlobalColor("_XJAmbBot", bed ? TexKit.Hex("#15132A") : TexKit.Hex("#1A1730"));

            // 机位：竖屏时按横向宽度反推视角，宽屏时保持最小视角、两侧多露出来
            Vector3 pos = bed ? BedroomOrigin + camB : camK;
            Vector3 look = bed ? BedroomOrigin + lookB : lookK;
            float halfW = bed ? halfWB : halfWK;
            float dist = (look - pos).magnitude;
            float aspect = Mathf.Max(0.3f, cam.aspect);
            float vfov = 2f * Mathf.Atan(halfW / dist / aspect) * Mathf.Rad2Deg;
            cam.fieldOfView = Mathf.Clamp(vfov, bed ? 46f : 42f, 74f);
            float s = trauma * trauma;
            Quaternion rot = Quaternion.LookRotation(look - pos) * Quaternion.Euler(0, 0, (Mathf.PerlinNoise(simT * 18f, 7.3f) - 0.5f) * 7f * s);
            cam.transform.rotation = rot;
            cam.transform.position = pos + rot * new Vector3(Mathf.PerlinNoise(simT * 21f, 1.7f) - 0.5f, Mathf.PerlinNoise(3.1f, simT * 21f) - 0.5f, 0f) * 0.6f * s;

            // 袋子与胳膊
            bagPivot.position = BagPivot();
            bagPivot.rotation = Quaternion.Euler(0, 0, tilt + shakeTilt);
            Vector3 grip = bagPivot.TransformPoint(new Vector3(BagW * 0.5f + 0.1f, BagH * 0.12f, 0f));
            hand.position = grip; hand.rotation = bagPivot.rotation;
            Vector3 d = grip - Shoulder;
            arm.position = (Shoulder + grip) * 0.5f;
            arm.rotation = Quaternion.FromToRotation(Vector3.up, d);
            arm.localScale = new Vector3(0.62f, d.magnitude * 0.5f + 0.2f, 0.62f);

            // 小橘
            xiaoju.gameObject.SetActive(phase != Phase.End && !(phase == Phase.ToBed && phaseT >= 0.45f));
            if (bed)
            {
                float since = simT - headBiteT;
                float step = since < 0.5f ? Mathf.Sin(since / 0.5f * Mathf.PI) : 0f;
                xiaoju.transform.position = BedroomOrigin + new Vector3(-1.85f - 0.35f * step, 2.55f, 0.95f);
                xiaoju.flip = false; xiaoju.roll = 0f;
                xiaoju.SetHead(since < 0.55f ? xjBite : xjLook);
                xiaoju.SetTint(TexKit.Hex("#C9D2FF"));
                xjBlob.gameObject.SetActive(false);
                eyeOpenR.SetActive(meows >= 2 && phase == Phase.Bedroom);
                eyeClosedR.SetActive(!eyeOpenR.activeSelf);
            }
            else
            {
                float bob = 0f, roll = 0f;
                if (cat == CatMode.Rub) roll = Mathf.Sin(catT * 2.2f * Mathf.PI * 2f) * 5f;
                if (cat == CatMode.Approach || cat == CatMode.Return) bob = Mathf.Abs(Mathf.Sin(catT * Mathf.PI * 4f)) * 0.06f;
                if (cat == CatMode.Eat && catT > 0.8f) { bob = -Mathf.Abs(Mathf.Sin((catT - 0.8f) * Mathf.PI * 1.6f)) * 0.12f; roll = -6f; }
                xiaoju.transform.position = catPos + new Vector3(0, bob, 0);
                xiaoju.flip = catFaceRight; xiaoju.roll = catFaceRight ? -roll : roll;
                Texture2D h = xjLook;
                if (cat == CatMode.Rub || cat == CatMode.Eat) h = xjPurr;
                else if (simT - headBiteT < 0.5f) h = xjBite;
                else if (meow > 75f) h = xjWarn;
                xiaoju.SetHead(h);
                xiaoju.SetTint(TexKit.Hex("#FFF1DE"));
                xjBlob.gameObject.SetActive(true);
                xjBlob.position = new Vector3(catPos.x, 0.03f, catPos.z + 0.1f);
            }
            xiaoju.Face(cam);

            // 三花
            if (phase == Phase.Fail) sanhua.SetHead(shBite);
            else if (wake >= Rules.DrowsyAt && (phase == Phase.Kitchen)) sanhua.SetHead(shDrowsy);
            else sanhua.SetHead(null);
            sanhua.SetTint(TexKit.Hex("#B8C3F2"));
            sanhua.roll = phase == Phase.Fail ? Mathf.Sin(Mathf.Min(1f, (simT - hissT) * 3f) * Mathf.PI) * 4f : 0f;
            sanhua.Face(cam);

            // 钟
            SetClock(ClockText());

            // 刻度线：快满时变亮
            float fillK = Mathf.Clamp01(inBowl / (float)Mathf.Max(1, Rules.Target));
            fillMat.SetColor("_Emission", Color.Lerp(TexKit.Hex("#9C2F2A"), TexKit.Hex("#FF7A63"), fillK));

            // 落地波纹：0.7 秒扩散变淡
            foreach (var r in rings)
            {
                float age = simT - r.birth;
                if (age < 0f || age > 0.7f) { if (r.r.enabled) r.r.enabled = false; continue; }
                r.r.enabled = true;
                float k = age / 0.7f;
                float size = 0.35f + (0.6f + 1.4f * r.strength) * Mathf.Sqrt(k);
                r.t.localScale = new Vector3(size, 1f, size);
                mpb.SetColor("_Color", new Color(1f, 0.93f, 0.8f, (1f - k) * 0.85f * r.strength));
                r.r.SetPropertyBlock(mpb);
            }

            if (sfx != null) sfx.SetPurr(phase == Phase.Eating ? 1f : 0f);
            if (phase != Phase.Kitchen && sfx != null) sfx.SetRustle(0f);
        }
    }
}
