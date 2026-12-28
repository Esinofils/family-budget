package app.ukfamilybudget.tracker;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.view.WindowInsetsController;
import android.view.View;
import android.content.res.Configuration;
import android.graphics.Insets;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.Collections;

/** Shows the budget screens that ship inside the app, and does what a web page cannot: Google sign-in, saving files and the widget. */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final int SAVE = 1, PICK = 2;
    private WebView web;
    private FrameLayout frame;
    private boolean loaded;
    private String open;
    private byte[] pending;
    private ValueCallback<Uri[]> picker;
    private ConnectivityManager.NetworkCallback network;

    @Override protected void onCreate(Bundle state) {
        String choice = getSharedPreferences("look", MODE_PRIVATE).getString("choice", "auto");
        boolean dark = choice.equals("dark") || (choice.equals("auto") && night());
        setTheme(dark ? R.style.AppDark : R.style.App);
        super.onCreate(state);
        frame = new FrameLayout(this);
        web = new WebView(this);
        frame.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(frame);
        paint(dark);
        // Keep the screens clear of the status bar, the navigation bar and the keyboard.
        frame.setOnApplyWindowInsetsListener((v, in) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            }
            return v.onApplyWindowInsets(in);
        });

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        web.addJavascriptInterface(new Bridge(), "AndroidApp");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                return HOST.equals(u.getHost()) ? asset(u.getPath()) : null;
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if (HOST.equals(r.getUrl().getHost())) return false;
                // Only our own screens may run here. Anything else opens in the browser.
                if (r.isForMainFrame()) try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (ActivityNotFoundException ignored) { }
                return r.isForMainFrame();
            }
            @Override public void onPageFinished(WebView v, String url) { loaded = true; sendOpen(); }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> done, FileChooserParams p) {
                if (picker != null) picker.onReceiveValue(null);
                picker = done;
                try { startActivityForResult(new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), PICK); }
                catch (ActivityNotFoundException e) { picker = null; return false; }
                return true;
            }
        });
        network = new ConnectivityManager.NetworkCallback() {
            @Override public void onAvailable(Network n) { runOnUiThread(() -> { if (web != null) web.setNetworkAvailable(true); }); }
            @Override public void onLost(Network n) { runOnUiThread(() -> { if (web != null) web.setNetworkAvailable(false); }); }
        };
        getSystemService(ConnectivityManager.class).registerDefaultNetworkCallback(network);
        open = getIntent().getStringExtra("open");
        web.loadUrl("https://" + HOST + "/index.html");
    }

    private boolean night() { return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES; }

    /** Matches the edges of the window, the status bar icons and the pop-up pickers to the screens. */
    private void paint(boolean dark) {
        int page = getColor(dark ? R.color.page_dark : R.color.page_light);
        getTheme().applyStyle(dark ? R.style.AppDark : R.style.App, true);
        frame.setBackgroundColor(page);
        web.setBackgroundColor(page);
        getWindow().setStatusBarColor(page);
        getWindow().setNavigationBarColor(page);
        View top = getWindow().getDecorView();
        if (Build.VERSION.SDK_INT >= 30) {
            int light = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            WindowInsetsController bars = top.getWindowInsetsController();
            if (bars != null) bars.setSystemBarsAppearance(dark ? 0 : light, light);
        } else top.setSystemUiVisibility(dark ? 0 : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
    }

    @Override public void onConfigurationChanged(Configuration now) {
        super.onConfigurationChanged(now);
        if (loaded) web.evaluateJavascript("window.look&&look.apply()", null);
        BudgetWidget.refresh(this);
    }

    private WebResourceResponse asset(String path) {
        String name = path == null || path.equals("/") ? "index.html" : path.substring(1);
        try { return new WebResourceResponse(mime(name), "utf-8", 200, "OK", Collections.singletonMap("Cache-Control", "no-cache"), getAssets().open(name)); }
        catch (IOException e) { return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", Collections.emptyMap(), new ByteArrayInputStream(new byte[0])); }
    }

    static String mime(String n) {
        return n.endsWith(".html") ? "text/html" : n.endsWith(".js") ? "text/javascript" : n.endsWith(".woff2") ? "font/woff2" : n.endsWith(".png") ? "image/png" : n.endsWith(".webmanifest") ? "application/manifest+json" : "application/octet-stream";
    }

    /** Calls one of the functions in web/app.js, with its argument safely quoted. */
    void call(String function, String argument) {
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript("window.__app&&__app." + function + "(" + JSONObject.quote(argument) + ")", null); });
    }

    private void sendOpen() { if (loaded && open != null) { call("open", open); open = null; } }

    @Override protected void onNewIntent(Intent intent) { super.onNewIntent(intent); open = intent.getStringExtra("open"); sendOpen(); }

    @Override public void onBackPressed() {
        web.evaluateJavascript("!!(window.__app&&__app.back())", handled -> { if (!"true".equals(handled)) moveTaskToBack(true); });
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (request == PICK && picker != null) { picker.onReceiveValue(uri == null ? null : new Uri[]{uri}); picker = null; }
        if (request == SAVE) {
            byte[] bytes = pending; pending = null;
            if (uri == null || bytes == null) { call("fileSaved", "cancelled"); return; }
            new Thread(() -> {
                try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) { out.write(bytes); call("fileSaved", "saved"); }
                catch (Exception e) { call("fileSaved", "failed"); }
            }).start();
        }
    }

    @Override protected void onResume() { super.onResume(); web.onResume(); if (loaded) web.evaluateJavascript("window.__app&&__app.resumed()", null); }
    @Override protected void onPause() { web.onPause(); super.onPause(); }
    @Override protected void onDestroy() {
        getSystemService(ConnectivityManager.class).unregisterNetworkCallback(network);
        WebView w = web; web = null; w.destroy(); super.onDestroy();
    }

    /** What web/app.js can ask for. Only the screens inside the app are ever loaded, so nothing else can reach this. */
    private class Bridge {
        @JavascriptInterface public boolean night() { return MainActivity.this.night(); }

        @JavascriptInterface public void look(String choice, boolean dark) {
            getSharedPreferences("look", MODE_PRIVATE).edit().putString("choice", choice).apply();
            runOnUiThread(() -> { if (web != null) paint(dark); });
        }

        @JavascriptInterface public void signIn(String clientId) { runOnUiThread(() -> SignIn.start(MainActivity.this, clientId)); }

        @JavascriptInterface public void signedOut() { Store.clear(MainActivity.this); BudgetWidget.refresh(MainActivity.this); runOnUiThread(() -> SignIn.forget(MainActivity.this)); }

        @JavascriptInterface public void session(String refreshToken, String uid, String apiKey, String project) { Store.session(MainActivity.this, refreshToken, uid, apiKey, project); SyncJob.schedule(MainActivity.this); }

        @JavascriptInterface public void widget(String json) { Store.figures(MainActivity.this, json); BudgetWidget.refresh(MainActivity.this); }

        @JavascriptInterface public void saveFile(String name, String type, String base64) {
            pending = Base64.decode(base64, Base64.DEFAULT);
            runOnUiThread(() -> {
                try { startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type).putExtra(Intent.EXTRA_TITLE, name), SAVE); }
                catch (ActivityNotFoundException e) { pending = null; call("fileSaved", "failed"); }
            });
        }
    }
}
