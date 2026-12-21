# Heardit

Letterboxd for music — rate tracks, follow people, keep a listen-later queue.

## what it does

Search Spotify's catalog for a track, or start from the home page. Rate a track 1–10 and write
a review; reviewing the same track again edits the review you already wrote.

The home page stacks four previews, each with a "See all" page behind it: the latest reviews from
people you follow, what's trending on Heardit this week (reviews plus likes, falling back to
all-time while the site is quiet), this fortnight's biggest new releases on Spotify, and the
latest reviews from everyone. Like a review from anywhere it appears. Save tracks to a listen-later queue from a feed card or
from the track page. Profiles carry a bio, up to four favorite tracks, and everything the person
has reviewed. Search matches usernames as well as tracks, so it doubles as the way to find people.

Signed-out visitors get a landing page with a small demo. Everything else is behind a login.

## stack

- ASP.NET Core 10 MVC with Razor views
- PostgreSQL through EF Core (Npgsql); migrations run at startup
- ASP.NET Core Identity for accounts, with the app's own account pages (no default Identity UI):
  username-or-email login, email verification, password reset, Sign in with Google, profile photos
- Amazon SES over SMTP for account email; SkiaSharp to crop and re-encode profile photos
- SpotifyAPI.Web on the client-credentials flow — the app has its own Spotify app, it never
  connects to a listener's Spotify account
- xUnit, NSubstitute, SQLite in-memory as the test provider
- Docker Compose to run the app and its database together

No frontend framework: one CSS file of design tokens (`wwwroot/css/site.css`) and one short
script. Follow, like and save are plain form POSTs, so they work without JavaScript.

Feed cards show album art, not a Spotify player. A Spotify embed is a few megabytes of script,
and a page of twenty of them is what made the app feel slow; now one loads only when its cover
is clicked. The song page still leads with the full player.

## architecture

Controllers are thin — resolve the current user, call a service, hand a view model to a view.

- `Services/` — `SpotifyService` (every Spotify call, behind a size-bounded `IMemoryCache`),
  `SongService` (writes the local `Songs` row the first time anyone touches a track),
  `ReviewService` (reviews, likes, the following feed), `ProfileService` (profiles, follows, bio,
  favorites, user search), `ListenLaterService` (the queue). `FeedStats` and `SavedState` are
  helpers the controllers call to batch per-card state into one query instead of one per card.
- `Models/` — EF entities. `HearditDbContext` holds the relationship config; every row a user
  owns cascades when the account is deleted.
- `ViewModels/` — one per page, plus `PagedList<T>`, which is the `?page=` pagination used by
  profiles, song pages, follow lists, the feed and the queue.
- `Views/` — Razor views and shared partials. `Areas/Identity/Pages/Account` holds every account
  page (log in, sign up, Google, reset, confirm); `SettingsController` is the one place to manage an
  account: photo, email, password, connected Google account, deletion.

Track data flows one way: a Spotify id goes to `SpotifyService` for metadata (cached), and
`SongService.GetOrCreateSongAsync` persists a minimal `Songs` row the first time someone reviews
or saves it. Reviews, likes, queue entries and favorites all reference that id. Only tracks
somebody has acted on exist locally; everything else stays a Spotify call.

Authorization defaults to authenticated (fallback policy in `Program.cs`), so a new action is
login-walled unless it opts out. Unsafe requests are antiforgery-validated, actions that call
Spotify sit behind a per-user rate limiter, and the CSP allows self plus Spotify's embed hosts and
Google Analytics.

### analytics

Google Analytics 4 is optional. Set `GoogleAnalytics__MeasurementId` (a `G-XXXXXXXXXX` id, public by
design) and every page gets a `<script>` for `wwwroot/js/analytics.js`, which loads gtag.js and sends
the default page view. Unset or malformed, no tag is emitted. It is skipped for Do Not Track visitors,
runs with Google Signals and ad personalization off, and reports account pages (`/Identity/...`) by
path only, since their links carry one-time codes. Images build it in with the `GA_MEASUREMENT_ID`
Docker build arg, which CI sets in `.github/workflows/ci.yml`.

## running it locally

Either path needs your own Spotify app credentials from
https://developer.spotify.com/dashboard. Startup validates them and refuses to boot without them.

### docker compose

```
cd Heardit
cp .env.example .env        # fill in POSTGRES_PASSWORD and the Spotify credentials
docker compose up --build
```

Serves http://localhost:8080 with its own Postgres. Details and environment variables are in
[Heardit/docs/DEPLOY.md](Heardit/docs/DEPLOY.md).

### dotnet run

Needs a Postgres on localhost:5432:

```
docker run -d --name heardit-pg -e POSTGRES_PASSWORD=<password> -e POSTGRES_DB=heardit \
  -p 5432:5432 -v heardit-pgdata:/var/lib/postgresql/data postgres:17-alpine
```

`appsettings.json` carries a password-free connection string, so put the real one and the Spotify
credentials in user-secrets:

```
cd Heardit
dotnet user-secrets set "ConnectionStrings:HearditDbContextConnection" \
  "Host=localhost;Port=5432;Database=heardit;Username=postgres;Password=<password>"
dotnet user-secrets set "Spotify:ClientId" "<id>"
dotnet user-secrets set "Spotify:ClientSecret" "<secret>"
dotnet run
```

Serves http://localhost:5046. Migrations apply on startup, so the database creates itself.

## tests

`dotnet test` from the repo root.

## deploy

Live at [heardit.trevorhuval.com](https://heardit.trevorhuval.com). CI publishes
`ghcr.io/trevorhuval/heardit` on every push to `master`; the
[trevorhuval-infra](https://github.com/TrevorHuval/trevorhuval-infra) stack pulls it and serves
it from `/` on its own subdomain behind Caddy, with no `PathBase` (the old `trevorhuval.com/heardit`
address redirects there). See [Heardit/docs/DEPLOY.md](Heardit/docs/DEPLOY.md) for configuration,
the optional sub-path setup, and running behind a TLS-terminating reverse proxy.

## known limitations

- **Email verification gates posting, not signing in.** New accounts can browse straight away but
  must confirm their email before reviewing, liking or following. Accounts created before this shipped
  are grandfathered (`MustVerifyEmail = false`) and only get a nudge; password reset still needs a
  confirmed address. Without email configured (`Email__Host`), production can't send any of it.
- **Google only.** Sign in with Apple needs a paid Apple Developer membership, so it isn't built. A
  Google account links to an existing Heardit account automatically only when both have verified the
  same email; otherwise the person signs in with their password and connects Google from Settings.
- **New releases lean on Spotify endpoints the SDK marks removed.** Spotify's own
  `/browse/new-releases` froze in April 2024, so the feed searches `tag:new` instead and ranks the
  results by each lead artist's popularity (`GET /artists`), then reads lead tracks with
  `GET /albums`. If the artist lookup disappears the feed keeps working, just unranked; if the shelf
  empties out or fills with obscure releases, that is the first place to look.
- **An account is required for everything past the landing page** — no public profiles, no shareable review links.
- **Favorites cannot be reordered.** Removing one frees its slot and the next favorite fills it.
- **The listen-later queue is private** and has no way to share or export it.
- Sorting a song page's reviews sorts within the page you are on, not across all of them.
