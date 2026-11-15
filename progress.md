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
