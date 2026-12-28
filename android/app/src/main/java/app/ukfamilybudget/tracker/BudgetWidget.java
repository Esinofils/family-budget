package app.ukfamilybudget.tracker;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;

import java.time.LocalDate;

/** What is left this month, on the home screen. Tap it to open the app, or + to add spending. */
public class BudgetWidget extends AppWidgetProvider {
    private static final int[] TONES = {0xFF1A73E8, 0xFF10B981, 0xFFF59E0B, 0xFFEF4444, 0xFF6D66F0, 0xFF64748B};
    private static final int[] ROWS = {R.id.row0, R.id.row1, R.id.row2, R.id.row3, R.id.row4, R.id.row5}, DOTS = {R.id.dot0, R.id.dot1, R.id.dot2, R.id.dot3, R.id.dot4, R.id.dot5},
            LABELS = {R.id.name0, R.id.name1, R.id.name2, R.id.name3, R.id.name4, R.id.name5}, SUMS = {R.id.sum0, R.id.sum1, R.id.sum2, R.id.sum3, R.id.sum4, R.id.sum5};

    static void refresh(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (int id : m.getAppWidgetIds(new ComponentName(c, BudgetWidget.class))) draw(c, m, id);
    }

    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { for (int id : ids) draw(c, m, id); SyncJob.schedule(c); }
    @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) { draw(c, m, id); }

    private static void draw(Context c, AppWidgetManager m, int id) {
        Figures f = Figures.of(Store.of(c).getString("figures", null), LocalDate.now());
        int height = m.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 110);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        v.setTextViewText(R.id.title, f.title);
        v.setTextViewText(R.id.amount, f.amount);
        ink(c, v, R.id.amount, f.over);
        v.setTextViewText(R.id.line, f.line);
        v.setImageViewBitmap(R.id.bar, bar(f));
        v.setContentDescription(R.id.bar, Math.round(f.share * 100) + "% left");
        text(v, R.id.foot, f.foot, height >= 130);
        text(v, R.id.fund, f.fund, height >= 160);
        int room = Math.max(0, (height - 190) / 22);
        for (int g = 0; g < 6; g++) {
            boolean show = f.shown[g] && room > 0;
            v.setViewVisibility(ROWS[g], show ? View.VISIBLE : View.GONE);
            if (!show) continue;
            room--;
            v.setInt(DOTS[g], "setColorFilter", TONES[g]);
            v.setTextViewText(LABELS[g], Figures.NAMES[g]);
            v.setTextViewText(SUMS[g], Figures.pounds(f.left[g]) + (f.left[g] < 0 ? " over" : ""));
            ink(c, v, SUMS[g], f.left[g] < 0);
        }
        v.setOnClickPendingIntent(R.id.root, open(c, "month", 1));
        v.setOnClickPendingIntent(R.id.add, open(c, "add", 2));
        m.updateAppWidget(id, v);
    }

    /** Follows the phone's light or dark setting. From Android 12 the home screen picks the shade itself, even if the setting changes later. */
    private static void ink(Context c, RemoteViews v, int id, boolean bad) {
        int color = bad ? R.color.w_bad : R.color.w_ink;
        if (Build.VERSION.SDK_INT >= 31) v.setColor(id, "setTextColor", color); else v.setTextColor(id, c.getColor(color));
    }

    private static void text(RemoteViews v, int id, String s, boolean fits) { v.setTextViewText(id, s); v.setViewVisibility(id, fits && !s.isEmpty() ? View.VISIBLE : View.GONE); }

    private static PendingIntent open(Context c, String what, int code) {
        return PendingIntent.getActivity(c, code, new Intent(c, MainActivity.class).putExtra("open", what).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** One bar for the month: the colours are what is left under each headline, the grey end is spent. */
    private static Bitmap bar(Figures f) {
        int w = 600, h = 48;
        Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        Path round = new Path();
        round.addRoundRect(0, 0, w, h, 24, 24, Path.Direction.CW);
        c.clipPath(round);
        c.drawColor(0x5594A3B8);
        long all = 0;
        for (long l : f.left) all += Math.max(0, l);
        Paint p = new Paint();
        float x = 0;
        if (all == 0 && f.share > 0) { p.setColor(TONES[0]); c.drawRect(0, 0, w, h, p); }
        for (int g = 0; g < 6 && all > 0; g++) {
            float part = (float) (Math.max(0, f.left[g]) * f.share * w / all);
            if (part <= 0) continue;
            p.setColor(TONES[g]);
            c.drawRect(x, 0, x + Math.max(2, part - 4), h, p);
            x += part;
        }
        return b;
    }
}
