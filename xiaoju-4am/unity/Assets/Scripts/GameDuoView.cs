using UnityEngine;

namespace XJ
{
    // 12-09 第三轮的画面：三花（沙发上睡 / 站 / 埋头吃 / 拍爪哈气）、三花的碗放下来、打起来时碗打翻、摸猫的手。只读状态，不改规则。
    public partial class Game
    {
        bool sBowlClinked;
        static readonly Vector3 PetShoulder = new Vector3(-1.2f, 9.6f, -0.8f);   // 从左上方伸进来（从右边伸会和睡裤腿混在一起）

        // 把卡片挪到「头在 target 那一点」（只挪水平方向，脚还在地上）；卡片朝镜头转会带着头一起动，挪两次
        void PlaceHead(CatCard c, Vector3 target)
        {
            for (int i = 0; i < 2; i++)
            {
                c.Face(cam);
                Vector3 d = target - c.HeadWorld(); d.y = 0f;
                c.transform.position += d;
            }
            c.Face(cam);
        }

        void UpdateSanhuaView(bool bed)
        {
            bool asleep = !sAwake || sh == ShMode.Sleep || sh == ShMode.Wake;
            shWalkingView = false; shBobView = 0f;
            bool shown = !bed && phase != Phase.End;
            bool eatPose = sAwake && (sh == ShMode.Steal || (sh == ShMode.Eat && (shEatStage == 1 || shEatStage == 4)));
            bool swipePose = sAwake && (sh == ShMode.Fight ? Mathf.Sin(simT * 9f) > -0.2f : simT - shSwipeT < 0.4f) && !eatPose;
            sanhua.gameObject.SetActive(asleep);
            if (shSofaShadow != null) shSofaShadow.SetActive(asleep);
            shStand.gameObject.SetActive(shown && !asleep && !eatPose && !swipePose);
            shEatCard.gameObject.SetActive(shown && !asleep && eatPose);
            shSwipeCard.gameObject.SetActive(shown && !asleep && swipePose);
            shBlob.gameObject.SetActive(shown && !asleep && sh != ShMode.Hop);

            if (asleep)
            {
                if (phase == Phase.Fail) sanhua.SetHead(shBite);
                else if (sh == ShMode.Wake) sanhua.SetHead(arriveWhy == 0 ? shDrowsy : shBite);
                else if (wake >= Rules.DrowsyAt && phase == Phase.Kitchen) sanhua.SetHead(shDrowsy);
                else sanhua.SetHead(null);
                sanhua.SetTint(TexKit.Hex("#B8C3F2"));
                sanhua.roll = sh == ShMode.Wake ? Mathf.Sin(Mathf.Min(1f, shT * 3f) * Mathf.PI) * 4f : 0f;
                sanhua.Face(cam);
                return;
            }
            Color tint = TexKit.Hex("#FFF1DE");
            if (eatPose)
            {
                Vector3 head = sh == ShMode.Steal || shEatStage == 4 ? SniffHead() : SHead();
                shEatCard.flip = false; shEatCard.roll = 0f; shEatCard.SetTint(tint);
                shEatCard.transform.position = shPos;
                PlaceHead(shEatCard, head);
                shBlob.position = new Vector3(shEatCard.transform.position.x, 0.03f, shEatCard.transform.position.z + 0.1f);
                return;
            }
            float bob = 0f, roll = 0f; Vector3 lean = Vector3.zero;
            bool walking = sh == ShMode.Walk || sh == ShMode.Home || sh == ShMode.Go || (sh == ShMode.Eat && (shEatStage == 0 || shEatStage == 3));
            if (walking) bob = Mathf.Abs(Mathf.Sin(shT * Mathf.PI * 4f)) * 0.06f;
            shWalkingView = walking; shBobView = bob;
            if (sh == ShMode.Envy) { float k = Smooth(shT / 0.5f); lean = new Vector3(0.12f * k, 0f, -0.05f * k); roll = -6f * k; }
            if (sh == ShMode.Fight) roll = Mathf.Cos(simT * 29f) * 14f;
            CatCard c = swipePose ? shSwipeCard : shStand;
            c.flip = shFaceRight; c.roll = shFaceRight ? -roll : roll; c.SetTint(tint);
            // 守碗时往右让一点，前爪不踩进碗
            float so = (sh == ShMode.Wait || sh == ShMode.Envy || (sh == ShMode.Eat && shEatStage == 2)) ? 1f : 0f;
            c.transform.position = shPos + StandOff * 0.6f * so + lean + new Vector3(0f, bob, 0f);
            if (c == shStand)
            {
                Texture2D h = shsLook;
                if (Petting() && petWho == 2 && simT - shSwipeT > 0.4f) h = shsPurr;
                else if (sh == ShMode.Eat && shEatStage == 5) h = shsLick;
                else if (simT - shSayT < 0.5f && shSayText.StartsWith("哈")) h = shsBite;
                else if (sh == ShMode.Envy || sh == ShMode.Shoved || sh == ShMode.Go || fight >= 65f) h = shsWarn;
                shStand.SetHead(h);
            }
            c.Face(cam);
            shBlob.position = new Vector3(shPos.x, 0.03f, shPos.z + 0.1f);
        }

