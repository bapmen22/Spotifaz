package com.spotifaz.player;

import org.json.JSONException;
import org.json.JSONObject;

/** raw хранит исходную запись страницы, чтобы вернуть ей очередь после перезапуска. url пуст, если песню может играть только страница (YouTube). */
final class Song {
    final String key, title, artist, art, url, raw;
    final double duration;

    Song(JSONObject o) throws JSONException {
        key = o.getString("key"); title = o.optString("title"); artist = o.optString("artist"); raw = o.optString("raw"); duration = o.optDouble("duration", 0);
        art = text(o, "art"); url = text(o, "url");
    }
    private static String text(JSONObject o, String n) { String s = o.isNull(n) ? "" : o.optString(n); return s.startsWith("https://") ? s : null; }

    JSONObject json() throws JSONException { return new JSONObject().put("key", key).put("title", title).put("artist", artist).put("art", art).put("url", url).put("duration", duration).put("raw", raw); }
    String file() {
        long h = 5381;
        for (byte b : key.getBytes(java.nio.charset.StandardCharsets.UTF_8)) h = h * 33 ^ (b & 0xff);
        return "art-" + Long.toUnsignedString(h) + ".png";
    }
}
