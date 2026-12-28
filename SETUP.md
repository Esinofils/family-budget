# Setting up your Family Budget app

You need your GitHub account and a Google account. Firebase's free plan is enough and asks for no card. Do the steps in order. Menu names can change a little over time.

## 1. Put the code on GitHub

1. On github.com, choose **New repository**. Name it `family-budget`, choose **Public**, and create it empty.
   It is public because GitHub's free plan only hosts web pages from public repositories. The code holds none of your figures, and nobody can sign in to your data with it.
2. Get the code in, either way:
   - **Easiest:** connect GitHub in Claude's settings and ask Claude to upload it.
   - **By hand, on a computer:** open the empty repository, choose **uploading an existing file**, and drag in everything inside the unzipped folder. The `.github` folder must go too. It is hidden on a Mac until you press Cmd + Shift + full stop in Finder.
3. In the repository, open **Settings > Pages**. Under **Source**, choose **GitHub Actions**.

## 2. Create your Firebase project

1. Go to console.firebase.google.com and choose **Create a project**. Any name will do. Turn Google Analytics off.
2. **Build > Authentication > Get started > Google**. Turn it on, choose your support email, and save.
3. **Authentication > Settings > Authorised domains > Add domain**. Add `YOURNAME.github.io`, with your GitHub user name in small letters.
4. **Build > Firestore Database > Create database**. Choose **europe-west2 (London)** and **production mode**.
5. Open the **Rules** tab in Firestore. Replace everything there with the text of `firestore.rules`, change `YOUR_EMAIL_HERE` to the Google address you will sign in with, and choose **Publish**. This is what keeps everyone else out. Change it there only, not in GitHub.

## 3. Connect the app to it

1. In Firebase, open **Project settings** (the cog). Under **Your apps**, choose the web icon `</>`, name it `Chrome`, and register it. It shows `apiKey`, `authDomain`, `projectId` and `appId`.
2. For `webClientId`, open **Authentication > Sign-in method > Google > Web SDK configuration** and copy the **Web client ID**. It ends in `.apps.googleusercontent.com`.
3. In GitHub, open `web/config.js`, choose the pencil, replace each `PASTE_HERE` between the quote marks, and commit.
   These values are safe in public code. They say which project to use and do not open it.

## 4. Allow the Android app

1. In Firebase **Project settings > Your apps > Add app > Android**, enter exactly:
   - Package name: `app.ukfamilybudget.tracker`
   - SHA-1: `26:7C:23:49:EF:F4:A2:BD:F9:3D:D4:E9:87:A3:86:E0:71:6C:D3:98`

   Choose **Register app**, then skip the rest. The download it offers is not needed.
2. In GitHub, open **Settings > Secrets and variables > Actions** and add the two secrets from `github-secrets.txt`.

## 5. Build and install

1. In GitHub, open **Actions > Build the apps > Run workflow**. It takes several minutes.
2. **Phone:** open your repository's **Releases** page in Chrome on the phone, tap `Family-Budget.apk`, and allow Chrome to install apps when asked.
3. **Computer:** open `https://YOURNAME.github.io/family-budget/` in Chrome, then choose the three dots > **Cast, save and share > Install**.
4. **Widget:** press and hold the home screen, choose **Widgets > Family Budget**, and drag **Budget left** out.

## 6. Move your figures

1. In the old tracker, open **Activity** and choose **Download backup**.
2. In the new app, sign in and choose **Choose backup file**. Check that the main fund and the month table match.
3. From then on use only the new app. The two do not share figures.

## If something goes wrong

| What you see | What to do |
|---|---|
| "This web address is not allowed yet" | Step 2.3: add `YOURNAME.github.io` |
| Google sign-in fails on the phone only | Step 4.1: check the package name and SHA-1. Changes can take a few minutes |
| "Your Firebase rules refused the last change" or "Disconnected" | Step 2.5: check the email in the rules |
| The build is yellow or skipped | `web/config.js` still says `PASTE_HERE` |
| The build stops at "Unpack the signing key" | Step 4.2: add the two secrets |
| "App not installed" when updating | The signing key changed. Use the same two secrets |

## Installing from 2027

Google is bringing in developer checks for apps from outside the Play Store. If your phone refuses the app, register for a free limited distribution account in the Android Developer Console with the package name above and this SHA-256:

`80:55:E7:86:32:92:0A:DA:81:41:EE:0A:73:13:8E:C3:C0:B8:6B:C4:54:C6:21:16:ED:D3:C6:0D:C0:27:51:AF`

## Sharing with someone

You can invite up to five people to use the same budget and move list. Each signs in with their own Google account.

**Once only:** your Firebase rules must be the current ones.
1. Open the Firebase console, then **Firestore Database**, then **Rules**.
2. Replace everything there with the text of `firestore.rules`, change `YOUR_EMAIL_HERE` to your own Google address in small letters, and choose **Publish**.

**To invite someone:**
1. In the app, open **Plan**, find **Share with someone**, enter their Google email and choose **Give access**.
2. Send them the Chrome address or the Android download link. They sign in with that same Google account.

They can see and change everything in the budget and the move list. Only you can invite or remove people. To end someone's access, choose **Remove** beside their email.
