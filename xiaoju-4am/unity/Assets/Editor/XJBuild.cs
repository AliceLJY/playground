using System;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Build;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;

// 命令行构建入口：
//   Unity -batchmode -quit -projectPath <工程> -executeMethod XJBuild.BuildWeb -xjOut <输出目录> -logFile <日志>
// 每次构建前重建唯一的场景（场景里只有一个挂 XJ.Game 的空物体，其余运行时用代码搭），并把 Web 平台设置写死。
public static class XJBuild
{
    const string ScenePath = "Assets/Scenes/Main.unity";

    static string Arg(string name)
    {
        var a = Environment.GetCommandLineArgs();
        for (int i = 0; i < a.Length - 1; i++) if (a[i] == name) return a[i + 1];
        return null;
    }

    [MenuItem("XJ/Build Web")]
    public static void BuildWeb()
    {
        string outDir = Arg("-xjOut") ?? Path.GetFullPath("Builds/web");
        try
        {
            if (EditorUserBuildSettings.activeBuildTarget != BuildTarget.WebGL)
                EditorUserBuildSettings.SwitchActiveBuildTarget(BuildTargetGroup.WebGL, BuildTarget.WebGL);
            MakeScene();
            ConfigurePlayer();
            ConfigureQuality();
            var opts = new BuildPlayerOptions
            {
                scenes = new[] { ScenePath },
                locationPathName = outDir,
                target = BuildTarget.WebGL,
                targetGroup = BuildTargetGroup.WebGL,
                options = BuildOptions.None
            };
            var report = BuildPipeline.BuildPlayer(opts);
            var sum = report.summary;
            Debug.Log($"[XJBuild] result={sum.result} errors={sum.totalErrors} warnings={sum.totalWarnings} size={sum.totalSize} time={sum.totalTime} out={outDir}");
            if (sum.result != BuildResult.Succeeded) EditorApplication.Exit(1);
        }
        catch (Exception e)
        {
            Debug.LogError("[XJBuild] failed: " + e);
            EditorApplication.Exit(1);
        }
    }

    static void MakeScene()
    {
        Directory.CreateDirectory("Assets/Scenes");
        var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
        var go = new GameObject("Game");
        go.AddComponent<XJ.Game>();
        EditorSceneManager.SaveScene(scene, ScenePath);
        EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(ScenePath, true) };
    }

    static void ConfigurePlayer()
    {
        var web = NamedBuildTarget.WebGL;
        PlayerSettings.companyName = "AliceLJY";
        PlayerSettings.productName = "xiaoju-4am";
        PlayerSettings.bundleVersion = "0.1.0";
        PlayerSettings.colorSpace = ColorSpace.Linear;
        PlayerSettings.SetUseDefaultGraphicsAPIs(BuildTarget.WebGL, false);
        PlayerSettings.SetGraphicsAPIs(BuildTarget.WebGL, new[] { GraphicsDeviceType.OpenGLES3 });
        PlayerSettings.WebGL.compressionFormat = WebGLCompressionFormat.Disabled;
        PlayerSettings.WebGL.decompressionFallback = false;
        PlayerSettings.WebGL.nameFilesAsHashes = true;
        PlayerSettings.WebGL.template = "PROJECT:Xiaoju";
        PlayerSettings.WebGL.exceptionSupport = WebGLExceptionSupport.ExplicitlyThrownExceptionsOnly;
        PlayerSettings.WebGL.dataCaching = true;
        PlayerSettings.WebGL.showDiagnostics = false;
        PlayerSettings.WebGL.linkerTarget = WebGLLinkerTarget.Wasm;
        PlayerSettings.runInBackground = true;
        PlayerSettings.SplashScreen.show = false;
        PlayerSettings.SplashScreen.showUnityLogo = false;
        PlayerSettings.stripEngineCode = true;
        PlayerSettings.SetManagedStrippingLevel(web, ManagedStrippingLevel.High);
        PlayerSettings.SetIl2CppCodeGeneration(web, Il2CppCodeGeneration.OptimizeSize);
        PlayerSettings.SetIl2CppCompilerConfiguration(web, Il2CppCompilerConfiguration.Master);
        PlayerSettings.SetScriptingBackend(web, ScriptingImplementation.IL2CPP);
        // Web 的代码优化选项在 UnityEditor.WebGL.UserBuildSettings 里，用反射设成「体积优先」，找不到就跳过
        try
        {
            var t = AppDomain.CurrentDomain.GetAssemblies().SelectMany(a => { try { return a.GetTypes(); } catch { return new Type[0]; } })
                .FirstOrDefault(x => x.FullName == "UnityEditor.WebGL.UserBuildSettings");
            var p = t?.GetProperty("codeOptimization");
            if (p != null)
            {
                var v = Enum.Parse(p.PropertyType, "DiskSize");
                p.SetValue(null, v);
                Debug.Log("[XJBuild] codeOptimization=" + p.GetValue(null));
            }
            else Debug.Log("[XJBuild] codeOptimization property not found, left as is");
        }
        catch (Exception e) { Debug.Log("[XJBuild] codeOptimization not set: " + e.Message); }
    }

    static void ConfigureQuality()
    {
        int cur = QualitySettings.GetQualityLevel();
        for (int i = 0; i < QualitySettings.names.Length; i++)
        {
            QualitySettings.SetQualityLevel(i, false);
            QualitySettings.antiAliasing = 4;
            QualitySettings.shadows = ShadowQuality.All;
            QualitySettings.shadowResolution = ShadowResolution.Medium;
            QualitySettings.shadowDistance = 26f;
            QualitySettings.shadowCascades = 1;
            QualitySettings.pixelLightCount = 2;
            QualitySettings.vSyncCount = 0;
        }
        QualitySettings.SetQualityLevel(cur, false);
    }
}

// 猫图层导入设置：不压缩（Pages 会 gzip），最大 512，遮罩按线性数据读
public class XJTextureImport : AssetPostprocessor
{
    void OnPreprocessTexture()
    {
        if (!assetPath.Contains("Resources/XJ/Cats/")) return;
        var ti = (TextureImporter)assetImporter;
        ti.textureType = TextureImporterType.Default;
        ti.alphaIsTransparency = !assetPath.EndsWith("-masks.png");
        ti.sRGBTexture = !assetPath.EndsWith("-masks.png");
        ti.mipmapEnabled = true;
        ti.wrapMode = TextureWrapMode.Clamp;
        ti.maxTextureSize = 512;
        ti.textureCompression = TextureImporterCompression.Uncompressed;
        ti.npotScale = TextureImporterNPOTScale.None;
        var ps = ti.GetPlatformTextureSettings("WebGL");
        ps.overridden = true; ps.maxTextureSize = 512;
        ps.format = assetPath.EndsWith("-masks.png") ? TextureImporterFormat.RGB24 : TextureImporterFormat.RGBA32;
        ti.SetPlatformTextureSettings(ps);
    }
}
