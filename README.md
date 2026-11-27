# Sentra — Home Security Dashboard

An original home security dashboard, written from scratch in React 19 +
TypeScript + Vite + Tailwind CSS v4. All code, copy, and demo content in
this project is original. It is deliberately distinct from the other
smart-home builds in this collection: batch 1's **Hovira** is a dark,
glassmorphism, **climate/device-first** control panel (energy, devices,
weather, with locks and cameras as small side cards), while **Sentra**
is a dark, **camera/door-first** security desk — the live camera grid
and door locks lead the page, and the alarm mode is the top control.

## Honest note on the source

This project was inspired by a Code & Chill Facebook reel titled
"Smart Home Dashboard" (133k views, row 3 of the page's reels grid).
Only the title was visible — Facebook's login wall blocked watching
the video itself — so this is **not a frame-by-frame copy**. It is a
faithful interpretation of that kind of dashboard (a smart-home
security dashboard) rebuilt in a dark house style under the original
brand name "Sentra". It is a different video from the 123k-view
"Smart Home Dashboard" that inspired the energy-focused Voltia build
(#36), so the two are intentionally different dashboards.

## What it does

- **Alarm modes** — Home / Away / Night as a working switcher at the
  top of the page. Switching re-arms the sensors by rule and updates
  the armed count live:
  - **Home** — perimeter (door + window) armed, indoor motion off,
    smoke always armed: **5 of 8** sensors armed.
  - **Away** — every sensor armed: **8 of 8**.
  - **Night** — perimeter + motion armed: **8 of 8** (same count as
    Away here, but the mode label and description change the meaning).
- **Live camera grid** — 4 camera tiles (Front Door, Backyard,
  Garage, Living Room) with pulsing **LIVE** badges, REC indicators
  and demo still frames as coloured gradient panels with a scanline
  overlay. Each tile has a working on/off toggle (3 of 4 online at
  seed — the living-room camera is off) and a **Snapshot** button
  that refreshes that camera's snapshot time.
- **Door locks** — Front Door, Back Door, Garage Door and Side Gate
  with working lock/unlock buttons. Seed: 3 of 4 locked (the garage
  door is unlocked, flagged amber). Every lock/unlock action prepends
  a timestamped entry to the **lock history** (kept to the latest 8).
- **Doorbell** — 3 recent rings (Visitor 11:45 pending, Courier 08:15
  answered, Neighbor 19:20 ignored). Pending rings have working
  **Answer / Ignore** buttons (demo — clearly labeled, nobody is
  really called); answering or ignoring updates the status chip.
- **Motion & events timeline** — 8 seeded events (person, motion,
  package, doorbell) with camera and time. Filter chips for
  All / Motion / Person / Package / Doorbell genuinely filter the
  list, and **Clear** empties it (Reset restores the demo).
- **Sensors** — 8 sensors (2 door, 2 window, 3 motion, 1 smoke) with
  battery levels, a battery bar and a working arm/disarm toggle each.
  The garage motion sensor is at **18% battery** and is flagged with
  a low-battery warning. Switching the alarm mode re-arms sensors by
  rule, but each sensor can still be toggled individually afterwards.
- **Stats row** — cameras online (3/4), doors locked (3/4), sensors
  armed (5/8 at seed in Home mode) and events today (8), all
  recomputed live from the state.
- **Bilingual EN / عربي** — full language toggle (saved in
  `localStorage` under `smart-home-security-lang`); switches the whole
  UI to Arabic with RTL layout.
- **Reset demo data** — restores the original demo state.

Camera, lock, sensor, event and doorbell states persist in
`localStorage` (`smart-home-security-state-v1`); changes are stored
only in the visitor's own browser — nothing is sent anywhere.

## Demo data

All cameras, locks, sensors, events and people are **fictional sample
data** for a made-up home ("Sentra"). Camera frames are coloured
gradient panels, not real photos. The footer labels the page as demo
data.

## Run it

```bash
npm run build   # tsc + vite build -> dist/
npm run dev     # local dev server
npm run preview # serve the production build
```

## Tech

- React 19, TypeScript (strict), Vite 8
- Tailwind CSS v4 (`@tailwindcss/vite`)
- Phosphor icons (`@phosphor-icons/react`)
- Hand-rolled JSON i18n (`src/i18n.ts`, `locales/en/common.json`,
  `locales/ar/common.json`) — no i18n library
