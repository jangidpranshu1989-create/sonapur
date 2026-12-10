Original prompt: Mobile ke liye GTA 5 jaisa (copy nahi) full 3D open-world crime game — anime cel-shaded look, realistic city with flyovers, deep character/family/friends life, mafia storyline with boss Daggun, police & crime, production level.

## Status
- Three.js browser game "Sonapur", cel-shaded toon + outlines, mobile-first touch controls + keyboard.
- City: 16x16 road grid, flyover, metro line, Sea Link bridge, Daggun Island, coast, day/night.
- Systems: traffic AI, peds, police wanted 1-5 stars, weapons, cars, carjacking, shops, hunger, sleep.
- Life: Maa, Riya, Kabir, Meera — bonds, schedules, calls, dinner/college/date.
- Story: 6 missions ending with Daggun boss fight; side jobs race/taxi/hafta.
- Tested headless (desktop + 844x390 touch): no JS errors; missions m1-m6 start; combat works.

## v2 (realistic remake)
- User asked: ultra-realistic (not cartoon), multiple levels, suspense, real movement, landscape, music, GTA-style phone.
- Render: PBR materials (ambientCG CC0 textures), physical sky + IBL, soft shadows, fog by time of day, bloom/grade/vignette/grain/FXAA, cinematic letterbox + slow-mo + death mono.
- Characters: skinned humanoids (Quaternius CC0) with walk/run/idle anims; realistic AI portraits.
- 10 story levels with stars/par time/results screen + Replay from phone; heist, betrayal, 4-star escape.
- Audio: real SFX (CC0/CC-BY-SA), 11 music tracks (OpenGameArt CC0), 4 radio stations, mission moods.
- iFruit-style phone: contacts (calls do things), messages, missions, jobs, map, radio, stats, settings (save code), credits.
- Forced landscape via CSS rotation on portrait touch devices. Forza-style speedo, rect minimap.
- City: utility poles with sagging wires in old-city districts.

## v3 (Nov 2026)
- Hyper-real car physics (carphys.js: Pacejka bicycle model, ABS/TC/ESC, rain grip), pedals + steer pad / tilt, 3 car cams, rpm engine audio.
- Sonapur Pradesh region (region.js): NH-48 expressway, ring road, bypass, 3 flyovers, Rajgarh, Kesar Nagar, Cantonment, Central Jail, sea face; graph-based traffic.
- Police/army system: roadblocks 4★, army 5★, surrender cinematic, jail sentence/fines.
- Live + dynamic weather (weather.js), rain shader, wet roads, lightning; settings toggle.
- Free-roam life sim (venues.js): clothes, gym, dating, property, car dealer biz, bodyguards, jobs with attendance/salary, CEO track, bank, politics/rally, mafia/turf, gangs, races.
- Big map: pan/zoom/pinch, vector roads, labels with collision, filters, waypoint.
- Realistic on-foot gait (analog speeds, momentum, pivot slowdown).
- Real online multiplayer (net.js): Trystero WebRTC rooms, max 10, public lobby, invite code/link, friends, chat, PvP, host time/weather sync. Verified with two headless browsers.
- Native Android (Capacitor 7): android/, immersive landscape, haptics, autosave, native preset, offline three.js; GitHub Actions builds the APK.

## v4 (Dec 2026): Dilli / Indian GTA
- User asked: turn Sonapur into an "Indian GTA" in real Delhi from OpenStreetMap, with:
  - real landmarks and architecture;
  - 100+ Indian vehicles, Indian NPCs, stalls and petrol pumps;
  - BeamNG-like car physics;
  - all the city facility types.
- OSM preprocessor (tools/delhi/) → assets/delhi (road net, rails, 914 tiles, POIs, places, landmarks, zones.png).
- js/delhi/* streams tiles, builds facades/props/landmarks/colliders. js/city.js is a compatibility shim over it.
- catalog.js has 133 vehicles. New carmodel builders: two-wheelers, e-rick, truck, tempo, tractor. Riders, plates, dents and per-wheel suspension added.
- traffic.js: lane-following RoadDriver on the OSM graph, A* routes, kerb parking. Peds walk footpaths.
- Missions, venues, places, gangs and races were moved to real Delhi locations, and all text was renamed Sonapur → Dilli.
- Headless test (?q=low, SwiftShader):
  - The game loads with no JS errors.
  - Tiles stream; India Gate, CP, Chandni Chowk, Red Fort, Qutub and Dhaula Kuan render.
  - Driving works; the big map and minimap draw OSM roads.

## v5 (Dec 2026): Realistic upgrade
- Characters: replaced the old low-poly figures with Microsoft Rocketbox rigged avatars (MIT). There are 13 male/female avatars, with a skin-preserving garment tint and Indian props (turban, topi, dupatta, gamchha).
  - Rocketbox motion-capture clips: idle, walk, stroll, fast walk, jog, run, sprint, talk, wave, dance, sit, crouch, cheer.
  - Old action clips (drive, swim, death, punch, aim) are retargeted at load time onto the new skeletons.
- HD ground: ambientCG CC0 PBR textures. Asphalt, paving, grass, dirt, concrete, brick and plaster each have colour, normal and roughness maps. 2K sets are in assets/tex/hd for the high and ultra tiers.
- Roads:
  - mitered joins, so there are no gaps or overlaps at bends;
  - raised medians with kerbs, grass, trees and lamps on wide two-way roads;
  - footpaths with kerb faces;
  - smoother junction polygons.
- Rendering: 4x MSAA HDR target on high/ultra, a new colour grade (saturation and contrast), brighter daytime, and lighter, bluer haze.
- Vehicles:
  - higher-resolution body lofts;
  - solid vs metallic paint;
  - procedural dust and scratch wear computed in the shader, so it doesn't pixelate when dirty;
  - shader-side dent darkening, smoother dent falloff, and clearcoat loss where the paint is worn.

## Credits
- Microsoft Rocketbox avatars and mocap (MIT): https://github.com/microsoft/Microsoft-Rocketbox
- Quaternius animation library (CC0) for action clips.
- ambientCG textures (CC0), https://ambientcg.com: Asphalt031, PavingStones130, Grass004, Ground054, Ground037, Concrete034, Bricks059, PaintedPlaster017.
