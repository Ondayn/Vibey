# Vibey

A full-screen generative playground: move your pointer to leave colorful patterns, then click or tap to launch screen-wide ripples, fireworks, spirals, and other surprises.

## Run locally

Serve this folder over HTTP so the browser can load the bundled audio files:

```sh
python3 -m http.server 8000
```

Then visit <http://localhost:8000>.

The screen has five invisible sound lanes from top to bottom: violin, piano, flute, birds and water, and percussion. Clicks play a locally bundled sample; horizontal position changes the note or sample. The pitched lanes use a C-major pentatonic scale. Movement and press-and-hold gestures are silent. Press and hold for a full-screen visual effect that fades when you release. Press **M** to mute or unmute sounds.

All audio files are bundled under `assets/audio`. The browser loads a selected sample from the local server on first use and caches it for the current page; no audio is downloaded from an external service. Sources and licenses are listed in [`assets/audio/ATTRIBUTION.txt`](assets/audio/ATTRIBUTION.txt). The background texture is randomly selected for each page load.

The animation respects your device's reduced-motion preference.

## Android and Windows packages

The Android APK uses Cordova and the Windows desktop app uses Electron. Both stage the existing HTML, CSS, JavaScript, and bundled audio into `www/`; the app itself is not rewritten. No network access is needed at runtime: the audio is packaged locally and the Electron app serves files from its own secure local protocol. The Electron desktop build is larger than a system-WebView wrapper, but uses the current Electron release rather than the older runtime bundled by `cordova-electron`.

### Build downloadable packages with GitHub Actions

The **Build Vibey packages** workflow is manually triggered from the repository's **Actions** tab. It builds the Android APK on Ubuntu and the x64 Windows installer on Windows, then uploads each as a 30-day workflow artifact. It does not publish a GitHub Release.

The Android job uses the configured release keystore when all Android signing secrets are available; otherwise it builds a debug APK signed with the Android debug key and uploads `vibey-android-debug-signed`. This APK is installable for testing, but use the release keystore for production and app updates. The Windows job uses the configured release certificate when its signing secrets are available; otherwise it creates a temporary self-signed debug certificate and uploads `vibey-windows-debug-signed`. That debug signature is useful for testing signature validation but is not trusted by Windows on other machines and will not remove publisher or SmartScreen warnings. The jobs choose signing independently. Open the completed workflow run to download its artifacts.

Add secrets under **Settings → Secrets and variables → Actions → New repository secret**. To enable Android APK signing, add:

- `ANDROID_KEYSTORE_BASE64`: base64-encoded Android release keystore.
- `ANDROID_KEY_ALIAS`: key alias in that keystore.
- `ANDROID_STORE_PASSWORD`: keystore password.
- `ANDROID_KEY_PASSWORD`: key password.

To enable Windows installer signing, add:

- `WINDOWS_CERTIFICATE_BASE64`: base64-encoded code-signing PFX certificate.
- `WINDOWS_CERTIFICATE_PASSWORD`: PFX password.

Create the Android keystore locally with `keytool` if needed:

```sh
keytool -genkeypair -v -keystore vibey-release.jks -alias vibey -keyalg RSA -keysize 2048 -validity 10000
```

Convert each keystore/PFX file to base64 on your machine, then save the output directly as its corresponding GitHub Actions secret. For example, in PowerShell:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("vibey-release.jks"))
```

Create and keep the Android keystore and Windows release certificate private; never commit them or paste secret values into chat. Back up the Android keystore securely because future updates to the same Android app need a compatible signing key. The debug-signed Android APK is for testing; production updates need the stable release keystore. A debug-signed Windows installer has a valid test signature but remains untrusted unless the certificate is installed on the target machine. For publicly trusted Windows signing, configure the release certificate secrets above.

### Build an Android APK

Install Node.js and the Android build prerequisites (JDK 17 or newer, Android SDK, and Android SDK Build-Tools), then run from the repository root:

```sh
npm install
npm run android:init
npm run android:apk
```

`android:init` adds the Cordova Android 15 platform once. `android:apk` creates an installable debug-signed APK at `platforms/android/app/build/outputs/apk/debug/app-debug.apk`. GitHub Actions creates a release APK when the Android signing secrets are available; otherwise it creates an installable debug APK for testing. A first build needs internet to fetch the Android platform and build dependencies; the installed app runs offline.

### Build a Windows installer

On Windows, install Node.js and run:

```sh
npm install
npm run windows:exe
```

This creates an x64 NSIS installer `.exe` under `artifacts/`. Local builds are unsigned unless a Windows signing certificate is configured. GitHub Actions uses its release certificate secrets when available; otherwise it signs with a temporary self-signed debug certificate. That debug signature does not make Windows trust the installer. It bundles Electron, so the download is larger than an app that uses the system WebView. Build on Windows for the most reliable installer output.

### Run the desktop app during development

```sh
npm install
npm run desktop:dev
```

`npm run icon` regenerates the lightweight Vibey app icons used by both packages.
