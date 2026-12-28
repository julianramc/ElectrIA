set -e
ls -l apk; sha256sum apk/*.apk; mkdir x; unzip -q apk/*.apk 'assets/public/*' 'lib/*' -d x
aapt2=$(ls "$ANDROID_HOME"/build-tools/*/aapt2 | sort -V | tail -1); "$aapt2" dump badging apk/*.apk | head -1
"$(dirname "$aapt2")/apksigner" verify --verbose --print-certs apk/*.apk | grep -E "Verified|SHA-256 digest"
grep -E . huella.txt
"$(dirname "$aapt2")/apksigner" verify --print-certs apk/*.apk | grep -q "certificate SHA-256 digest: $(cat huella.txt)" && echo "FIRMA IGUAL A LA HUELLA"
cd x/assets/public; echo "VERSION $(grep -rhoE '[0-9]{2}/[0-9]{2}/2026 [0-9:]{5} · [0-9a-f]{9}' assets | sort -u)"
for t in "Respaldo de todo" "RETILAP" "pre-inspecci" "perador de red" "XHHW-2" "Solar conectado a la red" "Solar aislado con baterías" "Solar híbrido: red y batería" "Solar con microinversores" "Bombeo solar de un pozo" "luminariaVial" "Homecenter, Schneider" "Ingeniero junior" "gemma-4-E4B" "3.10.5.b"; do echo "TEXTO $t: $(grep -rlF "$t" . | wc -l) archivos"; done
ls -l ../../lib/arm64-v8a | awk '{print "LIB",$5,$9}'; cd ../../..
node servir.mjs & sleep 1
google-chrome --headless=new --user-data-dir="$PWD/perfil" --no-sandbox --remote-debugging-port=9333 --window-size=412,900 --use-angle=swiftshader --enable-unsafe-swiftshader about:blank > chrome.log 2>&1 &
for i in $(seq 40); do curl -sf http://127.0.0.1:9333/json/version > /dev/null && break; sleep 1; done; curl -sf http://127.0.0.1:9333/json/version || { tail -20 chrome.log; exit 1; }
node recorrer.mjs
