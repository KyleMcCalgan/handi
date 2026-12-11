// The clubs the seed covers, and what to call them. `match` is the course name exactly as the GolfRSA list prints it
// (it is upper-case there, and a few names are cut short or run into the tee column).
//
// Greater Durban: Durban and the Berea/Bluff/Durban North suburbs, Hillcrest/Kloof/Cato Ridge, the Dolphin Coast out
// to Mandini, and the South Coast down to Margate and Port Shepstone (roughly 1.5 hours' drive). Add a line to cover
// another club, then run `node tools/seed/build-seed.mjs`.
//
// Greater Pretoria: every club the list files under the Gauteng North Golf Union (Pretoria, Centurion and Tshwane).
//
// Where the list cuts a name short ("BLUFF NATIONAL PARK GOLF" + "CLUB"), the match is the full name the generator
// restores. `id` is only set where it must point at a course already in the library under a different name.

export const DURBAN = [
  { match: 'Beachwood Golf Club', name: 'Beachwood Golf Club', town: 'Durban' },
  { match: 'BLUFF NATIONAL PARK GOLF CLUB', name: 'Bluff National Park Golf Club', town: 'Durban' },
  { match: 'CAMELOT COUNTRY CLUB', name: 'Camelot Country Club', town: 'Hillcrest' },
  { match: 'CATO RIDGE GOLF CLUB', name: 'Cato Ridge Golf Club', town: 'Cato Ridge' },
  { match: 'COTSWOLD DOWNS GOLF COURSE', name: 'Cotswold Downs Golf Course', town: 'Hillcrest' },
  { match: 'DARNALL GOLF CLUB', name: 'Darnall Golf Club', town: 'Darnall' },
  { match: 'DURBAN COUNTRY CLUB', name: 'Durban Country Club', town: 'Durban' },
  { match: 'DURBAN GOLF CLUB', name: 'Durban Golf Club', town: 'Durban' },
  { match: 'KLOOF COUNTRY CLUB', name: 'Kloof Country Club', town: 'Kloof' },
  { match: 'Maidstone Golf Club', name: 'Maidstone Golf Club', town: 'Maidstone' },
  { match: 'MANDINI COUNTRY CLUB', name: 'Mandini Country Club', town: 'Mandini' },
  { match: 'MARGATE COUNTRY CLUB', name: 'Margate Country Club', town: 'Margate' },
  { match: 'PORT SHEPSTONE COUNTRY CLUB', name: 'Port Shepstone Country Club', town: 'Port Shepstone' },
  { match: "PRINCE'S GRANT COUNTRY CLUB", name: "Prince's Grant Country Club", town: 'Dolphin Coast' },
  { match: 'ROYAL DURBAN GOLF CLUB', name: 'Royal Durban Golf Club', town: 'Durban' },
  { match: 'SAN LAMEER COUNTRY CLUB', name: 'San Lameer Country Club', town: 'San Lameer', id: 'sanlameer' },
  { match: 'SCOTTBURGH GOLF CLUB', name: 'Scottburgh Golf Club', town: 'Scottburgh' },
  { match: 'SELBORNE GOLF ESTATE', name: 'Selborne Golf Estate', town: 'Pennington' },
  { match: 'SIMBITHI GOLF COURSE', name: 'Simbithi Golf Course', town: 'Ballito' },
  { match: 'SOUTHBROOM GOLF CLUB', name: 'Southbroom Golf Club', town: 'Southbroom' },
  { match: 'THE LAKES AT MOUNT EDGECOMBE CC', name: 'The Lakes at Mount Edgecombe Country Club', town: 'Mount Edgecombe' },
  { match: 'THE WOODS AT MOUNT EDGECOMBE CC', name: 'The Woods at Mount Edgecombe Country Club', town: 'Mount Edgecombe' },
  { match: 'UMDONI PARK GOLF CLUB', name: 'Umdoni Park Golf Club', town: 'Pennington' },
  { match: 'UMHLALI COUNTRY CLUB', name: 'Umhlali Country Club', town: 'Umhlali' },
  { match: 'UMKOMAAS GOLF CLUB', name: 'Umkomaas Golf Club', town: 'Umkomaas' },
  { match: ['WINDSOR PARK GOLF CLUB', 'Windsor Park Golf Course'], name: 'Windsor Park Municipal Golf Course', town: 'Durban North', id: 'windsorparkmunicipalgolfcourse' },
  { match: 'ZIMBALI COUNTRY CLUB', name: 'Zimbali Country Club', town: 'Ballito' },
  { match: 'PAR 3 - ZIMBALI COUNTRY CLUB', name: 'Zimbali Country Club (Par 3)', town: 'Ballito' },
];

