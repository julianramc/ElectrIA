package co.electria.app;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(ElectriaFilesPlugin.class);
        registerPlugin(ElectriaIAPlugin.class);
        super.onCreate(savedInstanceState);
        bridge.getWebView().setWebChromeClient(new FileChooser(bridge));
        EdgeToEdge.enable(this);
    }
}
