// Indian vehicle catalogue — 120+ fictional-brand vehicles across every category seen on Sonapur roads.
// Every entry maps to a model/physics "base" (body family); dimensions, power and liveries differ per entry.
// Brands are fictional (inspired by, not copies of, real manufacturers).

// base defaults: AI handling + body family
export const BASES = {
  hatch: { len: 3.85, wid: 1.7, h: 1.52, acc: 11, grip: 7, steer: 2.05, hp: 90 },
  sedan: { len: 4.4, wid: 1.74, h: 1.48, acc: 12, grip: 7, steer: 1.9, hp: 100 },
  taxi: { len: 4.35, wid: 1.66, h: 1.6, acc: 9, grip: 6.5, steer: 1.85, hp: 95 },
  suv: { len: 4.5, wid: 1.85, h: 1.75, acc: 13, grip: 7.2, steer: 1.85, hp: 140 },
  muv: { len: 4.45, wid: 1.75, h: 1.72, acc: 11, grip: 6.8, steer: 1.8, hp: 130 },
  police: { len: 4.6, wid: 1.85, h: 1.8, acc: 15, grip: 7.5, steer: 1.95, hp: 150 },
  sports: { len: 4.5, wid: 1.92, h: 1.18, acc: 19, grip: 8.5, steer: 2.1, hp: 110 },
  super: { len: 4.6, wid: 2.0, h: 1.12, acc: 25, grip: 9, steer: 2.15, hp: 110 },
  van: { len: 4.3, wid: 1.7, h: 2.0, acc: 9, grip: 6, steer: 1.7, hp: 150 },
  army: { len: 4.6, wid: 1.9, h: 2.0, acc: 12, grip: 7, steer: 1.7, hp: 260 },
  rickshaw: { len: 2.7, wid: 1.35, h: 1.9, acc: 8, grip: 6.5, steer: 2.5, hp: 60 },
  erick: { len: 2.8, wid: 1.0, h: 1.85, acc: 6, grip: 6, steer: 2.4, hp: 50 },
  bike: { len: 2.05, wid: 0.78, h: 1.15, acc: 14, grip: 7.5, steer: 2.6, hp: 45 },
  scooter: { len: 1.85, wid: 0.72, h: 1.12, acc: 11, grip: 7, steer: 2.7, hp: 40 },
  bus: { len: 12, wid: 2.6, h: 3.2, acc: 6, grip: 5, steer: 1.2, hp: 240 },
  truck: { len: 9.5, wid: 2.5, h: 3.3, acc: 5, grip: 5, steer: 1.15, hp: 280 },
  tempo: { len: 4.0, wid: 1.6, h: 1.9, acc: 8, grip: 6, steer: 1.9, hp: 110 },
  tractor: { len: 3.6, wid: 1.8, h: 2.0, acc: 5, grip: 7, steer: 1.6, hp: 160 },
};
const WHITE = '#f2f2ee', SILVER = '#b9bdc3', GREY = '#6b7078', BLACK = '#17181b', RED = '#a8151b', BLUE = '#1f3f8a', BROWN = '#6a4a32', BEIGE = '#cdbb98', ORANGE = '#d9611f', MAROON = '#5d1420', GREEN = '#2f5d3a', SKY = '#4b86c4';
const CAR = [WHITE, WHITE, WHITE, SILVER, SILVER, GREY, RED, BLUE, BROWN, BLACK, MAROON, BEIGE];
const BIKE = [BLACK, RED, BLUE, GREY, '#1d1d1d', MAROON, WHITE];