export const DURBAN_SKIP = [
  { match: 'AMANZIMTOTI COUNTRY CLUB', reason: 'The list only has a temporary layout for this club, not its normal course.' },
  { match: 'CENTRAL DURBAN GOLF CLUB', reason: 'A club that plays Windsor Park; its ratings are identical to Windsor Park, which is included.' },
  { match: 'GREATER DURBAN GOLF CLUB', reason: 'A club that plays Windsor Park; its ratings are identical to Windsor Park, which is included.' },
];

export const PRETORIA = [
  { match: 'AKASIA COUNTRY CLUB', name: 'Akasia Country Club', town: 'Pretoria' },
  { match: 'BLAIR ATHOLL', name: 'Blair Atholl', town: 'Lanseria' },
  { match: 'BLUE VALLEY GOLF & COUNTRY', name: 'Blue Valley Golf & Country Estate', town: 'Centurion' },
  { match: 'PAR 3 - BLUE VALLEY GOLF ESTATE', name: 'Blue Valley Golf & Country Estate (Par 3)', town: 'Centurion' },
  { match: 'BRONKHORSTSPRUIT GOLF CLUB', name: 'Bronkhorstspruit Golf Club', town: 'Bronkhorstspruit' },
  { match: 'CENTURION CC - PAR 72', name: 'Centurion Country Club', town: 'Centurion' },
  { match: 'CENTURION CC - PAR 71', prefix: true, variant: 'Par 71', name: 'Centurion Country Club', town: 'Centurion' },
  { match: 'PAR 3 - CENTURION COUNTRY CLUB', name: 'Centurion Country Club (Par 3)', town: 'Centurion' },
  { match: 'CULLINAN GOLF CLUB', name: 'Cullinan Golf Club', town: 'Cullinan' },
  { match: 'HILLSIDE GOLF CLUB', name: 'Hillside Golf Club', town: 'Pretoria' },
  { match: 'IRENE COUNTRY CLUB', name: 'Irene Country Club', town: 'Irene' },
  { match: 'PAR 3 - IRENE COUNTRY CLUB', name: 'Irene Country Club (Par 3)', town: 'Irene' },
  { match: 'PEBBLE ROCK COUNTRY CLUB', name: 'Pebble Rock Country Club', town: 'Pretoria', id: 'pebblerock' },
  { match: 'PRETORIA COUNTRY CLUB', name: 'Pretoria Country Club', town: 'Pretoria' },
  { match: 'PRETORIA GOLF CLUB', name: 'Pretoria Golf Club', town: 'Pretoria' },
  { match: 'PAR 3 - PRETORIA GOLF CLUB', name: 'Pretoria Golf Club (Par 3)', town: 'Pretoria' },
  { match: 'SANDONIA GOLF CLUB', name: 'Sandonia Golf Club', town: 'Pretoria' },
  { match: 'SERVICES GOLF CLUB', name: 'Services Golf Club', town: 'Pretoria' },
  { match: 'SILVER LAKES', name: 'Silver Lakes Golf Estate', town: 'Pretoria' },
  { match: 'THE ELS CLUB - COPPERLEAF', name: 'The Els Club Copperleaf', town: 'Centurion' },
  { match: 'WATERKLOOF GOLF CLUB', name: 'Waterkloof Golf Club', town: 'Pretoria' },
  { match: 'PAR 3 - WATERKLOOF GOLF CLUB', name: 'Waterkloof Golf Club (Par 3)', town: 'Pretoria' },
  { match: 'WINGATE PARK COUNTRY CLUB', name: 'Wingate Park Country Club', town: 'Pretoria' },
  { match: 'WOODHILL COUNTRY CLUB', name: 'Woodhill Country Club', town: 'Pretoria' },
  { match: 'ZWARTKOP COUNTRY CLUB', name: 'Zwartkop Country Club', town: 'Centurion' },
];
