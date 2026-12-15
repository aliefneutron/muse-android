// Copyright 2026 Alief Neutron. Licensed under Apache-2.0.
// Tauri generates the host module; the final APK must desugar the WireGuard dependency.
import { readFileSync, writeFileSync } from 'node:fs';
const file = new URL('../src-tauri/gen/android/app/build.gradle.kts', import.meta.url);
let source = readFileSync(file, 'utf8');
if (!source.includes('isCoreLibraryDesugaringEnabled = true')) {
  if (!source.includes('compileOptions {')) throw Error('Generated Android compileOptions missing');
  source = source.replace('compileOptions {', 'compileOptions {\n        isCoreLibraryDesugaringEnabled = true');
}
if (!source.includes('desugar_jdk_libs')) {
  if (!source.includes('dependencies {')) throw Error('Generated Android dependencies missing');
  source = source.replace('dependencies {', 'dependencies {\n    coreLibraryDesugaring("com.android.tools:desugar_jdk_libs:2.1.5")');
}
if (!source.includes('WORKSPACE_DEBUG_KEYSTORE')) {
  source += `
// Explicit test key; the workflow backs it up encrypted for local recovery.
System.getenv("WORKSPACE_DEBUG_KEYSTORE")?.let { keyPath ->
    android.signingConfigs.getByName("debug").apply {
        storeFile = file(keyPath)
        storePassword = "android"
        keyAlias = "androiddebugkey"
        keyPassword = "android"
    }
}
`;
}
writeFileSync(file, source);
