# android

Android tablet client (`com.tabkeys.app`, v0.7.25, `versionCode = 59`, `minSdk = 24`, `targetSdk = 35`, Java/Kotlin JVM 17). Hosts the bundled web keyboard in a WebView and also provides a zero-WebView native keyboard with Bluetooth RFCOMM and Bluetooth HID support.

## Key Files

- `app/src/main/java/com/tabkeys/app/MainActivity.kt` — Launcher activity (`singleTop`); hosts the WebView frontend, QR scan integration, LAN/UDP discovery, and app update installation via `FileProvider`.
- `app/src/main/java/com/tabkeys/app/NativeKeyboardActivity.kt` — Landscape-locked zero-WebView Kotlin keyboard, trackpad, and numpad activity backed by `TabKeysTransport`.
- `app/src/main/java/com/tabkeys/app/BluetoothClient.kt` — Defines `TabKeysTransport`, a dual-transport client supporting direct Bluetooth Classic RFCOMM (MAC + channel via `createRfcommSocket`) and LAN HTTP (`/api/pair`, `/api/input`).
- `app/src/main/java/com/tabkeys/app/BluetoothHidTransport.kt` — Standard Bluetooth HID composite keyboard + mouse transport (`API 28+`) that works on the Windows lock screen without the PC host running.
- `app/src/main/java/com/tabkeys/app/ScannerActivity.kt` — ZXing-based QR scanner activity with custom reticle and torch toggle.
- `app/src/main/AndroidManifest.xml` — Permissions (`INTERNET`, `VIBRATE`, `CAMERA`, `BLUETOOTH`/`BLUETOOTH_ADMIN` up to SDK 30, `BLUETOOTH_CONNECT`, `REQUEST_INSTALL_PACKAGES`), `usesCleartextTraffic="true"`, activities, and `FileProvider`.
- `app/build.gradle.kts` — Defines the `syncWebAssets` task (wired to `preBuild`), copying `index.html`, `style.css`, `app.js`, `glide.js`, `words.js`, `icon.svg`, and `fonts/cascadia-mono-700.woff2` from `../../static` into `src/main/assets/web`.

## Build

From `android/`:

```powershell
./gradlew assembleDebug
./gradlew assembleRelease
```

Optional persistent signing uses environment variables: `ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. (No Gradle wrapper script is checked into this directory; use a local Gradle install or Android Studio.)
