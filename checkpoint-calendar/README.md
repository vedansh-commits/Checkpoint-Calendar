# Checkpoint Calendar

A team checkpoint calendar that keeps all its data in **your own Google Sheet** and runs on **Vercel**. You don't need a database.

- The admin adds people (profiles), teams and checkpoints.
- Each team gets **its own tab for each month**, for example `Content Creation · Dec 2026`. The tab is created when you add a team or set up a month.
- Coordinators sign in, tick checklists, set completed dates and write notes. Every change is saved to the sheet straight away.
- The calendar checks the sheet every 20 seconds, so edits made by other people, or typed straight into the sheet, show up within a minute.

---

## What you need

- A Google account (for the Sheet)
- A free Vercel account: https://vercel.com/signup
- About 15 minutes

---

## Step 1: Create the Sheet and attach the connector

1. Create a new, blank Google Sheet, for example **"Checkpoint Calendar data"**.
2. In the Sheet, open **Extensions → Apps Script**.
3. Delete what's in the editor, then paste the whole contents of `sheet-connector/Code.gs`.
4. On the line `const SECRET = 'PASTE-YOUR-LONG-RANDOM-SECRET-HERE';`, replace the text inside the quotes with a long random value, at least 30 characters. A password manager can generate one. **Save it somewhere, because you'll need it again in Step 2.**
5. Click **Save** (the disk icon).
6. Click **Deploy → New deployment**. Click the gear icon next to "Select type" and choose **Web app**.
   - Description: `Checkpoint Calendar`
   - Execute as: **Me**
   - Who has access: **Anyone**. The connector still refuses any request that doesn't carry your secret.
7. Click **Deploy**. Google asks you to authorise the script, so allow it. If you see "Google hasn't verified this app", choose **Advanced → Go to (project name)**. This is your own script, so that's expected.
8. Copy the **Web app URL** (it ends in `/exec`).

> If you change `Code.gs` later, use **Deploy → Manage deployments → Edit → Version: New version** so the same URL picks up the change.

## Step 2: Put the app on Vercel

You can do this in either of two ways.

**Option A: GitHub (recommended, because updates deploy themselves)**
1. Put this folder in a GitHub repository.
2. In Vercel, click **Add New → Project**, import the repository and leave the framework preset as **Other**.

**Option B: no GitHub**
1. Install Node.js, then in this folder run `npx vercel` and follow the prompts.

Then, in the Vercel project, go to **Settings → Environment Variables** and add:

| Name | Value |
|---|---|
| `SHEET_SCRIPT_URL` | The Web app URL from Step 1 (ends in `/exec`) |
| `SHEET_SECRET` | The same secret you put in `Code.gs` |
| `SESSION_SECRET` | Another long random value (32+ characters). It keeps people signed in securely. |
| `ADMIN_SETUP_KEY` | A one-time key you choose. You type it once to create the admin profile. |
| `SHEET_URL` | *(optional)* The normal link to your Sheet, so admins get an "Open the Google Sheet" link |

**Redeploy** after adding the variables (Deployments → ⋯ → Redeploy).

## Step 3: First sign-in

1. Open your Vercel URL (for example `https://checkpoint-calendar.vercel.app`).
2. The first visit shows **"Set up the admin profile"**. Enter the `ADMIN_SETUP_KEY`, your name, email and a password.
3. That's you, as the admin. The `Users` and `Teams` tabs now appear in the Sheet.

## Step 4: Add people and teams

1. Go to **People → + Add person**. Add each coordinator or member. The app suggests a starting password and shows a short message you can copy and send to them.
2. Click **+ New team** and pick its coordinator. A tab for this month appears in the Sheet.
3. Click **Set up (month)** on a blank month, or use **+ Checkpoint** to add items one at a time.

---

## Who can do what

| | Admin | Member |
|---|---|---|
| See teams | All of them | Only teams they belong to or coordinate |
| Add or edit teams, people and checkpoints | ✓ | – |
| Move deadlines (drag on the calendar) | ✓ | – |
| Tick checklists, change status, add completed date and notes | ✓ | ✓ |
| Change own password | ✓ | ✓ |

## How the Sheet is laid out

- **Users**: one row per profile. Passwords are stored as one-way scrambled hashes, never as plain text. Don't edit the "Password hash" column by hand.
- **Teams**: one row per team, with its coordinator and usual checkpoints.
- **`<Team> · <Mon YYYY>`**: one tab per team per month, with Project, Checkpoint, Deadline, Status, Checklist, Completed on, Notes, Last updated by, Last updated and History.

You can edit checkpoints in the sheet directly:
- Status: `Not started`, `In progress` or `Done`
- Dates: `YYYY-MM-DD`
- Checklist: one item per line, starting with `☐` (open) or `☑` (done)

Leave the **ID** column alone, and don't rename team tabs. Team names are fixed in the app for the same reason.

## Good to know

- Anyone with edit access to the Sheet can see all data, so share the Sheet only with admins.
- The calendar shows the current and previous month together, so overdue items from last month stay visible.
- Google Apps Script has daily quotas that are far above what a team calendar uses. Each save takes about 1 to 2 seconds.

## Try it on your computer first (optional)

```bash
npm run dev
```
Then open http://localhost:3000 and use the set-up key `local-setup`. This uses a stand-in sheet saved to `dev/local-sheet.json` instead of Google.

## Files

```
public/              the app (index.html, app.css, app.js)
api/                 Vercel server functions: auth, data, items, teams, users, month
api/_lib/core.js     shared code: sheet access, sign-in sessions, passwords, row formats
sheet-connector/     Code.gs to paste into the Google Sheet
dev/server.mjs       local preview with a stand-in sheet
```
