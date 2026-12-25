package com.spotifaz.player;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.drawable.Icon;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.IBinder;

/** Держит музыку включённой при погашенном экране и показывает кнопки в шторке и на экране блокировки. */
public class PlayService extends Service {
    private static PlayService self;
    private MediaSession session;
    private Player player;

    /** Песня изменилась: обновляем шторку, а если музыка заиграла без службы, запускаем её. */
    static void update(Context c, Player p) {
        if (self != null) { self.refresh(); return; }
        if (p.playing()) try { c.startForegroundService(new Intent(c, PlayService.class)); } catch (RuntimeException e) { /* система не дала запустить службу из фона */ }
    }

    @Override public void onCreate() {
        super.onCreate();
        player = Player.get(this);
        NotificationChannel c = new NotificationChannel("play", "Воспроизведение", NotificationManager.IMPORTANCE_LOW);
        c.setShowBadge(false);
        getSystemService(NotificationManager.class).createNotificationChannel(c);
        session = new MediaSession(this, "spotiFAZ");
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { player.resume(); }
            @Override public void onPause() { player.pause(); }
            @Override public void onStop() { player.pause(); }
            @Override public void onSkipToNext() { player.next(); }
            @Override public void onSkipToPrevious() { player.previous(); }
            @Override public void onSeekTo(long p) { player.seek(p / 1000.0); }
        });
        session.setActive(true);
        self = this;
    }

    @Override public int onStartCommand(Intent i, int f, int id) {
        refresh();
        String a = i == null ? null : i.getAction();
        if (a != null) switch (a) {
            case "play": player.resume(); break;
            case "pause": player.pause(); break;
            case "next": player.next(); break;
            case "prev": player.previous(); break;
            case "recent": player.playRecent(String.valueOf(i.getStringExtra("key"))); break;
            default: break;
        }
        return START_NOT_STICKY;
    }

    private Notification.Action act(int icon, String name, String cmd) {
        PendingIntent p = PendingIntent.getForegroundService(this, 0, new Intent(this, PlayService.class).setAction(cmd), PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Action.Builder(Icon.createWithResource(this, icon), name, p).build();
    }

    private void refresh() {
        Song s = player.song();
        boolean on = player.playing();
        MediaMetadata.Builder m = new MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE, s == null ? "spotiFAZ" : s.title).putString(MediaMetadata.METADATA_KEY_ARTIST, s == null ? "" : s.artist).putLong(MediaMetadata.METADATA_KEY_DURATION, (long) (player.duration() * 1000));
        if (player.artOf(s) != null) m.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, player.art);
        session.setMetadata(m.build());
        session.setPlaybackState(new PlaybackState.Builder()
            .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS | PlaybackState.ACTION_SEEK_TO)
            .setState(!on ? PlaybackState.STATE_PAUSED : player.moving() ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_BUFFERING, (long) (player.position() * 1000), player.moving() ? 1f : 0f).build());
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder n = new Notification.Builder(this, "play").setSmallIcon(R.drawable.n_app).setContentTitle(s == null ? "spotiFAZ" : s.title).setContentText(s == null ? "" : s.artist).setContentIntent(open)
            .setVisibility(Notification.VISIBILITY_PUBLIC).setOnlyAlertOnce(true).setShowWhen(false).setOngoing(on)
            .addAction(act(R.drawable.n_prev, "Предыдущая", "prev")).addAction(on ? act(R.drawable.n_pause, "Пауза", "pause") : act(R.drawable.n_play, "Играть", "play")).addAction(act(R.drawable.n_next, "Следующая", "next"))
            .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0, 1, 2));
        if (player.artOf(s) != null) n.setLargeIcon(player.art);
        try { startForeground(1, n.build(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK); } catch (RuntimeException e) { getSystemService(NotificationManager.class).notify(1, n.build()); }
    }

    /** Программу смахнули: музыка продолжает играть, а если она на паузе, всё закрываем. */
    @Override public void onTaskRemoved(Intent i) { if (!player.playing()) stopSelf(); }
    @Override public void onDestroy() { self = null; session.release(); super.onDestroy(); }
    @Override public IBinder onBind(Intent i) { return null; }
}
