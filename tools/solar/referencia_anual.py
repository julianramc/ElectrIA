"""Escribe src/calc/fv/medellin.anual.json: el año completo de un sistema de 5 kWp calculado con pvlib, para comparar con simularAnio.

    pip install pvlib==0.16.2
    python tools/solar/referencia_anual.py medellin.json      (el archivo que escribe nsrdb.py con 6.25 -75.56)
"""
import json
import os
import sys

import numpy as np
import pandas as pd
import pvlib

DESTINO = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'calc', 'fv', 'medellin.anual.json')
SISTEMAS = {'sur10': (10, 180, 'close_mount_glass_glass'), 'oeste35': (35, 270, 'open_rack_glass_polymer')}
PICO_W, AC_W, RENDIMIENTO, GAMMA = 5000, 5000, 0.97, -0.0035
EXPONENTE = 0.219  # Menicucci y Hall (1985), SAND84-2530


def main():
    d = json.load(open(sys.argv[1], encoding='utf-8'))
    c, t = d['celda'], pd.DatetimeIndex(d['time'], tz='UTC')
    x = {k: np.array(d[k]) for k in ('ghi', 'dni', 'dhi', 'air_temperature', 'wind_speed', 'surface_albedo')}
    lat, lon, alt = round(c['latitude'], 2), round(c['longitude'], 2), c['elevation']
    sol = pvlib.solarposition.spa_python(t, lat, lon, alt, pvlib.atmosphere.alt2pres(alt), 12)
    z, az = sol['apparent_zenith'], sol['azimuth']
    extra, masa = pvlib.irradiance.get_extra_radiation(t), pvlib.atmosphere.get_relative_airmass(z)
    perdidas = pvlib.pvsystem.pvwatts_losses()
    salida = {'fuente': 'pvlib 0.16.2 con el año típico de la NSRDB GOES 4.0.0 (TMY 2025), celda 6.25, -75.54, 1606 m. 5 kWp, inversor de 5 kW al 97 %, -0.35 %/°C.',
              'perdidas_pct': float(perdidas), 'exponenteViento': EXPONENTE}
    for nombre, (inclinacion, azimut, montaje) in SISTEMAS.items():
        aoi = pvlib.irradiance.aoi(inclinacion, azimut, z, az)
        directa = np.maximum(x['dni'] * np.cos(np.radians(aoi)), 0)
        cielo = np.nan_to_num(np.asarray(pvlib.irradiance.perez(inclinacion, azimut, x['dhi'], x['dni'], extra, z, az, masa)))
        suelo = pvlib.irradiance.get_ground_diffuse(inclinacion, x['ghi'], x['surface_albedo'])
        difusa = pvlib.iam.marion_diffuse('physical', inclinacion)
        plano = directa + cielo + suelo
        efectiva = directa * np.nan_to_num(pvlib.iam.physical(aoi)) + cielo * difusa['sky'] + suelo * difusa['ground']
        fila = {}
        for clave, viento in (('ac', pvlib.atmosphere.windspeed_powerlaw(x['wind_speed'], 2, 10, exponent=EXPONENTE)), ('acVientoSinCorregir', x['wind_speed'])):
            celda = pvlib.temperature.sapm_cell(plano, x['air_temperature'], viento, **pvlib.temperature.TEMPERATURE_MODEL_PARAMETERS['sapm'][montaje])
            dc = np.maximum(pvlib.pvsystem.pvwatts_dc(efectiva, celda, PICO_W, GAMMA), 0) * (1 - perdidas / 100)
            ac = np.asarray(pvlib.inverter.pvwatts(np.asarray(dc), AC_W / RENDIMIENTO, RENDIMIENTO))
            fila[clave + '_kWh'] = float(ac.sum() / 1000)
            if clave == 'ac':
                chico = np.asarray(pvlib.inverter.pvwatts(np.asarray(dc), 2500 / RENDIMIENTO, RENDIMIENTO))
                fila['acInversor2500_kWh'] = float(chico.sum() / 1000)
                mes = (t + pd.Timedelta(hours=-5)).month
                fila.update(plano_kWhm2=float(np.asarray(plano).sum() / 1000), dc_kWh=float(np.asarray(dc).sum() / 1000),
                            celdaMax_C=float(np.asarray(celda).max()), mensual_kWh=[float(ac[mes == m].sum() / 1000) for m in range(1, 13)])
        salida[nombre] = fila
        print(nombre, fila)
    with open(DESTINO, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(salida, f, ensure_ascii=False, indent=1)
        f.write('\n')


if __name__ == '__main__':
    main()
