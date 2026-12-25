package com.spotifaz.player;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Handler;
import android.os.Looper;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Весь звук программы. Работает и без открытого окна: из шторки, с экрана блокировки и из виджета. Используется только из главного потока. */
final class Player implements Deck.Owner {
    interface Page { void emit(JSONObject m); }
    /** Журнал для проверки при сборке. Включается только командой adb. */
    static final boolean CHECK = android.util.Log.isLoggable("FAZCHECK", android.util.Log.DEBUG);

    private static Player self;
    static Player get(Context c) { if (self == null) self = new Player(c.getApplicationContext()); return self; }

    private final Context app;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService pool = Executors.newFixedThreadPool(3);
    private final AudioManager audio;
    private final AudioFocusRequest focus;
    private final Set<String> loading = new HashSet<>();
    final Map<String, Integer> tint = new HashMap<>();

    /** Открытая страница или null. */
    Page page;
    private List<Song> queue = new ArrayList<>(), recents = new ArrayList<>();
    private int index, failures;
    private boolean repeatOne, wantsPlay, cut, hasFocus;
    /** deck играет, ready загружена заранее, tail ещё затихает. */
    private Deck deck, ready, tail;
    private double mixed, mixLength;
    private long mixAt;
    double fade;
    int beats;
    Bitmap art;
    private String artKey = "";

