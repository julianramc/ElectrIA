"""Escribe src/data/radiacion/: el año típico de la NSRDB para las 32 capitales, en el formato de src/calc/fv/datosSolares.ts.

    pip install h5py numpy requests
    python tools/solar/ciudades.py CARPETA

CARPETA guarda la lista de celdas (260 MB) y queda fuera del repo. Se repite solo si la NSRDB publica una versión nueva.
"""
import base64
import gzip
import json
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np

from nsrdb import abrir

ARCHIVO, CONJUNTO = 'tmy/v4.0.0/nsrdb_tmy-2025.h5', 'TMY 2025'
DESTINO = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'data', 'radiacion')
LETRAS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
# Variable en ElectrIA: nombre en la NSRDB, pasos por unidad y desplazamiento (los mismos de ESCALA en datosSolares.ts).
VARIABLES = {'ghi_Wm2': ('ghi', 1, 0), 'dni_Wm2': ('dni', 1, 0), 'dhi_Wm2': ('dhi', 1, 0), 'ambiente_C': ('air_temperature', 10, -100),
             'viento_ms': ('wind_speed', 10, 0), 'albedo': ('surface_albedo', 100, 0)}
# Coordenadas aproximadas del centro urbano. La celda es la más cercana dentro de Colombia.
CIUDADES = [
    ('arauca', 'Arauca, Arauca', 7.0847, -70.7591), ('armenia', 'Armenia, Quindío', 4.5339, -75.6811),
    ('barranquilla', 'Barranquilla, Atlántico', 10.9685, -74.7813), ('bogota', 'Bogotá D. C.', 4.6097, -74.0817),
    ('bucaramanga', 'Bucaramanga, Santander', 7.1254, -73.1198), ('cali', 'Cali, Valle del Cauca', 3.4372, -76.5225),
    ('cartagena', 'Cartagena, Bolívar', 10.4, -75.5), ('cucuta', 'Cúcuta, Norte de Santander', 7.8939, -72.5078),
    ('florencia', 'Florencia, Caquetá', 1.6144, -75.6062), ('ibague', 'Ibagué, Tolima', 4.4389, -75.2322),
    ('inirida', 'Inírida, Guainía', 3.8653, -67.9239), ('leticia', 'Leticia, Amazonas', -4.2153, -69.9406),
    ('manizales', 'Manizales, Caldas', 5.0689, -75.5174), ('medellin', 'Medellín, Antioquia', 6.25, -75.56),
    ('mitu', 'Mitú, Vaupés', 1.258, -70.2347), ('mocoa', 'Mocoa, Putumayo', 1.1528, -76.6521),
    ('monteria', 'Montería, Córdoba', 8.7479, -75.8814), ('neiva', 'Neiva, Huila', 2.9273, -75.2819),
    ('pasto', 'Pasto, Nariño', 1.2136, -77.2811), ('pereira', 'Pereira, Risaralda', 4.8133, -75.6961),
    ('popayan', 'Popayán, Cauca', 2.4448, -76.6147), ('puerto-carreno', 'Puerto Carreño, Vichada', 6.189, -67.4859),
    ('quibdo', 'Quibdó, Chocó', 5.6919, -76.6583), ('riohacha', 'Riohacha, La Guajira', 11.5384, -72.9168),
    ('san-andres', 'San Andrés, San Andrés y Providencia', 12.5847, -81.7006), ('san-jose-del-guaviare', 'San José del Guaviare, Guaviare', 2.5729, -72.6459),
    ('santa-marta', 'Santa Marta, Magdalena', 11.2408, -74.199), ('sincelejo', 'Sincelejo, Sucre', 9.3047, -75.3978),
    ('tunja', 'Tunja, Boyacá', 5.5353, -73.3678), ('valledupar', 'Valledupar, Cesar', 10.4631, -73.2532),
    ('villavicencio', 'Villavicencio, Meta', 4.142, -73.6266), ('yopal', 'Yopal, Casanare', 5.3378, -72.3959),
]


