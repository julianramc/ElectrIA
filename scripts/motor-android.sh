#!/usr/bin/env bash
# Compila el motor de la IA (llama-server, de llama.cpp) para Android y lo deja donde Gradle lo empaca:
#   ANDROID_NDK=... scripts/motor-android.sh [arm64-v8a|x86_64]
# La versión es la de tools/ia/modelos.json, la misma con que se miden los modelos. Usa la GPU Adreno por OpenCL si el celular la tiene y, si no, el
# procesador, con una variante para cada generación. Sin los núcleos binarios de Qualcomm: su licencia no es libre.
set -euo pipefail

abi=${1:-arm64-v8a}
raiz=$(cd "$(dirname "$0")/.." && pwd)
version=$(node -p "require('$raiz/tools/ia/modelos.json').motor")
ndk=${ANDROID_NDK:-${ANDROID_NDK_LATEST_HOME:-}}
[ -n "$ndk" ] || { echo "Falta ANDROID_NDK" >&2; exit 1; }
trabajo=${MOTOR_TMP:-$(mktemp -d)}
destino="$raiz/android/app/src/main/jniLibs/$abi"
comun=(-G Ninja -DCMAKE_BUILD_TYPE=Release -DCMAKE_TOOLCHAIN_FILE="$ndk/build/cmake/android.toolchain.cmake" -DANDROID_ABI="$abi" -DANDROID_PLATFORM=android-28 -DANDROID_STL=c++_shared -DANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES=ON)

traer() { [ -d "$trabajo/$2" ] || git -c advice.detachedHead=false clone -q --depth 1 -b "$3" "https://github.com/$1" "$trabajo/$2"; }
traer ggml-org/llama.cpp llama.cpp "$version"

opencl=(-DGGML_OPENCL=OFF)
if [ "$abi" = arm64-v8a ]; then
  # Solo para enlazar: en el celular se usa la libOpenCL.so del fabricante.
  traer KhronosGroup/OpenCL-Headers opencl-headers v2026.12.21
  traer KhronosGroup/OpenCL-ICD-Loader opencl-loader v2026.12.21
  cmake -S "$trabajo/opencl-loader" -B "$trabajo/opencl-$abi" "${comun[@]}" -DOPENCL_ICD_LOADER_HEADERS_DIR="$trabajo/opencl-headers" -DBUILD_TESTING=OFF
  cmake --build "$trabajo/opencl-$abi"
  opencl=(-DGGML_OPENCL=ON -DGGML_OPENCL_USE_ADRENO_BIN_KERNELS=OFF -DOpenCL_INCLUDE_DIR="$trabajo/opencl-headers" -DOpenCL_LIBRARY="$trabajo/opencl-$abi/libOpenCL.so")
fi

cmake -S "$trabajo/llama.cpp" -B "$trabajo/motor-$abi" "${comun[@]}" "${opencl[@]}" \
  -DBUILD_SHARED_LIBS=ON -DGGML_BACKEND_DL=ON -DGGML_CPU_ALL_VARIANTS=ON -DGGML_NATIVE=OFF -DGGML_OPENMP=OFF -DGGML_LLAMAFILE=OFF \
  -DLLAMA_BUILD_TESTS=OFF -DLLAMA_BUILD_EXAMPLES=OFF -DLLAMA_BUILD_APP=OFF -DLLAMA_BUILD_UI=OFF -DLLAMA_USE_PREBUILT_UI=OFF -DLLAMA_OPENSSL=OFF -DLLAMA_BUILD_IS_DEV=OFF
cmake --build "$trabajo/motor-$abi" --target llama-server
# Las variantes se cargan solas al arrancar: no son dependencias del programa y hay que pedirlas aparte.
ninja -C "$trabajo/motor-$abi" -t targets all | sed -n 's/^\(ggml-\(cpu\|opencl\)[^:/]*\): phony$/\1/p' | sort -u | xargs -r cmake --build "$trabajo/motor-$abi" --target

rm -rf "$destino" && mkdir -p "$destino"
find "$trabajo/motor-$abi/bin" -maxdepth 1 -name 'lib*.so' ! -name 'libggml-rpc.so' -exec cp {} "$destino/" \;
# Android solo deja ejecutar lo que venga en la carpeta de librerías y se llame lib….so.
cp "$trabajo/motor-$abi/bin/llama-server" "$destino/libllama-server.so"
triple=$([ "$abi" = x86_64 ] && echo x86_64-linux-android || echo aarch64-linux-android)
cp "$ndk/toolchains/llvm/prebuilt/linux-x86_64/sysroot/usr/lib/$triple/libc++_shared.so" "$destino/"
"$ndk/toolchains/llvm/prebuilt/linux-x86_64/bin/llvm-strip" --strip-unneeded "$destino"/*.so
echo "$version" > "$destino/../motor-$abi.txt"
ls -l "$destino"; du -sh "$destino"
