// Solo para probar.mjs: en la app del PC, «Guardar como» contesta de una vez con el archivo de GUARDAR_EN. Nadie más lo carga.
const { dialog } = require('electron');
const path = require('node:path');
dialog.showSaveDialog = async (_ventana, o) => ({ canceled: false, filePath: path.join(process.env.GUARDAR_EN, path.basename((o ?? _ventana).defaultPath)) });
