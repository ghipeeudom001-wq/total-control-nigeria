# Total Control Nigeria — Google Apps Script backend

Use Google Apps Script (not Supabase). The public website remains on GitHub Pages.

## Apps Script files
Create a new Apps Script project and add:
- Code.gs — paste the contents of this repository's Code.gs.
- Admin.html — create an HTML file named Admin and paste the contents of Admin.html.

## One-time setup
1. In Apps Script, select setupSystem and run setupSystem("YOUR-OWNER-EMAIL@example.com") from the editor, replacing the email with the primary owner email. Approve the requested Google permissions. This automatically creates the Google spreadsheet database and its tabs; no manual spreadsheet setup is needed.
2. Deploy > New deployment > Web app.
3. Execute as: Me. Who has access: Anyone. Deploy and copy the Web app URL ending in /exec.
4. Paste that URL into GAS_WEB_APP_URL in the GitHub index.html and publish the GitHub Pages update.
5. Open the web app URL to use the Admin portal. Sign-in uses a one-time email code. The owner can add up to three more email accounts.

The Apps Script web app is the admin host so google.script.run can call server functions. The GitHub website sends visit/enquiry records to its deployed /exec endpoint.

## Security
The admin API uses email one-time codes, server-side allowlisting, expiring sessions and owner/admin/viewer roles. Never publish script properties, verification codes or session tokens. Anyone can post public enquiries/page-view events; only allowlisted admins can read admin data.
