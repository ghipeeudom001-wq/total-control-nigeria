# Admin portal setup

Files: admin.html (portal), supabase-setup.sql (database and access policies).

1. Create a Supabase project.
2. In SQL Editor, replace REPLACE-WITH-OWNER-EMAIL@example.com in supabase-setup.sql with the actual owner email, then run the complete SQL.
3. Enable Supabase email OTP/magic-link authentication and set the allowed redirect URL to your deployed /admin.html address.
4. Copy the Supabase Project URL and publishable/anon key into the constants at the top of the script in admin.html and index.html. Never use the service_role key in browser files.
5. The owner signs in and adds the other three approved email addresses under Authorised users.

Public page views and enquiries are recorded once the public site's Supabase connection is configured. Analytics are approximate browser-based counts. This portal records successful sign-ins and actions; failed login attempts need a server-side Auth Hook to log comprehensively.
