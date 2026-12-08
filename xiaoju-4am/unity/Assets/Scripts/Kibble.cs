using UnityEngine;

namespace XJ
{
    // 一粒猫粮：碰撞交给 Game 统一记账（撒没撒、落地噪声、波纹）
    public class Kibble : MonoBehaviour
    {
        public Rigidbody rb;
        public int id;
        public int hits;          // 已经算过噪声的落地次数
        public bool spilled;      // 碰过地板或餐垫
        public bool onMat;
        public bool touchedBowl;
        public bool crossed;      // 是否已经穿过碗沿高度（给自动驾驶估落点）
        public float spawnT;
        public float noise;       // 它给三花加过的噪声（被捞回碗里时撤销）
        public bool bonked;       // 砸到过小橘的头、弹出去了

        void OnCollisionEnter(Collision c)
        {
            if (Game.I != null) Game.I.OnKibbleHit(this, c);
        }
    }
}