        void SimBowls()
        {
            // 三花的碗：三花来了 0.5 s 后从上面放下来（0.35 s），落地「叮」一声
            bool showS = sAwake && simT - arriveT >= 0.5f && !InBedroom();
            if (sBowlGo.activeSelf != showS) sBowlGo.SetActive(showS);
            if (!sAwake) sBowlClinked = false;
            if (showS)
            {
                float d = SBowlDrop();
                Vector3 p = sBowlPos + Vector3.up * (1f - d) * 2.2f;
                Quaternion r = Quaternion.identity;
                if (phase == Phase.Fail) { float k = Smooth(phaseT / 0.4f); r = Quaternion.Euler(0f, 0f, 38f * k); p += new Vector3(-0.25f * k, 0.25f * k, 0f); }
                sBowlGo.transform.localPosition = p; sBowlGo.transform.localRotation = r;
                if (d >= 1f && !sBowlClinked) { sBowlClinked = true; if (sfx != null) sfx.BowlTick(9f); }
            }
            // 打起来：小橘的碗也翻
            if (phase == Phase.Fail && sAwake)
            {
                float k = Smooth(phaseT / 0.4f);
                bowlGo.transform.localPosition = bowlPos + new Vector3(0.3f * k, 0.3f * k, 0f);
                bowlGo.transform.localRotation = Quaternion.Euler(0f, 0f, -42f * k);
                fillRing.gameObject.SetActive(k < 0.05f);
            }
            else if (bowlGo.transform.localRotation != Quaternion.identity || !fillRing.gameObject.activeSelf)
            {
                bowlGo.transform.localPosition = bowlPos; bowlGo.transform.localRotation = Quaternion.identity; fillRing.gameObject.SetActive(true);
            }
        }

        // 摸猫的手：从上面伸下来，在头和背之间顺毛摸两下，再收回去
        void UpdatePetView()
        {
            bool on = Petting() && phase == Phase.Kitchen && !InBedroom();
            if (petArm.gameObject.activeSelf != on) { petArm.gameObject.SetActive(on); petHand.gameObject.SetActive(on); }
            if (!on) return;
            CatCard c = petWho == 1 ? ActiveCat() : ActiveSh();
            float t = (simT - petT) / Rules.PetDur;
            // 从头后面顺着背往尾巴摸（不摸在字泡底下）
            // 图里猫头在左、身子往右（WorldAt 已经算上翻转），往右挪就是往背上摸
            // 12-09 第四轮：手往镜头这边挪 0.45（原来和卡片几乎同一平面，被猫挡住、橘色背上看不出来），主要摸在背上，不在字泡底下
            Vector3 toCam = cam.transform.position - c.transform.position; toCam.y = 0f; toCam = toCam.normalized * 0.45f;
            // 手贴着背：从肩胛（头后面）摸到腰，高度取猫背那一条线（头顶往下一点），不悬在头上
            float backV = Mathf.Min(c.headUV.y - 0.08f, 0.74f);
            Vector3 head = c.WorldAt(c.headUV.x + 0.2f, backV) + Vector3.up * 0.06f + toCam;
            Vector3 back = c.WorldAt(c.headUV.x + 0.46f, backV - 0.04f) + Vector3.up * 0.06f + toCam;
            Vector3 start = Vector3.Lerp(PetShoulder, head, 0.55f);
            Vector3 hp;
            if (t < 0.2f) hp = Vector3.Lerp(start, head, Smooth(t / 0.2f));
            else if (t < 0.85f) { float u = (t - 0.2f) / 0.65f; float w = Mathf.Abs(Mathf.Sin(u * Mathf.PI * 2f)); hp = Vector3.Lerp(head, back, w); }
            else hp = Vector3.Lerp(head, start, Smooth((t - 0.85f) / 0.15f));
            petHand.position = hp;
            Vector3 d = hp - PetShoulder;
            petHand.rotation = Quaternion.LookRotation(new Vector3(d.x, 0f, d.z).sqrMagnitude > 1e-4f ? new Vector3(d.x, 0f, d.z) : Vector3.forward);
            petArm.position = (PetShoulder + hp) * 0.5f;
            petArm.rotation = Quaternion.FromToRotation(Vector3.up, d);
            petArm.localScale = new Vector3(0.58f, d.magnitude * 0.5f, 0.58f);
        }
    }
}
