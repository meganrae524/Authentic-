# Authentic on Android

TestFlight is iPhone/iPad only. Android has two routes.

## Route 1: the app (APK), best
Download link (always the newest build): https://github.com/meganrae524/authentic-/releases/download/android-latest/Authentic.apk

On the Android phone:
1. Open that link in Chrome and tap **Download**. If Chrome warns about the file, tap **Download anyway**.
2. Open the file. If Android asks, tap **Settings** and turn on **Allow from this source**, then go back and tap **Install**.
3. Open **Authentic** and sign in. (If Play Protect says "unrecognized developer", tap **More details** then **Install anyway**.)

To make a new build: GitHub -> Actions -> **Android APK** -> **Run workflow** (about 15 minutes). The link above updates itself. The build is free (GitHub's servers, no Expo credits).
Note: the link only works for people without a GitHub login while the repository is public.

## Route 2: web app on the home screen (no download)
1. In Chrome on the phone, open https://authentic.expo.app and sign in.
2. Tap the **three dots** at the top right, then **Add to Home screen** (or **Install app**).
3. Tap **Install**. Authentic now opens from the home screen like an app.

## Google Play later
Needs a Play Console account (one-time $25), your own upload key (we'd switch the build to an app bundle signed with it), and for a new personal account Google requires a closed test with at least 12 testers for 14 days before public release. Internal testing (up to 100 people, no review) works right away once the account exists.
