# Eileen Tjan — holding page

**To preview on your computer:** just open `index.html`. (The model also ships as `assets/model.js` so it loads from disk;
on a real server the page uses the lighter `assets/model.glb` and never downloads the .js.)

```
index.html               the page (3D hero, top credits marquee, bottom thumbnail marquee)
assets/figure.webp       hero cutout (from your screenshot)
assets/figure-depth.png  depth map that turns the cutout into a 2.5D relief
assets/thumbs.js         snapshot of the thumbnail strip (10 Figma images + 12 Instagram posts)
assets/thumbs/           the snapshot images
api/thumbs.js            optional serverless function for a *live* Figma + Instagram feed
```

**The thumbnail strip works with no setup**: it reads `assets/thumbs.js`. If you later deploy
`api/thumbs.js` with tokens (sections 2-4), the live feed takes over automatically.
To add or remove tiles by hand, drop a 230x128 JPG in `assets/thumbs/` and add a line to `thumbs.js`
(`href` is optional; Figma tiles have none, because the deck is private).

## 0. The hero
`CFG.mode` is now `'glb'`: `assets/model.glb` was converted from your Blender OBJ (500k faces simplified to 100k, textures embedded, 4.3 MB). `camHeight` sets the low camera angle. If the model fails to load, the page falls back to the relief below.

`CFG.mode` is `'relief'`: your screenshot is pushed forward by `figure-depth.png` (white = closer).
`CFG.depth` controls how much it puffs out. To swap the image, replace both files, or switch to a
real model with `mode: 'glb'` (below). You can paint a rough depth map for any cutout in Photoshop:
soft white brush on the body, darker toward the edges.

## 1. (Optional) Use a real 3D model
Export the sculpture as **GLB** (Blender: File → Export → glTF 2.0, format "glTF Binary"; Cinema 4D / Maya have glTF exporters too) and save it as `assets/model.glb`.
Keep it light: `npx @gltf-transform/cli optimize in.glb assets/model.glb --compress draco --texture-compress webp` — Draco files are supported.

Rotation is tuned in the `CFG` block at the top of the module script in `index.html`:
- `yaw` / `pitch` — the max turn in degrees (default ±22° side to side, ±9° up/down; it never goes all the way around)
- `baseYaw` — turn the model so its front faces the viewer
- `ease` — how floaty it feels
- `idleSway` — slow drift on phones / when the cursor is still

Without a model the page shows a black placeholder sculpture.

## 2. Connect Figma
1. Figma → Settings → Security → **Personal access tokens** → generate one with `file_content:read`.
2. Copy the file key from the URL: `figma.com/design/<FILE_KEY>/...`.
3. Easiest setup: make a page called `Thumbnails` with one frame per tile (115×64 or any 16:9-ish size), then set `FIGMA_PAGE=Thumbnails`. Or list exact frames with `FIGMA_NODE_IDS`.

## 3. Connect Instagram
The account must be a **professional (Business or Creator)** account.
1. developers.facebook.com → create an app → add **Instagram** → "API setup with Instagram login".
2. Add the account as a tester and **generate an access token** in the App Dashboard (it's long-lived: 60 days).
3. Refresh it before it expires (every ~50 days):
   ```
   curl "https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=YOUR_TOKEN"
   ```
   and paste the returned token into `INSTAGRAM_TOKEN`.

## 4. Deploy (Vercel)
1. Push this folder to GitHub, import it at vercel.com (no build step, framework "Other").
2. Project → Settings → Environment Variables: add the keys from `.env.example`.
3. Deploy. The thumbnail strip fills from `/api/thumbs`; responses are cached for an hour.

Local preview with the API: `npx vercel dev`. Opening `index.html` directly still works but shows sample tiles.

## Editing content
- Top marquee: the `.group` blocks near the top of `index.html` (swap client names for your own logo SVGs if you like).
- Email: replace `eileen@other-studio.com` (two places). The barcode is generated from it.
