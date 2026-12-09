// 12-09 第四轮：动作帧卡片。颜色在 JPEG 图集（_MainTex，sRGB）、透明度在另一张单通道图（_AlphaTex 的 r），
// _Rect 选图集里的一格（xy 左下角、zw 宽高，都是 uv）；输出预乘透明，和 CatCard 一样
Shader "XJ/CatAnim"
{
    Properties
    {
        _MainTex ("RGB", 2D) = "white" {}
        _AlphaTex ("Alpha", 2D) = "white" {}
        _Rect ("Rect", Vector) = (0,0,1,1)
        _Tint ("Tint", Color) = (1,1,1,1)
    }
    SubShader
    {
        Tags { "Queue"="Transparent" "RenderType"="Transparent" "IgnoreProjector"="True" }
        Cull Off
        ZWrite Off
        Blend One OneMinusSrcAlpha
        Pass
        {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            sampler2D _MainTex; sampler2D _AlphaTex;
            float4 _Rect; float4 _Tint;
            struct v2f { float4 pos : SV_POSITION; float2 uv : TEXCOORD0; };
            v2f vert(appdata_base v)
            {
                v2f o;
                o.pos = UnityObjectToClipPos(v.vertex);
                o.uv = _Rect.xy + v.texcoord.xy * _Rect.zw;
                return o;
            }
            float4 frag(v2f i) : SV_Target
            {
                float3 c = tex2D(_MainTex, i.uv).rgb;
                float a = tex2D(_AlphaTex, i.uv).r;
                float4 o = float4(c * a * _Tint.rgb, a);
                clip(o.a - 0.02);
                return o;
            }
            ENDCG
        }
    }
}
