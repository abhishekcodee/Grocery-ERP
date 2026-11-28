package com.groceryerp.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ProgressBar;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/**
 * Grocery ERP Android app: a full-screen WebView on the Grocery ERP server.
 * All data stays on the server, so the app and the website always show the same shop data.
 */
public class MainActivity extends Activity {
    private static final int FILE_CHOOSER = 1;
    private WebView web;
    private ProgressBar bar;
    private ValueCallback<Uri[]> fileCallback;
    private String serverHost;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        serverHost = Uri.parse(BuildConfig.SERVER_URL).getHost();

        FrameLayout root = new FrameLayout(this);
        web = new WebView(this);
        bar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        bar.setMax(100);
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        root.addView(bar, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 8));
        setContentView(root);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);           // theme, shop code, POS godown are kept in localStorage
        s.setDatabaseEnabled(true);
        s.setSupportMultipleWindows(false);     // window.open(...) opens in the same view; Back returns
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setAllowFileAccess(false);
        s.setUserAgentString(s.getUserAgentString() + " GroceryERPApp/" + BuildConfig.VERSION_NAME);

        CookieManager cm = CookieManager.getInstance();
        cm.setAcceptCookie(true);               // keeps the user signed in between app launches
        cm.setAcceptThirdPartyCookies(web, false);

        web.addJavascriptInterface(new Bridge(), "AndroidApp");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        web.setDownloadListener((url, ua, disposition, mime, length) -> download(url, disposition, mime));

        if (state != null) web.restoreState(state);
        else web.loadUrl(BuildConfig.SERVER_URL);
    }

    // ---------------------------------------------------------------- page loading
    private boolean isOwn(Uri u) {
        String scheme = u.getScheme();
        return "blob".equals(scheme) || "data".equals(scheme) || "about".equals(scheme)
                || (("https".equals(scheme) || "http".equals(scheme)) && serverHost != null && serverHost.equalsIgnoreCase(u.getHost()));
    }

    private class Client extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
            Uri u = req.getUrl();
            if (isOwn(u)) return false;
            // WhatsApp (wa.me), phone, e-mail, maps and other sites open in their own apps
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, u));
            } catch (ActivityNotFoundException e) {
                Toast.makeText(MainActivity.this, "No app found to open this link", Toast.LENGTH_SHORT).show();
            }
            return true;
        }

        @Override
        public void onPageStarted(WebView view, String url, Bitmap favicon) {
            bar.setVisibility(View.VISIBLE);
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            bar.setVisibility(View.GONE);
            CookieManager.getInstance().flush();
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
            if (!req.isForMainFrame()) return;
            String html = "<html><head><meta name='viewport' content='width=device-width,initial-scale=1'>"
                    + "<style>body{font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:90vh;margin:0;background:#f5f6f8;color:#111827;text-align:center}"
                    + "button{background:#15803d;color:#fff;border:0;border-radius:10px;padding:14px 28px;font-size:16px;margin-top:18px}</style></head>"
                    + "<body><div><h2>No connection</h2><p>Check your internet and try again.</p>"
                    + "<button onclick=\"location.href='" + BuildConfig.SERVER_URL + "'\">Retry</button></div></body></html>";
            view.loadDataWithBaseURL(BuildConfig.SERVER_URL, html, "text/html", "utf-8", null);
        }
    }

    private class Chrome extends WebChromeClient {
        @Override
        public void onProgressChanged(WebView view, int p) {
            bar.setProgress(p);
        }

        @Override  // <input type="file"> - CSV product import
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams params) {
            if (fileCallback != null) fileCallback.onReceiveValue(null);
            fileCallback = cb;
            try {
                startActivityForResult(params.createIntent(), FILE_CHOOSER);
            } catch (ActivityNotFoundException e) {
                fileCallback = null;
                Toast.makeText(MainActivity.this, "No file picker available", Toast.LENGTH_SHORT).show();
                return false;
            }
            return true;
        }
    }

    @Override
    protected void onActivityResult(int req, int result, Intent data) {
        if (req == FILE_CHOOSER && fileCallback != null) {
            fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            fileCallback = null;
            return;
        }
        super.onActivityResult(req, result, data);
    }

    // ---------------------------------------------------------------- printing & saving files (called from the web page)
    private class Bridge {
        @JavascriptInterface
        public void print() {  // invoices, labels, challans, reports -> Android print (PDF or a printer app)
            web.postDelayed(() -> {  // give the page a moment to finish layout before printing
                PrintManager pm = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                String name = "Grocery ERP " + (web.getTitle() == null ? "" : web.getTitle());
                pm.print(name, web.createPrintDocumentAdapter(name), new PrintAttributes.Builder().build());
            }, 700);
        }

        @JavascriptInterface
        public void saveFile(String base64, String filename, String mime) {  // CSV exports made in the page
            try {
                byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
                String where = writeDownload(bytes, filename, mime);
                runOnUiThread(() -> Toast.makeText(MainActivity.this, "Saved to " + where, Toast.LENGTH_LONG).show());
            } catch (Exception e) {
                runOnUiThread(() -> Toast.makeText(MainActivity.this, "Could not save file", Toast.LENGTH_SHORT).show());
            }
        }

        @JavascriptInterface
        public boolean isApp() {
            return true;
        }
    }

    private String writeDownload(byte[] bytes, String filename, String mime) throws Exception {
        if (filename == null || filename.isEmpty()) filename = "download";
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ContentValues v = new ContentValues();
            v.put(MediaStore.Downloads.DISPLAY_NAME, filename);
            v.put(MediaStore.Downloads.MIME_TYPE, mime == null ? "application/octet-stream" : mime);
            Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
            if (uri == null) throw new IllegalStateException("no uri");
            try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                out.write(bytes);
            }
            return "Downloads/" + filename;
        }
        File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
        File f = new File(dir, filename);
        try (FileOutputStream out = new FileOutputStream(f)) {
            out.write(bytes);
        }
        return f.getAbsolutePath();
    }

    /** Server downloads (database backup) go through the system download manager with the login cookie. */
    private void download(String url, String disposition, String mime) {
        if (url.startsWith("blob:") || url.startsWith("data:")) return;  // handled in the page via AndroidApp.saveFile
        try {
            DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url));
            String name = URLUtil.guessFileName(url, disposition, mime);
            r.addRequestHeader("Cookie", CookieManager.getInstance().getCookie(url));
            r.addRequestHeader("User-Agent", web.getSettings().getUserAgentString());
            r.setTitle(name);
            r.setMimeType(mime);
            r.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            r.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name);
            ((DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE)).enqueue(r);
            Toast.makeText(this, "Downloading " + name, Toast.LENGTH_SHORT).show();
        } catch (Exception e) {
            Toast.makeText(this, "Download failed", Toast.LENGTH_SHORT).show();
        }
    }

    // ---------------------------------------------------------------- lifecycle
    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }
}
