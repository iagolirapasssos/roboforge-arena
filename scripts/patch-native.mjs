// Small fixes for the Android and iOS projects made by Capacitor. Safe to run again.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const manifest = 'android/app/src/main/AndroidManifest.xml';
if (existsSync(manifest)) {
  let x = readFileSync(manifest, 'utf8');
  // vibration for the phone remote; landscape and portrait both allowed
  const line = '<uses-permission android:name="android.permission.VIBRATE" />';
  if (!x.includes(line)) x = x.replace('</manifest>', `    ${line}\n</manifest>`);
  writeFileSync(manifest, x);
  console.log('android manifest patched');
}
const gradle = 'android/app/build.gradle';
if (existsSync(gradle)) {
  let g = readFileSync(gradle, 'utf8');
  // version from the workflow
  g = g.replace(/versionCode \d+/, 'versionCode Integer.parseInt(System.getenv("RF_VERSION_CODE") ?: "1")');
  g = g.replace(/versionName "[^"]*"/, 'versionName (System.getenv("RF_VERSION_NAME") ?: "1.0")');
  writeFileSync(gradle, g);
  console.log('android version patched');
}
