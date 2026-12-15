// Copyright 2026 Alief Neutron. Licensed under Apache-2.0.
// Use the approved logo source; generate square icons without cropping wings.
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const cli = fileURLToPath(new URL('../node_modules/@tauri-apps/cli/tauri.js', import.meta.url));
const source = readFileSync(new URL('../public/logos/app-logo-source.png', import.meta.url));
// Android masks only the central 72/108 of the foreground. Preserve the full
// rectangular artwork inside that region, with no stretching or wing clipping.
writeFileSync(new URL('../src-tauri/icons/android-foreground.svg', import.meta.url),
  `<!-- User-supplied artwork; adaptive layout by Alief Neutron. -->
<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="-144 -144 800 800">
  <image x="0" y="0" width="512" height="512" preserveAspectRatio="xMidYMid meet" href="data:image/png;base64,${source.toString('base64')}"/>
</svg>
`);
const result = spawnSync(process.execPath, [cli, 'icon', 'src-tauri/icons/icon.json', '--fit', 'contain'], {
  cwd: root, stdio: 'inherit',
});
if (result.status !== 0) throw Error('Icon generation failed');
copyFileSync(new URL('../src-tauri/icons/ios/AppIcon-512@2x.png', import.meta.url),
  new URL('../public/logos/app-logo.png', import.meta.url));
