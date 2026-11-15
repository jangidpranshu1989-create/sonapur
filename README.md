# Sonapur Pradesh — open-world crime action (Web + Android APK)

Mobile-first, landscape, open-world action game built with Three.js (WebGL 2).
Original setting: Sonapur city plus the Sonapur Pradesh region (Rajgarh, Kesar Nagar,
Cantonment, Central Jail, NH-48 expressway, ring road, bypass, flyovers, sea face).

## Features (v3)

- **Driving:** Pacejka tyre model, per-vehicle physics (sedan, taxi, sports, super, SUV, van, bus, police, army jeep, rickshaw), ABS/TC/ESC, wet-road grip, gearbox and rpm engine audio, throttle/brake pedals, steering buttons or phone tilt, chase/near/bonnet cameras.
- **World:** multi-city region with expressway, four-lane roads, three flyovers, highway interchanges, a Worli-style sea face, jail and army cantonment. Traffic follows the region road graph.
- **Police and army:** wanted levels 1–5, pursuit AI on the road graph, roadblocks at 4★, army jeeps and rifle-armed soldiers at 5★. Surrender (hands behind head, kneel, cuffs, cinematic camera), or get busted → Central Jail sentence, fine and lost weapons.
- **Weather:** live Mumbai weather from Open-Meteo, dynamic fronts, rain, storms, lightning, wet roads and fog.
- **Free roam life:** gun shop (pistol, SMG, shotgun, rifle), clothes, gym, food, movies, dating and relationships (Club Neon), property and safehouses, car dealer business, security agency bodyguards on monthly salary, job centre (delivery, guard, mechanic, office career Intern → CEO, with attendance and pay cuts), bank, politics (party, rallies, election → MLA), mafia (crew, turf, hafta), rival gangs, street races and rallies.
- **Map:** pan, pinch/scroll zoom (1×–14×), vector roads, district labels, category filters, tap-to-set waypoint, GPS route.
- **Online multiplayer:** real-time rooms for up to 10 players, public room list, invite code and link, friends list, chat, PvP, host-synced time and weather.

## Multiplayer architecture

Serverless WebRTC mesh via [Trystero](https://github.com/dmotz/trystero) (vendored at `js/vendor/trystero.mjs`).
Signalling runs over public Nostr relays and is end-to-end encrypted. Gameplay data then flows directly between
browsers: player and car state at 10 Hz with 130 ms interpolation, plus events (shots, hits, kills, chat).
Every player is authoritative over their own avatar, and hits are applied by the victim's client.
A shared `lobby` room advertises public rooms and friend presence. Rooms are capped at 10 users (`maxUsers`).
Strict NATs fall back to TURN relays.

## Run (web)

```bash
python3 -m http.server 8765   # then open http://localhost:8765
```

Optional `?q=low|medium|high|ultra` sets the graphics preset; `?room=CODE` joins a room directly.

## Android APK (native)

The APK is a Capacitor 7 native Android shell (`android/`) with:

- offline bundled three.js
- immersive fullscreen and landscape lock
- screen kept on and haptics
- autosave
- a denser "native" graphics preset

Build it locally:

```bash
npm install
npm run apk:debug        # needs JDK 21 + Android SDK
# output: android/app/build/outputs/apk/debug/app-debug.apk
```

GitHub Actions (`.github/workflows/android-apk.yml`) builds the APK on every push to `main` and attaches it
to the `latest` release. It is also available as a workflow artifact.

## Honest limits

This is a WebGL game, not a Unity or Unreal title, so visuals and city density are tuned for phones.
Multiplayer is peer-to-peer. It syncs players, cars, combat, chat, time and weather, but each player's
traffic, peds and missions run locally.
