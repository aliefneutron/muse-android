#!/usr/bin/env python3
# Copyright 2026 Alief Neutron. Licensed under Apache-2.0.
"""Remove ELF debug/static symbols from an existing test APK; sign afterwards."""
from pathlib import Path
import os
import re
import subprocess
import tempfile
import zipfile

source = Path('download/muse-workspace-debug.apk')
ndk = Path(os.environ['ANDROID_HOME']) / 'ndk' / os.environ['NDK_VERSION']
strip = ndk / 'toolchains/llvm/prebuilt/linux-x86_64/bin/llvm-strip'
with tempfile.TemporaryDirectory() as scratch, zipfile.ZipFile(source) as before:
    with zipfile.ZipFile('compact-unsigned.apk', 'w') as after:
        for entry in before.infolist():
            if re.match(r'^META-INF/[^/]+\.(SF|RSA|DSA|EC|MF)$', entry.filename, re.I):
                continue
            if entry.filename.startswith('lib/') and entry.filename.endswith('.so'):
                local = Path(scratch) / entry.filename
                local.parent.mkdir(parents=True, exist_ok=True)
                with before.open(entry) as src, local.open('wb') as dest:
                    import shutil
                    shutil.copyfileobj(src, dest)
                subprocess.run([str(strip), '--strip-unneeded', str(local)], check=True)
                # Keep native libraries uncompressed for direct loading and 16 KiB alignment.
                after.write(local, entry.filename, compress_type=zipfile.ZIP_STORED)
            else:
                after.writestr(entry, before.read(entry.filename))
with zipfile.ZipFile(source) as before, zipfile.ZipFile('compact-unsigned.apk') as after:
    before_names, after_names = set(before.namelist()), set(after.namelist())
    assert after_names <= before_names
    for name in after_names:
        if not (name.startswith('lib/') and name.endswith('.so')):
            assert before.read(name) == after.read(name), name
    assert {n for n in before_names if n.startswith('lib/')} == {n for n in after_names if n.startswith('lib/')}
print('Original bytes:', source.stat().st_size)
print('Compact unsigned bytes:', Path('compact-unsigned.apk').stat().st_size)