    private Player(Context c) {
        app = c;
        audio = c.getSystemService(AudioManager.class);
        focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN).setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
            .setOnAudioFocusChangeListener(this::focus, main).build();
        fade = c.getSharedPreferences("player", 0).getFloat("fade", 15);
        try (InputStream in = new FileInputStream(file())) {
            JSONObject o = new JSONObject(new String(in.readAllBytes(), StandardCharsets.UTF_8));
            queue = list(o.getJSONArray("queue")); recents = list(o.getJSONArray("recents")); index = o.getInt("index");
        } catch (IOException | JSONException e) { /* первый запуск */ }
        c.registerReceiver(new BroadcastReceiver() { @Override public void onReceive(Context x, Intent i) { if (wantsPlay) pause(); } }, new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY));
        if (song() != null) loadArt(song());
        fillTiles();
        main.post(tick);
    }

    private File file() { return new File(app.getFilesDir(), "player.dat"); }
    static List<Song> list(JSONArray a) throws JSONException { List<Song> l = new ArrayList<>(); for (int i = 0; i < a.length(); i++) l.add(new Song(a.getJSONObject(i))); return l; }
    private static JSONArray json(List<Song> l) throws JSONException { JSONArray a = new JSONArray(); for (Song s : l) a.put(s.json()); return a; }
    private void persist() {
        try {
            byte[] b = new JSONObject().put("queue", json(queue)).put("recents", json(recents)).put("index", index).toString().getBytes(StandardCharsets.UTF_8);
            pool.execute(() -> { synchronized (Player.class) { File t = new File(file().getPath() + ".tmp"); try (FileOutputStream o = new FileOutputStream(t)) { o.write(b); } catch (IOException e) { return; } t.renameTo(file()); } });
        } catch (JSONException e) { /* не бывает: пишем свои же данные */ }
    }

    Song song() { return index >= 0 && index < queue.size() ? queue.get(index) : null; }
    boolean playing() { return wantsPlay; }
    boolean moving() { return deck != null && deck.exo.isPlaying(); }
    double position() { return deck == null ? 0 : Math.max(0, deck.position()); }
    double duration() { double d = deck == null ? 0 : deck.duration(); Song s = song(); return d > 0 ? d : s == null ? 0 : s.duration; }
    String volumes() { return String.format(java.util.Locale.US, "%.2f/%.2f", deck == null ? 0 : deck.exo.getVolume(), tail == null ? 0 : tail.exo.getVolume()); }
    /** Обложки виджета: последние песни, а пока их мало, следующие из очереди. */
    List<Song> tiles() {
        Set<String> used = new HashSet<>(); if (song() != null) used.add(song().key);
        List<Song> all = new ArrayList<>(recents), out = new ArrayList<>();
        if (index + 1 < queue.size()) all.addAll(queue.subList(index + 1, queue.size()));
        all.addAll(queue);
        for (Song s : all) if (s.url != null && out.size() < 4 && used.add(s.key)) out.add(s);
        return out;
    }

    // Управление

    void setQueue(List<Song> l, int at, boolean one) { queue = l; index = Math.max(0, Math.min(at, l.size() - 1)); repeatOne = one; persist(); }
    void setFade(double v) { fade = Math.max(0, Math.min(30, v)); app.getSharedPreferences("player", 0).edit().putFloat("fade", (float) fade).apply(); if (fade == 0) cutMix(); }

    void playAt(int i) {
        if (i < 0 || i >= queue.size() || queue.get(i).url == null) return;
        index = i;
        cutMix();
        if (deck != null) deck.close();
        deck = new Deck(app, song(), this);
        wantsPlay = focused();
        deck.exo.setPlayWhenReady(wantsPlay);
        started();
    }

    private void started() {
        Song s = song();
        recents.removeIf(x -> x.key.equals(s.key));
        recents.add(0, s);
        if (recents.size() > 9) recents = new ArrayList<>(recents.subList(0, 9));
        persist(); loadArt(s); fillTiles(); changed();
    }

    void resume() {
        Song s = song();
        if (s == null || s.url == null) { changed(); return; }
        if (deck == null || deck.broken || !deck.key.equals(s.key)) { playAt(index); return; }
        wantsPlay = focused();
        deck.exo.setPlayWhenReady(wantsPlay);
        changed();
    }

    void pause() { wantsPlay = false; cut = false; cutMix(); if (deck != null) deck.exo.pause(); changed(); }
    void toggle() { if (wantsPlay) pause(); else resume(); }
    /** Страница включила видео: освобождаем звук. */
    void stop() { wantsPlay = false; cut = false; cutMix(); if (deck != null) { deck.close(); deck = null; } drop(); changed(); }

    void seek(double t) {
        cutMix();
        if (deck != null) { deck.exo.seekTo((long) (Math.max(0, t) * 1000)); emit("seeked"); }
        changed();
    }

    void next() { step(index + 1); }
    void previous() {
        if (position() > 3) { seek(0); return; }
        int i = index - 1;
        while (i >= 0 && queue.get(i).url == null && page == null) i--;
        if (i < 0) seek(0); else step(i);
    }
    void playRecent(String key) {
        if (song() != null && song().key.equals(key) && deck != null) { resume(); return; }
        for (int i = 0; i < recents.size(); i++) if (recents.get(i).key.equals(key)) {
            // Сначала недавние, за ними прежняя очередь, чтобы музыка не кончилась.
            List<Song> list = new ArrayList<>(recents); Set<String> have = new HashSet<>(); for (Song s : list) have.add(s.key);
            for (Song s : queue) if (have.add(s.key)) list.add(s);
            queue = list;
            JSONArray raw = new JSONArray(); for (Song s : queue) raw.put(s.raw);
            try { if (page != null) page.emit(new JSONObject().put("ev", "queue").put("queue", raw).put("index", i)); } catch (JSONException e) { /* не бывает */ }
            playAt(i); return;
        }
        for (int i = 0; i < queue.size(); i++) if (queue.get(i).key.equals(key)) { playAt(i); return; }
    }
    private void step(int i) {
        if (i < 0 || i >= queue.size()) { wantsPlay = false; if (deck != null) deck.exo.pause(); changed(); return; }
        if (queue.get(i).url != null) { playAt(i); return; }
        // Видео YouTube может включить только открытая страница, в фоне пропускаем его.
        if (page == null) { step(i + 1); return; }
        stop();
        try { page.emit(new JSONObject().put("ev", "need").put("index", i)); } catch (JSONException e) { /* не бывает */ }
    }

    // Плавный переход

    private final Runnable tick = new Runnable() { @Override public void run() { watchEnd(); tell(); Widgets.progress(app, Player.this); if (CHECK) log(); main.postDelayed(this, wantsPlay ? 500 : 2000); } };

    private void log() { android.util.Log.d("FAZCHECK", String.format(java.util.Locale.US, "song=%s pos=%.1f dur=%.1f on=%b moving=%b vol=%s beats=%d page=%b", song() == null ? "-" : song().title, position(), duration(), wantsPlay, moving(), volumes(), beats, page != null)); }

    /** Незадолго до конца загружаем следующую песню, а за fade секунд до конца включаем её поверх текущей. */
    private void watchEnd() {
        if (fade <= 0 || !wantsPlay || repeatOne || tail != null || !moving() || index + 1 >= queue.size()) return;
        Song s = queue.get(index + 1);
        double total = deck.duration(), left = total - position(), length = Math.min(Math.min(fade, total / 3), s.duration > 0 ? s.duration / 3 : fade);
        if (s.url == null || total < 20 || left < 1.5 || left > length + 12) return;
        if (ready != null && !ready.key.equals(s.key)) { ready.close(); ready = null; }
        if (ready == null) ready = new Deck(app, s, this);
        if (left > length || !ready.ready()) return;
        tail = deck; deck = ready; ready = null;
        index++;
        mixed = mixLength = 0;
        mixAt = 0;
        deck.exo.setVolume(0);
        deck.exo.play();
        main.post(mix);
        started();
    }

    private final Runnable mix = new Runnable() { @Override public void run() {
        if (tail == null) return;
        long now = android.os.SystemClock.elapsedRealtime();
        // Пока новая песня не зазвучала, старую не приглушаем.
        if (deck.exo.isPlaying()) {
            if (mixLength == 0) { double left = tail.duration() - tail.position(); mixLength = Math.max(.6, Math.min(left, fade)); mixAt = now; }
            mixed = (now - mixAt) / 1000.0;
            double x = Math.min(1, mixed / mixLength);
            // Кривая держит общую громкость ровной, без провала посередине.
            deck.exo.setVolume((float) Math.sin(x * Math.PI / 2));
            tail.exo.setVolume((float) Math.cos(x * Math.PI / 2));
            if (x >= 1) { cutMix(); return; }
        }
        main.postDelayed(this, 40);
    } };

    /** Конец перехода или его отмена: пауза, перемотка, другая песня. */
    private void cutMix() {
        main.removeCallbacks(mix);
        if (tail != null) { tail.close(); tail = null; }
        if (ready != null) { ready.close(); ready = null; }
        if (deck != null) deck.exo.setVolume(1);
    }

    // События

    @Override public void changed(Deck d) { if (d == deck) { if (d.ready()) failures = 0; changed(); } }
    @Override public void ended(Deck d) {
        if (d == tail) { cutMix(); return; }
        if (d != deck) return;
        if (repeatOne) { d.exo.seekTo(0); d.exo.play(); changed(); } else next();
    }
    @Override public void failed(Deck d) {
        if (d != deck) return;
        failures++;
        wantsPlay = false;
        cutMix();
        if (page != null) emit("error"); else if (failures < 4) next();
        changed();
    }
    @Override public void beat(Deck d) { if (d == deck) { beats++; emit("beat"); } }

    private boolean focused() { return hasFocus = hasFocus || audio.requestAudioFocus(focus) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED; }
    private void drop() { if (hasFocus) { hasFocus = false; audio.abandonAudioFocusRequest(focus); } }
    private void focus(int f) {
        // Звонок или другая программа. После короткой помехи продолжаем, если музыка играла.
        if (f == AudioManager.AUDIOFOCUS_LOSS) { hasFocus = false; pause(); }
        else if (f == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) { boolean was = wantsPlay; pause(); cut = was; }
        else if (f == AudioManager.AUDIOFOCUS_GAIN) { hasFocus = true; if (cut) { cut = false; resume(); } }
    }

    // Что показываем

    private void emit(String ev) { try { if (page != null) page.emit(new JSONObject().put("ev", ev)); } catch (JSONException e) { /* не бывает */ } }
    void tell() {
        Song s = song();
        if (page == null || s == null) return;
        try {
            page.emit(new JSONObject().put("ev", "state").put("key", s.key).put("index", index).put("playing", wantsPlay).put("moving", moving()).put("t", position()).put("d", duration()).put("loaded", deck != null)
                .put("mix", tail == null ? 0 : Math.max(0, (mixLength > 0 ? mixLength : fade) - mixed)));
        } catch (JSONException e) { /* не бывает */ }
    }
    String boot() {
        try { JSONArray a = new JSONArray(); for (Song s : queue) a.put(s.raw); return new JSONObject().put("queue", a).put("index", index).toString(); } catch (JSONException e) { return ""; }
    }
    private void changed() { tell(); PlayService.update(app, this); Widgets.update(app, this); }

    File cover(Song s) { return new File(app.getFilesDir(), s.file()); }
    private void fillTiles() { for (Song s : tiles()) if (!cover(s).exists()) loadArt(s); }

    private void loadArt(Song s) {
        if (s.art == null || s.key.equals(artKey) || !loading.add(s.key)) return;
        pool.execute(() -> {
            Bitmap b = null; Integer c = null;
            try {
                HttpURLConnection n = (HttpURLConnection) new URL(s.art).openConnection();
                n.setConnectTimeout(15000); n.setReadTimeout(20000);
                try (InputStream in = n.getInputStream()) { b = Pictures.square(BitmapFactory.decodeStream(in), 480); } finally { n.disconnect(); }
                if (b != null) {
                    c = Pictures.tint(b);
                    File t = new File(cover(s).getPath() + ".tmp");
                    try (FileOutputStream o = new FileOutputStream(t)) { Pictures.round(b, 200, 36).compress(Bitmap.CompressFormat.PNG, 100, o); }
                    t.renameTo(cover(s));
                }
            } catch (IOException | RuntimeException e) { b = null; }
            Bitmap image = b; Integer color = c;
            main.post(() -> {
                loading.remove(s.key);
                if (image == null || color == null) return;
                tint.put(s.key, color);
                if (song() != null && song().key.equals(s.key)) { art = image; artKey = s.key; }
                changed(); clean();
            });
        });
    }
    Bitmap artOf(Song s) { return s != null && s.key.equals(artKey) ? art : null; }
    private void clean() {
        Set<String> keep = new HashSet<>();
        for (Song s : recents) keep.add(s.file()); for (Song s : tiles()) keep.add(s.file()); if (song() != null) keep.add(song().file());
        String[] all = app.getFilesDir().list(); if (all == null) return;
        for (String f : all) if (f.startsWith("art-") && f.endsWith(".png") && !keep.contains(f)) new File(app.getFilesDir(), f).delete();
    }
}
