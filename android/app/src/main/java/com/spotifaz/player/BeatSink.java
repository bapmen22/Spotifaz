package com.spotifaz.player;

import androidx.annotation.OptIn;
import androidx.media3.common.C;
import androidx.media3.common.Format;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.exoplayer.audio.AudioSink;
import androidx.media3.exoplayer.audio.ForwardingAudioSink;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/** Слушает звук по дороге к динамику и сообщает о бите. Звук уходит в буфер заранее, поэтому вместе с битом отдаём, через сколько он зазвучит. */
@OptIn(markerClass = UnstableApi.class)
final class BeatSink extends ForwardingAudioSink {
    interface Listener { void beat(long delayMs); }

    private final Listener out;
    private ByteBuffer last;
    private int start, done, channels = 2, rate = 44100, encoding, count;
    private long base;
    private float low1, low2, coef = .02f;
    private double energy, average, clock, lastBeat = -1;

    BeatSink(AudioSink sink, Listener out) { super(sink); this.out = out; }

    @Override public void configure(Format f, int size, int[] map) throws ConfigurationException {
        super.configure(f, size, map);
        channels = Math.max(1, f.channelCount); rate = f.sampleRate > 0 ? f.sampleRate : 44100; encoding = f.pcmEncoding;
        coef = (float) (1 - Math.exp(-2 * Math.PI * 140 / rate));
    }

    @Override public void flush() { super.flush(); last = null; energy = 0; count = 0; }

    @Override public boolean handleBuffer(ByteBuffer b, long timeUs, int n) throws InitializationException, WriteException {
        if (b != last) { last = b; start = done = b.position(); base = timeUs; }
        int limit = b.limit();
        boolean all = super.handleBuffer(b, timeUs, n);
        int to = all ? limit : b.position();
        if (to > done) { listen(b, done, to); done = to; }
        if (all) last = null;
        return all;
    }

    private void listen(ByteBuffer source, int from, int to) {
        int size = encoding == C.ENCODING_PCM_FLOAT ? 4 : 2, frame = size * channels;
        if (encoding != C.ENCODING_PCM_FLOAT && encoding != C.ENCODING_PCM_16BIT) return;
        ByteBuffer b = source.duplicate();
        b.clear();
        b.order(ByteOrder.nativeOrder());
        for (int i = from; i + frame <= to; i += frame) {
            float x = size == 4 ? b.getFloat(i) : b.getShort(i) / 32768f;
            low1 += coef * (x - low1);
            low2 += coef * (low1 - low2);
            energy += low2 * low2;
            if (++count < 512) continue;
            double level = Math.sqrt(energy / 512), length = 512.0 / rate;
            clock += length;
            if (level > .012 && level > average * 1.25 && clock - lastBeat > .23) {
                lastBeat = clock;
                long now = getCurrentPositionUs(false), at = base + (long) (i - start) / frame * 1000000L / rate;
                out.beat(now == CURRENT_POSITION_NOT_SET ? 0 : Math.max(0, Math.min(3000, (at - now) / 1000)));
            }
            average += (level - average) * Math.min(1, length / .45);
            energy = 0;
            count = 0;
        }
    }
}