// [id, base, name, kmh, extras]  (extras may override len/wid/h/hp/acc/colors and set livery flags)
const L = [
  // ---------------- hatchbacks
  ['hatch_alto', 'hatch', 'Maruvi Altus 800', 140, { len: 3.45, wid: 1.49, h: 1.47, acc: 8.5 }],
  ['hatch_wagonr', 'hatch', 'Maruvi Wagon-Ar', 150, { len: 3.65, wid: 1.62, h: 1.67 }],
  ['hatch_swift', 'hatch', 'Maruvi Sweft', 165, { len: 3.85, wid: 1.73 }],
  ['hatch_baleno', 'hatch', 'Maruvi Balero', 175, { len: 3.99, wid: 1.74 }],
  ['hatch_i10', 'hatch', 'Hyundra Grand i-Ten', 160, { len: 3.81, wid: 1.68 }],
  ['hatch_i20', 'hatch', 'Hyundra Elite i-Twenty', 180, { len: 3.99, wid: 1.77 }],
  ['hatch_tiago', 'hatch', 'Taaj Tigo', 155, { len: 3.77, wid: 1.68 }],
  ['hatch_altroz', 'hatch', 'Taaj Altruz', 170, { len: 3.99, wid: 1.76 }],
  ['hatch_kwid', 'hatch', 'Renu Kvid', 145, { len: 3.73, wid: 1.58, h: 1.5 }],
  ['hatch_nano', 'hatch', 'Taaj Naanu', 105, { len: 3.1, wid: 1.5, h: 1.65, acc: 6.5, colors: ['#f2c80f', RED, '#4fb3e8', WHITE] }],
  ['hatch_santro', 'hatch', 'Hyundra Santru', 150, { len: 3.6, wid: 1.6, h: 1.56 }],
  ['hatch_maruti800', 'hatch', 'Maruvi 800 (purani)', 120, { len: 3.33, wid: 1.4, h: 1.39, acc: 7, colors: [WHITE, RED, '#2a5aa8', BEIGE] }],
  ['hatch_celerio', 'hatch', 'Maruvi Celerion', 150, { len: 3.69, wid: 1.65, h: 1.55 }],
  ['hatch_polo', 'hatch', 'Volksbagh Pollo GT', 190, { len: 3.97, wid: 1.68, acc: 13 }],
  ['hatch_ev', 'hatch', 'Taaj Tigo.ev', 140, { len: 3.77, wid: 1.68, acc: 13, colors: ['#2a8fa8', WHITE, SILVER], ev: true }],
  // ---------------- sedans
  ['sedan', 'sedan', 'Hondra Citi', 185, {}],
  ['sedan_dzire', 'sedan', 'Maruvi Desire', 165, { len: 3.99, wid: 1.73, commercial: 0.3 }],
  ['sedan_verna', 'sedan', 'Hyundra Vernaa', 195, { len: 4.53, wid: 1.77 }],
  ['sedan_ciaz', 'sedan', 'Maruvi Siaz', 180, { len: 4.49, wid: 1.73 }],
  ['sedan_amaze', 'sedan', 'Hondra Amaaze', 170, { len: 3.99, wid: 1.7 }],
  ['sedan_slavia', 'sedan', 'Skodha Slaavia', 200, { len: 4.54, wid: 1.75, acc: 14 }],
  ['sedan_corolla', 'sedan', 'Toyoda Korolla Altis', 195, { len: 4.62, wid: 1.78 }],
  ['sedan_camry', 'sedan', 'Toyoda Kamri Hybrid', 205, { len: 4.88, wid: 1.84, colors: [WHITE, BLACK, SILVER] }],
  ['sedan_octavia', 'sedan', 'Skodha Octaavia RS', 230, { len: 4.69, wid: 1.83, acc: 17 }],
  ['sedan_lux', 'sedan', 'Mersedes S-Klass', 250, { len: 5.2, wid: 1.92, h: 1.5, acc: 16, hp: 130, colors: [BLACK, BLACK, SILVER, WHITE] }],
  ['sedan_bmw', 'sedan', 'Bavaria 7-Series', 250, { len: 5.1, wid: 1.9, h: 1.48, acc: 17, colors: [BLACK, '#203048', WHITE] }],
  ['sedan_ambassador', 'taxi', 'Hindva Ambassador (Sarkari)', 120, { len: 4.33, wid: 1.66, h: 1.6, colors: [WHITE], beacon: true }],
  // ---------------- taxis / cabs
  ['taxi', 'taxi', 'Hindva Ambassador Kaali-Peeli', 115, { colors: ['#121214'], twoTone: '#ffd60a', roofSign: true, commercial: 1 }],
  ['taxi_cab', 'sedan', 'App-Cab Desire (Safed)', 160, { len: 3.99, wid: 1.73, colors: [WHITE], commercial: 1 }],
  ['taxi_wagon', 'hatch', 'CNG Wagon-Ar Taxi', 140, { len: 3.65, wid: 1.62, h: 1.67, colors: [WHITE, '#f2f2f2'], commercial: 1, stripe: '#2f8a3a' }],
  ['taxi_ertiga', 'muv', 'Maruvi Ertigo Tour', 160, { len: 4.4, colors: [WHITE, SILVER], commercial: 1 }],
  // ---------------- SUVs
  ['suv', 'suv', 'Mahavir Thaar', 155, { len: 3.98, wid: 1.82, h: 1.84, colors: [BLACK, RED, '#3e4a2c', WHITE, '#1f3a5a'], offroad: true }],
  ['suv_scorpio', 'suv', 'Mahavir Skorpio-N', 170, { len: 4.66, wid: 1.92, h: 1.86, hp: 160, colors: [BLACK, WHITE, SILVER, RED] }],
  ['suv_bolero', 'suv', 'Mahavir Bolera', 135, { len: 3.99, wid: 1.75, h: 1.88, colors: [WHITE, SILVER, BLACK] }],
  ['suv_fortuner', 'suv', 'Toyoda Fortunar', 185, { len: 4.8, wid: 1.86, h: 1.84, hp: 170, colors: [WHITE, BLACK, '#6b6f75'] }],
  ['suv_xuv', 'suv', 'Mahavir XUV-700', 200, { len: 4.7, wid: 1.89, h: 1.76 }],
  ['suv_creta', 'suv', 'Hyundra Kreta', 185, { len: 4.33, wid: 1.79, h: 1.64 }],
  ['suv_seltos', 'suv', 'Kaya Seltoz', 185, { len: 4.36, wid: 1.8, h: 1.65 }],
  ['suv_nexon', 'suv', 'Taaj Nexus', 175, { len: 3.99, wid: 1.8, h: 1.62 }],
  ['suv_brezza', 'suv', 'Maruvi Breza', 170, { len: 3.99, wid: 1.79, h: 1.68 }],
  ['suv_harrier', 'suv', 'Taaj Harryer', 185, { len: 4.6, wid: 1.89, h: 1.71 }],
  ['suv_safari', 'suv', 'Taaj Safaari', 180, { len: 4.66, wid: 1.89, h: 1.79 }],
  ['suv_gypsy', 'suv', 'Maruvi Jipsy', 125, { len: 4.01, wid: 1.54, h: 1.88, colors: [WHITE, '#3e4a2c'], offroad: true }],
  ['suv_landcruiser', 'suv', 'Toyoda Land Kruzer (Neta ji)', 210, { len: 4.99, wid: 1.98, h: 1.92, hp: 200, colors: [WHITE, BLACK], beacon: true }],
  ['suv_defender', 'suv', 'Range Defendor', 210, { len: 4.76, wid: 2.0, h: 1.97, hp: 190, colors: ['#4a5a4a', BLACK, WHITE] }],
  ['suv_gwagon', 'suv', 'Mersedes G-Wagan', 220, { len: 4.82, wid: 1.93, h: 1.97, hp: 200, colors: [BLACK, WHITE, '#2a2a2a'] }],
  // ---------------- MUVs / vans
  ['muv_innova', 'muv', 'Toyoda Inova Crysta', 175, { len: 4.73, wid: 1.83, h: 1.8, hp: 150, colors: [WHITE, SILVER, GREY, BROWN] }],
  ['muv_ertiga', 'muv', 'Maruvi Ertigo', 165, { len: 4.4, wid: 1.74, h: 1.69 }],
  ['muv_xylo', 'muv', 'Mahavir Zylo', 150, { len: 4.52, wid: 1.85, h: 1.88 }],
  ['muv_tavera', 'muv', 'Shevrolay Tavira', 140, { len: 4.4, wid: 1.68, h: 1.85, colors: [WHITE, SILVER] }],
  ['muv_carens', 'muv', 'Kaya Karens', 180, { len: 4.54, wid: 1.8, h: 1.71 }],
  ['van', 'van', 'Maruvi Omni (Safed Van)', 110, { len: 3.37, wid: 1.4, h: 1.64, colors: [WHITE, '#e9e6ef', '#9b2a2a', SILVER] }],
  ['van_eeco', 'van', 'Maruvi Eekko', 125, { len: 3.68, wid: 1.47, h: 1.83 }],
  ['van_traveller', 'van', 'Shakti Tempo Traveller', 125, { len: 6.0, wid: 2.0, h: 2.6, hp: 200, colors: [WHITE, WHITE, SILVER], commercial: 1 }],
  ['van_wingers', 'van', 'Taaj Wingur', 130, { len: 5.4, wid: 1.9, h: 2.4, hp: 180, colors: [WHITE] }],
  ['van_courier', 'van', 'Dak Seva Parcel Van', 115, { len: 4.6, wid: 1.8, h: 2.2, colors: [RED], decal: 'DAK' }],
  // ---------------- sports / super
  ['sports', 'sports', 'Raftaar GT', 250, { colors: ['#ff3d7f', '#2de2c8', '#ffb02e', '#7b2ff7', WHITE] }],
  ['sports_mustang', 'sports', 'Phord Mastang GT', 250, { len: 4.79, wid: 1.92, h: 1.38, colors: [RED, '#ffb02e', BLACK] }],
  ['sports_supra', 'sports', 'Toyoda Supro', 260, { len: 4.38, wid: 1.85, h: 1.29 }],
  ['sports_m4', 'sports', 'Bavaria M-Four', 280, { len: 4.79, wid: 1.89, h: 1.39, colors: ['#1243ff', '#c7f000', BLACK] }],
  ['sports_porsche', 'sports', 'Purshe 911 Karera', 300, { len: 4.52, wid: 1.85, h: 1.3, colors: [WHITE, '#ffcc00', SILVER, RED] }],
  ['super', 'super', 'Vayu GT Supercar', 330, { colors: ['#ff6a00', '#c7f000', '#0a0a0c', '#e8e8ea', '#1243ff'] }],
  ['super_lambo', 'super', 'Lamborgaadi Urus-Kaatil', 340, { colors: ['#f6c700', '#69d10f', ORANGE, BLACK] }],
  ['super_ferrari', 'super', 'Ferrapati Roso 488', 330, { colors: [RED, '#f6c700', BLACK] }],
  // ---------------- three-wheelers
  ['rickshaw', 'rickshaw', 'Bajrang RE CNG Auto', 70, { colors: ['#2f8a3a'], top: '#f2c80f', commercial: 1 }],
  ['rickshaw_bw', 'rickshaw', 'Bajrang Kaala-Peela Auto', 65, { colors: [BLACK], top: '#f2c80f', commercial: 1 }],
  ['rickshaw_ev', 'rickshaw', 'Mahavir Treo E-Auto', 60, { colors: ['#1f7a9a'], top: WHITE, commercial: 1, ev: true }],
  ['rickshaw_cargo', 'rickshaw', 'Piaggo Apey Cargo', 60, { colors: ['#2a5aa8'], top: '#2a5aa8', commercial: 1, cargo: true }],
  ['erick', 'erick', 'Yatri E-Rickshaw', 28, { colors: ['#1f6fb2', '#2f8a3a', '#c8202a', '#e0a100'], commercial: 1, ev: true }],
  ['erick_loader', 'erick', 'E-Loader Thela', 25, { colors: [GREY, '#2f8a3a'], cargo: true, ev: true, commercial: 1 }],
  ['erick_school', 'erick', 'School E-Rickshaw', 25, { colors: ['#f2c80f'], commercial: 1, ev: true }],
  // ---------------- motorcycles
  ['bike_splendor', 'bike', 'Veer Splendid Plus', 90, { colors: [BLACK, RED, '#2a5aa8', GREY], acc: 10, hp: 40 }],
  ['bike_passion', 'bike', 'Veer Pashan Pro', 95, { colors: BIKE, acc: 10 }],
  ['bike_platina', 'bike', 'Bajrang Platinum 100', 90, { colors: BIKE, acc: 10 }],
  ['bike_shine', 'bike', 'Hondra Shyne 125', 100, { colors: BIKE, acc: 11 }],
  ['bike_pulsar', 'bike', 'Bajrang Pulsur 150', 120, { colors: [BLACK, RED, BLUE], acc: 14 }],
  ['bike_pulsar220', 'bike', 'Bajrang Pulsur 220F', 140, { colors: [BLACK, RED], acc: 15, fairing: true }],
  ['bike_apache', 'bike', 'Tejas Apaachi RTR', 130, { colors: [WHITE, BLACK, RED], acc: 15 }],
  ['bike_fz', 'bike', 'Yamaho FZ-S', 125, { colors: [BLUE, BLACK, GREY], acc: 14 }],
  ['bike_r15', 'bike', 'Yamaho R-Fifteen', 140, { colors: [BLUE, BLACK, '#2de2c8'], acc: 16, fairing: true }],
  ['bike_rx100', 'bike', 'Yamaho RX-100 (Classic)', 110, { colors: [RED, BLACK, '#2a5aa8'], acc: 14, len: 1.95 }],
  ['bike_bullet', 'bike', 'Rajwada Bullet 350', 120, { colors: [BLACK, '#5a1515', '#2a4a2a', '#c8a050'], acc: 11, len: 2.15, hp: 55, cruiser: true }],
  ['bike_classic', 'bike', 'Rajwada Classic 350', 120, { colors: ['#3a4a3a', BLACK, MAROON, BEIGE], acc: 11, len: 2.15, hp: 55, cruiser: true }],
  ['bike_himalayan', 'bike', 'Rajwada Himalaya 450', 145, { colors: [WHITE, '#3a4a3a', BLACK], acc: 13, len: 2.2, h: 1.35, hp: 60, adv: true }],
  ['bike_duke', 'bike', 'Kayteem Dyuk 390', 165, { colors: [ORANGE, BLACK, WHITE], acc: 19 }],
  ['bike_rc', 'bike', 'Kayteem RC 390', 170, { colors: [ORANGE, BLACK], acc: 19, fairing: true }],
  ['bike_ninja', 'bike', 'Kawaaki Ninja 650', 210, { colors: ['#4cc010', BLACK], acc: 21, fairing: true, hp: 55 }],
  ['bike_hayabusa', 'bike', 'Suzuka Baaz-busa 1300', 290, { colors: [BLACK, '#c8c8c8', '#203868'], acc: 25, fairing: true, len: 2.2, hp: 60 }],
  ['bike_police', 'bike', 'PCR Motorcycle (Sonapur Police)', 130, { colors: [WHITE], stripe: '#1f4fbf', acc: 14, cop: true, siren: 'police' }],
  // ---------------- scooters
  ['scooter_activa', 'scooter', 'Hondra Aktiva 6G', 85, { colors: [WHITE, BLACK, RED, GREY, '#2a5aa8', '#c8a870'] }],
  ['scooter_jupiter', 'scooter', 'Tejas Jupitar', 85, { colors: [WHITE, BLACK, MAROON, GREY] }],
  ['scooter_access', 'scooter', 'Suzuka Akses 125', 90, { colors: [WHITE, GREY, BLUE] }],
  ['scooter_ntorq', 'scooter', 'Tejas N-Tork', 95, { colors: [BLACK, '#c8202a', '#2de2c8'], acc: 13 }],
  ['scooter_pleasure', 'scooter', 'Veer Pleshure', 80, { colors: [RED, WHITE, '#e080b0', SKY] }],
  ['scooter_chetak', 'scooter', 'Bajrang Chetak Electric', 70, { colors: [BLUE, WHITE, '#c8a050'], ev: true }],
  ['scooter_ola', 'scooter', 'Hawa S1 Pro (Electric)', 115, { colors: [WHITE, BLACK, '#e05080', '#30a0a0'], acc: 14, ev: true }],
  ['scooter_ather', 'scooter', 'Agni 450X', 90, { colors: [GREY, WHITE, '#30a050'], acc: 14, ev: true }],
  ['scooter_delivery', 'scooter', 'Delivery Activa (Khaana)', 80, { colors: [RED, ORANGE], box: true }],
  // ---------------- buses
  ['bus', 'bus', 'DTC Low-Floor CNG (Hari)', 80, { colors: ['#2f8a3a'], dtc: true, commercial: 1 }],
  ['bus_cluster', 'bus', 'Cluster Bus (Narangi)', 80, { colors: [ORANGE], dtc: true, commercial: 1 }],
  ['bus_ac', 'bus', 'DTC AC Low-Floor (Laal)', 80, { colors: ['#c8202a'], dtc: true, commercial: 1 }],
  ['bus_ev', 'bus', 'DTC Electric Bus (Neeli)', 75, { colors: ['#2a6ab8'], dtc: true, commercial: 1, ev: true }],
  ['bus_school', 'bus', 'School Bus', 70, { len: 9, colors: ['#f2c80f'], commercial: 1, school: true }],
  ['bus_tourist', 'bus', 'Volvi Tourist Coach', 110, { len: 12.5, h: 3.5, colors: [WHITE], commercial: 1 }],
  ['bus_private', 'bus', 'Haryana Roadways', 90, { len: 11, colors: ['#5a7aa8'], commercial: 1 }],
  ['bus_mini', 'bus', 'RTV Mini Bus', 80, { len: 7.5, wid: 2.2, h: 2.8, colors: ['#1f7a5a', BLUE], commercial: 1 }],
  // ---------------- trucks
  ['truck', 'truck', 'Ashwa 10-Wheeler (Horn OK Please)', 85, { colors: [ORANGE, '#c8202a', '#2a6ab8', '#e0a100'], painted: true, commercial: 1 }],
  ['truck_tata', 'truck', 'Taaj LPT 1613', 80, { colors: ['#2a6ab8', '#c8202a', '#e0a100'], painted: true, commercial: 1 }],
  ['truck_tipper', 'truck', 'Ashwa Tipper (Mitti)', 70, { colors: ['#e0a100', ORANGE], tipper: true, commercial: 1 }],
  ['truck_tanker', 'truck', 'Pani ka Tanker (Jal Board)', 70, { colors: [BLUE], tanker: '#2a6ab8', commercial: 1 }],
  ['truck_milk', 'truck', 'Doodh Tanker', 75, { colors: [WHITE], tanker: '#e8e8e8', commercial: 1 }],
  ['truck_container', 'truck', 'Container Trailer', 80, { len: 12, colors: [WHITE, BLUE, RED], container: true, commercial: 1 }],
  ['truck_garbage', 'truck', 'MCD Kooda Gaadi', 60, { len: 7, colors: ['#2f8a3a'], box: '#2f8a3a', commercial: 1 }],
  ['truck_eicher', 'truck', 'Ekta Pro Mini Truck', 90, { len: 6.5, wid: 2.1, h: 2.8, colors: ['#2a6ab8', WHITE, '#c8202a'], box: '#d8d4c8', commercial: 1 }],
  // ---------------- tempos / pickups
  ['tempo_ace', 'tempo', 'Taaj Chhota Haathi', 80, { len: 3.8, wid: 1.5, h: 1.85, colors: [WHITE, '#2a6ab8', '#e0a100'], commercial: 1 }],
  ['tempo_pickup', 'tempo', 'Mahavir Bolera Pickup', 110, { len: 5.0, wid: 1.7, h: 1.85, colors: [WHITE, SILVER], commercial: 1 }],
  ['tempo_dost', 'tempo', 'Ashwa Dosti', 90, { len: 4.3, colors: [WHITE, '#2a6ab8'], commercial: 1 }],
  ['tempo_407', 'tempo', 'Taaj 407 Tempo', 85, { len: 5.6, wid: 2.0, h: 2.3, colors: ['#2a6ab8', '#c8202a'], commercial: 1, covered: true }],
  ['tempo_veg', 'tempo', 'Sabzi Pickup', 80, { len: 3.8, wid: 1.5, colors: [WHITE, '#2a6ab8'], commercial: 1, veg: true }],
  ['tempo_gas', 'tempo', 'LPG Cylinder Tempo', 75, { len: 3.8, wid: 1.5, colors: [RED], commercial: 1, gas: true }],
  // ---------------- tractors
  ['tractor', 'tractor', 'Mahavir 575 DI Tractor', 35, { colors: [RED], commercial: 1 }],
  ['tractor_sonalika', 'tractor', 'Sonali Sikander', 35, { colors: ['#2a6ab8'], commercial: 1 }],
  ['tractor_trolley', 'tractor', 'Swaraaj Tractor + Trolley', 30, { colors: [ORANGE, RED], trolley: true, len: 7.5, commercial: 1 }],
  // ---------------- emergency / government
  ['police', 'police', 'Sonapur Police PCR (Ertigo)', 165, { len: 4.4, wid: 1.74, h: 1.75, colors: [WHITE], stripe: '#1f4fbf', siren: 'police', cop: true, govt: true }],
  ['police_bolero', 'suv', 'Sonapur Police Bolera', 135, { len: 3.99, wid: 1.75, h: 1.88, colors: [WHITE], stripe: '#1f4fbf', siren: 'police', cop: true, govt: true }],
  ['police_gypsy', 'suv', 'Police Jipsy', 125, { len: 4.01, wid: 1.54, h: 1.88, colors: [WHITE], stripe: '#c8202a', siren: 'police', cop: true, govt: true }],
  ['police_innova', 'muv', 'Sonapur Police Inova (VIP Escort)', 175, { len: 4.73, wid: 1.83, h: 1.8, colors: [WHITE], stripe: '#1f4fbf', siren: 'police', cop: true, govt: true }],
  ['army', 'army', 'Fauji Jeep (Army)', 120, { colors: ['#4b5320'], govt: true }],
  ['army_truck', 'truck', 'Shaktiman Army Truck', 80, { len: 7.5, colors: ['#4b5320'], covered: '#4b5320', govt: true }],
  ['ambulance', 'van', 'CATS Ambulance 102', 140, { len: 5.0, wid: 1.9, h: 2.3, colors: [WHITE], stripe: '#c8202a', siren: 'amb', decal: 'AMBULANCE', hp: 180 }],
  ['ambulance_omni', 'van', 'Maruvi Omni Ambulance', 110, { len: 3.37, wid: 1.4, h: 1.64, colors: [WHITE], stripe: '#c8202a', siren: 'amb', decal: 'AMBULANCE' }],
  ['fire', 'truck', 'Sonapur Fire Service Tender', 90, { len: 8, colors: ['#c8101a'], fire: true, siren: 'fire', hp: 400 }],
  ['fire_small', 'tempo', 'Fire Quick Response Pickup', 110, { len: 5.0, wid: 1.7, h: 2.1, colors: ['#c8101a'], fire: true, siren: 'fire' }],
  // ---------------- v5 additions (Sonapur street list)
  ['suv_tharroxx', 'suv', 'Mahavir Thaar Roxx (5-door)', 165, { len: 4.43, wid: 1.87, h: 1.92, offroad: true, colors: [BLACK, WHITE, '#7a1e1e', '#3a4a2a', '#c9a24a'] }],
  ['suv_thar3', 'suv', 'Mahavir Thaar 3-Door', 155, { len: 3.98, wid: 1.82, h: 1.9, offroad: true, colors: [BLACK, RED, '#3a4a2a', WHITE] }],
  ['suv_scorpioc', 'suv', 'Mahavir Skorpio Classic', 150, { len: 4.46, wid: 1.82, h: 1.99, colors: [BLACK, WHITE, SILVER] }],
  ['suv_punch', 'suv', 'Taaj Panch', 150, { len: 3.83, wid: 1.74, h: 1.62, colors: [ORANGE, WHITE, SKY, GREY], twoTone: BLACK }],
  ['suv_vitara', 'suv', 'Maruvi Grand Vitaara Hybrid', 180, { len: 4.35, wid: 1.8, h: 1.64 }],
  ['suv_jimny', 'suv', 'Maruvi Jimmy 4x4', 145, { len: 3.98, wid: 1.65, h: 1.72, offroad: true, colors: ['#c9d63a', WHITE, BLACK, '#2e3a2a'] }],
  ['suv_gurkha', 'suv', 'Shakti Gorkha 4x4', 135, { len: 4.12, wid: 1.81, h: 2.08, offroad: true, snorkel: true, colors: ['#e0601f', '#3a4a2a', WHITE, BLACK] }],
  ['muv_hycross', 'muv', 'Toyoda Inova Haikross', 180, { len: 4.76, wid: 1.85, h: 1.79 }],
  ['sedan_virtus', 'sedan', 'Volksbagh Virtas GT', 205, { len: 4.56, wid: 1.75, colors: [RED, WHITE, '#1d3a6a', BLACK] }],
  ['sedan_aura', 'sedan', 'Hyundra Aaura', 165, { len: 3.99, wid: 1.68 }],
  ['bike_hf', 'bike', 'Veer HF Dilux', 90, { colors: [BLACK, RED, BLUE] }],
  ['bike_gt650', 'bike', 'Rajwada Continental GT 650', 170, { colors: ['#b51a1a', BLACK, '#c9c9c9'], cafe: true, hp: 70 }],
  ['bike_ns200', 'bike', 'Bajrang Pulsur NS200', 140, { colors: [RED, BLACK, '#e0e0e0'] }],
  ['bike_mt15', 'bike', 'Yamaho MT-Fifteen', 135, { colors: ['#1a3a8a', BLACK, '#5a5f6a'] }],
  ['bike_zx10r', 'bike', 'Kawaaki Ninja ZX-10R', 299, { colors: ['#4cc010', BLACK], fairing: true, stripe: BLACK, hp: 150 }],
  ['scooter_xl100', 'scooter', 'Tejas XL-Sau Moped', 60, { colors: ['#1a3a8a', RED, BLACK], box: true }],
  ['tempo_vikram', 'rickshaw', 'Vikram 6-Seater Tempo', 70, { len: 3.6, wid: 1.5, h: 2.0, colors: ['#2a6ab8'], top: '#f2f2ee', commercial: 1 }],
  ['rickshaw_gy', 'rickshaw', 'Bajrang Hara-Peela CNG Auto', 70, { colors: ['#1f8a3a'], top: '#f2c80f', commercial: 1 }],
  ['bus_orange', 'bus', 'DTC Low-Floor (Narangi)', 80, { colors: ['#e0701f'], dtc: true, commercial: 1 }],
  ['bus_feeder', 'bus', 'Sonapur Metro Feeder Bus', 75, { len: 8, wid: 2.3, h: 2.9, colors: ['#1f8a7a'], commercial: 1 }],
  ['bus_dd', 'bus', 'Sonapur Darshan Double-Decker', 70, { len: 11, h: 4.4, colors: ['#c8202a'], dd: true, commercial: 1 }],
  ['bus_sleeper', 'bus', 'Volvi Sleeper Coach (AC)', 110, { len: 13.5, h: 3.7, colors: ['#f2f2ee', '#1d3a6a'], sleeper: true, commercial: 1 }],
  ['van_magic', 'van', 'Taaj Magik Van', 90, { len: 3.8, wid: 1.5, h: 1.9, colors: [WHITE, '#f2c80f'], commercial: 1 }],
  ['van_milk', 'van', 'Doodh Seva Milk Van', 100, { len: 4.6, wid: 1.8, h: 2.3, colors: [WHITE], stripe: '#1f4fbf', decal: 'DOODH', commercial: 1 }],
  ['truck_16w', 'truck', 'BharatBenj 16-Wheeler (Horn OK Please)', 85, { len: 12, painted: true, colors: ['#e0601f', '#c8202a', '#2a6ab8', '#2a8a3a'], commercial: 1, hp: 420 }],
  ['truck_oil', 'truck', 'Ashwa Tel Tanker', 80, { len: 9.5, tanker: '#e8e8e8', colors: ['#c8202a'], commercial: 1 }],
  ['truck_mixer', 'truck', 'Cement Mixer (Transit)', 75, { len: 8.2, mixer: true, colors: ['#f2c80f', WHITE], commercial: 1 }],
  ['truck_canter', 'truck', 'Ekta Canter Truck', 95, { len: 6.8, wid: 2.1, h: 2.9, box: '#2a6ab8', colors: [WHITE], commercial: 1 }],
  ['truck_tow', 'truck', 'Flatbed Tow Truck', 95, { len: 7.5, flatbed: true, colors: ['#f2c80f', WHITE], commercial: 1 }],
  ['truck_crane', 'truck', 'Hydra Mobile Crane', 50, { len: 7.8, crane: true, colors: ['#f2c80f'], commercial: 1 }],
  ['jcb', 'tractor', 'JCB-style Backhoe Loader', 40, { len: 6.0, wid: 2.3, h: 3.0, jcb: true, colors: ['#f2b01f'], commercial: 1 }],
  ['roller', 'tractor', 'Road Roller (Sadak Kootna)', 15, { len: 4.6, wid: 2.0, h: 2.9, roller: true, colors: ['#f2c80f'], commercial: 1 }],
  ['vajra', 'truck', 'Vajra Riot Control Van', 80, { len: 8, wid: 2.4, h: 3.0, vajra: true, colors: ['#2a3a6a'], siren: 'police', cop: true, govt: true }],
  ['army_stallion', 'truck', 'Ashwa Stallion Army Truck', 85, { len: 7.2, colors: ['#4b5320'], covered: '#4b5320', govt: true }],
  ['army_gypsy', 'suv', 'Fauji Jipsy (Army)', 120, { len: 4.01, wid: 1.54, h: 1.88, colors: ['#4b5320'], offroad: true, govt: true }],
  ['amb108', 'van', '108 Emergency Ambulance', 140, { len: 5.0, wid: 1.9, h: 2.4, colors: [WHITE], stripe: '#c8202a', siren: 'amb', decal: '108 AMBULANCE', hp: 180 }],
  ['vip_fortuner', 'suv', 'VIP Kaali Fortunar (Laal Batti)', 190, { len: 4.79, wid: 1.86, h: 1.84, colors: [BLACK], beacon: true, govt: true }],
  ['vip_scorpio', 'suv', 'VIP Convoy Skorpio (Escort)', 165, { len: 4.66, wid: 1.92, h: 1.86, colors: [WHITE], siren: 'police', stripe: '#1f4fbf', govt: true }],
  ['super_huracan', 'super', 'Lamborgaadi Huraakan', 325, { colors: ['#8fd10f', '#f2b01f', '#e8e8e8', '#3a3a3e'] }],
  ['sports_gtr', 'sports', 'Nisaan GT-Aar (Godzilla)', 315, { colors: [WHITE, '#a8a8ae', '#2a2a2a', '#1f3f8a'] }],
  // ---------------- IBD3D-style garage (cars & bikes popular in Indian Bike Driving 3D)
  ['sedan_rolls', 'sedan', 'Rolls-Raaj Ghost', 250, { len: 5.55, wid: 1.98, h: 1.57, acc: 15, hp: 140, colors: [BLACK, WHITE, '#3a2030', SILVER] }],
  ['sedan_audi', 'sedan', 'Audee A-Six', 245, { len: 4.94, wid: 1.89, h: 1.46, acc: 16, colors: [WHITE, BLACK, SILVER, '#1f2f4a'] }],
  ['sedan_amg', 'sedan', 'Mersedes AMG GT-63', 300, { len: 5.05, wid: 1.95, h: 1.45, acc: 21, colors: [BLACK, '#5a5e64', WHITE] }],
  ['suv_endeavour', 'suv', 'Phord Endevar', 185, { len: 4.9, wid: 1.86, h: 1.84, hp: 180, colors: [WHITE, BLACK, '#4a4a4e'] }],
  ['suv_legender', 'suv', 'Toyoda Fortunar Legendar', 195, { len: 4.8, wid: 1.86, h: 1.84, hp: 185, colors: [WHITE, BLACK] }],
  ['suv_rangerover', 'suv', 'Range Rovar Vogue', 230, { len: 5.0, wid: 2.0, h: 1.87, hp: 200, colors: [BLACK, WHITE, '#3a3e44'] }],
  ['suv_hummer', 'suv', 'Hammar H2', 180, { len: 5.17, wid: 2.06, h: 2.0, hp: 240, acc: 12, colors: ['#f2c200', BLACK, '#5a5a3a', WHITE] }],
  ['super_bugatti', 'super', 'Bugaati Shiron', 400, { len: 4.54, wid: 2.04, h: 1.21, acc: 30, colors: ['#1a2a5a', BLACK, '#2a4ad0'] }],
  ['super_koenig', 'super', 'Koenigsegh Jeskoo', 400, { len: 4.61, wid: 2.06, h: 1.21, acc: 30, colors: [WHITE, '#f2a01f', '#c01010'] }],
  ['super_mclaren', 'super', 'MakLaren P-One', 350, { len: 4.59, wid: 1.95, h: 1.19, acc: 27, colors: ['#f26a1f', '#e8e8e8', '#1a1a1a'] }],
  ['super_aventador', 'super', 'Lamborgaadi Aventadaar', 350, { len: 4.8, wid: 2.03, h: 1.14, acc: 27, colors: ['#f2b01f', '#2a8a2a', '#d01a1a', WHITE] }],
  ['bike_h2r', 'bike', 'Kawaaki Ninja H2-Aar', 400, { colors: ['#2a2a2e', '#3a8a2a'], fairing: true, stripe: '#c0c0c0', hp: 160, acc: 30 }],
  ['bike_diavel', 'bike', 'Dukaati Diavil', 270, { colors: ['#b01818', BLACK], hp: 120, acc: 24 }],
  ['bike_benelli', 'bike', 'Benali TNT 600', 230, { colors: ['#2a7a3a', '#c01818', WHITE], hp: 90 }],
  ['bike_vmax', 'bike', 'Yamaho V-Max', 260, { colors: [BLACK, '#4a4a4e'], len: 2.4, hp: 130, acc: 26 }],
  ['bike_fz10', 'bike', 'Yamaho FZ-Das', 250, { colors: ['#1f3f8a', BLACK, '#808080'], hp: 110 }],
  ['bike_duke1290', 'bike', 'Kayteem Dyuk 1290 Super', 280, { colors: ['#f26a1f', BLACK], hp: 120, acc: 26 }],
  ['bike_duke200', 'bike', 'Kayteem Dyuk 200', 140, { colors: ['#f26a1f', WHITE], hp: 70 }],
  ['bike_rs200', 'bike', 'Bajrang Pulsur RS200', 160, { colors: ['#c01818', '#1a3a8a', BLACK], fairing: true, hp: 75 }],
  ['bike_supersplendor', 'bike', 'Veer Super Splendid 125', 100, { colors: [BLACK, RED, '#2a4a8a'], hp: 55 }],
];

