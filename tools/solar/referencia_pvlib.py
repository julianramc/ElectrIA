"""Genera src/calc/fv/medellin.pvlib.json: los valores de pvlib con los que se comparan las pruebas.
Uso: python referencia_pvlib.py CARPETA, con CARPETA/tmy/medellin.json (año típico de la NSRDB) y CARPETA/fv/. Necesita pvlib 0.16.2."""
import sys,json,numpy as np,pandas as pd,pvlib
from pvlib import irradiance as I,iam,temperature as T,pvsystem as P,inverter as V,atmosphere as A
S=sys.argv[1]
d=json.load(open(S+'/tmy/medellin.json'));t=pd.DatetimeIndex(d['time'],tz='UTC')
la,lo,al=float(d['meta'][0]) if 0 else 6.25,-75.54,1606
pr=A.alt2pres(al)
def corre(t,ghi,dni,dhi,ta,v,alb,tilt,az,mont,pdc0,pac,eta):
    s=pvlib.solarposition.spa_python(t,la,lo,al,pr,12)
    z=s.apparent_zenith;ex=I.get_extra_radiation(t);am=A.get_relative_airmass(z)
    aoi=I.aoi(tilt,az,z,s.azimuth)
    b=np.maximum(dni*np.cos(np.radians(aoi)),0)
    sky=I.perez(tilt,az,dhi,dni,ex,z,s.azimuth,am);sky=np.nan_to_num(np.asarray(sky))
    g=I.get_ground_diffuse(tilt,ghi,alb)
    m=iam.marion_diffuse('physical',tilt)
    poa=b+sky+g;ef=b*np.nan_to_num(iam.physical(aoi))+sky*m['sky']+g*m['ground']
    c=T.sapm_cell(poa,ta,v,**T.TEMPERATURE_MODEL_PARAMETERS['sapm'][mont])
    dc=np.maximum(P.pvwatts_dc(ef,c,pdc0,-0.0035),0)*(1-0.14)
    ac=V.pvwatts(np.asarray(dc),pac/eta,eta)
    return pd.DataFrame(dict(z=z,zr=s.zenith,az=s.azimuth,aoi=aoi,dir=b,cielo=sky,suelo=g,poa=poa,ef=ef,tc=c,dc=dc,ac=ac)),m
a={k:np.array(v) for k,v in d.items() if k not in('gid','meta','time')}
o={}
for n,(ti,azi,mo) in {'sur10':(10,180,'close_mount_glass_glass'),'oeste35':(35,270,'open_rack_glass_polymer')}.items():
    r,m=corre(t,a['ghi'],a['dni'],a['dhi'],a['air_temperature'],a['wind_speed'],a['surface_albedo'],ti,azi,mo,5000,5000,0.97)
    ix=[d["time"].index(x) for x in ("2025-01-02 13:30:00","2025-03-21 16:30:00","2025-04-11 17:30:00","2025-06-21 20:30:00","2025-07-20 11:30:00","2025-09-22 22:30:00","2025-10-28 15:30:00","2025-12-21 04:30:00")]
    o[n]=dict(iam={k:float(x) for k,x in m.items()},anual={k:float(r[k].sum()) for k in('dir','cielo','suelo','poa','ef','dc','ac')},
      casos=[dict(t=str(t[i])[:19],ghi=a['ghi'][i],dni=a['dni'][i],dhi=a['dhi'][i],ta=a['air_temperature'][i],v=a['wind_speed'][i],alb=a['surface_albedo'][i],**{k:round(float(r[k].iloc[i]),6) for k in r}) for i in ix])
    print(n,o[n]['anual'],o[n]['iam'])

json.dump(o,open(S+'/ref.json','w'))
ix=[i for i,x in enumerate(d['time']) if x[8:10]=='15']
f=dict(fuente='NSRDB GOES TMY 4.0.0 (National Laboratory of the Rockies), celda 6.25, -75.54, 1606 m. Resultados: pvlib 0.16.2.',
  horas=[[d['time'][i][:16]]+[a[k][i].item() for k in('ghi','dni','dhi','air_temperature','wind_speed','surface_albedo')] for i in ix])
for n,(ti,azi,mo) in {'sur10':(10,180,'close_mount_glass_glass'),'oeste35':(35,270,'open_rack_glass_polymer')}.items():
    r,m=corre(t[ix],*[a[k][ix] for k in('ghi','dni','dhi','air_temperature','wind_speed','surface_albedo')],ti,azi,mo,5000,5000,0.97)
    f[n]=dict(iamCielo=float(m['sky']),iamSuelo=float(m['ground']),suma={k:round(float(r[k].sum()),6) for k in('dir','cielo','suelo','poa','ef','dc','ac')},casos=o[n]['casos'])
json.dump(f,open(S+'/fv/medellin.pvlib.json','w'),separators=(',',':'),default=float);print(len(ix))
