package app.ukfamilybudget.tracker;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.Iterator;
import java.util.Locale;

/** Works out what the widget says. No Android screens in here, so it can be tested on its own. */
final class Figures {
    static final String[] NAMES = {"Bills", "Food", "Children", "Leisure", "One-offs", "Other"};
    private static final String[] MONTHS = {"", "January", "February", "March", "April", "May", "June", "July", "August", "September"};
    String title = "Budget", amount = "Open the app", line = "to load your figures", foot = "", fund = "";
    boolean over;
    double share;
    final long[] left = new long[6];
    final boolean[] shown = new boolean[6];

    static Figures of(String json, LocalDate today) {
        Figures f = new Figures();
        if (json == null) return f;
        try {
            JSONObject o = new JSONObject(json);
            LocalDate start = LocalDate.of(2027, 1, 1), end = LocalDate.of(2027, 10, 1);
            if (!o.isNull("fund")) { long v = o.getLong("fund"); f.fund = "Main fund: " + pounds(v) + (v < 0 ? " short" : " left"); }
            if (!today.isBefore(end)) { long v = o.optLong("forecast"); f.title = "Stay over"; f.amount = pounds(v); f.over = v < 0; f.line = v < 0 ? "short in the end" : "spare in the end"; f.share = v < 0 ? 0 : 1; return f; }
            int month = today.isBefore(start) ? 1 : today.getMonthValue();
            JSONArray all = o.getJSONArray("months");
            for (int i = 0; i < all.length(); i++) {
                JSONObject m = all.getJSONObject(i);
                if (m.getInt("m") != month) continue;
                JSONArray plan = m.getJSONArray("plan"), spent = m.getJSONArray("spent");
                long p = 0, s = 0;
                for (int g = 0; g < 6 && g < plan.length(); g++) { long a = plan.getLong(g), b = spent.getLong(g); p += a; s += b; f.left[g] = a - b; f.shown[g] = a != 0 || b != 0; }
                long rest = p - s, days = today.isBefore(start) ? ChronoUnit.DAYS.between(today, start) : ChronoUnit.DAYS.between(today, LocalDate.of(2027, month, 1).plusMonths(1));
                f.title = MONTHS[month]; f.amount = pounds(rest); f.over = rest < 0; f.line = rest < 0 ? "over " + pounds(p) : s == 0 ? "to spend" : "left of " + pounds(p);
                f.share = p > 0 ? Math.max(0, Math.min(1, (double) rest / p)) : 0;
                f.foot = today.isBefore(start) ? (days == 1 ? "Starts tomorrow" : "Starts in " + days + " days") : days == 1 ? "Last day" : days + " days to go";
            }
        } catch (JSONException e) { return new Figures(); }
        return f;
    }

    static String pounds(long pence) { return "£" + String.format(Locale.UK, "%,d", Math.round(Math.abs(pence) / 100.0)); }

    /** Firestore's own web format wraps each value in its type. This unwraps it into plain JSON. */
    static Object plain(JSONObject v) throws JSONException {
        if (v.has("integerValue")) return Long.parseLong(v.getString("integerValue"));
        if (v.has("doubleValue")) return Math.round(v.getDouble("doubleValue"));
        if (v.has("arrayValue")) { JSONArray in = v.getJSONObject("arrayValue").optJSONArray("values"), out = new JSONArray(); for (int i = 0; in != null && i < in.length(); i++) out.put(plain(in.getJSONObject(i))); return out; }
        if (v.has("mapValue")) return fields(v.getJSONObject("mapValue").optJSONObject("fields"));
        return v.has("stringValue") ? v.getString("stringValue") : JSONObject.NULL;
    }

    static JSONObject fields(JSONObject in) throws JSONException {
        JSONObject out = new JSONObject();
        if (in != null) for (Iterator<String> k = in.keys(); k.hasNext(); ) { String name = k.next(); out.put(name, plain(in.getJSONObject(name))); }
        return out;
    }
}
