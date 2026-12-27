#!/usr/bin/env bash
# La clave con que se firma el APK. Con la misma clave, Android instala una versión nueva encima de la anterior y conserva los proyectos.
#   scripts/clave-apk.sh crear                 hace la clave (una sola vez) y la deja cifrada en android/firma/
#   scripts/clave-apk.sh firmar entrada salida firma un APK y revisa que la firma sea la nuestra
# La contraseña llega en la variable CLAVE_APK (en GitHub, un secreto que puso Julián). En el repositorio solo queda la clave cifrada y su huella.
set -euo pipefail
cd "$(dirname "$0")/.."
cifrada=android/firma/electria.p12.cifrada huella=android/firma/huella.txt
[ -n "${CLAVE_APK:-}" ] || { echo "Falta el secreto CLAVE_APK." >&2; exit 1; }
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
abrir=(-aes-256-cbc -pbkdf2 -iter 1000000 -md sha256 -pass env:CLAVE_APK)
de_la_clave() { keytool -exportcert -keystore "$tmp/electria.p12" -storepass:env CLAVE_APK -alias electria 2>/dev/null | sha256sum | cut -d' ' -f1; }

case "${1:-}" in
  crear)
    [ ! -e "$cifrada" ] || { echo "Ya hay una clave en $cifrada. Con otra, los celulares no podrían actualizar: no se reemplaza." >&2; exit 1; }
    [ "${#CLAVE_APK}" -ge 20 ] || { echo "La contraseña de CLAVE_APK es corta: pon una de 24 letras y números o más." >&2; exit 1; }
    mkdir -p android/firma
    keytool -genkeypair -keystore "$tmp/electria.p12" -storetype PKCS12 -storepass:env CLAVE_APK -alias electria -keyalg RSA -keysize 4096 -validity 36500 -dname "CN=ElectrIA" 2>/dev/null
    openssl enc "${abrir[@]}" -salt -in "$tmp/electria.p12" -out "$cifrada"
    de_la_clave > "$huella"
    # Se abre otra vez, como lo hará cada APK.
    openssl enc -d "${abrir[@]}" -in "$cifrada" | cmp - "$tmp/electria.p12"
    echo "Clave lista. Huella: $(cat "$huella")" ;;
  firmar)
    openssl enc -d "${abrir[@]}" -in "$cifrada" -out "$tmp/electria.p12" 2>/dev/null || { echo "La contraseña de CLAVE_APK no abre la clave: no es la misma con que se creó." >&2; exit 1; }
    apksigner=$(ls "$ANDROID_HOME"/build-tools/*/apksigner | sort -V | tail -1)
    "$apksigner" sign --ks "$tmp/electria.p12" --ks-type PKCS12 --ks-pass env:CLAVE_APK --ks-key-alias electria --out "$3" "$2"
    "$apksigner" verify --print-certs "$3" | grep -q "certificate SHA-256 digest: $(cat "$huella")" || { echo "El APK no quedó firmado con la clave de android/firma." >&2; exit 1; }
    rm -f "$3.idsig"; echo "Firmado con la clave de ElectrIA." ;;
  *) echo "Uso: scripts/clave-apk.sh crear | firmar entrada.apk salida.apk" >&2; exit 2 ;;
esac
