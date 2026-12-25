package com.spotifaz.player;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.util.Base64;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONException;
import org.json.JSONObject;

public class MainActivity extends Activity implements Player.Page {
    static final String UI = "ui.com.spotifaz.player", PLAYER = "com.spotifaz.player";
    private Player player;
    private boolean started;
    private WebView web;
    // Мост доступен всем фреймам, поэтому каждый вызов проверяется ключом, который получает только главная страница.
    private final String token = UUID.randomUUID().toString();
    private final ExecutorService pool = Executors.newFixedThreadPool(8);
    private boolean asked;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        player = Player.get(this);
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        s.setTextZoom(100);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.addJavascriptInterface(new Api(), "Native");
        web.setWebViewClient(new Client());
        setContentView(web);
        bars();
        web.loadUrl("https://" + UI + "/index.html");
    }

    boolean dark() { return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES; }

    private void bars() {
        int c = dark() ? Color.rgb(32, 32, 32) : Color.rgb(243, 243, 243), p = dark() ? Color.rgb(43, 43, 43) : Color.rgb(252, 252, 252);
        getWindow().setStatusBarColor(c);
        getWindow().setNavigationBarColor(p);
        web.setBackgroundColor(c);
        getWindow().getDecorView().setSystemUiVisibility(dark() ? 0 : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
    }

    private String look() {
        return "{dark:" + dark() + ",accent:'" + (dark() ? "#a3e01c" : "#4a7300") + "',exact:true,mica:false}";
    }

    void js(final String code) {
        runOnUiThread(new Runnable() { @Override public void run() { if (web != null) web.evaluateJavascript(code, null); } });
    }

    @Override public void emit(JSONObject m) { js("window.__audio&&__audio(" + m + ")"); }

    @Override public void onConfigurationChanged(Configuration c) { super.onConfigurationChanged(c); bars(); js("window.__look&&__look(" + look() + ")"); }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); if (Player.CHECK && i.hasExtra("js")) js(i.getStringExtra("js")); }
    @Override protected void onStart() { super.onStart(); if (started) { player.page = this; player.tell(); } }
    @Override protected void onStop() { super.onStop(); if (player.page == this) player.page = null; js("window.__bg&&__bg()"); }

    @Override public void onBackPressed() {
        web.evaluateJavascript("!!(window.__back&&__back())", new ValueCallback<String>() {
            @Override public void onReceiveValue(String v) { if (!"true".equals(v)) moveTaskToBack(true); }
        });
    }

    @Override protected void onDestroy() {
        if (player.page == this) player.page = null;
        pool.shutdownNow();
        WebView w = web; web = null;
        if (w != null) w.destroy();
        super.onDestroy();
    }

    private void external(Uri u) { try { startActivity(new Intent(Intent.ACTION_VIEW, u).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Exception e) { js("toast('Нет приложения, чтобы открыть ссылку')"); } }

    private class Client extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            String h = r.getUrl().getHost(), p = r.getUrl().getPath();
            if (!UI.equals(h) && !PLAYER.equals(h)) return null;
            String f = p == null || p.length() < 2 ? "index.html" : p.substring(1);
            String t = f.endsWith(".js") ? "text/javascript" : f.endsWith(".css") ? "text/css" : f.endsWith(".png") ? "image/png" : "text/html";
            try {
                if (PLAYER.equals(h) != f.equals("player.html") || f.contains("..")) throw new IOException();
                return new WebResourceResponse(t, t.startsWith("image") ? null : "utf-8", getAssets().open(f));
            } catch (IOException e) { return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0])); }
        }
        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            if (!r.isForMainFrame()) return false;
            if ("https".equals(r.getUrl().getScheme())) external(r.getUrl());
            return true;
        }
        @Override public void onPageFinished(WebView v, String url) { if (url.startsWith("https://" + UI + "/")) js("__start('" + token + "'," + look() + ")"); }
        @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { recreate(); return true; }
    }

    public class Api {
        private void check(String k) { if (!token.equals(k)) throw new SecurityException("denied"); }
        private File file(String n) { if (!n.matches("[a-z]+")) throw new SecurityException("name"); return new File(getFilesDir(), n + ".json"); }

        @JavascriptInterface public String load(String k, String name) {
            check(k);
            try (InputStream in = new FileInputStream(file(name))) { return new String(read(in), StandardCharsets.UTF_8); } catch (IOException e) { return ""; }
        }
        @JavascriptInterface public boolean save(String k, String name, String text) {
            check(k);
            File f = file(name), t = new File(f.getPath() + ".tmp");
            try (FileOutputStream o = new FileOutputStream(t)) { o.write(text.getBytes(StandardCharsets.UTF_8)); o.getFD().sync(); } catch (IOException e) { return false; }
            return t.renameTo(f);
        }
        @JavascriptInterface public void http(String k, final int id, final String json) {
            check(k);
            pool.execute(new Runnable() { @Override public void run() {
                int status = 0; byte[] out = new byte[0];
                HttpURLConnection c = null;
                try {
                    JSONObject q = new JSONObject(json);
                    URL u = new URL(q.getString("url"));
                    if (!"https".equals(u.getProtocol())) throw new IOException("https only");
                    c = (HttpURLConnection) u.openConnection();
                    c.setConnectTimeout(15000); c.setReadTimeout(20000);
                    c.setRequestMethod(q.optString("method", "GET"));
                    c.setRequestProperty("User-Agent", "spotiFAZ/1.2 (Android music player)");
                    JSONObject h = q.optJSONObject("headers");
                    if (h != null) for (Iterator<String> i = h.keys(); i.hasNext();) { String n = i.next(); c.setRequestProperty(n, h.getString(n)); }
                    String body = q.optString("body", "");
                    if (body.length() > 0) { c.setDoOutput(true); c.getOutputStream().write(body.getBytes(StandardCharsets.UTF_8)); }
                    status = c.getResponseCode();
                    InputStream in = status >= 400 ? c.getErrorStream() : c.getInputStream();
                    if (in != null) { out = read(in); in.close(); }
                } catch (Exception e) { status = 0; } finally { if (c != null) c.disconnect(); }
                js("__http(" + id + "," + status + ",'" + Base64.encodeToString(out, Base64.NO_WRAP) + "')");
            } });
        }
        @JavascriptInterface public void open(String k, String url) { check(k); if (url.startsWith("https://")) external(Uri.parse(url)); }
        @JavascriptInterface public String download(String k, String url, String name, String auth) {
            check(k);
            try {
                DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url));
                r.setTitle(name);
                r.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                r.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, "spotiFAZ/" + name);
                if (auth.length() > 0) r.addRequestHeader("Authorization", auth);
                ((DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE)).enqueue(r);
                return "";
            } catch (Exception e) { return String.valueOf(e.getMessage()); }
        }
        @JavascriptInterface public String boot(String k) { check(k); return player.boot(); }
        /** Команды плееру. Порядок сохраняется, все выполняются в главном потоке. */
        @JavascriptInterface public void send(String k, final String json) {
            check(k);
            runOnUiThread(() -> { try { act(new JSONObject(json)); } catch (JSONException e) { android.util.Log.w("spotiFAZ", "command", e); } });
        }
        private void act(JSONObject m) throws JSONException {
            switch (m.getString("cmd")) {
                case "queue": player.setQueue(Player.list(m.getJSONArray("queue")), m.getInt("index"), m.optBoolean("repeat")); break;
                case "play": ask(); player.playAt(m.getInt("index")); break;
                case "resume": player.resume(); break;
                case "pause": player.pause(); break;
                case "stop": player.stop(); break;
                case "seek": player.seek(m.getDouble("t")); break;
                case "fade": player.setFade(m.optDouble("v", 15)); break;
                case "sync": started = true; player.page = MainActivity.this; player.tell(); break;
                case "pin": pin(m.optBoolean("wide")); break;
                default: break;
            }
        }
    }

    /** Без этого разрешения музыка играет, но в шторке не будет кнопок. Спрашиваем один раз, при первой песне. */
    private void ask() {
        if (Build.VERSION.SDK_INT >= 33 && !asked && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) { asked = true; requestPermissions(new String[] { "android.permission.POST_NOTIFICATIONS" }, 1); }
    }

    private void pin(boolean wide) {
        android.appwidget.AppWidgetManager m = getSystemService(android.appwidget.AppWidgetManager.class);
        if (!m.isRequestPinAppWidgetSupported() || !m.requestPinAppWidget(new android.content.ComponentName(this, wide ? WideWidget.class : SmallWidget.class), null, null)) js("toast('Зажмите пустое место на главном экране и выберите «Виджеты»')");
    }

    private static byte[] read(InputStream in) throws IOException {
        ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[16384]; int n;
        while ((n = in.read(b)) > 0) { o.write(b, 0, n); if (o.size() > 20000000) throw new IOException("too big"); }
        return o.toByteArray();
    }
}
