package com.spotifaz.player;

import android.graphics.Bitmap;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.Shader;

final class Pictures {
    static Bitmap square(Bitmap b, int side) {
        if (b == null) return null;
        int s = Math.min(b.getWidth(), b.getHeight()), x = (b.getWidth() - s) / 2, y = (b.getHeight() - s) / 2;
        Bitmap o = Bitmap.createBitmap(side, side, Bitmap.Config.ARGB_8888);
        new Canvas(o).drawBitmap(b, new Rect(x, y, x + s, y + s), new Rect(0, 0, side, side), new Paint(Paint.FILTER_BITMAP_FLAG));
        return o;
    }
    static Bitmap round(Bitmap b, int side, float radius) {
        Bitmap o = Bitmap.createBitmap(side, side, Bitmap.Config.ARGB_8888);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        BitmapShader s = new BitmapShader(b, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);
        Matrix m = new Matrix(); m.setScale(side / (float) b.getWidth(), side / (float) b.getHeight()); s.setLocalMatrix(m);
        p.setShader(s);
        new Canvas(o).drawRoundRect(0, 0, side, side, radius, radius, p);
        return o;
    }
    /** Насыщенный тёмный цвет обложки для фона виджета. */
    static int tint(Bitmap b) {
        Bitmap t = Bitmap.createScaledBitmap(b, 16, 16, true);
        double[] sum = new double[3]; double weight = 0;
        for (int y = 0; y < 16; y++) for (int x = 0; x < 16; x++) {
            int c = t.getPixel(x, y); double r = Color.red(c) / 255.0, g = Color.green(c) / 255.0, u = Color.blue(c) / 255.0;
            double w = Math.max(r, Math.max(g, u)) - Math.min(r, Math.min(g, u)) + .03;
            sum[0] += r * w; sum[1] += g * w; sum[2] += u * w; weight += w;
        }
        double r = sum[0] / weight, g = sum[1] / weight, u = sum[2] / weight, light = .3 * r + .59 * g + .11 * u, k = light > .26 ? .26 / light : 1;
        return Color.rgb((int) (Math.min(1, r * k) * 255), (int) (Math.min(1, g * k) * 255), (int) (Math.min(1, u * k) * 255));
    }
}
