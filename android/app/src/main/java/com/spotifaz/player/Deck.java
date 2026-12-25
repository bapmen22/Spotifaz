package com.spotifaz.player;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import androidx.annotation.OptIn;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.exoplayer.DefaultRenderersFactory;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.audio.AudioSink;
import androidx.media3.exoplayer.audio.DefaultAudioSink;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.extractor.DefaultExtractorsFactory;

/** Одна песня со своим плеером. Во время перехода их две: старая затихает, новая нарастает. */
@OptIn(markerClass = UnstableApi.class)
final class Deck implements androidx.media3.common.Player.Listener {
    interface Owner { void changed(Deck d); void ended(Deck d); void failed(Deck d); void beat(Deck d); }

    final String key;
    final ExoPlayer exo;
    boolean broken;
    private final Owner owner;
    private final Handler main = new Handler(Looper.getMainLooper());

    Deck(Context c, Song s, Owner owner) {
        key = s.key;
        this.owner = owner;
        DefaultRenderersFactory r = new DefaultRenderersFactory(c) {
            @Override protected AudioSink buildAudioSink(Context x, boolean f, boolean p) {
                return new BeatSink(new DefaultAudioSink.Builder(x).build(), delay -> main.postDelayed(() -> { if (exo().isPlaying()) Deck.this.owner.beat(Deck.this); }, delay));
            }
        };
        DefaultHttpDataSource.Factory net = new DefaultHttpDataSource.Factory().setUserAgent("spotiFAZ/1.2 (Android music player)").setAllowCrossProtocolRedirects(true).setConnectTimeoutMs(15000).setReadTimeoutMs(20000);
        exo = new ExoPlayer.Builder(c, r).setMediaSourceFactory(new DefaultMediaSourceFactory(net, new DefaultExtractorsFactory().setConstantBitrateSeekingEnabled(true)))
            .setAudioAttributes(new AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MUSIC).build(), false)
            .setWakeMode(C.WAKE_MODE_NETWORK).build();
        exo.addListener(this);
        exo.setMediaItem(MediaItem.fromUri(s.url));
        exo.prepare();
    }

    private ExoPlayer exo() { return exo; }
    double position() { return exo.getCurrentPosition() / 1000.0; }
    double duration() { long d = exo.getDuration(); return d == C.TIME_UNSET ? 0 : d / 1000.0; }
    boolean ready() { return exo.getPlaybackState() == ExoPlayer.STATE_READY; }

    @Override public void onIsPlayingChanged(boolean on) { owner.changed(this); }
    @Override public void onPlaybackStateChanged(int s) { if (s == ExoPlayer.STATE_ENDED) owner.ended(this); else owner.changed(this); }
    @Override public void onPlayerError(PlaybackException e) { broken = true; android.util.Log.w("spotiFAZ", "play", e); owner.failed(this); }

    void close() { main.removeCallbacksAndMessages(null); exo.removeListener(this); exo.release(); }
}
