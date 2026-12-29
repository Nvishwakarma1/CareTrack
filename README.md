# CareTrack

Lightweight, offline-first, mobile-first health tracker and brain-training Android app designed for someone staying at a hospital all day (sedentary caregiver mode).

## Download APK

Grab the latest installable Android build from **[Releases](https://github.com/Nvishwakarma1/CareTrack/releases/latest)**:

- **Asset**: `CareTrack-v1.0.0.apk` (~6.5 MB, sideload-ready debug-signed APK)
- **Checksum**: `CareTrack-v1.0.0.apk.sha256`
- **Minimum Android**: Android 6.0 (API 23) • **Target**: Android 15 (API 35)
- **Install tip**: Enable *"Install unknown apps"* for your browser/files app on Android to install directly.

> Pushing a `v*` tag automatically builds and attaches a fresh APK via [`.github/workflows/build-apk.yml`](.github/workflows/build-apk.yml).

---

## Design Philosophy (Strict 2-Color Minimal UI)

- **Base Background**: `#000000` (pure black, AMOLED battery-saving for all-day hospital stays)
- **Foreground / Borders / Lines / Text**: `#E5E7EB` (single calm high-contrast tone; opacity shades only for secondary/disabled states)
- **Flat Wireframe Style**: Crisp `1px` borders, zero gradients, zero drop shadows, zero glassmorphism, large thumb-friendly tap targets

---

## Features

### 1. Home Dashboard (Sedentary Caregiver Mode)
- Daily defaults: **1650 kcal**, **55g protein**, **2500 ml water** (all customizable in Settings)
- Minimal SVG line-ring progress indicator for water intake with quick-add `+200 ml`, `+250 ml`, `+500 ml`, and `Undo`
- Crisp bordered progress bars for Calories and Protein remaining
- Persistent **Today's Food Log** showing meal name, time, portion, kcal, protein, carbs, fats, and delete action
- Automatic midnight reset while archiving the **last 7 days** of summary history

### 2. Food AI Estimator (Photo + English / Hinglish Text)
- **Photo mode**: Camera capture or gallery pick (`@capacitor/camera`)
- **Text mode**: Natural language in English or Hinglish (e.g., *"2 chapati, 1 katori dal, thoda chawal"* or *"1 banana and 1 cup chai"*)
- Calls the user-provided **Gemini Vision/Text API key** (stored locally on device only — never hardcoded or committed)
- Returns structured JSON: kcal, protein, carbs, fats, and short practical **portion advice** for a sedentary day
- Editable macro review before tapping **Log This Meal**, plus a built-in **offline Indian food estimator** fallback for patchy hospital Wi-Fi

### 3. Brain Games (Progressive Levels 1–10 + Procedural Sound)
- **Memory Match**: `2×3` (Level 1) up to `4×5` (Levels 8–10), shorter preview timers & tighter move limits
- **Quick Math Blitz**: Simple `+/−` scaling up to `×`, `÷`, two-step expressions & tighter countdowns
- **Sequence Tap**: `1–9` up to `1–25`, periodic reshuffles & decoy tiles on higher levels
- Synthesized **Web Audio API** sound effects (flip, tap, match, wrong thud, last-5s tick, level-up fanfare)
- Hospital-friendly global **Sound: ON/OFF** toggle right in the Games header + optional gentle haptic vibration
- Sequential level unlocks, best scores/times, and 1–3 star ratings persisted locally

### 4. Smart Reminders & Battery-Friendly Live Alert Pill
- Native Android Kotlin plugin: `CareTrackLiveAlertPlugin.kt` + `LiveAlertNotifier.kt`
- Ongoing Live Alert pill displaying `Water: X/Y ml • Next: Zm` and `Kcal left: K`, plus an inline **`+250 ml`** action right from the notification shade
- **Zero-battery-drain architecture**:
  - **No** foreground polling loops, `setInterval` background services, or wake locks
  - Uses native Android `Chronometer` (`setUsesChronometer(true)` + `setChronometerCountDown(true)`) so the OS ticks the countdown without waking the app CPU
  - Event-driven updates only on user actions (`+250 ml`, meal log, settings change) or scheduled `AlarmManager` triggers
  - Inline `+250 ml` handled by `LiveAlertActionReceiver`, queuing events in `SharedPreferences` to sync seamlessly into the WebView on resume
  - Compatible with Android 16+ Promoted Live Updates / OnePlus Live Alerts (`android.requestPromotedOngoing` + `setShortCriticalText`), falling back cleanly to a compact ongoing pill on Android 6–15
  - Toggle in Settings & Reminders: **Show Live Alert Pill (ON/OFF)**
- Water interval selector (`30`, `45`, `60`, `90` min), quiet hours (default 11 PM – 7 AM), and editable Meal Check-in times (Breakfast, Lunch, Evening Snack, Dinner) via `@capacitor/local-notifications`

---

## Project Structure

```text
CareTrack/
├── .github/workflows/
│   └── build-apk.yml                    # CI workflow to build & release APK on v* tags
├── android/                             # Native Android Capacitor project
│   └── app/src/main/
│       ├── AndroidManifest.xml          # Permissions & Live Alert BroadcastReceivers
│       ├── java/com/caretrack/app/
│       │   ├── MainActivity.kt          # Registers CareTrackLiveAlertPlugin
│       │   ├── CareTrackLiveAlertPlugin.kt
│       │   ├── LiveAlertNotifier.kt     # Ongoing Chronometer & Live Updates builder
│       │   ├── LiveAlertStore.kt        # SharedPreferences state + quiet-hours logic
│       │   ├── LiveAlertActionReceiver.kt
│       │   ├── LiveAlertAlarmReceiver.kt
│       │   └── LiveAlertBootReceiver.kt
│       └── res/
│           ├── drawable/ic_stat_caretrack.xml
│           ├── drawable-v24/ic_launcher_foreground.xml
│           └── values/{colors,ic_launcher_background,styles}.xml
├── src/
│   ├── App.tsx                          # Root shell, 4-tab nav, back button, sync
│   ├── index.css                        # Strict 2-color monochrome base styles
│   ├── main.tsx
│   ├── types/index.ts                   # Domain types
│   ├── lib/
│   │   ├── date.ts                      # Date keys, countdowns, quiet hours
│   │   ├── gemini.ts                    # Gemini Vision/Text API + offline fallback
│   │   ├── liveAlert.ts                 # JS bridge to native plugin & meal alerts
│   │   ├── sound.ts                     # Web Audio procedural SFX + haptics
│   │   └── storage.ts                   # localStorage persistence & midnight reset
│   └── components/
│       ├── HomeView.tsx
│       ├── FoodAIView.tsx
│       ├── GamesView.tsx
│       ├── RemindersView.tsx
│       ├── SettingsSheet.tsx
│       ├── games/
│       │   ├── MemoryMatchGame.tsx
│       │   ├── MathBlitzGame.tsx
│       │   └── SequenceTapGame.tsx
│       └── ui/
│           ├── Primitives.tsx           # WireCard, WireButton, WireToggle, WireBar
│           └── WaterRing.tsx            # Minimal SVG progress ring
├── capacitor.config.ts
├── index.html
├── package.json
├── tailwind.config.js
├── tsconfig.json
└── vite.config.ts
```

---

## Build From Source

### Prerequisites
- Node.js 20+
- JDK 21
- Android SDK (API 35) with `ANDROID_HOME` configured

### 1. Install Dependencies & Build Web Bundle
```bash
npm install
npm run build
```

### 2. Sync to Android
```bash
npx cap sync android
```

### 3. Build Debug APK
```bash
cd android
./gradlew assembleDebug
# Output: android/app/build/outputs/apk/debug/app-debug.apk

# Install onto a connected Android device via ADB
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

### 4. Generate Keystore & Sign a Release APK
```bash
# Generate a release keystore once (keep safe & never commit!)
keytool -genkey -v -keystore caretrack-release.keystore \
  -alias caretrack -keyalg RSA -keysize 2048 -validity 10000

# Build unsigned release APK
cd android
./gradlew assembleRelease

# Zipalign & sign with Android SDK build-tools
ZIPALIGN="$ANDROID_HOME/build-tools/35.0.0/zipalign"
APKSIGNER="$ANDROID_HOME/build-tools/35.0.0/apksigner"

"$ZIPALIGN" -v -p 4 \
  app/build/outputs/apk/release/app-release-unsigned.apk \
  app/build/outputs/apk/release/app-release-aligned.apk

"$APKSIGNER" sign \
  --ks ../caretrack-release.keystore \
  --ks-key-alias caretrack \
  --out app/build/outputs/apk/release/app-release.apk \
  app/build/outputs/apk/release/app-release-aligned.apk

# Verify signature
"$APKSIGNER" verify --verbose app/build/outputs/apk/release/app-release.apk
```

---

## Privacy & License

- **100% local-first**: All meal logs, hydration logs, 7-day history, game progress, and your Gemini API key stay on your device.
- Licensed under the [MIT License](LICENSE).
