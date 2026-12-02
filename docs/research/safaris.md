# Safari package seed data: research notes

Companion to `safaris.json` (8 categories, 18 packages). Source brief: `docs/briefs/WiseAfrica_Safari_Dashboard_Developer_Brief.pdf` (Swahili, v1.0, 25 Nov 2026).

## Pricing assumptions (read first)

- **`current_website_price_usd`** is copied exactly from brief section 4 (prices on wisetravelafrica.com/tix/product-category/national-parks/ when the brief was written). Keep it as reference or initial data only.
- **`suggested_min_usd` / `suggested_max_usd`** are copied exactly from brief section 5.
- **Seeded default price options per package** (brief sections 2, 7 and 8):
  1. **Shared**: `booking_type=shared`, `price_amount=suggested_min_usd`, `currency=USD`, `price_basis=per_person`, `minimum_guests=2`, shown as **"From USD {min} per person · Minimum 2 guests"**.
  2. **Private**: `booking_type=private`, no amount, shown as **"Private tour – Price on Request"**.
- All prices are indicative starting prices, not supplier quotations (brief "KANUNI MUHIMU" and section 9). The Admin must confirm every final price.
- The suggested minimum is **not** a full cost check of the itinerary built here. Where the brief's figure clearly can't cover expensive transport, that transport is excluded (`transport_included: false`, listed in `exclusions`) rather than changing the brief's numbers. This applies to:
  - **Katavi** ($900) and **Mahale** ($2,000): charter flights are excluded. Even without flights, $900 for 3 nights at a Katavi camp is likely too low, so the Admin should review it.
  - **Gombe** (flights to Kigoma), **Rubondo** (flights to Mwanza), **Kitulo** (flights to Mbeya/Songwe) and **Ruaha** (Dar–Ruaha flight) also exclude flights.
  - **Northern circuit** packages start in Arusha. Flights from Zanzibar to Arusha or Seronera are excluded.
- **Kilimanjaro**: the brief's $610–750 range is well above the $170–270 per person seen on day-hike listings for Marangu Gate to Mandara Hut. The figure is kept as briefed, but the Admin may want to revisit it or turn the package into a longer product.
- **Mikumi**: the default is 2 days / 1 night by road from Dar es Salaam. The brief says a 1-day Mikumi trip cannot use a 3-day price, so a 1-day road trip or a 1-day fly-in from Zanzibar (seen at about $563 per person private) should be a separate package or price option.

## Modelling decisions

- **Departure point**: the brief allows "Zanzibar, Dar es Salaam, Arusha or another location". Remote parks start where the package itself begins: Kigoma, Mbeya and Mwanza. Katavi and Mahale start in Arusha, where the shared charters depart. The `departure_point` text names the connection.
- **Duration**: defaults to the shortest itinerary that works.
  - Day trips: Arusha NP, Lake Manyara, Tarangire, Kilimanjaro day hike, and the Nyerere and Saadani fly-ins from Zanzibar.
  - Overnights: Mikumi, Mkomazi, Ngorongoro and Selous.
  - Multi-day: 3D/2N for Gombe, Rubondo, Kitulo, Ruaha, Serengeti and Udzungwa; 4D/3N for Katavi and Mahale. Katavi and Mahale follow the shared-charter pattern, which operators often describe as Mondays and Thursdays.
- **Tier categories** (Budget, Mid-Range, Luxury) were set mainly from the suggested-minimum band and the accommodation level.
  - Budget: under $550 and simple or no accommodation.
  - Mid-Range: comfortable lodges or tented camps.
  - Luxury: Katavi and Mahale (fly-in premium camps).
  - Gombe and Rubondo have high prices because of logistics, not luxury, so they are tagged Mid-Range.
- **Selous vs Nyerere**: since 2019 the northern photographic part of the Selous has been Nyerere National Park. Two packages keep the two brief rows distinct:
  - **Nyerere**: a 1-day fly-in from Zanzibar.
  - **Selous**: 2D/1N by road from Dar es Salaam with a Rufiji boat safari.
