# Trusted Web Activity (TWA) Setup - Dump.do

## Overview

TWA (Trusted Web Activity) allows Dump.do to be published as a native Android app on Google Play Store while using the existing PWA codebase.

**Benefits:**
- Native app presence on Play Store
- Full-screen experience (no browser UI)
- Access to Android APIs
- Push notifications
- No additional codebase maintenance

---

## Prerequisites

1. **PWA Requirements:**
   - ✅ HTTPS enabled
   - ✅ Valid `manifest.json`
   - ✅ Service Worker registered
   - ✅ Lighthouse PWA score > 90

2. **Google Play Console:**
   - Developer account ($25 one-time fee)
   - App signing key configured

3. **Domain Verification:**
   - Access to `dump.do` domain
   - Ability to upload `.well-known/assetlinks.json`

---

## Step 1: Generate Digital Asset Links

### 1.1 Create App Signing Key

```bash
# Generate keystore
keytool -genkey -v -keystore dump-do.keystore \
  -alias dump-do-key \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000

# Extract SHA-256 fingerprint
keytool -list -v -keystore dump-do.keystore \
  -alias dump-do-key
```

**Save the output:** `SHA256: XX:XX:XX:XX...`

### 1.2 Create `assetlinks.json`

Place this file at: `https://dump.do/.well-known/assetlinks.json`

```json
[
  {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {
      "namespace": "android_app",
      "package_name": "do.dump.twa",
      "sha256_cert_fingerprints": [
        "XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX:XX"
      ]
    }
  }
]
```

**Replace `XX:XX:...` with your SHA-256 fingerprint from Step 1.1**

### 1.3 Verify Digital Asset Links

```bash
# Test locally
curl https://dump.do/.well-known/assetlinks.json

# Validate with Google's tool
https://developers.google.com/digital-asset-links/tools/generator
```

---

## Step 2: Build TWA with Bubblewrap

### 2.1 Install Bubblewrap CLI

```bash
npm install -g @bubblewrap/cli
```

### 2.2 Initialize TWA Project

```bash
bubblewrap init --manifest=https://dump.do/manifest.json

# Follow prompts:
# Domain: dump.do
# Package name: do.dump.twa
# Launcher name: Dump.do
# Theme color: #121212
# Background color: #121212
```

### 2.3 Configure `twa-manifest.json`

```json
{
  "packageId": "do.dump.twa",
  "host": "dump.do",
  "name": "Dump.do",
  "launcherName": "Dump.do",
  "display": "standalone",
  "themeColor": "#121212",
  "backgroundColor": "#121212",
  "startUrl": "/",
  "iconUrl": "https://dump.do/icons/icon-512x512.png",
  "maskableIconUrl": "https://dump.do/icons/icon-maskable-512x512.png",
  "splashScreenFadeOutDuration": 300,
  "signingKey": {
    "path": "./dump-do.keystore",
    "alias": "dump-do-key"
  },
  "appVersionName": "1.0.0",
  "appVersionCode": 1,
  "shortcuts": [
    {
      "name": "New Dump",
      "short_name": "New",
      "url": "/?action=new",
      "icon": "https://dump.do/icons/shortcut-new.png"
    }
  ],
  "generatorApp": "bubblewrap-cli",
  "webManifestUrl": "https://dump.do/manifest.json",
  "fallbackType": "customtabs",
  "enableNotifications": true,
  "features": {
    "locationDelegation": {
      "enabled": false
    },
    "playBilling": {
      "enabled": false
    }
  },
  "alphaDependencies": {
    "enabled": false
  }
}
```

### 2.4 Build APK/AAB

```bash
# Build for testing (APK)
bubblewrap build

# Build for Play Store (AAB)
bubblewrap build --appVersionCode 1
```

**Output:** `app-release-signed.aab` (Android App Bundle)

---

## Step 3: Test Locally

### 3.1 Install APK on Device

```bash
# Connect Android device via USB (with USB debugging enabled)
adb install app-release.apk
```

### 3.2 Verify TWA Functionality

- [ ] App opens in fullscreen (no browser UI)
- [ ] Splash screen displays
- [ ] Service Worker loads
- [ ] Push notifications work
- [ ] Share target works (share from other apps)
- [ ] App shortcuts appear on long-press

---

## Step 4: Publish to Google Play

### 4.1 Prepare Store Listing

**Required assets:**
- High-res icon: 512x512 PNG
- Feature graphic: 1024x500 PNG
- Screenshots: 2-8 images (phone + tablet)
- Short description: < 80 characters
- Full description: < 4000 characters
- Privacy policy URL: https://dump.do/privacy

