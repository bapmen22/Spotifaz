package com.spotifaz.player;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.net.Uri;
import android.os.PowerManager;
import android.widget.RemoteViews;
import java.util.List;

/** Виджеты главного экрана. Кнопки работают и тогда, когда программа закрыта. */
class Widgets extends AppWidgetProvider {
    private static final int[] TILES = { R.id.t0, R.id.t1, R.id.t2, R.id.t3 };
    private static String last = "";
    private static long lastBar;

    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { last = ""; update(c, Player.get(c)); }

    private static int[] ids(Context c, Class<?> k) { return AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c, k)); }

    static void update(Context c, Player p) {
        int[] wide = ids(c, WideWidget.class), small = ids(c, SmallWidget.class);
        if (wide.length + small.length == 0) return;
        StringBuilder mark = new StringBuilder().append(p.song() == null ? "" : p.song().key).append(p.playing()).append(p.tint.get(p.song() == null ? "" : p.song().key)).append(wide.length).append('/').append(small.length);
        for (Song s : p.tiles()) mark.append(s.key).append(p.cover(s).exists());
        if (mark.toString().equals(last)) return;
        last = mark.toString();
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        if (wide.length > 0) m.updateAppWidget(wide, view(c, p, true));
        if (small.length > 0) m.updateAppWidget(small, view(c, p, false));
    }

    /** Полоска времени: обновляем раз в пару секунд и только при включённом экране. */
    static void progress(Context c, Player p) {
        long now = android.os.SystemClock.elapsedRealtime();
        if (now - lastBar < 2000 || !p.playing() || !c.getSystemService(PowerManager.class).isInteractive()) return;
        lastBar = now;
        bar(c, p, WideWidget.class, R.layout.w_wide);
        bar(c, p, SmallWidget.class, R.layout.w_small);
    }
    private static void bar(Context c, Player p, Class<?> k, int layout) {
        int[] ids = ids(c, k); if (ids.length == 0) return;
        RemoteViews v = new RemoteViews(c.getPackageName(), layout);
        v.setProgressBar(R.id.bar, 1000, part(p), false);
        AppWidgetManager.getInstance(c).partiallyUpdateAppWidget(ids, v);
    }
    private static int part(Player p) { return p.duration() > 0 ? (int) Math.min(1000, 1000 * p.position() / p.duration()) : 0; }

    private static PendingIntent open(Context c) { return PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE); }
    private static PendingIntent act(Context c, String cmd, String key) {
        Intent i = new Intent(c, PlayService.class).setAction(cmd).putExtra("key", key);
        if (key != null) i.setData(Uri.fromParts("faz", key, null));
        return PendingIntent.getForegroundService(c, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static RemoteViews view(Context c, Player p, boolean wide) {
        Song s = p.song();
        if (s == null) { RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.w_empty); v.setOnClickPendingIntent(android.R.id.background, open(c)); return v; }
        RemoteViews v = new RemoteViews(c.getPackageName(), wide ? R.layout.w_wide : R.layout.w_small);
        Integer known = p.tint.get(s.key);
        Bitmap cover = BitmapFactory.decodeFile(p.cover(s).getPath());
        int tint = known != null ? known : cover != null ? Pictures.tint(cover) : Color.rgb(58, 84, 16);
        v.setInt(R.id.bg, "setColorFilter", tint);
        v.setTextViewText(R.id.title, s.title);
        v.setTextViewText(R.id.artist, s.artist);
        if (cover != null) v.setImageViewBitmap(R.id.cover, cover); else v.setImageViewResource(R.id.cover, R.drawable.n_app);
        v.setImageViewResource(R.id.play, p.playing() ? R.drawable.n_pause : R.drawable.n_play);
        v.setInt(R.id.play, "setColorFilter", tint);
        v.setContentDescription(R.id.play, p.playing() ? "Пауза" : "Играть");
        v.setProgressBar(R.id.bar, 1000, part(p), false);
        v.setOnClickPendingIntent(android.R.id.background, open(c));
        v.setOnClickPendingIntent(R.id.play, s.url == null ? open(c) : act(c, p.playing() ? "pause" : "play", null));
        if (wide) {
            List<Song> t = p.tiles();
            for (int i = 0; i < 4; i++) {
                if (i >= t.size()) { v.setViewVisibility(TILES[i], android.view.View.INVISIBLE); continue; }
                Song x = t.get(i); Bitmap b = BitmapFactory.decodeFile(p.cover(x).getPath());
                v.setViewVisibility(TILES[i], android.view.View.VISIBLE);
                if (b != null) v.setImageViewBitmap(TILES[i], b); else v.setImageViewResource(TILES[i], R.drawable.w_logo);
                v.setContentDescription(TILES[i], "Включить: " + x.title);
                v.setOnClickPendingIntent(TILES[i], act(c, "recent", x.key));
            }
        }
        return v;
    }
}
