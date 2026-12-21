# Building the Android APK (Capacitor)

This guide explains how to build a **Debug APK** for testing on an Android phone and a **Signed Release APK / AAB** for distribution or Google Play.

---

## 1. Prerequisites
Install the following before building:
1. **Node.js 20+** and `npm`
2. **JDK 21** (bundled automatically with Android Studio as `jbr`, or Eclipse Temurin JDK 21)
   - Note: Capacitor 8 targets **Java 21**. On Windows, you can point `JAVA_HOME` to `C:\Program Files\Android\Android Studio\jbr`.
   - Verify with: `java -version` (or `"$env:JAVA_HOME\bin\java.exe" -version`).
3. **Android Studio** (includes **Android SDK**, **Platform Tools**, and **Gradle** support)
   - Install **Android SDK Platform 34/35** and **Build Tools** via **SDK Manager**.
   - Set `ANDROID_HOME` (or `ANDROID_SDK_ROOT`) to your SDK location (e.g., on Windows: `C:\Users\<USER>\AppData\Local\Android\Sdk`).
   - Alternatively, `android/local.properties` holds:
     ```properties
     sdk.dir=C:\\Users\\<USER>\\AppData\\Local\\Android\\Sdk
     ```

---

## 2. Environment Setup (`.env`)
Before running `npm run build`, make sure `.env` exists in the project root with your Supabase credentials (never commit real keys):

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_ANON_OR_PUBLISHABLE_KEY
```

*(See `.env.example` for reference.)*

---

## 3. Sync Web Build to Android
Whenever you update the web app code or `.env`:

```bash
npm run build
npx cap sync android
```

*(The app theme color `#0F6B4F` is configured in `capacitor.config.ts`, `android/app/src/main/res/values/colors.xml`, `ic_launcher_background.xml`, and `styles.xml`.)*

---

## 4. Build Debug APK (Install & Test on Phone)

### macOS / Linux / Git Bash
```bash
cd android
./gradlew assembleDebug
```

### Windows PowerShell / CMD
```powershell
cd android
.\gradlew.bat assembleDebug
```

**Output APK location:**
```text
android/app/build/outputs/apk/debug/app-debug.apk
```

**Install on a connected Android phone (USB Debugging enabled):**
```bash
adb install android/app/build/outputs/apk/debug/app-debug.apk
```
*(Or copy `app-debug.apk` to your phone and open it to install — allow "Install unknown apps" if prompted.)*

---

## 5. Generate a Keystore & Build a Signed Release APK / AAB

### Step A: Generate a Release Keystore (do this once, back it up safely!)
```bash
keytool -genkeypair -v \
  -keystore shg-release-key.jks \
  -alias shgapp \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000
```
**Never commit `*.jks` / `*.keystore` or passwords to git** (already ignored in `.gitignore`).

### Step B: Configure Signing in `android/keystore.properties` (gitignored)
Create `android/keystore.properties`:
```properties
storeFile=../shg-release-key.jks
storePassword=YOUR_STORE_PASSWORD
keyAlias=shgapp
keyPassword=YOUR_KEY_PASSWORD
```

Then inside `android/app/build.gradle`, load `keystore.properties` and attach `signingConfigs.release` to `buildTypes.release` (or use Android Studio's GUI: **Build → Generate Signed App Bundle / APK...**, which handles signing safely without editing Gradle files).

### Step C: Build Signed Release APK or AAB
```bash
cd android
# Signed Release APK (direct phone sharing)
./gradlew assembleRelease

# Signed App Bundle AAB (Google Play Store upload)
./gradlew bundleRelease
```

**Outputs:**
- Release APK: `android/app/build/outputs/apk/release/app-release.apk`
- Play Store AAB: `android/app/build/outputs/bundle/release/app-release.aab`

---

## 6. Persistent APK Signing for Seamless In-Place Updates (GitHub Actions)
Without a persistent keystore, every GitHub Actions run generates a new random debug keystore, so Android rejects updating over an installed APK (`App not installed / conflicting package`).

### One-Time Setup (Windows PowerShell)
Run this once outside your repo (never commit `*.jks` files!):
```powershell
& "C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe" -genkeypair -v `
  -keystore "$HOME\shg-signing.jks" `
  -alias shgapp `
  -keyalg RSA -keysize 2048 -validity 10000

# Copy the base64 output to your clipboard:
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$HOME\shg-signing.jks")) | Set-Clipboard
```

Then add these **4 Repository Secrets** in GitHub → **Settings → Secrets and variables → Actions → New repository secret**:
1. `ANDROID_KEYSTORE_BASE64` — pasted base64 string from above
2. `ANDROID_KEYSTORE_PASSWORD` — keystore password you entered
3. `ANDROID_KEY_ALIAS` — `shgapp`
4. `ANDROID_KEY_PASSWORD` — key password (same as keystore password if pressed Enter)

`android/app/build.gradle` and `.github/workflows/release-apk.yml` automatically sign every future build with this key so Android upgrades cleanly in place without uninstalling! *(After adding the secrets, users uninstall the old random-key APK **one last time** and install the new signed APK; every update after that installs right over it.)*

---

## 7. Troubleshooting
- **`SDK location not found`**: Create `android/local.properties` with `sdk.dir=...` or set `ANDROID_HOME`.
- **`invalid source release: 21`**: Capacitor 8 requires **JDK 21**. Set `JAVA_HOME` to Android Studio's bundled JBR (`C:\Program Files\Android\Android Studio\jbr` on Windows) or install Eclipse Temurin JDK 21.
- **Old web assets appearing on phone**: Always run `npm run build` followed by `npx cap sync android` before rebuilding the APK.

