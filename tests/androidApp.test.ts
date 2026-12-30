import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import pkg from '../package.json';

const read = (f: string) => readFileSync(f, 'utf8');
const workflow = read('.github/workflows/android-apk.yml');
const gradle = read('android/app/build.gradle');

describe('Android app', () => {
  it('has the same id as the desktop app, and carries the web build', () => {
    const cap = JSON.parse(read('capacitor.config.json'));
    expect(cap).toMatchObject({ appId: 'co.electria.app', appName: 'ElectrIA', webDir: 'dist' });
    expect(pkg.build.appId).toBe(cap.appId);
    expect(gradle).toContain('applicationId "co.electria.app"');
  });

  it('takes its version from package.json and packs native code for arm64 only', () => {
    expect(gradle).toContain("new groovy.json.JsonSlurper().parse(file('../../package.json')).version");
    expect(gradle).toContain("abiFilters 'arm64-v8a'");
  });

  it('keeps no picture of the Capacitor template as splash screen', () => {
    expect(existsSync('android/app/src/main/res/drawable/splash.png')).toBe(false);
    expect(existsSync('android/app/src/main/res/drawable/splash.xml')).toBe(true);
  });
});

describe('the folder with the AI models that all apps share', () => {
  const manifest = read('android/app/src/main/AndroidManifest.xml'), java = read('android/app/src/main/java/co/electria/app/CarpetaModelos.java'), guia = read('docs/modelo-compartido.md');
  it('says the same in the code, the manifest and the guide for other apps', () => {
    const [accion, carpeta] = [/LIBERAR = "([\w.]+)"/, /NOMBRE = "(\w+)"/].map((r) => r.exec(java)![1]);
    expect(manifest.split(`<action android:name="${accion}" />`)).toHaveLength(3); // la recibe y la busca
    for (const x of [accion, carpeta, 'MANAGE_EXTERNAL_STORAGE']) expect(guia).toContain(x);
  });
  it('asks for no other permission', () => {
    expect([...manifest.matchAll(/uses-permission android:name="android\.permission\.(\w+)"/g)].map((m) => m[1])).toEqual(['INTERNET', 'MANAGE_EXTERNAL_STORAGE']);
  });
});

describe('Android APK workflow', () => {
  it('runs by hand and on every pull request, with read-only access', () => {
    expect(workflow).toMatch(/\non:\n {2}workflow_dispatch:\n {2}pull_request:\n/);
    expect(workflow).toMatch(/\npermissions:\n {2}contents: read\n/);
    expect(workflow).not.toContain('pull_request_target');
    expect(workflow).not.toMatch(/: write/);
  });

  it('gives the signing password to one step only, on a machine that runs nothing from npm or Gradle', () => {
    expect(workflow.match(/secrets\.\w+/g)).toEqual(['secrets.CLAVE_APK']);
    const [construir, firmar] = workflow.split(/\n {2}firmar:\n/);
    expect(construir).not.toContain('CLAVE_APK');
    expect(firmar).toMatch(/needs: apk\n/);
    expect(firmar).not.toMatch(/npm |npx |gradlew/);
  });

  it('never replaces the signing key, and keeps only the encrypted one in the repository', () => {
    const guion = readFileSync('scripts/clave-apk.sh', 'utf8');
    expect(guion).toContain('no se reemplaza');
    expect(guion).toContain('-aes-256-cbc -pbkdf2');
    expect(readFileSync('.github/workflows/clave-apk.yml', 'utf8')).toMatch(/\npermissions:\n {2}contents: read\n/);
    expect(readdirSync('android/firma').sort()).toEqual(['electria.p12.cifrada', 'huella.txt']);
    expect(readFileSync('android/firma/electria.p12.cifrada').subarray(0, 8).toString('latin1')).toBe('Salted__'); // lo que escribe openssl al cifrar
    // La huella no cambia nunca: con otra clave, ningún celular podría actualizar.
    expect(readFileSync('android/firma/huella.txt', 'utf8').trim()).toBe('ace6b526c4dd27854981de04eda3614ef768883200c5a3812f3aa7c78afd5372');
  });

  it('builds the web app before copying it into the APK, and uploads the debug APK', () => {
    const at = ['npm ci', 'npm run build', 'npx cap sync android', './gradlew assembleDebug', 'actions/upload-artifact@'].map((s) => workflow.indexOf(s));
    expect(at.every((i) => i > 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(workflow).toContain('if-no-files-found: error');
  });
});
