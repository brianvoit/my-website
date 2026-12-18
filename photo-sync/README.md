# photo-sync

Publishes albums from Apple Photos to brianvoit.com. Put an album in the **Website** folder in Photos and it becomes a gallery at `/photography/<album-name>/` that night (or right away with `./try.sh`).

## How it works

Every day at midnight (while you're logged in; if the Mac is asleep then, as soon as it wakes) the script:

1. Reads the albums inside the top-level **Website** folder in Photos. Only photos whose original is a **JPG, PNG or HEIC** are published (see below).
2. Exports any photo that's new or was edited since the last run (the edited version, as you see it in Photos).
3. Makes WebP copies at 400–2,000 px plus a "full size" copy up to 2,400 px on its longest side (smaller if a very detailed photo would otherwise be over 1.5 MB), turned upright, converted to sRGB, with all camera and GPS data removed. It checks every file and refuses to upload one that fails.
4. Uploads them to Cloudflare R2, served from `photos.brianvoit.com`. Your original files never leave your Mac.
5. Writes `src/content/photography/<slug>/photos.json` for each album.
6. Builds the site. If the build works, it commits the gallery files and pushes to `main`, and Vercel deploys.

It works in its own private checkout of the repo (`~/Library/Application Support/brianvoit-photo-sync/site`), so it never commits in the folder you work in. Pull `main` to see its commits.

### What comes from Photos

| In Photos | On the site |
|---|---|
| Album name | Gallery title and URL (`North Shore` → `/photography/north-shore/`) |
| Order of photos in the album | Gallery order. **The first photo is the cover.** |
| A photo's **caption** | Its description for screen readers and search (alt text) |
| A photo's **title** (Mac only) | Caption shown under the photo |
| Earliest photo date | Gallery date |
| Most common place / camera | Location and camera tags |

### Which photos are published

Only photos whose original file is a **JPG, PNG or HEIC** (iPhone photos are usually HEIC). Everything else stays off the site, and the log names each skipped file on every run:

- **RAW is never published**, not even after you edit it in Photos. Photos keeps a JPEG of your edit, but the photo is still a RAW photo.
- A **RAW+JPEG pair** from the camera publishes its JPEG, unless you've set Photos to use the RAW as the original.
- TIFF, GIF and other formats are skipped too.
- An album with nothing but skipped photos isn't published. If it was already live, it's hidden.

Whatever the format, the files on the site are always WebP copies. Your original files never leave your Mac.

Photos without a caption get "Photo 3 of North Shore" as their description, and the log says which. Add captions in Photos (on iPhone, swipe up on a photo) and the next run updates the site without re-uploading anything.

### Your own words

Add an `index.md` next to a gallery's `photos.json` for the intro text under the title, and to override anything the script filled in. The script never touches this file.

```md
---
title: North Shore             # optional overrides
description: "North Shore: 12 photos of waves and ice on Lake Superior, winter 2026. A photo series by Brian Voit."
location: Lake Superior
camera: Fujifilm X100V
draft: true                    # keeps it off the live site (still shows in `npm run dev`)
---

What it is, why you shot it, and one detail that sticks with you.
```

### Changing things later

- **Edit a photo** in Photos: it's re-exported and re-uploaded on the next run.
- **Edit a caption or title:** the text updates; nothing is re-uploaded.
- **Reorder the album:** the gallery reorders, and the cover follows the first photo.
- **Rename the album:** the title changes but the URL stays, so links keep working.
- **Take an album out of the Website folder (or delete it):** the gallery is hidden from the site. Its files stay in R2 and its `photos.json` stays in the repo marked `"hidden": true`, so putting the album back brings it back instantly.
- **Two albums with the same name** get `/trip/` and `/trip-2/`.

Safety: if the Website folder disappears (renamed, or Photos can't be read), the script stops instead of hiding every gallery.

## One-time setup

### 1. Cloudflare R2

In the Cloudflare dashboard:

1. **R2 → Create bucket:** name it `brianvoit-photos`.
2. In the bucket, **Settings → Custom Domains → Connect Domain:** `photos.brianvoit.com`. Your DNS is on Cloudflare, so the record is added for you. Leave the `r2.dev` public URL off.
3. **R2 → Manage API tokens → Create API token:** permission **Object Read & Write**, limited to the `brianvoit-photos` bucket. Copy the **Access Key ID** and **Secret Access Key** (the secret is shown once). The **Account ID** is on the R2 overview page.

### 2. Python environment

```bash
cd photo-sync
/opt/homebrew/bin/python3.12 -m venv .venv
.venv/bin/pip install -r requirements.txt
cp .env.example .env
chmod 600 .env
```

Open `.env` and paste in the three R2 values. `.env` is ignored by git; keep it that way.

### 3. Photos

- Make a top-level folder named **Website** (Mac: File → New Folder) and put albums in it.
- Recommended: **Photos → Settings → iCloud → Download Originals to this Mac**. Otherwise photos stored only in iCloud may be skipped until they download (the log says so).

### 4. Try it

```bash
./try.sh --dry-run   # lists what it would publish; changes nothing
./try.sh --preview   # uploads, writes gallery files into this checkout,
                     # doesn't commit: run `npm run dev` to look
./try.sh             # publish for real
```

The first time, it says macOS blocked access and prints the path of **Photo Sync for Website.app**: give that app **Full Disk Access** (System Settings → Privacy & Security → Full Disk Access → **+**, then Cmd-Shift-G and paste), then run it again. That's the same permission the schedule needs.

The app is a tiny launcher (`launcher/`) that `try.sh` and `install.sh` build the first time. It runs this folder's Python, which inherits the app's permission, so the setting has a name you'll recognize and survives Homebrew upgrading Python. If `launcher.c` ever changes, the app is rebuilt and macOS drops the permission: grant it again.

Why `./try.sh` and not `python -m photo_sync` in a terminal? macOS checks the *terminal app's* permission when you run something in it, so you'd have to give the terminal Full Disk Access too. `try.sh` runs the sync through launchd, exactly like the schedule, so only Photo Sync for Website needs it. `--preview` names each gallery folder it writes. When you're done looking, delete those folders (or `git restore` any existing gallery it changed), since the real run will publish them anyway.

### 5. Turn on the schedule

```bash
./install.sh
```

It prints the path of the app that needs **Full Disk Access** (the same one `./try.sh` asked for). Without it, the scheduled runs can't read your Photos library. `./install.sh --remove` turns the schedule off.

Log: `~/Library/Logs/brianvoit-photo-sync.log`

## Troubleshooting

| Log says | Fix |
|---|---|
| `Couldn't open the Photos library` | Give **Photo Sync for Website** (printed by `./try.sh` or `./install.sh`) Full Disk Access, and run by hand with `./try.sh`. |
| `There is no top-level folder named "Website"` | Create it, or set `PHOTOS_FOLDER` in `.env`. |
| `[skip] North Shore: 2 photo(s) not published (only JPG, PNG and HEIC are)` | Those are RAW (or other) files. Expected; export a JPG from it into the album if you want it on the site. |
| `skipped a photo ... not downloaded from iCloud` | Turn on "Download Originals to this Mac", or open the photo once in Photos. |
| `https://photos.brianvoit.com/... returned 404` | Connect the custom domain to the bucket (setup step 1.2). Nothing goes live until it works. |
| `The site build failed` | Nothing was pushed. The log shows the build error. |
| `git push failed` | Nothing went live. Usually someone else pushed to `main` at the same moment; the next run retries. |

## Tests

```bash
.venv/bin/python -m pytest tests
```

They cover the image processing (including stripping the fake GPS data in `tests/fixtures/example-one/01.jpg`) and every sync rule above, and run in GitHub Actions.

The three example galleries on the site (drafts, used by the website tests) are built from `tests/fixtures/`. Each folder there stands in for an album, with `album.json` listing its photos. After changing a fixture or the image settings in `photo_sync/images.py`, rebuild them:

```bash
.venv/bin/python -m photo_sync.fixtures
```

Changing a setting in `images.py`? Bump `SETTINGS_VERSION` too, so every published photo is processed again on the next run.
