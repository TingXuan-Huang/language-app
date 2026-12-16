# Host Imagier online

This puts the local app on a server, so you can open it from your phone or any computer. The
steps use [Render](https://render.com), which builds the app straight from your GitHub
repository. Any other host that runs a `Dockerfile` works the same way, with the same settings
(Railway and Fly.io, for example).

You don't need this for the artifact version: it already runs inside Claude, from any device
where you use Claude.

## Before you start

- **Your code is on GitHub**, with the `Dockerfile` at the top of the repository. Render reads
  the branch you choose, usually `main`.
- **Your Claude API key.** The server uses it the same way your computer does, so everything the
  app asks Claude is billed to your key.
- **A password for the app.** Online, the app asks for it before showing anything. It refuses to
  start without one, so nobody who finds the address can use your key.

## What the Dockerfile does

- Installs the packages and runs the app with gunicorn, a web server meant for real traffic.
- Turns on hosted mode (`IMAGIER_HOSTED=1`), which requires `APP_PASSWORD`.
- Keeps your words and pictures in `/data`. Attach a persistent disk there, or they are lost
  whenever the server restarts.
- Listens on the port the host gives it in `PORT`.

## The settings to enter in the host's dashboard

| Name | Value | Needed |
|---|---|---|
| `ANTHROPIC_API_KEY` | Your Claude API key | Yes, or the app runs in demo mode |
| `APP_PASSWORD` | A password you choose | Yes, the app won't start without it |
| `IMAGIER_CONTACT` | Your email | Yes. Wikimedia's picture library asks every app to say who is calling |

Enter these as environment variables (Render calls them that). Never put them in a file in
the repository: your repository is public.

## Steps on Render

Render's screens change from time to time. Its own guide is
[Your First Render Deploy](https://render.com/docs/your-first-deploy).

1. **Sign up** at https://render.com with your GitHub account, and let Render see the
   `language-app` repository.
2. **Create a web service.** In the dashboard choose **New**, then **Web Service**, and pick
   `TingXuan-Huang/language-app`. Choose the `main` branch, and **Docker** as the language
   (Render usually picks it when it finds the `Dockerfile`). Leave any start or Docker command
   empty: the Dockerfile has it.
3. **Choose an instance type.**
   - **Free** is fine for trying it out. But a Free service sleeps after 15 minutes without
     visits and takes a moment to wake. It also can't keep files: your words disappear every
     time it restarts or redeploys.
   - **A paid instance** can have a persistent disk, which keeps your words. Prices are on
     https://render.com/pricing.
4. **Add the three environment variables** from the table above.
5. **Add a disk** (paid instances only). Under **Advanced**, add a disk with the mount path
   `/data`. Only files under that path survive a restart. Render also makes a daily snapshot
   you can restore from. See https://render.com/docs/disks.
6. **Deploy.** The first build takes a few minutes. When it is live, open the
   `https://...onrender.com` address Render shows you.
7. **Sign in.** Your browser asks for a user name and password. Type any user name and your
   `APP_PASSWORD`. The browser remembers it for the rest of the session.

The address uses https, which the browser needs before it lets the app use the microphone for
**Say it**.

## Updating it

Push your changes to `main` on GitHub. Render can rebuild and redeploy on every push (its
Auto-Deploy setting), or you can press **Manual Deploy** in the dashboard. With a disk
attached, the app is offline for a moment during each deploy.

## Good to know

- **One learner.** The app has one set of words and one password. Anyone you give the password
  to shares your words and spends your Claude credits.
- **Costs** are the host's price plus your Claude API use. Reviews, sounds and listening cost
  nothing; new cards and the coach use Claude.
- **The voice** comes from the device you open the app on, so a phone uses the phone's
  French voice.
- **Backups.** Without a disk there is nothing to back up. With one, Render's daily snapshot
  is your backup.

## Try it on your computer first

With Docker Desktop installed, from the top folder of the project:

```
docker build -t imagier .
docker run -p 8321:8321 -e APP_PASSWORD=test -e ANTHROPIC_API_KEY="$ANTHROPIC_API_KEY" -v "$PWD/my_data:/data" imagier
```

Then open http://localhost:8321 and sign in with the password `test`.
