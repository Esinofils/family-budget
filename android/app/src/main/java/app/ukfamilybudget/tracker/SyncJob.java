package app.ukfamilybudget.tracker;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

/** Fetches the widget's figures now and then, so spending added in Chrome shows up without opening the app. */
public class SyncJob extends JobService {
    static void schedule(Context c) {
        JobScheduler s = c.getSystemService(JobScheduler.class);
        if (Store.of(c).getString("token", null) == null) { s.cancel(1); return; }
        if (s.getPendingJob(1) == null) s.schedule(new JobInfo.Builder(1, new ComponentName(c, SyncJob.class)).setPeriodic(30 * 60 * 1000L).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).build());
    }

    @Override public boolean onStartJob(JobParameters job) {
        new Thread(() -> {
            try { fetch(); } catch (Exception e) { /* keep the last figures and try again next time */ }
            BudgetWidget.refresh(this);
            jobFinished(job, false);
        }).start();
        return true;
    }

    @Override public boolean onStopJob(JobParameters job) { return false; }

    private void fetch() throws Exception {
        SharedPreferences p = Store.of(this);
        String token = p.getString("token", null), uid = p.getString("uid", "");
        if (token == null) return;
        JSONObject pass = new JSONObject(request("https://securetoken.googleapis.com/v1/token?key=" + p.getString("key", ""), null, "grant_type=refresh_token&refresh_token=" + URLEncoder.encode(token, "UTF-8")));
        JSONObject doc = new JSONObject(request("https://firestore.googleapis.com/v1/projects/" + p.getString("project", "") + "/databases/(default)/documents/users/" + uid + "/summary/widget", pass.getString("id_token"), null));
        // Signed out, or changed account, while this was running: do not bring the old figures back.
        if (uid.equals(p.getString("uid", null))) Store.figures(this, Figures.fields(doc.getJSONObject("fields")).toString());
    }

    private static String request(String url, String bearer, String form) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(15000);
        if (bearer != null) c.setRequestProperty("Authorization", "Bearer " + bearer);
        if (form != null) { c.setDoOutput(true); c.setRequestProperty("Content-Type", "application/x-www-form-urlencoded"); c.getOutputStream().write(form.getBytes(StandardCharsets.UTF_8)); }
        try (InputStream in = c.getInputStream()) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] b = new byte[8192];
            for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
            return out.toString("UTF-8");
        } finally { c.disconnect(); }
    }
}
