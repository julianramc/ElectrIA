# Un solo modelo de IA para todas las apps del celular

El modelo se guarda una vez en **`ModelosIA`**, una carpeta a la vista en el almacenamiento interno, y cada app lo lee desde ahí. La cumplen ElectrIA y Androffice; esta guía es para que la siguiente app también. Es la misma de `docs/modelo-compartido.md` de Androffice: si cambia una regla, cambia en los dos repositorios.

## Las reglas

1. **La carpeta** es `ModelosIA`, en la raíz del almacenamiento: `new File(Environment.getExternalStorageDirectory(), "ModelosIA")`. Si falta, la app la crea.
2. **El formato** es GGUF, el de llama.cpp. El archivo conserva el nombre con que se publicó, por ejemplo `gemma-4-E4B-it-Q4_0.gguf`, para que todas lo reconozcan. Letras, números, punto, guion y guion bajo; termina en `.gguf`.
3. **El permiso** es «acceso a todos los archivos» (`MANAGE_EXTERNAL_STORAGE`), desde Android 11. Lo da la persona en los ajustes. Sin él, la app sigue con su carpeta propia.
4. **Se lee donde está.** El motor recibe la ruta y mapea el archivo; nunca se copia a la carpeta de la app.
5. **Nada a medias.** Lo que se está copiando se llama `.<nombre>.<paquete>.parte` y se renombra al terminar, ya revisado. Las demás ignoran lo que empieza por punto.
6. **Antes de bajar, mirar.** Si el modelo ya está y pesa lo que debe, se usa. Nunca se reemplaza uno que ya existe: otra app puede tenerlo abierto.
7. **Borrar avisa** que las otras apps también se quedan sin él.
8. **Un motor a la vez.** Dos modelos cargados no caben en 12 GB. Antes de cargar el suyo, la app manda a las demás el aviso `modelosia.accion.LIBERAR_MOTOR`, y espera la respuesta: `0` no tenía nada, `1` lo soltó, `2` está respondiendo. Con `2` espera un rato y, si sigue, lo dice.

## Cómo hacerlo en una app nueva

1. Copiar `android/app/src/main/java/co/electria/app/CarpetaModelos.java` y cambiarle el paquete. Trae la carpeta, el permiso, guardar sin dejar nada a medias, pasar un modelo propio y el aviso. No depende del resto de ElectrIA.
2. En el manifiesto:

   ```xml
   <uses-permission android:name="android.permission.MANAGE_EXTERNAL_STORAGE" />
   <queries><intent><action android:name="modelosia.accion.LIBERAR_MOTOR" /></intent></queries>
   <!-- dentro de <application> -->
   <receiver android:name=".LiberarMotor" android:exported="true">
       <intent-filter><action android:name="modelosia.accion.LIBERAR_MOTOR" /></intent-filter>
   </receiver>
   ```

3. Escribir `LiberarMotor` como el de ElectrIA: apaga el motor si no está respondiendo y contesta con `setResultCode`.
4. Abrir el modelo con llama.cpp: `llama-server -m /storage/emulated/0/ModelosIA/<modelo>.gguf`, como en `ElectriaIAPlugin.java`, o la librería que use esa app (`llama.rn` en React Native, `llama_cpp_dart` o `fllama` en Flutter). Un motor que solo abra `.task` o `.litertlm` no puede usar esta carpeta.
5. En Flutter o React Native el permiso se pide igual, abriendo `CarpetaModelos.pedirPermiso`.

## Por qué así

- **`Android/data` no sirve:** desde Android 11 ninguna app ve la carpeta de otra, y se borra al desinstalar.
- **Escoger la carpeta con el selector de Android** no pide un permiso tan amplio, pero entrega el archivo abierto y no una ruta. El motor corre como un programa aparte y no puede abrirlo así; tocaría copiarlo, que es lo que se quiere evitar.
- **La carpeta Descargas** tampoco evita el permiso: una app no ve ahí los archivos que guardó otra.
- **Google Play** solo acepta ese permiso en ciertos tipos de app. Mientras se instalen por APK no hay problema; para publicar una en Play habría que revisarlo.
- **La descarga** la hace el gestor de Android en la carpeta de la app, y al terminar se copia ya revisada. Descargar directo a una carpeta pública deja al gestor como dueño del archivo, y puede borrarlo días después. Por eso al terminar hace falta, por un momento, el doble de espacio; si no lo hay, el modelo queda en la carpeta propia y se puede pasar después.
