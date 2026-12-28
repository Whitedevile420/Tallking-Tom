# My Talking Tom 3D — Android APK Build Guide
**Developer:** Dk Enterprisess Coder Dk

## Phone par APK Download aur Install kaise karein (GitHub se)

1. Neeche diye gaye **GitHub** button par click karein aur apna repo GitHub par push/sync karein.
2. Apne GitHub repo me **Actions** tab open karein — **`Build Android APK`** workflow automatically chalega (lagbhag 3–5 minute).
3. Workflow green check (✅) hone ke baad repo ke **Releases** section me jayein.
4. Wahan se **`MyTalkingTom3D-DkEnterprisess.apk`** apne Android phone me download karein.
5. APK file par tap karein, **"Install unknown apps"** allow karein, aur **Install** dabayein.
6. App open karke **Microphone permission** allow karein — instant voice mimic, 8 voice effects, aur 4 3D avatars (Tom, Milo, Luna, Bolt) turant offline chalenge!

## Optional: Cloud AI Chat & Live Translate in APK

By default APK offline bundled web app (`dist/`) use karta hai taaki instant voice mimic aur 3D play bina internet ke bhi chalein. Agar aap Gemini Chat aur Live Translation bhi APK ke andar chalana chahte hain, to apna app pehle Publish karein aur `capacitor.config.json` ke `server` block me apna live URL add karein:

```json
"server": {
  "url": "https://YOUR-PUBLISHED-APP-URL",
  "androidScheme": "https"
}
```
