"""Las páginas del RETIE que tienen una tabla o una figura, como imagen, para verlas en la consulta tal como se publicaron.

    python3 tools/consulta/paginas.py CARPETA_DE_LOS_LIBROS

Escribe src/data/retie/paginas/<libro>-<página>.webp. Usa pdftoppm (Poppler) y Pillow. El RETIE es una
norma pública; con la NTC 2050 o las normas de EPM esto no se puede hacer (AGENTS.md).
"""
import base64
import gzip
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageChops

RAIZ = Path(__file__).resolve().parents[2]
PUNTOS_POR_PULGADA, MARGEN = 110, 12


def paginas():
    """Libro y página de cada tabla y cada figura, según el texto que ya trae la app."""
    datos = json.loads((RAIZ / "src/data/retie/texto.json").read_text(encoding="utf-8"))
    filas = json.loads(gzip.decompress(base64.b64decode(datos["articulos"])))
    return sorted({(libro, pagina) for libro, _, _, _, _, texto in filas for pagina, t in texto if libro and re.search(r"^(Tabla|Figura) \d", t, re.M)})


def imagen(pdf, pagina, carpeta):
    subprocess.run(["pdftoppm", "-f", str(pagina), "-l", str(pagina), "-r", str(PUNTOS_POR_PULGADA), "-singlefile", str(pdf), f"{carpeta}/p"], check=True)
    im = Image.open(f"{carpeta}/p.ppm").convert("RGB")
    x0, y0, x1, y1 = ImageChops.difference(im, Image.new("RGB", im.size, "white")).point(lambda v: 255 if v > 40 else 0).getbbox()
    im = im.crop((max(0, x0 - MARGEN), max(0, y0 - MARGEN), min(im.width, x1 + MARGEN), min(im.height, y1 + MARGEN)))
    # Los colores se guardan solo donde dicen algo, como en las señales de seguridad: el encabezado no cuenta.
    cuerpo = im.crop((0, im.height // 9, im.width, im.height * 9 // 10)).convert("HSV").split()
    vivos = ImageChops.multiply(cuerpo[1].point(lambda s: 255 if s > 90 else 0), cuerpo[2].point(lambda v: 255 if v > 60 else 0)).histogram()[255]
    color = vivos > 0.004 * im.width * im.height
    return (im.quantize(24, dither=0) if color else im.convert("L").quantize(8, dither=0)).convert("RGB"), color


def guardar(im, archivo):
    """Los bytes de una imagen pueden parecer por casualidad una dirección de correo, y check:privacy la rechaza: se comprime de otra manera."""
    for metodo in (6, 5, 4, 3):
        im.save(archivo, lossless=True, quality=100, method=metodo)
        if not re.search(rb"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", archivo.read_bytes()):
            return
    raise SystemExit(f"{archivo.name}: revisar a mano")


def main():
    libros = Path(sys.argv[1])
    salida = RAIZ / "src/data/retie/paginas"
    salida.mkdir(parents=True, exist_ok=True)
    total = cuantas = 0
    with tempfile.TemporaryDirectory() as carpeta:
        for libro, pagina in paginas():
            pdf = next(libros.glob(f"Libro-{libro}-*.pdf"))
            im, color = imagen(pdf, pagina, carpeta)
            archivo = salida / f"{libro}-{pagina}.webp"
            guardar(im, archivo)
            total += archivo.stat().st_size
            cuantas += 1
            print(archivo.name, im.size, "color" if color else "gris", archivo.stat().st_size)
    print(f"{cuantas} páginas, {total / 1e6:.1f} MB")


main()
