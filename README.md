# Paint World Sphere - Render deployment

This repository hosts the game page and its WebSocket relay in one Render Web Service. The browser connects to the same service over `wss://`.

## Required game file

Add the supplied `Paint_World_Sphere_V4_Online_Sound.html` to the repository as `index.html` (rename it). The current repository did not contain the HTML game file, so the service returns HTTP 503 at `/` until that file is present.

## Deploy

1. In Render, choose **New + → Blueprint** and select this repository. Render reads `render.yaml` and creates the Node web service.
2. After deployment, open the service URL, for example `https://paint-world-sphere.onrender.com`.
3. In the game's **Render WebSocket URL** field, enter that same URL (the game normalizes `https://` to `wss://`), choose a room ID, then connect. Other players use the same URL and room ID.

The service serves `index.html` and static assets over HTTP and relays room events over WebSocket. Free instances may take a little while to wake after inactivity. This relay is suitable for casual play, not a trusted or cheat-resistant game server.
