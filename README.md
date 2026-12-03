# KBC Coupon Hub (GitHub + Firebase)

One website with Summary, Cash Coupon, SpareParts Privilege and Expire Soon.
- **Code and hosting:** GitHub (GitHub Pages). Firebase Hosting also works, see step 8.
- **Database and login:** Firebase (Firestore + Authentication). Everyone who signs in sees the same live data.

Your customer data is **never** in this project or in GitHub. After the website is live, you upload your two Excel files inside the website and they are saved in Firestore.

## Files
| File | What it does |
|---|---|
| `public/index.html` | The whole website (already built) |
| `public/firebase-config.js` | **You edit this:** your Firebase settings |
| `firestore.rules` | **You edit this:** who may read and change data |
| `.github/workflows/deploy-pages.yml` | Publishes `public/` to GitHub Pages on every push |
| `firebase.json` | Settings for the Firebase command line (rules and optional hosting) |
| `src/`, `build.py` | Source code. Only needed if you want to change the website, then run `python3 build.py` |

## Your project is already filled in
Firebase project `privilege-of-kb` is in `public/firebase-config.js` and `.firebaserc`, and `firestore.rules` allows `kkon00644@gmail.com`. Your Firebase Hosting site `privilege-of-kb` already exists, so the quickest way online is:
```
npm i -g firebase-tools
firebase login
firebase deploy
```
That publishes the rules and the website at `https://privilege-of-kb.web.app`. Steps 1 and 3 below are done if you already did them; you still need steps 2, 4 and 7. GitHub Pages (steps 5 and 6) is optional.

## Step by step

### 1. Create the Firebase project
1. Go to https://console.firebase.google.com and click **Add project** (Google Analytics is not needed).
2. In the project, click the **</>** icon (Web app), give it a name, skip Firebase Hosting for now, and click **Register app**.
3. Copy the `firebaseConfig` values and paste them into `public/firebase-config.js`.

### 2. Turn on login
**Build > Authentication > Get started > Sign-in method > Email/Password > Enable.**
Then open the **Users** tab and click **Add user** for each person (email + password).
Optional: **Settings > User actions** and untick *Enable create (sign-up)* so nobody can register themselves.

### 3. Create the database
**Build > Firestore Database > Create database.** Choose **Production mode** and a region close to you (for example `asia-southeast1` Singapore).

### 4. Set the security rules (important)
Open `firestore.rules` and replace the example emails with the emails of the people who may use the data. Then:
- **Console way:** Firestore Database > **Rules** tab, paste the file, click **Publish**.
- **Command line way:** `npm i -g firebase-tools`, `firebase login`, `firebase use --add`, `firebase deploy --only firestore:rules`.

Without this step nobody can read or write data. With it, only the listed emails can.

### 5. Put the code on GitHub
1. Create a new repository on https://github.com (name it, for example, `kbc-coupon-hub`).
2. Upload everything in this folder (or run `git init`, `git add .`, `git commit`, `git remote add origin ...`, `git push -u origin main`).
3. **Settings > Pages > Build and deployment > Source: GitHub Actions.**
4. Open the **Actions** tab and wait for *Deploy to GitHub Pages* to turn green. Your site is at `https://<your-user>.github.io/<repo-name>/`.

GitHub Pages on a **private** repository needs a paid GitHub plan. A public repository is fine because it holds no customer data, only code and your Firebase settings (which are not secret).

### 6. Allow your website address to log in
Firebase console > **Authentication > Settings > Authorized domains > Add domain** and add `<your-user>.github.io`.

### 7. First use
1. Open your website and sign in.
2. Click **Upload & Sync**, choose the Cash Coupon Excel file, select **Sync**, click **Apply sync**.
3. Do the same with the SpareParts Privilege Excel file.
From now on every edit, delete and upload is saved to Firestore and appears for other signed-in people within a second or two.

### 8. Optional: host on Firebase instead of GitHub Pages
`firebase deploy --only hosting` publishes `public/` to `https://<project-id>.web.app`. Firebase Hosting domains are already allowed for login, so step 6 is not needed.

## How the data is stored
Records are grouped into about 30 documents (`cash_chunks`, `parts_chunks`) plus one `meta/app` document. Opening the site costs about 30 reads and a normal edit costs 2 writes, so the free Spark plan is enough for a team. The free limits are 50,000 reads and 20,000 writes per day.

## Good to know
- **Backup:** use **Export > All data, original format** now and then. It makes the same Excel layout you upload.
- **Undo:** works until you reload the page.
- **Two people editing the same record at the same time:** the last save wins.
- **Changing the website:** edit files in `src/`, run `python3 build.py`, commit and push. The website updates automatically.