def codificar(valores, por_unidad, desde):
    x = np.rint((valores - desde) * por_unidad).astype(int)
    if x.min() < 0 or x.max() > 4095:
        raise ValueError('un valor no cabe en el formato')
    return ''.join(LETRAS[a >> 6] + LETRAS[a & 63] for a in x.tolist())


def guardar(clave, datos):
    """Las series van comprimidas (gzip en base64): 32 ciudades sin comprimir sumaban 3,4 MB al instalador."""
    datos = dict(datos)
    datos['series'] = base64.b64encode(gzip.compress(json.dumps(datos['series'], separators=(',', ':')).encode(), 9, mtime=0)).decode()
    with open(os.path.join(DESTINO, clave + '.json'), 'w', encoding='utf-8', newline='\n') as archivo:
        json.dump(datos, archivo, ensure_ascii=False, indent=1)
        archivo.write('\n')


def ciudad(tarea):
    carpeta, (clave, sitio, lat, lon) = tarea
    f = abrir(ARCHIVO)
    meta = np.load(os.path.join(carpeta, f"nsrdb-celdas-{f['meta'].shape[0]}.npy"), mmap_mode='r')
    d2 = (meta['latitude'] - lat) ** 2 + ((meta['longitude'] - lon) * np.cos(np.radians(lat))) ** 2
    cercanas = np.argsort(d2)[:40]
    i = int(next(k for k in cercanas if meta[k]['country'] == b'Colombia'))
    celda = meta[i]
    tiempo = [t.decode() for t in f['time_index'][:]]
    if len(tiempo) != 8760 or tiempo[0] != '2025-01-01 00:30:00' or tiempo[-1] != '2025-12-31 23:30:00':
        raise ValueError('cambió el eje de tiempo de la NSRDB')
    series = {}
    for nuestra, (suya, por_unidad, desde) in VARIABLES.items():
        d = f[suya]
        series[nuestra] = codificar(d[:, i] / float(d.attrs['scale_factor']), por_unidad, desde)
    # La NSRDB pone a Leticia en UTC-4; la hora legal de toda Colombia es UTC-5.
    datos = {'formato': 1, 'sitio': sitio, 'fuente': 'NSRDB GOES', 'version': '4.0.0', 'tipo': 'tipico', 'conjunto': CONJUNTO, 'celda': i,
             'latitud_deg': round(float(celda['latitude']), 2), 'longitud_deg': round(float(celda['longitude']), 2), 'altitud_m': int(celda['elevation']),
             'zona_h': -5, 'inicio_utc': '2025-01-01T00:30Z', 'paso_min': 60, 'alturaMedida_m': 2, 'series': series}
    guardar(clave, datos)
    return f"{sitio:40s} a {d2[i] ** 0.5 * 111:.1f} km, {celda['county'].decode()}, {f['ghi'][:, i].sum() / 1000:.0f} kWh/m²"


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    carpeta = os.path.abspath(sys.argv[1])
    os.makedirs(DESTINO, exist_ok=True)
    meta = abrir(ARCHIVO)['meta']
    guardada = os.path.join(carpeta, f'nsrdb-celdas-{meta.shape[0]}.npy')
    if not os.path.exists(guardada):
        np.save(guardada, meta[:])
    with ProcessPoolExecutor(12) as grupo:
        for linea in grupo.map(ciudad, [(carpeta, c) for c in CIUDADES]):
            print(linea, flush=True)
    with open(os.path.join(DESTINO, 'ciudades.json'), 'w', encoding='utf-8', newline='\n') as archivo:
        json.dump([{'id': c[0], 'sitio': c[1]} for c in CIUDADES], archivo, ensure_ascii=False, indent=1)
        archivo.write('\n')


if __name__ == '__main__':
    main()
