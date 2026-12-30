# Android APK (offline WebView wrapper)

`bip39-wallet-1.0.0.apk` is a thin, fully offline Android wrapper around the
same `bip39-standalone.html` page that GitHub Pages serves.

| Property | Value |
| --- | --- |
| package | `com.wincard8.bip39solana` |
| label | `BIP39 Wallet` |
| versionName / versionCode | `1.0.0` / `1` |
| minSdkVersion | **29** (Android 10) |
| targetSdkVersion | 29 |
| compileSdkVersion | 29 |
| permissions | **none** (no INTERNET permission either) |
| WebView | local `file:///android_asset/bip39-standalone.html`, JS + DOM storage enabled |
| signature | APK Signature Scheme v3 (RSA 2048, SHA-384), verifies with `apksigner` |

All coins / tabs from the web page are present: SOL, SUI, OSMO, BTC BIP44/49/84/86,
the entropy details with "Use own entropy" and the QR code feature.

## QR code on Android (important)

The upstream page shows QR codes on desktop by `mouseenter` (hover) and toggles
them on `click`; the panel is `position: fixed; right: 0`.

On a phone there is no hover, and the wide address table makes the browser's
layout viewport much wider than the screen (`window.innerWidth` was 1648 CSS px
while the visible screen was 412 CSS px in testing), so the fixed panel ends up
off-screen. Chromium fires a synthetic `mouseenter` before `click` on touch, which
also conflicts with the hover-oriented `toggleQr()` state.

The APK therefore bundles the compiled page **plus one extra inline script**
(`qr-touch-shim.js`, inserted by `patch-asset.py` before `</body>`):

- pins `.qr-container` to the **visual viewport** (top-right) and scales it down
  if the screen is narrower than the panel;
- on coarse pointers (`(hover: none)`), takes over clicks on `[data-show-qr]`
  fields: tap a field → show its QR; tap the same field again → hide; tap
  another field → switch to that field's QR; tapping elsewhere hides it;
- desktop/fine-pointer behaviour is untouched, and the page's own `createQr`
  (kjua canvas, ecLevel H, size 310) is used unchanged;
- the web version (GitHub Pages) is not modified by this shim.

Verified by headless Chrome touch emulation (`hover: none`, `pointer: coarse`,
412×915 CSS px @2.625 DPR) against the exact patched asset: screenshots of the
QR panel were decoded with OpenCV and matched the selected SOL address #0,
address #1 (switched directly from #0) and the 12-word mnemonic. See
`diag`/`apk-artifacts` in the workspace for `qr-A.png`, `qr-B.png`,
`qr-mnemonic.png`.

Not verified on a physical Android 10 device or emulator in this environment
(no emulator/system image available). `minSdk 29` + v3 signature are valid for
Android 9+; the WebView engine is the system Android System WebView (Chromium).

## Build

Requirements: JDK 17+ (keytool/javac), Android SDK `platforms;android-29` and
`build-tools;34.0.0`, Python 3 (zipfile + Pillow only for regenerating icons).

```powershell
cd android
powershell -ExecutionPolicy Bypass -File .\build-apk.ps1
```

The script:

1. runs `patch-asset.py` → `assets/bip39-standalone.html` (the CRLF line endings
   of the compiled page are preserved; only the shim `<script>` is inserted);
2. `aapt2 compile` + `link`, `javac --release 8`, `d8 --min-api 29`;
3. adds `classes.dex`, `zipalign -p 4`;
4. signs with `apksigner` (v1/v2/v3 flags requested; apksigner emits the v3
   signature for this minSdk) and writes `../../bip39-wallet-1.0.0.apk`.

The compiled standalone page must exist first: from the repo root run
`python compile.py` (it is git-ignored, as upstream).

### Signing key

First build generated `android/keystore/bip39-release.jks` (alias `bip39`) and
`android/keystore/password.txt`. Both are git-ignored. **Keep them private and
backed up**: every future update must be signed with the same key to install
over this build.

Certificate SHA-256: `0b0ccf076f136d13114e3bfb5b425d821085784d0bcd9453650d485e32687c1b`