export const CATALOG = {};
export const BY_BASE = {};
for (const [id, base, name, kmh, ex] of L) {
  const b = BASES[base]; const vmax = kmh / 3.6;
  const s = { ...b, ...ex, base, name, kmh, vmaxP: vmax, max: Math.min(vmax * 0.82, 70) };
  if (!s.colors) s.colors = base === 'bike' ? BIKE : CAR;
  s.acc = ex.acc ?? b.acc * (0.75 + Math.min(0.6, kmh / 400));
  CATALOG[id] = s; (BY_BASE[base] = BY_BASE[base] || []).push(id);
}
export const CATALOG_COUNT = L.length;

// traffic mix by road class (weights)
const MIX_MAIN = [['hatch', 22], ['sedan', 10], ['suv', 10], ['muv', 6], ['taxi_cab', 4], ['rickshaw', 9], ['bike', 14], ['scooter', 10], ['bus', 5], ['truck', 2.5], ['tempo', 4], ['van', 2.5], ['sports', 0.4], ['super', 0.2], ['ambulance', 0.3], ['taxi', 0.6]];
const MIX_LOCAL = [['hatch', 20], ['sedan', 6], ['suv', 6], ['muv', 3], ['rickshaw', 12], ['erick', 12], ['bike', 18], ['scooter', 16], ['tempo', 4], ['van', 2], ['tractor', 0.4]];
const MIX_HWY = [['hatch', 14], ['sedan', 12], ['suv', 14], ['muv', 8], ['truck', 16], ['bus', 7], ['tempo', 5], ['bike', 8], ['sports', 1], ['super', 0.5], ['tractor', 0.8], ['van', 2]];
const MIX_PARK = [['hatch', 34], ['sedan', 14], ['suv', 12], ['muv', 6], ['bike', 16], ['scooter', 14], ['rickshaw', 3], ['van', 2]];
const pickW = (m) => { let t = 0; for (const e of m) t += e[1]; let r = Math.random() * t; for (const e of m) { r -= e[1]; if (r <= 0) return e[0]; } return m[0][0]; };
const EXCLUDE = new Set(['vajra', 'army_stallion', 'army_gypsy', 'vip_scorpio', 'amb108', 'police', 'police_bolero', 'police_gypsy', 'police_innova', 'bike_police', 'army', 'army_truck', 'fire', 'fire_small', 'ambulance', 'ambulance_omni', 'suv_landcruiser', 'sedan_ambassador', 'super', 'sports', 'erick_school']);
export function pickTraffic(cls = 3, parked = false) {
  let k = pickW(parked ? MIX_PARK : cls <= 1 ? MIX_HWY : cls <= 3 ? MIX_MAIN : MIX_LOCAL);
  if (CATALOG[k] && !BY_BASE[k]) return k; // explicit id
  if (k === 'ambulance' && Math.random() < 0.5) return 'ambulance';
  const list = (BY_BASE[k] || BY_BASE.hatch).filter(id => !EXCLUDE.has(id) || Math.random() < 0.08);
  return list[(Math.random() * list.length) | 0] || 'hatch_swift';
}
export function copCar() { const r = Math.random(); return r < 0.55 ? 'police' : r < 0.8 ? 'police_bolero' : r < 0.92 ? 'police_innova' : 'police_gypsy'; }

