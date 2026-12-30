package co.electria.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Otra app de IA va a cargar su modelo y pide la memoria (CarpetaModelos.liberarOtras). Si el motor de ElectrIA no está respondiendo, se apaga; vuelve a encender
 * solo con la próxima pregunta. */
public class LiberarMotor extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        if (!CarpetaModelos.LIBERAR.equals(i.getAction()) || !isOrderedBroadcast()) return;
        setResultCode(Math.max(getResultCode(), ElectriaIAPlugin.soltar()));
    }
}
