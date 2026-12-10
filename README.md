# Sonapur — Kingpin Ki Kahani (Indian open-world crime game, Web + Android APK)

Mobile-first, landscape, open-world action game built with Three.js (WebGL 2), set in **Sonapur**, a
handcrafted fictional Indian district (about 5.6 km × 1.8 km): city, mall, CBD, colony, highway, industrial
area, airport and Rampur village. The old OSM Delhi map was removed in v9.

## Play

- **Web (browser):** [dilli-kingpin.pplx.app](https://dilli-kingpin.pplx.app). Use `?q=low|medium|high|ultra` to pick graphics.
- **Android APK:** download the newest `Dilli-main-*.apk` from the [latest release](https://github.com/jangidpranshu1989-create/sonapur/releases/tag/latest).

## v9: Handcrafted Sonapur map (IBD3D style)

- **New map, no procedural buildings.** Delhi OSM data is removed. `js/world/layout.js` lays out a planned
  city grid (MG Road, Mall Road, Station Road, colonies with galis), NH-48 to the industrial area and the
  airport (runway, taxiways, apron, terminal, ATC, hangars, jets), and Gaon Road to Rampur village (chaupal,
  pond, khet, kaccha raste, Daggun's farmhouse).
- **Only ready-made models.** About 90 CC0 GLBs (Mint Indian houses, shops, temples, gurdwara, mall,
  multiplex, hospital, station, airport kit, trees and animals, plus Poly Haven photoscanned props).
  They are GPU-instanced with a 3-level LOD chain (about 19k, 5k and 1.1k triangles), like Unity LODGroups.
- **Photoreal ground.** The ground is a splat-mapped surface (grass, dust, farm soil, concrete). Roads use Poly Haven 2K PBR
  asphalt, broken village road, gravel, footpaths with kerbs, zebra crossings and junction plates.
- **Real sounds.** Recorded engine loops are crossfaded by RPM, with throttle-driven filtering, for cars,
  sports cars, bikes, autos and trucks. There are real horns per vehicle class, plus city and traffic
  ambience with distant honking.
- Credits: [assets/env/CREDITS.md](assets/env/CREDITS.md).

## v8: Free Fire / IBD3D techniques

Free Fire, Indian Bike Driving 3D and Indian Vehicles Simulator 3D are Unity games. They stay smooth on 2 GB phones because they keep the triangle and draw-call budget small: LOD groups, GPU instancing with culling, baked lighting, graphics presets and frame-rate caps. This version uses the same ideas:

- **Vehicle LOD.** Every real car model has a meshopt-simplified copy (about 25% of the triangles) in `assets/veh/lod/`. Cars beyond 28–80 m (depending on the quality tier) switch to that copy. Dented or burnt cars stay on the full model.
- **Chunked instancing and draw distance.** Trees, lamps, poles, stalls, cows, tanks and dishes are now split into one InstancedMesh per 128 m cell, so frustum culling works. Each prop type also has its own draw distance. At the test spot on Medium, triangles dropped from about 1.37M to 670k per frame.
- **FPS limit.** Settings now has a 30 (Smooth) / 60 / Max limit, like Free Fire's High-FPS toggle. Lite phones default to 30. Auto-resolution judges the frame time against the chosen budget.
- **GTA/IBD-style car entry.**
  - The driver door (right-hand drive) is cut out of each real car mesh at load time and swings on a hinge with a spring.
  - Getting in: the player walks to the door, reaches for the handle, the door opens, the player ducks into the seat and the door shuts with a sound.
  - Getting out plays the same steps in reverse.
  - The player now stays visible in the driver's seat (Driving_Loop pose, slight recline) instead of disappearing. The cabin has a floor pan so the shoes don't show through the hollow model.

## v5: Realistic upgrade
- Rocketbox realistic human avatars (MIT) with mocap walk/run/idle, tinted Indian clothing and props.
- ambientCG CC0 PBR textures (2K on high/ultra) for roads, footpaths, ground and walls.
- Mitered roads, raised medians, kerbed footpaths, MSAA and a new colour grade.
- Smoother HD car bodies, metallic paint, and procedural dirt, scratches and dents that don't pixelate.
- Merged with v6/v7 (real CC0 car models, street life, life-sim). Body fat/muscle, beard stubble, sunglasses, jump/landing phases and arm IK are ported to the Rocketbox avatars.
- Credits: [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) (MIT), [ambientCG](https://ambientcg.com) (CC0), Quaternius (CC0).

## Features (v4, originally on the Delhi map)

- **Real Delhi map:** about 295k OSM road segments with real names, classes, lane counts and one-ways.
  NH-48, Ring Road, Outer Ring Road, DND, elevated flyovers and bridges keep their real heights.
  The Yamuna, Ridge forest, parks, the airport, metro and railway lines are included, plus about 900 streamed 1 km tiles
  with real building footprints and OSM heights.
- **Indian architecture:** zone-aware procedural facades for each kind of area:
  - Old Delhi havelis with jharokhas and dense shop fronts;
  - Lutyens bungalows;
  - DDA colonies and builder floors with balconies, water tanks and dish antennas;
  - group-housing towers, slum/JJ clusters, urban villages, industrial sheds, malls and glass offices.
- **Landmarks at their real positions:** India Gate, Rashtrapati Bhavan, North/South Block, Sansad, Red Fort,
  Jama Masjid, Qutub Minar, Lotus Temple, Akshardham, Humayun's Tomb, Signature Bridge, Bangla Sahib,
  Birla Mandir, Jantar Mantar, Connaught Place, Jhandewalan Hanuman, New Delhi Railway Station, ISBT Kashmere Gate,
  IGI T3, AIIMS, ISKCON, Purana Qila, Lodhi Garden, JLN Stadium, Safdarjung Tomb, Kalkaji, Chhatarpur, Raj Ghat,
  Dhaula Kuan and Select Citywalk.
- **Every OSM POI category** gets a signboard or building: malls, cinemas, railway and metro stations, bus terminals,
  the airport, hospitals, police and fire stations, schools and colleges, hotels and restaurants (about 2,700 dhabas
  and eateries), petrol pumps (with canopies), garages, temples and parks, banks and markets.
- **Street life:** roadside thelas and stalls, chai tapris, cows, utility poles, DTC bus shelters, ad hoardings and metro viaducts with
  running metro trains in the line colours.
  - NPCs walk the OSM footpaths.
  - NPC clothing includes kurta, saree/dupatta, lungi, gamchha, turban, topi and cap.
- **133 Indian vehicles** in 18 families, all with fictional brands:
  - hatchbacks, sedans, kaali-peeli taxis, SUVs, MUVs, vans, sports and supercars;
  - autos, e-rickshaws, bikes and scooters (with riders), DTC/cluster/school buses;
  - trucks (Horn OK Please), tempos, tractors with trolleys;
  - police, army, ambulance and fire vehicles.

  Vehicles have DL number plates (yellow commercial, green EV), per-model mass/power/top speed,
  per-wheel suspension and body-panel dent deformation.
- **Traffic:** left-hand traffic on the real lanes, speed by road class, A* routing for GPS/police/missions.
- **Driving:** Pacejka tyre model, ABS/TC/ESC, wet-road grip, gearbox and rpm engine audio.
- **Story, police, weather, life-sim, races, multiplayer:** carried over from v3 and re-anchored to Delhi:
  - Tihar jail;
  - Delhi Police HQ;
  - AIIMS;
  - Karol Bagh garage;
  - Lajpat Nagar home;
  - Daggun's farmhouse in Sainik Farms;
  - Ring Road, NH-48 and Grand Rally races;
  - gangs in Okhla, Azadpur, Mahipalpur, Chandni Chowk and Sainik Farms;
  - live Delhi weather.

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

- This is a WebGL game that runs on phones, not a Unity/Unreal title. Graphics are good PBR, but not GTA V level.
  Car physics is a tuned rigid-body/tyre model with visual dents. It is not BeamNG-style soft-body.
- Buildings are ready-made CC0 models, not bespoke art. Free, high-detail Indian car models are rare, so
  cars are CC0 Mint models with Indian liveries. Shop interiors are simple.
- All vehicle, fuel and ad brands are fictional look-alikes.
Multiplayer is peer-to-peer. It syncs players, cars, combat, chat, time and weather, but each player's
traffic, peds and missions run locally.
