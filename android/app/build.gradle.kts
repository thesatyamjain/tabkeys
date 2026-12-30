plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.tabkeys.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.tabkeys.app"
        minSdk = 24
        targetSdk = 35
        versionCode = 61
        versionName = "0.7.27"
    }

    val ksPath = System.getenv("ANDROID_KEYSTORE_PATH")?.trim().orEmpty()
    val ksPass = System.getenv("ANDROID_KEYSTORE_PASSWORD")?.trim().orEmpty()
    val ksAlias = System.getenv("ANDROID_KEY_ALIAS")?.trim().orEmpty()
    val keyPass = System.getenv("ANDROID_KEY_PASSWORD")?.trim().orEmpty()
    val hasPersistentKey = ksPath.isNotEmpty() && ksPass.isNotEmpty() && ksAlias.isNotEmpty() && keyPass.isNotEmpty() && file(ksPath).exists()

    signingConfigs {
        if (hasPersistentKey) {
            create("tabkeys") {
                storeFile = file(ksPath)
                storeType = "PKCS12"
                storePassword = ksPass
                keyAlias = ksAlias
                keyPassword = keyPass
            }
        }
    }

    buildTypes {
        getByName("debug") {
            if (hasPersistentKey) {
                signingConfig = signingConfigs.getByName("tabkeys")
            }
        }
        release {
            isMinifyEnabled = false
            if (hasPersistentKey) {
                signingConfig = signingConfigs.getByName("tabkeys")
            }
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

tasks.register<Copy>("syncWebAssets") {
    from("../../static") {
        include("index.html", "style.css", "app.js", "glide.js", "words.js", "icon.svg", "fonts/cascadia-mono-700.woff2")
    }
    into("src/main/assets/web")
}

tasks.named("preBuild") {
    dependsOn("syncWebAssets")
}

dependencies {
    implementation("androidx.core:core:1.15.0")
    implementation("com.journeyapps:zxing-android-embedded:4.3.0")
    implementation("com.google.zxing:core:3.5.3")
}
