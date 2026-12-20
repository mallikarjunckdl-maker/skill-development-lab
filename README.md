# Quick Notes Tagger

A modern, responsive, full-stack note-taking and tagging web application built with **React**, **Tailwind CSS**, **Node.js + Express**, **JWT authentication**, and a relational **SQL** database (`node:sqlite` out of the box in preview/local runtime, plus complete **PostgreSQL** schema migrations included in `db/`).

## Features

- **Authentication & Privacy**: User registration, sign-in, server-side logout with token revocation, `scrypt` password hashing, JWT (`HS256`) authentication, and strict user-scoped authorization on every note and tag route.
- **Dashboard & Navigation**: Responsive sidebar navigation with Dashboard, All Notes, Pinned Notes, Archived Notes, Tags, Trash, and Settings.
- **Notes Management**: Full CRUD with pin/unpin, archive/restore, trash/restore, permanent deletion with confirmation dialog, empty trash, word/character counter, and unsaved changes warning.
- **Customizable Tags**: Create, rename, recolor, and delete tags across 6 predefined colors (`Blue`, `Green`, `Red`, `Yellow`, `Purple`, `Orange`) and assign multiple tags per note.
- **Search & Multi-Tag Filtering**: Search notes by title, content, or tag name; combine search with multiple tag filters; sort by recently updated, recently created, or alphabetically.
- **Settings & Themes**: Update profile name, change password, toggle Light / Dark mode, and sign out.

## Project Structure

```
├── server.ts                  # Express server entry point + Vite dev middleware
├── server/
│   ├── auth.ts                # scrypt password hashing, JWT signing & middleware
│   ├── db.ts                  # Relational SQLite database layer (node:sqlite)
│   ├── routes.ts              # REST API routes (/api/auth, /api/notes, /api/tags)
│   ├── validation.ts          # Zod schemas and ID parsers
│   └── sqlite.d.ts            # Ambient types for node:sqlite
├── db/
│   ├── migrations/
│   │   └── 001_init.sql       # PostgreSQL migration (users, notes, tags, note_tags)
│   └── seed.sql               # Sample PostgreSQL seed script
├── src/
│   ├── api/client.ts          # Typed API helper attaching Bearer JWT header
│   ├── components/            # Modular UI components (Sidebar, NoteCard, Modal, etc.)
│   ├── lib/tagColors.ts       # Shared 6-color tag palette tokens & helpers
│   ├── types.ts               # Shared frontend TypeScript types
│   ├── App.tsx                # Application shell, state orchestration & views
│   └── index.css              # Tailwind v4 setup + dark mode variant + typography
└── .env.example               # Example environment variables
```

## REST API Endpoints

### Authentication
- `POST /api/auth/register` — Create a new user account and return `{ token, user }`
- `POST /api/auth/login` — Authenticate with email/password and return `{ token, user }`
- `POST /api/auth/demo` — Sign into the pre-seeded sample workspace
- `POST /api/auth/logout` — Revoke the current JWT session
- `GET /api/auth/me` — Fetch the authenticated user profile
- `PUT /api/auth/profile` — Update display name
- `PUT /api/auth/password` — Change password

### Notes
- `GET /api/stats` — Dashboard note & tag counts
- `GET /api/notes?scope=active|pinned|archived|trash|all&q=&tags=1,2&sort=updated|created|title`
- `GET /api/notes/search?q=&tags=&scope=&sort=`
- `GET /api/notes/:id`
- `POST /api/notes`
- `PUT /api/notes/:id`
- `DELETE /api/notes/:id` (moves active/archived notes to Trash; pass `?permanent=true` or delete a trashed note to delete permanently)
- `DELETE /api/notes/trash/empty` — Permanently empty Trash

### Tags
- `GET /api/tags`
- `POST /api/tags`
- `PUT /api/tags/:id`
- `DELETE /api/tags/:id`

## Running Locally

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
3. Start the development server (runs Express + Vite on port 3000):
   ```bash
   npm run dev
   ```
4. Build for production:
   ```bash
   npm run build
   npm start
   ```

## PostgreSQL Setup (Standalone)

Complete PostgreSQL schema migrations are provided in `db/migrations/001_init.sql` with sample seed data in `db/seed.sql`:

```bash
createdb quick_notes_tagger
psql -d quick_notes_tagger -f db/migrations/001_init.sql
psql -d quick_notes_tagger -f db/seed.sql
```
