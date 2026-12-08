# Total Control Nigeria Limited — Google Apps Script setup

The public website and password-protected admin dashboard run together in one Apps Script HTML file named **index**. The backend is **Code.gs**. The Google Sheets database is created automatically.

## 1. Create the Apps Script project
1. Open https://script.google.com/ in your Google account.
2. Create a new project.
3. Replace the contents of **Code.gs** with the complete repository version.
4. Add an HTML file using the **+** button. Name it exactly **index** (do not type .html), then paste the complete repository version of **index.html**.

## 2. Initialise the database and admin password
In Code.gs, use the function selector to run this setup function once. Replace both examples with your own details:

`setupSystem("owner@example.com", "A-long-unique-password-here")`

- The first value is the owner/contact identity used in the admin activity log. It is **not** a public contact email.
- The second value is the private admin password. Use at least 10 characters; a longer unique passphrase is recommended.
- Run the function from the Apps Script editor and approve the requested Google permissions.
- The script creates the Google Sheets database automatically.
- The initial password is stored as a salted hash in Script Properties, not as readable text.

If the database was already initialised with the earlier email-code version, run this updated setup function once with your chosen password. It will configure the password if one has not yet been set.

## 3. Deploy the website
1. Select **Deploy → New deployment**.
2. Choose **Web app**.
3. Execute as: **Me**.
4. Who has access: **Anyone**.
5. Deploy and approve permissions.
6. Open the Web app URL ending in **/exec**. This is the public website. The admin portal is linked in the website footer.

If you already deployed an earlier version, use **Deploy → Manage deployments → Edit**, select **New version**, and deploy the update. Keep the same deployment URL.

## 4. Configure the four public contact emails
1. Open the Admin portal from the website footer.
2. Sign in with the admin password you configured in step 2.
3. Open **Public contact emails**.
4. Enter up to four company email addresses and save.

These addresses appear publicly in the Contact section as clickable email links. They are separate from the admin password and are not used to sign in.

## 5. Change the admin password
In the admin dashboard, open **Password & security**, enter the current password, then enter and confirm the new password. Changing it invalidates existing sessions, so sign in again with the new password.

## Notes
- The page-view and enquiry endpoint is automatically set to the deployed Apps Script URL; no URL needs to be pasted into index.html.
- Admin data and actions are checked by server-side password sessions. Do not share the admin password publicly.
- Visitor analytics track activity on this website only. Unique browser counts are approximate.
- The old standalone Admin.html file is no longer required by this deployment.
- Company contact details, CAC information, management biographies and verified project records still need to be supplied and approved before publication.
