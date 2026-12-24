"""Lee la NSRDB GOES 4.0.0 (National Laboratory of the Rockies) para un punto, sin clave y sin bajar el archivo completo.

    pip install h5py numpy requests
    python tools/solar/nsrdb.py 6.25 -75.56 ../datos/medellin.json              año típico (TMY), 8.760 horas
    python tools/solar/nsrdb.py 6.25 -75.56 ../datos/medellin-2023.json 2023    año real, 17.520 medias horas

La primera vez baja la lista de celdas (unos 260 MB en memoria) y la guarda junto a la salida. La salida va fuera del repo.
Las horas son UTC e instantáneas. Viento y temperatura están a 2 m de altura.
"""
import collections
import io
import json
import os
import sys
import time

import h5py
import numpy as np
import requests

BASE = 'https://nrel-pds-nsrdb.s3.amazonaws.com/GOES/'
VARIABLES = ['ghi', 'dni', 'dhi', 'air_temperature', 'wind_speed', 'surface_albedo', 'surface_pressure',
             'total_precipitable_water', 'solar_zenith_angle', 'clearsky_ghi', 'tmy_year']


class Remoto(io.RawIOBase):
    """Archivo remoto leído por rangos, con reintentos y caché de bloques."""

    def __init__(self, url, bloque=2**18, maximo=400):
        self.url, self.bloque, self.maximo = url, bloque, maximo
        self.cache, self.pos, self.sesion = collections.OrderedDict(), 0, requests.Session()
        self.total = int(self.pide(0, 0).headers['Content-Range'].split('/')[1])

    def pide(self, a, b):
        for intento in range(8):
            try:
                r = self.sesion.get(self.url, headers={'Range': f'bytes={a}-{b}'}, timeout=30)
                if r.status_code == 206:
                    return r
                if r.status_code < 500:
                    r.raise_for_status()
                    raise OSError(f'respuesta {r.status_code} de {self.url}')
            except (requests.ConnectionError, requests.Timeout):
                pass
            time.sleep(1 + intento)
        raise OSError('sin respuesta de ' + self.url)

    def readable(self):
        return True

    def seekable(self):
        return True

    def tell(self):
        return self.pos

    def seek(self, salto, desde=0):
        self.pos = salto + (0 if desde == 0 else self.pos if desde == 1 else self.total)
        return self.pos

    def read(self, n=-1):
        n = self.total - self.pos if n < 0 else min(n, self.total - self.pos)
        if n <= 0:
            return b''
        i, j = self.pos // self.bloque, (self.pos + n - 1) // self.bloque
        falta = [k for k in range(i, j + 1) if k not in self.cache]
        if falta:
            a, z = falta[0], falta[-1]
            datos = self.pide(a * self.bloque, min((z + 1) * self.bloque, self.total) - 1).content
            for k in range(a, z + 1):
                self.cache[k] = datos[(k - a) * self.bloque:(k - a + 1) * self.bloque]
        salida = b''.join(self.cache[k] for k in range(i, j + 1))[self.pos - i * self.bloque:][:n]
        while len(self.cache) > self.maximo:
            self.cache.popitem(last=False)
        self.pos += n
        return salida

    def readinto(self, b):
        d = self.read(len(b))
        b[:len(d)] = d
        return len(d)


def abrir(clave):
    return h5py.File(Remoto(BASE + clave), 'r')


def main():
    if len(sys.argv) not in (4, 5):
        sys.exit(__doc__)
    lat, lon, destino = float(sys.argv[1]), float(sys.argv[2]), sys.argv[3]
    anio = int(sys.argv[4]) if len(sys.argv) == 5 else None
    f = abrir(f'aggregated/v4.0.0/nsrdb_{anio}.h5' if anio else 'tmy/v4.0.0/nsrdb_tmy-2025.h5')

    # La lista de celdas es la misma en los archivos del año típico y en los de cada año solo si su tamaño coincide.
    celdas = f['meta'].shape[0]
    guardada = os.path.join(os.path.dirname(os.path.abspath(destino)), f'nsrdb-celdas-{celdas}.npy')
    if not os.path.exists(guardada):
        np.save(guardada, f['meta'][:])
    meta = np.load(guardada)
    d2 = (meta['latitude'] - lat) ** 2 + ((meta['longitude'] - lon) * np.cos(np.radians(lat))) ** 2
    i = int(np.argmin(d2))
    if d2[i] > 0.1 ** 2:
        sys.exit(f'La celda más cercana queda a {d2[i] ** 0.5:.2f}°: el punto está fuera de la cobertura.')

    salida = {'fuente': 'NSRDB GOES 4.0.0', 'anio': anio or 'TMY 2025', 'gid': i,
              'celda': {k: (v.decode() if isinstance(v, bytes) else v.item()) for k, v in zip(meta.dtype.names, meta[i])},
              'time': [t.decode() for t in f['time_index'][:]]}
    for v in VARIABLES:
        if v not in f:
            continue
        escala = float(f[v].attrs.get('scale_factor', f[v].attrs.get('psm_scale_factor', 1)))
        salida[v] = (f[v][:, i] / escala).round(3).tolist()
    with open(destino, 'w', encoding='utf-8') as archivo:
        json.dump(salida, archivo, ensure_ascii=False)
    por_hora = round(len(salida['ghi']) / 8760)
    print(salida['celda'], f"GHI {sum(salida['ghi']) / por_hora / 1000:.0f} kWh/m² al año", len(salida['ghi']), 'datos')


if __name__ == '__main__':
    main()
