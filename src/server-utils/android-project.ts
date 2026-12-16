import type {NoctOwnershipCertificate} from './ownership-cert';
import type {ZipInputEntry} from './zip-builder';

export function buildAndroidNativeProjectEntries(params: {
  portableHtml: string;
  certificate: NoctOwnershipCertificate;
  certificateHtml: string;
  icon192?: Uint8Array;
  icon512?: Uint8Array;
}): ZipInputEntry[] {
  const root = 'odominio-android-app';

  const settingsGradle = `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "Odominio"
include(":app")
`;

  const rootBuildGradle = `plugins {
    id("com.android.application") version "8.6.0" apply false
    id("org.jetbrains.kotlin.android") version "2.0.20" apply false
}
`;

  const appBuildGradle = `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "br.com.odominio.cerebroreal"
    compileSdk = 35

    defaultConfig {
        applicationId = "br.com.odominio.cerebroreal"
        minSdk = 24
        targetSdk = 35
        versionCode = 12
        versionName = "12.0.48"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
}
`;

  const androidManifest = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />

    <application
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:label="Ødominio"
        android:roundIcon="@mipmap/ic_launcher"
        android:supportsRtl="true"
        android:theme="@style/Theme.AppCompat.NoActionBar">
        <activity
            android:name=".MainActivity"
            android:configChanges="orientation|screenSize|keyboardHidden"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`;

  const mainActivityKt = `package br.com.odominio.cerebroreal

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.webkit.DownloadListener
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
            != PackageManager.PERMISSION_GRANTED
        ) {
            ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.RECORD_AUDIO), 1001)
        }

        webView = WebView(this)
        webView.setBackgroundColor(0xFF070A0E.toInt())
        setContentView(webView)

        val settings: WebSettings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.allowFileAccess = true
        settings.allowContentAccess = true
        settings.mediaPlaybackRequiresUserGesture = false

        webView.webViewClient = WebViewClient()
        webView.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest) {
                request.grant(request.resources)
            }
        }
        webView.setDownloadListener(DownloadListener { url, _, _, _, _ ->
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
            startActivity(intent)
        })

        webView.loadUrl("file:///android_asset/www/index.html")
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (this::webView.isInitialized && webView.canGoBack()) {
            webView.goBack()
        } else {
            super.onBackPressed()
        }
    }
}
`;

  const readme = [
    'ØDOMINIO - KIT APLICATIVO ANDROID NATIVO + TERMINAL + CERTIFICADO 00_48',
    '========================================================================',
    '',
    `Proprietario / Titular: ${params.certificate.ownerName} (${params.certificate.ownerEmail})`,
    `Certificado ID: ${params.certificate.certificateId}`,
    `Fingerprint SHA-256: ${params.certificate.sha256Fingerprint}`,
    '',
    '1) EXECUCAO DIRETA NO CELULAR (SEM COMPILAR):',
    '   - Abra app/src/main/assets/www/index.html direto no Chrome do seu celular,',
    '     ou instale via PWA WebAPK abrindo o link do app em uma aba direta no Chrome Android',
    '     -> menu (⋮) -> "Instalar aplicativo" (gera um WebAPK Android real na gaveta de apps).',
    '',
    '   - Para chat e busca Luma, configure no campo "Servidor Ødominio" a URL HTTPS do servidor com uma chave Gemini ativa.',
    '',
    '2) GERAR O ARQUIVO .APK NATIVO (ANDROID STUDIO):',
    '   - Extraia este .zip e abra a pasta "odominio-android-app" no Android Studio.',
    '   - Clique em Build -> Build Bundle(s) / APK(s) -> Build APK(s).',
    '   - Instale o app-debug.apk / app-release.apk gerado diretamente no seu celular Android.',
    '',
    '3) CERTIFICADO CRIPTOGRAFICO DA SUA IA:',
    '   - CERTIFICADO-PROPRIEDADE.json (prova ECDSA P-256 + SHA-256 verificavel)',
    '   - CERTIFICADO-PROPRIEDADE.html (documento visual imprimivel)',
    '',
  ].join('\n');

  const entries: ZipInputEntry[] = [
    {
      path: `${root}/settings.gradle.kts`,
      data: Buffer.from(settingsGradle, 'utf-8'),
    },
    {
      path: `${root}/build.gradle.kts`,
      data: Buffer.from(rootBuildGradle, 'utf-8'),
    },
    {
      path: `${root}/gradle.properties`,
      data: Buffer.from('android.useAndroidX=true\n', 'utf-8'),
    },
    {
      path: `${root}/app/build.gradle.kts`,
      data: Buffer.from(appBuildGradle, 'utf-8'),
    },
    {
      path: `${root}/app/src/main/AndroidManifest.xml`,
      data: Buffer.from(androidManifest, 'utf-8'),
    },
    {
      path: `${root}/app/src/main/java/br/com/odominio/cerebroreal/MainActivity.kt`,
      data: Buffer.from(mainActivityKt, 'utf-8'),
    },
    {
      path: `${root}/app/src/main/assets/www/index.html`,
      data: Buffer.from(params.portableHtml, 'utf-8'),
    },
    {
      path: `${root}/CERTIFICADO-PROPRIEDADE.json`,
      data: Buffer.from(JSON.stringify(params.certificate, null, 2), 'utf-8'),
    },
    {
      path: `${root}/CERTIFICADO-PROPRIEDADE.html`,
      data: Buffer.from(params.certificateHtml, 'utf-8'),
    },
    {
      path: `${root}/LEIA-ME-ANDROID-APK.txt`,
      data: Buffer.from(readme, 'utf-8'),
    },
  ];

  if (params.icon192) {
    entries.push({
      path: `${root}/app/src/main/res/mipmap-xhdpi/ic_launcher.png`,
      data: params.icon192,
      compress: false,
    });
  }
  if (params.icon512) {
    entries.push({
      path: `${root}/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png`,
      data: params.icon512,
      compress: false,
    });
  }

  return entries;
}