**Store Listing Copy:**

**Short Description:**
```
Turn overwhelming thoughts into clear actions with AI-powered productivity.
```

**Full Description:**
```
Dump.do helps you transform mental clutter into actionable next steps in seconds.

🧠 BRAIN DUMP MODE
Just type whatever's on your mind—no formatting needed. Our AI understands context and extracts the real action.

⚡ SMART ACTION PLANS
Get personalized action plans based on your energy level:
• Quick Wins (5-15 min)
• Structural Work (20-45 min)
• Delegate Tasks

⏱️ BUILT-IN TIMER
Stay focused with integrated timers matched to each action.

📊 HISTORY & INSIGHTS
Track your progress with unlimited history (Pro).

✨ PRO FEATURES
• Unlimited dumps per day
• Full history access
• Markdown export
• Priority support

---

FREE PLAN: 5 dumps/day, 7-day history
PRO PLAN: $9.99/month or $79.99/year (7-day free trial)

Questions? hello@dump.do
```

### 4.2 Upload AAB

1. Go to [Google Play Console](https://play.google.com/console)
2. Create new app: "Dump.do"
3. Upload `app-release-signed.aab`
4. Fill out store listing (use copy above)
5. Set content rating (Everyone)
6. Add privacy policy link
7. Submit for review

**Review time:** 3-7 days typically

---

## Step 5: Version Management

### Update Checklist

When deploying PWA updates:

```bash
# 1. Update manifest version
# client/public/manifest.json
{
  "version": "1.0.1"
}

# 2. Update service worker cache version
# client/public/sw.js
const CACHE_VERSION = 'v1.0.1';

# 3. Update TWA version
# twa-manifest.json
{
  "appVersionName": "1.0.1",
  "appVersionCode": 2
}

# 4. Rebuild and upload to Play Store
bubblewrap build
```

**Note:** Users get PWA updates automatically via service worker. Only rebuild TWA for:
- Major app changes
- New Android features
- Manifest updates

---

## Step 6: Monitor & Maintain

### Metrics to Track

1. **Play Store Console:**
   - Install rate
   - Uninstall rate
   - Crashes (should be 0 - it's a TWA)
   - ANR (Application Not Responding)

2. **Analytics (in-app):**
   - PWA vs TWA user ratio
   - Feature usage differences
   - Performance metrics

### Common Issues

**Issue:** "App not verified" warning
**Fix:** Ensure `assetlinks.json` is accessible and SHA-256 matches

**Issue:** Blank screen on launch
**Fix:** Check service worker is registered, verify start_url in manifest

**Issue:** Push notifications not working
**Fix:** Request notification permission in-app, verify FCM setup

---

## Step 7: Alternative Tools

If Bubblewrap doesn't work, try:

### PWABuilder (Microsoft)
```
https://www.pwabuilder.com
```
- Upload manifest URL
- Generate signed APK
- One-click publish

### Trusted Web Activity Builder (Google)
```
https://github.com/GoogleChromeLabs/svgomg-twa
```
- CLI tool similar to Bubblewrap
- More customization options

---

## Security Considerations

1. **Keystore Safety:**
   - NEVER commit keystore to Git
   - Store in secure vault (1Password, etc.)
   - Backup to encrypted storage

2. **Digital Asset Links:**
   - Validate after every domain change
   - Monitor for 404 errors on `assetlinks.json`

3. **Permissions:**
   - Only request necessary Android permissions
   - TWA inherits PWA permissions (camera, location, etc.)

---

## Resources

- [TWA Documentation](https://developer.chrome.com/docs/android/trusted-web-activity/)
- [Bubblewrap Guide](https://github.com/GoogleChromeLabs/bubblewrap)
- [Digital Asset Links](https://developers.google.com/digital-asset-links)
- [Play Store Publishing](https://developer.android.com/distribute)

---

## Checklist

Before submitting to Play Store:

- [ ] PWA scores 90+ on Lighthouse
- [ ] `assetlinks.json` is accessible at `/.well-known/`
- [ ] SHA-256 fingerprint matches between keystore and assetlinks
- [ ] App opens in fullscreen (no browser chrome)
- [ ] Service Worker caches assets correctly
- [ ] Push notifications work (if enabled)
- [ ] Share target works
- [ ] App shortcuts work
- [ ] Splash screen displays
- [ ] Privacy policy is published
- [ ] Store listing is complete (screenshots, description, etc.)
- [ ] Keystore is backed up securely
- [ ] Content rating is set
- [ ] Target API level is latest (API 34+)