// physics family defaults for the player sim (merged with per-entry power)
export const PHYS_BASE = {
  hatch: { mass: 900, kw: 60, drive: 'F', red: 6200, gears: [3.5, 1.95, 1.3, 0.97, 0.78], fd: 4.2, cg: 0.55, df: 0, mu: 0.98, brake: 0.95 },
  muv: { mass: 1650, kw: 105, drive: 'R', red: 4800, gears: [4.0, 2.3, 1.45, 1.0, 0.8], fd: 3.9, cg: 0.72, df: 0, mu: 0.95, brake: 0.92 },
  erick: { mass: 380, kw: 1.6, drive: 'R', red: 3200, gears: [1.0], fd: 6.5, cg: 0.75, df: 0, mu: 0.8, brake: 0.6 },
  bike: { mass: 190, kw: 9, drive: 'R', red: 9000, gears: [3.0, 1.9, 1.4, 1.12, 0.95], fd: 3.2, cg: 0.6, df: 0, mu: 1.05, brake: 1.05 },
  scooter: { mass: 150, kw: 6, drive: 'R', red: 7500, gears: [2.2, 1.2], fd: 5, cg: 0.5, df: 0, mu: 1.0, brake: 0.95 },
  truck: { mass: 12000, kw: 140, drive: 'R', red: 2600, gears: [6.5, 4.2, 2.6, 1.7, 1.2, 1.0], fd: 5.1, cg: 1.4, df: 0, mu: 0.8, brake: 0.7 },
  tempo: { mass: 1400, kw: 35, drive: 'R', red: 4200, gears: [4.2, 2.4, 1.5, 1.0], fd: 4.9, cg: 0.85, df: 0, mu: 0.88, brake: 0.8 },
  tractor: { mass: 2400, kw: 35, drive: 'R', red: 2200, gears: [8, 5, 3.2, 2.1], fd: 7.5, cg: 1.0, df: 0, mu: 1.1, brake: 0.7 },
};
// rough power from top speed and category (kW)
export function powerFor(s) {
  const v = s.vmaxP; const base = { hatch: 0.012, sedan: 0.014, suv: 0.02, muv: 0.017, sports: 0.028, super: 0.034, bike: 0.0028, scooter: 0.0024, bus: 0.11, truck: 0.12, tempo: 0.012, tractor: 0.06, erick: 0.0035, rickshaw: 0.004, taxi: 0.013, police: 0.02, van: 0.014, army: 0.02 }[s.base] || 0.014;
  return Math.max(1.5, base * v * v * (s.base === 'super' || s.base === 'sports' ? 1.1 : 1));
}
