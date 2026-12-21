# Project architecture

- Keep the existing static frontend in `public` and build it with `build.js`; preserve its UI and routes rather than introducing a replacement framework.
- Use `preview.js` only for the Lovable static preview on the platform port; keep `server.js` and the root Worker as the independent local runtime to avoid local database writes during preview startup.
- Enable the Cloud endpoint only on this project's Lovable hosts or the dedicated preview server; ordinary local hosting must continue to use the local API.