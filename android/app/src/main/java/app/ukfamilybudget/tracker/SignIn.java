package app.ukfamilybudget.tracker;

import android.os.CancellationSignal;

import androidx.credentials.ClearCredentialStateRequest;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.ClearCredentialException;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.NoCredentialException;

import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

/** Google's own account picker. The app never sees a password: Google hands over a short-lived token that Firebase checks. */
final class SignIn {
    private SignIn() { }

    static void start(MainActivity app, String clientId) {
        GetCredentialRequest request = new GetCredentialRequest.Builder().addCredentialOption(new GetSignInWithGoogleOption.Builder(clientId).build()).build();
        CredentialManager.create(app).getCredentialAsync(app, request, new CancellationSignal(), app.getMainExecutor(), new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
            @Override public void onResult(GetCredentialResponse response) {
                Credential c = response.getCredential();
                if (c instanceof CustomCredential && GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(c.getType())) app.call("signedIn", GoogleIdTokenCredential.createFrom(c.getData()).getIdToken());
                else app.call("signInFailed", "unexpected account type");
            }
            @Override public void onError(GetCredentialException e) {
                app.call("signInFailed", e instanceof GetCredentialCancellationException ? "cancelled" : e instanceof NoCredentialException ? "no-account" : String.valueOf(e.getMessage()));
            }
        });
    }

    static void forget(MainActivity app) {
        CredentialManager.create(app).clearCredentialStateAsync(new ClearCredentialStateRequest(), new CancellationSignal(), app.getMainExecutor(), new CredentialManagerCallback<Void, ClearCredentialException>() {
            @Override public void onResult(Void done) { }
            @Override public void onError(ClearCredentialException e) { }
        });
    }
}
