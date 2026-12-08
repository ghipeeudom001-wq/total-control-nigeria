# Total Control Nigeria Limited — Apps Script installation

The website now has two separate access areas:
- **Client accounts:** anyone can register with their name, email, phone and a password, sign in later, submit project enquiries and view the status of their own enquiries.
- **Administration:** a separate private area protected by one administrator password. The admin can see registered accounts, enquiries, website visits, activity records, update public contact details and change the admin password.

## 1. Create the Apps Script project
1. Open https://script.google.com/ and create a project.
2. Replace the contents of **Code.gs** with the latest repository file.
3. Add an HTML file named exactly **index** (without typing .html) and paste the latest repository `index.html`.

## 2. Initialise the database
Run this once from the Apps Script function selector, replacing both example values:

`setupSystem("owner@example.com", "A-long-private-admin-password")`

Use a valid owner email and an admin password of at least 12 characters. The spreadsheet database and required tabs are created automatically. The owner email is used for admin activity records; it is not a public contact email.

## 3. Deploy
1. Select **Deploy → New deployment → Web app**.
2. Set **Execute as: Me**.
3. Set **Who has access: Anyone**.
4. Deploy and open the URL ending in `/exec`.

For an existing deployment, choose **Deploy → Manage deployments → Edit**, select **New version**, and deploy. Open the same /exec address after updating.

## 4. Use the website
- Visitors select **Create account** to register, or **Client account** to sign in.
- Signed-in clients can submit enquiries and view their own enquiry history/status.
- The **Administration** link is in the footer. Only the administrator password opens it.
- Admin sections include dashboard, client accounts, enquiries, website activity, activity centre, public contact/social details, and password changes.
- Admin can publish up to four email addresses, telephone, WhatsApp, Facebook, Instagram, LinkedIn, YouTube and office address.

## Important
Client passwords are stored as salted hashes, not plain text. Admin access is separate from customer login. Website visit tracking measures activity on this website only. Review and publish only company contact information and project claims that have been verified.
