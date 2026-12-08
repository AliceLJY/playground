// 猫卡片：底图 + 换头层，按 lumao 的遮罩（r 头部区域、b 不含胸口的头）只在头部区域替换，表情切换没有接缝
Shader "XJ/CatCard"
{
    Properties
    {
        _MainTex ("Base", 2D) = "white" {}
        _HeadTex ("Head", 2D) = "black" {}
        _MaskTex ("Mask", 2D) = "black" {}
        _HeadOn ("Head on", Float) = 0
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
            sampler2D _MainTex; sampler2D _HeadTex; sampler2D _MaskTex;
            float _HeadOn; float4 _Tint;
            struct v2f { float4 pos : SV_POSITION; float2 uv : TEXCOORD0; };
            v2f vert(appdata_base v)
            {
                v2f o;
                o.pos = UnityObjectToClipPos(v.vertex);
                o.uv = v.texcoord.xy;
                return o;
            }
            float4 frag(v2f i) : SV_Target
            {
                float4 b = tex2D(_MainTex, i.uv);
                float4 h = tex2D(_HeadTex, i.uv);
                float3 m = tex2D(_MaskTex, i.uv).rgb;
                float w = saturate(max(m.b, m.r) * 1.6) * _HeadOn;
                float4 o = lerp(float4(b.rgb * b.a, b.a), float4(h.rgb * h.a, h.a), w);
                o.rgb *= _Tint.rgb;
                clip(o.a - 0.02);
                return o;
            }
            ENDCG
        }
    }
}
