# My Talking Tom 3D — Android APK Build Guide
**Developer:** Dk Enterprisess Coder Dk

## Phone par APK Download aur Install kaise karein (GitHub se)

1. Neeche diye gaye **GitHub** button par click karein aur apna updated code GitHub par push karein.
2. Apne GitHub repo me **Actions** tab open karein — **`Build Android APK`** workflow automatically chalega (lagbhag 3–5 minute).
3. **Seedha `.apk` download (Best way):**
   - Repo ke **Releases** section me jayein aur **`MyTalkingTom3D-DkEnterprisess.apk`** download karein.
   - *(Note: Agar Releases khali dikhe to GitHub repo **Settings → Actions → General → Workflow permissions** me **Read and write permissions** select karke Save karein.)*
4. **Actions Artifact se download:**
   - Green check (✅) wale workflow run par click karein → neeche **Artifacts** se **`MyTalkingTom3D-Android-APK`** download karein → `.zip` file ko Extract/Unzip karke andar se `.apk` install karein.
5. `.apk` file par tap karein → **"Install unknown apps"** allow karein → **Install** → app open karke **Microphone permission** allow karein!

## Optional: Cloud AI Chat & Live Translate in APK

By default APK offline bundled web app (`dist/`) use karta hai taaki instant voice mimic aur 3D play bina internet ke bhi chalein. Agar aap Gemini Chat aur Live Translation bhi APK ke andar chalana chahte hain, to apna app pehle Publish karein aur `capacitor.config.json` ke `server` block me apna live URL add karein:

```json
"server": {
  "url": "https://YOUR-PUBLISHED-APP-URL",
  "androidScheme": "https"
}
```
