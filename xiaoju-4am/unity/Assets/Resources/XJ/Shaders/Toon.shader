// 卡通光照：半兰伯特包裹光 + 半球环境光 + 边缘光 + 可选高光，支持阴影、点光源（ForwardAdd）和 GPU 实例化
Shader "XJ/Toon"
{
    Properties
    {
        _Color ("Color", Color) = (1,1,1,1)
        _MainTex ("Texture", 2D) = "white" {}
        _Emission ("Emission", Color) = (0,0,0,0)
        _Rim ("Rim", Range(0,1)) = 0.18
        _Wrap ("Wrap", Range(0,1)) = 0.45
        _Spec ("Spec", Range(0,1)) = 0
        _VCol ("Use vertex color", Float) = 0
    }
    SubShader
    {
        Tags { "RenderType"="Opaque" "Queue"="Geometry" }
        CGINCLUDE
        #include "UnityCG.cginc"
        #include "Lighting.cginc"
        #include "AutoLight.cginc"
        sampler2D _MainTex; float4 _MainTex_ST;
        float4 _Emission; float _Rim; float _Wrap; float _Spec; float _VCol;
        float4 _XJAmbTop; float4 _XJAmbBot; float4 _XJRimColor;
        UNITY_INSTANCING_BUFFER_START(Props)
            UNITY_DEFINE_INSTANCED_PROP(float4, _Color)
        UNITY_INSTANCING_BUFFER_END(Props)

        struct appdata
        {
            float4 vertex : POSITION;
            float3 normal : NORMAL;
            float2 uv : TEXCOORD0;
            float2 uv1 : TEXCOORD1;
            float4 color : COLOR;
            UNITY_VERTEX_INPUT_INSTANCE_ID
        };
        struct v2f
        {
            float4 pos : SV_POSITION;
            float2 uv : TEXCOORD0;
            float3 wn : TEXCOORD1;
            float3 wp : TEXCOORD2;
            float4 col : COLOR;
            UNITY_LIGHTING_COORDS(3,4)
            UNITY_VERTEX_INPUT_INSTANCE_ID
        };
        v2f vertToon(appdata v)
        {
            v2f o;
            UNITY_INITIALIZE_OUTPUT(v2f, o);
            UNITY_SETUP_INSTANCE_ID(v);
            UNITY_TRANSFER_INSTANCE_ID(v, o);
            o.pos = UnityObjectToClipPos(v.vertex);
            o.uv = TRANSFORM_TEX(v.uv, _MainTex);
            o.wn = UnityObjectToWorldNormal(v.normal);
            o.wp = mul(unity_ObjectToWorld, v.vertex).xyz;
            o.col = lerp(float4(1,1,1,1), v.color, _VCol) * UNITY_ACCESS_INSTANCED_PROP(Props, _Color);
            UNITY_TRANSFER_LIGHTING(o, v.uv1);
            return o;
        }
        ENDCG

        Pass
        {
            Tags { "LightMode"="ForwardBase" }
            CGPROGRAM
            #pragma vertex vertToon
            #pragma fragment frag
            #pragma target 3.0
            #pragma multi_compile_fwdbase nolightmap nodirlightmap nodynlightmap novertexlight
            #pragma multi_compile_instancing
            float4 frag(v2f i) : SV_Target
            {
                UNITY_SETUP_INSTANCE_ID(i);
                float3 n = normalize(i.wn);
                float3 l = normalize(_WorldSpaceLightPos0.xyz);
                float3 vd = normalize(_WorldSpaceCameraPos - i.wp);
                float3 alb = tex2D(_MainTex, i.uv).rgb * i.col.rgb;
                UNITY_LIGHT_ATTENUATION(atten, i, i.wp);
                float wrap = saturate((dot(n, l) + _Wrap) / (1 + _Wrap));
                float3 amb = lerp(_XJAmbBot.rgb, _XJAmbTop.rgb, n.y * 0.5 + 0.5);
                float3 h = normalize(l + vd);
                float spec = pow(saturate(dot(n, h)), 40) * _Spec * atten;
                float rim = pow(1 - saturate(dot(n, vd)), 3) * _Rim;
                float3 c = alb * (amb + _LightColor0.rgb * wrap * atten) + _LightColor0.rgb * spec + rim * _XJRimColor.rgb + _Emission.rgb;
                return float4(c, 1);
            }
            ENDCG
        }

        Pass
        {
            Tags { "LightMode"="ForwardAdd" }
            Blend One One
            ZWrite Off
            CGPROGRAM
            #pragma vertex vertToon
            #pragma fragment fragAdd
            #pragma target 3.0
            #pragma multi_compile_fwdadd
            #pragma skip_variants POINT_COOKIE DIRECTIONAL_COOKIE
            #pragma multi_compile_instancing
            float4 fragAdd(v2f i) : SV_Target
            {
                UNITY_SETUP_INSTANCE_ID(i);
                float3 n = normalize(i.wn);
                float3 l = normalize(UnityWorldSpaceLightDir(i.wp));
                float3 alb = tex2D(_MainTex, i.uv).rgb * i.col.rgb;
                UNITY_LIGHT_ATTENUATION(atten, i, i.wp);
                float wrap = saturate((dot(n, l) + _Wrap) / (1 + _Wrap));
                return float4(alb * _LightColor0.rgb * wrap * atten, 1);
            }
            ENDCG
        }

        Pass
        {
            Tags { "LightMode"="ShadowCaster" }
            CGPROGRAM
            #pragma vertex vertShadow
            #pragma fragment fragShadow
            #pragma target 3.0
            #pragma multi_compile_shadowcaster
            #pragma multi_compile_instancing
            struct v2fs { V2F_SHADOW_CASTER; };
            v2fs vertShadow(appdata_base v)
            {
                v2fs o;
                UNITY_SETUP_INSTANCE_ID(v);
                TRANSFER_SHADOW_CASTER_NORMALOFFSET(o)
                return o;
            }
            float4 fragShadow(v2fs i) : SV_Target { SHADOW_CASTER_FRAGMENT(i) }
            ENDCG
        }
    }
}
