using System.Runtime.InteropServices;

namespace XJ
{
    // C# → 页面。编辑器里不调 jslib。
    public static class Bridge
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        [DllImport("__Internal")] static extern void XJ_Publish(string json);
#endif
        public static void Publish(string json)
        {
#if UNITY_WEBGL && !UNITY_EDITOR
            XJ_Publish(json);
#endif
        }
    }
}
