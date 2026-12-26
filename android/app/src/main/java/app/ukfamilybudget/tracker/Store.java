package app.ukfamilybudget.tracker;

import android.content.Context;
import android.content.SharedPreferences;

/** The widget's last figures and the sign-in it refreshes with. Private to this app and left out of phone backups. */
final class Store {
    private Store() { }

    static SharedPreferences of(Context c) { return c.getSharedPreferences("widget", Context.MODE_PRIVATE); }

    static void figures(Context c, String json) { of(c).edit().putString("figures", json).apply(); }

    static void session(Context c, String token, String uid, String key, String project) { of(c).edit().putString("token", token).putString("uid", uid).putString("key", key).putString("project", project).apply(); }

    static void clear(Context c) { of(c).edit().clear().apply(); }
}
