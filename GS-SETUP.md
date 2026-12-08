# Total Control Nigeria Limited — Google Apps Script setup

The public website and admin dashboard now live together in one Apps Script HTML file named **index**. The backend is **Code.gs**. Google Sheets is created automatically by the setup function.

## 1. Create the Apps Script project
1. Open https://script.google.com/ in your Google account.
2. Create a new project.
3. Open the default Code.gs file, select all, and replace it with the complete contents of the repository's Code.gs.
4. Add an HTML file using the **+** button. Name it exactly **index** (do not type .html). Replace its contents with the complete contents of the repository's index.html.

## 2. Initialise the database
At the bottom of Code.gs, choose the function setupSystem from the function selector. Replace the example owner address below with your real email and run it once:

`setupSystem("your-email@gmail.com")`

Approve the Google permissions. The script creates the Google Sheets database automatically and authorises that email as Owner.

## 3. Deploy the website
1. Select Deploy → New deployment.
2. Choose Web app.
3. Execute as: **Me**.
4. Who has access: **Anyone**.
5. Deploy and approve permissions.
6. Open the Web app URL ending in /exec. This is the public website. The admin portal is linked in the website footer.

## 4. Add the other admin emails
Sign into the Admin portal using the Owner email. A one-time code is emailed to that address. In Authorised accounts, add up to three more email addresses. The maximum is four active authorised accounts.

## Notes
- The page-view and enquiry endpoint is automatically set to the deployed Apps Script URL; no URL needs to be pasted into index.html.
- The public website and admin portal are one page. The backend functions and data remain protected by server-side email allowlisting and expiring sign-in sessions.
- Visitor analytics track activity on this website only. Unique browser counts are approximate.
- The old standalone Admin.html file is no longer required by the new deployment.
- Company contact details, CAC information, management biographies and verified project records still need to be supplied and approved before publication.
