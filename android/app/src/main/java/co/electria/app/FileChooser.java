package co.electria.app;

import android.content.Intent;
import android.net.Uri;
import android.webkit.MimeTypeMap;
import android.webkit.ValueCallback;
import android.webkit.WebView;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebChromeClient;

/** Choosing a file to open. Android filters by type, not by extension: for one it does not know (.lvds, .pat) Capacitor
 * leaves the type out, so those files are greyed, and with no other type it fails. Then every file is offered; the app checks the content. */
class FileChooser extends BridgeWebChromeClient {

    FileChooser(Bridge bridge) {
        super(bridge);
    }

    @Override
    public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
        for (String type : params.getAcceptTypes()) {
            if (type.startsWith(".") && MimeTypeMap.getSingleton().getMimeTypeFromExtension(type.substring(1).toLowerCase()) == null) {
                return super.onShowFileChooser(view, callback, new AnyFile(params));
            }
        }
        return super.onShowFileChooser(view, callback, params);
    }

    private static class AnyFile extends FileChooserParams {

        private final FileChooserParams asked;

        AnyFile(FileChooserParams asked) { this.asked = asked; }

        @Override public int getMode() { return asked.getMode(); }
        @Override public String[] getAcceptTypes() { return new String[] { "*/*" }; }
        @Override public boolean isCaptureEnabled() { return false; }
        @Override public CharSequence getTitle() { return asked.getTitle(); }
        @Override public String getFilenameHint() { return asked.getFilenameHint(); }
        @Override public Intent createIntent() { return new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"); }
    }
}
