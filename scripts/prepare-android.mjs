import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const androidDir = path.join(rootDir, 'android');
const manifestPath = path.join(androidDir, 'app', 'src', 'main', 'AndroidManifest.xml');

if (!fs.existsSync(manifestPath)) {
  console.error('AndroidManifest.xml not found at:', manifestPath);
  process.exit(1);
}

// 1. Add required permissions for WebView audio & internet
let xml = fs.readFileSync(manifestPath, 'utf8');
const requiredPermissions = [
  'android.permission.INTERNET',
  'android.permission.RECORD_AUDIO',
  'android.permission.MODIFY_AUDIO_SETTINGS',
];

for (const perm of requiredPermissions) {
  if (!xml.includes(perm)) {
    xml = xml.replace(
      '</manifest>',
      `    <uses-permission android:name="${perm}" />\n</manifest>`
    );
  }
}
fs.writeFileSync(manifestPath, xml, 'utf8');
console.log('Updated AndroidManifest.xml with audio & internet permissions.');

// 2. Copy launcher icons cleanly into mipmap densities
const resDir = path.join(androidDir, 'app', 'src', 'main', 'res');
const densities = ['mipmap-mdpi', 'mipmap-hdpi', 'mipmap-xhdpi', 'mipmap-xxhdpi', 'mipmap-xxxhdpi'];
const srcSquare = path.join(rootDir, 'public', 'pwa-192x192.png');
const srcRound = path.join(rootDir, 'public', 'pwa-maskable-512x512.png');

for (const density of densities) {
  const targetDir = path.join(resDir, density);
  fs.mkdirSync(targetDir, { recursive: true });
  if (fs.existsSync(srcSquare)) {
    fs.copyFileSync(srcSquare, path.join(targetDir, 'ic_launcher.png'));
  }
  if (fs.existsSync(srcRound)) {
    fs.copyFileSync(srcRound, path.join(targetDir, 'ic_launcher_round.png'));
  }
}
console.log('Copied launcher icons into Android mipmap folders.');

// 3. Locate MainActivity.java and preserve BridgeActivity cleanly with runtime RECORD_AUDIO prompt
function findFile(dir, fileName) {
  if (!fs.existsSync(dir)) return null;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const hit = findFile(full, fileName);
      if (hit) return hit;
    } else if (entry.name === fileName) {
      return full;
    }
  }
  return null;
}

const mainActivityPath = findFile(path.join(androidDir, 'app', 'src', 'main', 'java'), 'MainActivity.java');
if (mainActivityPath) {
  const existing = fs.readFileSync(mainActivityPath, 'utf8');
  const pkgMatch = existing.match(/package\s+([a-zA-Z0-9_.]+);/);
  const pkgName = pkgMatch ? pkgMatch[1] : 'com.dkenterprisess.mytalkingtom';

  const mainActivitySource = `package ${pkgName};

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Bundle;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private static final int MIC_PERMISSION_CODE = 1001;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(
                    this,
                    new String[]{Manifest.permission.RECORD_AUDIO},
                    MIC_PERMISSION_CODE
            );
        }
    }
}
`;
  fs.writeFileSync(mainActivityPath, mainActivitySource, 'utf8');
  console.log('Updated MainActivity.java cleanly at:', mainActivityPath);
} else {
  console.warn('MainActivity.java not found — leaving Capacitor default.');
}

// 4. Write local.properties so Gradle finds the preinstalled Android SDK
const sdkPath = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || '';
if (sdkPath) {
  const escaped = sdkPath.replace(/\\/g, '\\\\');
  fs.writeFileSync(path.join(androidDir, 'local.properties'), `sdk.dir=${escaped}\n`, 'utf8');
  console.log('Configured android/local.properties with SDK:', sdkPath);
}
