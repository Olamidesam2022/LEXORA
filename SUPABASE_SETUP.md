# Fresh Supabase setup for Wigbook

Use this process to create a new, empty Supabase project manually in the Supabase Dashboard. It does not modify or migrate data from another project, create demo records, or import tables from an earlier system. Do not use this setup on a project that already contains application data.

## 1. Create the project

In the Supabase Dashboard, create a new project and save its database password securely. Wait until the project is ready before continuing.

## 2. Create the schema

Open **SQL Editor** in the new project, create a query, and run the entire file `supabase/migrations/20260928000000_lexora_fresh_baseline.sql` once. This consolidated baseline includes the schema, workflow, storage bucket, and RLS policies. Do not run the older source migrations separately, and do not rerun the baseline after it succeeds.

For an existing project, apply `supabase/migrations/20260928100000_document_upload_hardening.sql`, `supabase/migrations/20260928110000_unlinked_document_uploads.sql`, and `supabase/migrations/20260928120000_storage_upload_rls_fix.sql` in timestamp order instead of rerunning the baseline. They update the document bucket, enable cleanup of failed drafts, allow manager-owned unlinked uploads, and apply the Storage authorization check without a conflicting documents RLS subquery.

## 3. Configure Auth

In **Authentication → URL Configuration**, set the local development URL to `http://localhost:8080` and add `http://localhost:8080/**` to the redirect URLs. Configure a custom SMTP provider in **Authentication → SMTP Settings** before testing signup at scale; the built-in email provider has strict sending limits.

## 4. Configure the app

In **Project Settings → API**, copy the Project URL and the publishable/anon key. Put them in `.env.local` using the names in `.env.example`:

- `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are used by the browser app.
- `SUPABASE_URL` and `SUPABASE_ANON_KEY` are used by the local API server.
- `SUPABASE_SERVICE_ROLE_KEY` is server-only. Never add a `VITE_` prefix or expose this key in browser code.

Keep the existing `.env.local` private and do not commit it. If it contains credentials for the old project, replace them with credentials from the new project.

## 5. Start the app

Run `npm run dev` and `npm run dev:api` in separate terminals. Open `http://localhost:8080`.

## 6. Create the first Managing Partner

Sign up through Wigbook. New profiles are created as pending Legal Officers. After confirming the email, use the SQL Editor to promote only the first account:

```sql
update public.profiles
set role = 'managing_partner', status = 'approved'
where email = 'your-email@example.com';
```

The baseline creates the private `lexora-documents` Storage bucket. Configure GitHub backup secrets and complete a restore rehearsal as described in `BACKUP_SETUP.md` before relying on backups.

# Case collaboration and notification setup

Apply migrations in timestamp order. The case collaboration migration first copies the advisory table into the RLS protected `advisory_requests_legacy_backup`, then moves requests with a unique matching case title into read-only case comments. Requests without an unambiguous matching case remain preserved in the backup table for manual reconciliation. The final migration drops the advisory table.

Set these deployment environment variables for the notification worker: `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`, `RESEND_API_KEY`, `NOTIFICATION_FROM_EMAIL`, and `APP_URL`. Nothing calls the notification queue worker by default, so set up the five-minute schedule below; without it, no notifications are delivered. Emails contain only the event name, generated case reference, and case link.

## Five-minute notification schedule

The worker delivers both in-app and email notifications, up to 50 per run. There is no Vercel cron, so Supabase must call the worker.

1. In Supabase, open **Database > Extensions** and enable `pg_cron` and `pg_net`.
2. In **SQL Editor**, replace both placeholder values and run this once. `YOUR_CRON_SECRET` must match `CRON_SECRET` in Vercel. Do not commit the real values.

```sql
select vault.create_secret('https://YOUR-APP-DOMAIN/api/notifications/process', 'notification_worker_url');
select vault.create_secret('YOUR_CRON_SECRET', 'notification_worker_secret');

select cron.schedule(
  'process-notifications',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'notification_worker_url'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'notification_worker_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);
```

3. After five minutes, check the response. `status_code` should be 200; 401 means the two secrets do not match.

```sql
select status_code, content, error_msg, created from net._http_response order by created desc limit 5;
```

To stop the schedule, run `select cron.unschedule('process-notifications');`.
