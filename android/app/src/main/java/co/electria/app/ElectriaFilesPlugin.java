package co.electria.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.webkit.MimeTypeMap;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.OutputStream;

/** Files out of the app (src/util/phone.ts): Android's "save as" screen and its print dialog. A WebView does neither by itself. */
@CapacitorPlugin(name = "ElectriaFiles")
public class ElectriaFilesPlugin extends Plugin {

    /** The page being printed: kept while the print dialog reads it. */
    private WebView printing;

    @PluginMethod
    public void save(PluginCall call) {
        String name = call.getString("name");
        if (name == null || name.isEmpty() || call.getString("data") == null) {
            call.reject("No file to save");
            return;
        }
        // An extension Android does not know (.lvds) goes as plain bytes: with another type it would add its own (.lvds.json).
        String type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(name.substring(name.lastIndexOf('.') + 1).toLowerCase());
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(type == null ? "application/octet-stream" : type);
        intent.putExtra(Intent.EXTRA_TITLE, name);
        try {
            startActivityForResult(call, intent, "placeChosen");
        } catch (ActivityNotFoundException e) {
            call.reject("This phone has no app to choose where to save");
        }
    }

    @ActivityCallback
    private void placeChosen(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri uri = result.getResultCode() == Activity.RESULT_OK && result.getData() != null ? result.getData().getData() : null;
        if (uri == null) {
            JSObject back = new JSObject();
            back.put("saved", false);
            call.resolve(back);
            return;
        }
        execute(() -> {
            try (OutputStream out = getContext().getContentResolver().openOutputStream(uri, "wt")) {
                if (out == null) throw new IOException("the place chosen cannot be written");
                out.write(Base64.decode(call.getString("data"), Base64.DEFAULT));
            } catch (Exception e) {
                // No half-written file that looks like a good one.
                try { DocumentsContract.deleteDocument(getContext().getContentResolver(), uri); } catch (Exception ignored) { /* the place does not allow it */ }
                call.reject("The file could not be written: " + e.getMessage(), e);
                return;
            }
            JSObject done = new JSObject();
            done.put("saved", true);
            done.put("name", nameOf(uri));
            call.resolve(done);
        });
    }

    /** The name the file got: the user can change it, and Android adds (1) to one that exists. */
    private String nameOf(Uri uri) {
        try (Cursor c = getContext().getContentResolver().query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            return c != null && c.moveToFirst() ? c.getString(0) : null;
        } catch (Exception e) {
            return null;
        }
    }

    /** Nothing kept: Capacitor would put the whole file in the saved state, and Android stops an app whose state passes 1 MB. */
    @Override
    protected Bundle saveInstanceState() {
        return null;
    }

    @PluginMethod
    public void print(PluginCall call) {
        String html = call.getString("html");
        if (html == null) {
            call.reject("No document to print");
            return;
        }
        String title = call.getString("title", "ElectrIA");
        PrintAttributes.MediaSize paper = paperOf(call.getString("paper", "A4"));
        PrintAttributes page = new PrintAttributes.Builder()
            .setMediaSize(Boolean.TRUE.equals(call.getBoolean("landscape", false)) ? paper.asLandscape() : paper.asPortrait())
            .setMinMargins(PrintAttributes.Margins.NO_MARGINS) // the documents set their own (@page)
            .build();
        getActivity().runOnUiThread(() -> {
            WebView view = new WebView(getActivity()); // JavaScript stays off
            view.getSettings().setBlockNetworkLoads(true);
            view.setWebViewClient(new WebViewClient() {
                private boolean asked; // a page can say more than once that it is ready

                @Override
                public void onPageFinished(WebView v, String url) {
                    if (asked) return;
                    asked = true;
                    try {
                        ((PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE)).print(title, v.createPrintDocumentAdapter(title), page);
                        call.resolve();
                    } catch (Exception e) {
                        call.reject("The print dialog could not open: " + e.getMessage(), e);
                    }
                }
            });
            printing = view;
            view.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
        });
    }

    private static PrintAttributes.MediaSize paperOf(String name) {
        switch (name) {
            case "A1": return PrintAttributes.MediaSize.ISO_A1;
            case "A2": return PrintAttributes.MediaSize.ISO_A2;
            case "A3": return PrintAttributes.MediaSize.ISO_A3;
            default: return PrintAttributes.MediaSize.ISO_A4;
        }
    }
}
