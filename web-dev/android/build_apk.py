#!/usr/bin/env python3
"""build_apk.py: Native Windows builder for the offline Mahoyo Android APK (web-dev/android/out/mahoyo.apk).
Uses an ASCII temp workspace so aapt2/zipalign work even when the repo path has accents (D:\\Tradução)."""
import datetime
import os
import shutil
import subprocess
import tempfile
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.normpath(os.path.join(HERE, "../../web"))
SDK = os.environ.get("ANDROID_HOME") or os.path.expandvars(r"%LOCALAPPDATA%\Android\Sdk")
BT = os.path.join(SDK, "build-tools", "36.0.0")
JAR = os.path.join(SDK, "platforms", "android-36", "android.jar")
JDK = r"C:\Program Files\Java\jdk-23"
if os.path.exists(JDK):
    os.environ["JAVA_HOME"] = JDK
    os.environ["PATH"] = os.path.join(JDK, "bin") + os.pathsep + os.environ.get("PATH", "")

OUT_DIR = os.path.join(HERE, "out")
APK_OUT = os.path.join(OUT_DIR, "mahoyo.apk")
WORK = os.path.join(tempfile.gettempdir(), "mahoyo_apk_work")


def run(cmd, cwd=None):
    print("  >", " ".join(cmd), flush=True)
    subprocess.run(cmd, check=True, cwd=cwd)


def main():
    assert os.path.exists(JAR), f"Missing {JAR}"
    if os.path.exists(WORK):
        shutil.rmtree(WORK)
    os.makedirs(os.path.join(WORK, "classes"), exist_ok=True)
    os.makedirs(OUT_DIR, exist_ok=True)

    # Remove old Tsukihime Java sources if present
    old_java = os.path.join(HERE, "src", "date")
    if os.path.exists(old_java):
        shutil.rmtree(old_java)

    # Copy res, manifest, and keystore to ASCII WORK dir for aapt2/apksigner
    shutil.copytree(os.path.join(HERE, "res"), os.path.join(WORK, "res"))
    shutil.copyfile(os.path.join(HERE, "AndroidManifest.xml"), os.path.join(WORK, "AndroidManifest.xml"))

    ks_dir = os.path.join(HERE, "keystore")
    os.makedirs(ks_dir, exist_ok=True)
    ks_repo = os.path.join(ks_dir, "mahoyo.jks")
    ks = os.path.join(WORK, "mahoyo.jks")
    if not os.path.exists(ks_repo):
        run([
            "keytool", "-genkeypair", "-keystore", ks,
            "-storepass", "mahoyo", "-keypass", "mahoyo",
            "-alias", "mahoyo", "-keyalg", "RSA", "-keysize", "2048",
            "-validity", "36500", "-dname", "CN=MahoyoREbuild",
        ])
        shutil.copyfile(ks, ks_repo)
    else:
        shutil.copyfile(ks_repo, ks)

    # 2. Compile & link resources with aapt2 in ASCII WORK dir
    res_zip = os.path.join(WORK, "res.zip")
    base_apk = os.path.join(WORK, "base.apk")
    aapt2 = os.path.join(BT, "aapt2.exe")
    now = datetime.datetime.now()
    run([aapt2, "compile", "--dir", os.path.join(WORK, "res"), "-o", res_zip])
    run([
        aapt2, "link", "-o", base_apk, "-I", JAR,
        "--manifest", os.path.join(WORK, "AndroidManifest.xml"), res_zip,
        "--min-sdk-version", "26", "--target-sdk-version", "36",
        "--version-code", now.strftime("%y%m%d%H"),
        "--version-name", now.strftime("%Y.%m.%d"),
    ])

    # 3. Compile Java -> classes.dex
    java_src = os.path.join(WORK, "MainActivity.java")
    shutil.copyfile(os.path.join(HERE, "src", "br", "mahoyo", "rebuild", "MainActivity.java"), java_src)
    run(["javac", "-encoding", "UTF-8", "-nowarn", "--release", "11", "-cp", JAR, "-d", os.path.join(WORK, "classes"), java_src])

    class_files = []
    for root, _, files in os.walk(os.path.join(WORK, "classes")):
        for f in files:
            if f.endswith(".class"):
                class_files.append(os.path.join(root, f))
    d8 = os.path.join(BT, "d8.bat")
    run([d8, "--release", "--min-api", "26", "--lib", JAR, "--output", WORK] + class_files)

    # 4. Pack classes.dex + web/app + web/assets into unsigned.apk (ZIP_STORED for seekable media)
    unsigned_apk = os.path.join(WORK, "unsigned.apk")
    shutil.copyfile(base_apk, unsigned_apk)
    print("  Packing assets/www into APK (ZIP_STORED)...", flush=True)
    skip_dirs = {"raw", "pack"}   # scripts/raw: tools only; pack: web HTTP bundles (offline APK reads files directly)
    skip_files = {"needed.json", "bgm.json", "audio.json"}

    with zipfile.ZipFile(unsigned_apk, "a", compression=zipfile.ZIP_STORED) as zf:
        zf.write(os.path.join(WORK, "classes.dex"), "classes.dex")
        app_dir = os.path.join(WEB, "app")
        for root, _, files in os.walk(app_dir):
            for f in files:
                if f.startswith("."):
                    continue
                full = os.path.join(root, f)
                rel = os.path.relpath(full, app_dir).replace("\\", "/")
                zf.write(full, f"assets/www/{rel}")

        assets_dir = os.path.join(WEB, "assets")
        for root, dirs, files in os.walk(assets_dir):
            dirs[:] = [d for d in dirs if d not in skip_dirs and not d.startswith(".")]
            for f in files:
                if f.startswith(".") or f in skip_files:
                    continue
                full = os.path.join(root, f)
                rel = os.path.relpath(full, assets_dir).replace("\\", "/")
                zf.write(full, f"assets/www/assets/{rel}")

    # 5. zipalign & apksigner in ASCII WORK dir, then move to APK_OUT
    aligned_apk = os.path.join(WORK, "aligned.apk")
    signed_apk = os.path.join(WORK, "mahoyo.apk")
    run([os.path.join(BT, "zipalign.exe"), "-f", "-p", "4", unsigned_apk, aligned_apk])
    run([
        os.path.join(BT, "apksigner.bat"), "sign",
        "--v1-signing-enabled", "false",
        "--ks", ks, "--ks-pass", "pass:mahoyo",
        "--ks-key-alias", "mahoyo", "--key-pass", "pass:mahoyo",
        "--out", signed_apk, aligned_apk,
    ])
    shutil.copyfile(signed_apk, APK_OUT)
    shutil.rmtree(WORK, ignore_errors=True)
    mb = os.path.getsize(APK_OUT) / (1024 * 1024)
    print(f"SUCCESS! Built Android APK: {APK_OUT} ({mb:.1f} MB)", flush=True)


if __name__ == "__main__":
    main()