- **Saadani** is a coastal park. It is tagged Southern Circuit (`circuit: "Southern (coastal)"`) because the brief has no coastal category.
- **"Fly-in Safaris from Zanzibar"** has only 2 default packages: Nyerere and Saadani. The other parks list Zanzibar fly-in variants as "on request". The Admin can add priced fly-in variants once flight costs are confirmed.
- **No named lodges, camps, airlines or reviews** appear. Accommodation is given only as a level and type. Park and crater fees are named as inclusions, but no amounts are stated because they change. The Admin should check current TANAPA and NCAA rates.
- The categories' `description` and `sort` values are editorial. `sort` follows the brief's order.

## Per-park research notes and sources

| Park | Key facts used | Sources |
|---|---|---|
| Arusha NP | Mount Meru, Momella Lakes, Ngurdoto Crater; walking safari with armed ranger; optional canoeing; day-trip listings about $270–792 | [Expedia day tour](https://www.expedia.com/things-to-do/arusha-national-park-guided-day-tour-from-arusha.a1290799.activity-details), [Klook](https://www.klook.com/en-CA/activity/201199-arusha-national-park-day-trip-game-drive-walking-safari/), [SafariBookings](https://www.safaribookings.com/day/t22159) |
| Gombe Stream | Flight to Kigoma, then boat on Lake Tanganyika; 3-day packages; Kakombe waterfall; Ujiji; listings $890–1,350 | [Holidify](https://www.holidify.com/tour-package/gombe-stream-national-park-tour-23376.html), [SafariBookings](https://www.safaribookings.com/tours/t24338), [Wetu itinerary](https://wetu.com/Itinerary/Destinations/fbd9e0fc-597c-7c53-4934-76b82f5b3e2c) |
| Katavi | Dry season Jul–Oct; hippo pools peak late dry season; buffalo herds; fly-in from Arusha or Dar | [Lonely Planet](https://www.lonelyplanet.com/tanzania/western-tanzania/attractions/katavi-national-park/a/poi-sig/1501967/1331939), [SafariBookings best time](https://www.safaribookings.com/katavi/best-time?output=amp), [Africa Geographic](https://travel.africageographic.com/destinations/tanzania/katavi-national-park) |
| Kilimanjaro NP | Marangu Gate (about 1,880 m) to Mandara Hut (about 2,720 m), about 8 km; Maundi Crater; certified guide required; day hikes $170–270 | [We Are Tanzania](https://wearetanzania.nuxt.dev/destinations/kilimanjaro/kilimanjaro-day-hike-mandara-hut), [Expedia](https://www.expedia.com/things-to-do/day-trip-to-kilimanjaro-hike-to-mandara-hut.a1566015.activity-details) |
| Kitulo | Flowers Dec–Apr, orchids peak Feb; reached from Mbeya via Matamba; 4x4 needed; limited simple lodging | [Wikipedia](https://en.wikipedia.org/wiki/Kitulo_National_Park), [Tanzania Specialist](https://tanzania-specialist.com/national-parks/kitulo-national-park/), [Lonely Planet](https://www.lonelyplanet.com/points-of-interest/kitulo-national-park/1497190) |
| Lake Manyara | Tree-climbing lions (rare); dry season Jul–Oct for mammals | [SafariBookings](https://www.safaribookings.com/day/t61197), [Africa Freak](https://africafreak.com/the-best-safari-destinations-in-tanzania) |
| Mahale | Shared charters Arusha–Katavi–Mahale (often Mon/Thu); 7–9 day combos with Katavi; boat to camp | [Porini](https://www.porini.com/portfolio/tanzania-explorer-safari), [SafariBookings getting there](https://safaribookings.com/mahale/getting-there), [Expert Africa](https://www.expertafrica.com/tanzania/safari/chimpanzee-fly-in-safari/in-detail) |
| Mikumi | 4–6+ hour drive from Dar; 2-day packages common; about $352 per person listing; Safari Air Link connects to Zanzibar; 1-day private fly-in from Zanzibar about $563 per person | [SafariBookings getting there](https://www.safaribookings.com/mikumi/getting-there), [Mikumi from Dar tours](https://www.safaribookings.com/tours/mikumi-from-dar-es-salaam), [Zanzibar–Mikumi fly-in](https://www.safaribookings.com/rates/t120974) |
| Mkomazi | Black rhino sanctuary; wild dog programme; about 3 hours from Arusha; best late Jun–Oct | [We Are Tanzania guide](https://wearetanzania.nuxt.dev/mkomazi-national-park-guide), [SafariBookings](https://safaribookings.com/mkomazi), [Easy Travel](https://www.easytravel.co.tz/tanzania/where-to-go/mkomazi-national-park/) |
| Ngorongoro | Year-round wildlife in the crater; Jun–Oct dry. No current fee figure found, so no fee amount is stated | [SafariBookings](https://www.safaribookings.com/day/t61197), [Much Better Adventures](https://www.muchbetteradventures.com/magazine/tanzania-safari/) |
| Nyerere | Created 2019 from the northern Selous; Zanzibar day fly-ins about $419–585 shared and $580–699 private; boat safari on the Rufiji | [Expedia day trip](https://www.expedia.com/things-to-do/day-trip-zanzibar-to-nyerere-national-parkselous-by-flight.a47710976.activity-details), [YourAfricanSafari](https://www.yourafricansafari.com/tours/13393), [Africa Geographic](https://africageographic.com/stories/nyerere-national-park-selous-rebranded/), [Expert Africa](https://www.expertafrica.com/tanzania/selous-game-reserve/in-detail) |
| Ruaha | Dry season Jun–Oct; large lion prides; Dar–Msembe flight about 1h10; some camps close Mar–Apr | [Expert Africa](https://expertafrica.com/tanzania/ruaha-national-park), [National Geographic](https://nationalgeographic.com/travel/article/safari-ruaha-national-park-tanzania-next-big-wildlife-destination), [SafariBookings](https://www.safaribookings.com/ruaha/best-time?output=amp) |
| Rubondo Island | Semi-habituated chimpanzees; about 30-minute charter from Mwanza, or boat/road; remote | [SafariBookings getting there](https://safaribookings.com/rubondo-island/getting-there), [Easy Travel guide](https://www.easytravel.co.tz/blog/rubondo-island-national-park-travel-guide/), [Wikipedia](https://www.wikipedia.org/wiki/Rubondo_Island) |
| Saadani | Beach meets bush; 15-minute flight from Zanzibar; speedboat day trips; Wami River boat safari | [Headout](https://www.headout.com/safari/from-zanzibar-saadani-national-park-day-trip-with-game-drive-and-wami-river-boat-safari-e-57974/), [Lonely Planet](https://www.lonelyplanet.com/points-of-interest/saadani-national-park/1317206), [Duma Explorer](https://www.dumaexplorer.com/blog/saadani-national-park-guide-beach-bush-safari) |
| Selous GR | 2019 split: Nyerere NP (photographic) plus the remaining reserve (hunting blocks); dry season; camps close in long rains | [Africa Geographic](https://africageographic.com/stories/nyerere-national-park-selous-rebranded/), [Yellow Zebra](https://yellowzebrasafaris.com/inspiration/safari-insights/ruaha-vs-nyerere-visiting-tanzanias-southern-circuit/), [SafariBookings](https://safaribookings.com/selous) |
| Serengeti | Zanzibar–Seronera flights (about 1.5 h); 2–4 day fly-in structures; fly-in listings $1,850–2,198 per person | [Shadows of Africa](https://www.shadowsofafrica.com/safari-from-zanzibar-serengeti-and-ngorongoro-safari-fly-in-three-days), [SafariBookings](https://www.safaribookings.com/day/t59422) |
| Tarangire | Largest elephant population; best Jul–Nov; avoid Apr–May | [Africa Freak](https://africafreak.com/the-best-safari-destinations-in-tanzania), [SafariBookings](https://www.safaribookings.com/day/t57346) |
| Udzungwa | Sanje waterfall hike about 4–5 h return; endemic red colobus and Sanje mangabey; 5–6.5 h from Dar; best Jun–Oct | [Tanzania Specialist](https://tanzania-specialist.com/activity/hike-in-udzungwa-to-the-sanje-waterfalls), [Tanzania Specialist park page](https://tanzania-specialist.com/national-parks/udzungwa-mountains-national-park), [The EastAfrican](https://www.theeastafrican.co.ke/tea/magazine/second-trip-to-udzungwa-national-park-3433680) |

Most sources are operator or marketing pages, and figures such as drive times, waterfall heights and prices vary between them. Copy hedges times with "about" and doesn't quote specific fees. Before publishing, confirm schedules, fees and flight costs with suppliers.
