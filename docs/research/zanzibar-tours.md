# Zanzibar Tours: Seed Content Research

Companion notes for `zanzibar-tours.json` (6 categories, 32 tours).

## How this was built

- **Names, categories and USD per-person prices** come exactly from `docs/briefs/WiseAfrica_Zanzibar_Tours_Price_Chart_Developer.pdf`. A script checked that the JSON matches the chart.
- **Durations, pickup times, inclusions and descriptions** are typical market patterns, taken from public tour listings and guides (December 2026). They describe how these tours usually run. They are not WiseAfrica's confirmed operations.
- **Conservative inclusions.** The brief says prices are proposed selling prices, not confirmed supplier rates. Items whose inclusion is uncertain (transport, boat, guide, entrance, marine and conservation fees, lunch) are marked "(to be confirmed)" or listed in `needs_confirmation_notes`. No tour is described as all-inclusive.
- **The Rock Restaurant Experience:** meals and drinks are listed as paid separately, as the brief requires. Jozani & The Rock Tour is treated the same way.
- **Prison Island Boat Tour vs Prison Island Tour:** both appear, at the same price ($44.00), under different categories. Here the boat tour is the ocean and snorkelling version and the other is the history and tortoise version. WiseAfrica should confirm how the two products actually differ.
- No operator names, hotel names, reviews or ratings were invented.

## Fees and facts to confirm before publishing

| Item | What sources report | Source type |
|---|---|---|
| Prison Island entry + conservation fee | ~USD 12 entry plus conservation fee, up to ~USD 22 total (figures vary) | Booking listings (Expedia, Booking.com) |
| Mnemba marine conservation area fee | Quoted between ~USD 3 and 25 depending on zone and source | Booking listings, diving guide |
| Menai Bay Conservation Area fee (Safari Blue) | Often listed as included by operators | Booking listings (Musement, Expedia) |
| Jozani Chwaka Bay NP entrance | ~USD 25 (single third-party source, unverified) | SafariFind |
| The Rock reservations | Book ahead; one reviewer reported a ~USD 10 deposit | Lonely Planet, Holidify, reviews |
| Quad bike licence / age | Rules differ: some require a licence, others do not; 18+ drivers at some | Civitatis, Expedia |
| Parasailing tandem weight limit | ~140–160 kg combined, depending on operator | Operator / booking pages |

Market prices for **Scuba Diving** ($110) and **Parasailing** ($82.50) in the chart are lower than many listings (Mnemba two-dive trips about $135–180, parasailing about $135–150). Check supplier rates for both.

## Sources

Ocean and boat
- Safari Blue listings: https://www.musement.com/us/zanzibar/safari-blue-zanzibar-with-private-transfer-218584/ , https://www.expedia.com/things-to-do/safari-blue-full-day-tour.a49716446.activity-details , https://www.booking.com/attractions/tz/prgqwxgcdfez-safari-blue-tour-the-ultimate-zanzibar-experience.en-gb.html
- Mnemba snorkelling and dolphins: https://www.expedia.com/en/things-to-do/mnemba-island-dolphin-swim-snorkeling-with-optional-lunch.a47898884.activity-details , https://www.travelocity.com/things-to-do/mnemba-dolphin-snorkel-from-matemwe.a51912634.activity-details , https://wearetanzania.nuxt.dev/zanzibar/things-to-do/mnemba-island-tour
- Prison Island and Nakupenda: https://www.expedia.com/things-to-do/prison-island-and-nakupenda-sandbank-paradise.a47682580.activity-details , https://www.booking.com/attractions/tz/prpijmxwvfpf-full-day-prison-island-and-nakupenda-sandbank-with-lunch-buffet.en-gb.html
- Kizimkazi dolphins: https://www.expedia.com/things-to-do/zanzibar-3-hours-dolphin-trips-at-kizimkazi.a48276503.activity-details , https://www.bookmundi.com/zanzibar/kizimkazi-dolphin-tour-10874
- Blue Lagoon: https://wearetanzania.nuxt.dev/zanzibar/blue-lagoon-zanzibar-snorkeling-guide , https://www.expedia.co.uk/things-to-do/zanzibar-blue-lagoon-snorkelling-half-day-tour.a48221590.activity-details

Cultural and historical
- Stone Town and spice farm: https://www.expertafrica.com/zanzibar/excursions/spice-farm-tour , https://gowithguide.com/tanzania/tour/zanzibar-zanzibar-spice-farm-stone-town-cultural-walking-tour-24466 , https://www.byfood.com/experiences/private-stone-town-and-zanzibar-spice-tour-38229
- Cooking class: https://www.byfood.com/experiences/traditional-zanzibar-cooking-class-including-spice-tour-2282 , https://www.expedia.com/things-to-do/zanzibar-walking-spice-farm-with-local-cooking-class.a50314971.activity-details
- Jambiani: https://expertafrica.com/zanzibar/excursions/jambiani-village-tour , https://www.nomadotravel.app/en/attractions/jambiani-seaweed-farm

Nature and wildlife
- Jozani: https://www.headout.com/outdoor-activities/from-zanzibar-jozani-forest-red-colobus-monkey-sanctuary-guided-tour-e-58465/ , https://safarifind.com/ar/destinations/jozani-chwaka-bay-national-park , https://www.easytravel.co.tz/tours/jozani-forest-tour/
- Salaam Cave: https://www.headout.com/outdoor-activities/from-zanzibar-kizimkazi-sea-turtle-swim-at-salaam-cave-tour-with-hotel-transfers-e-62080/
- Mangroves (Uzi): https://www.expedia.co.nz/things-to-do/zanzibar-uzi-island-mangrove-kayak-tour-with-guide.a52174701.activity-details , https://www.expedia.com/things-to-do/uzi-island-eco-kayak-adventure.a50716550.activity-details

Beach and leisure
- The Rock: https://www.atlasobscura.com/places/the-rock-zanzibar , https://www.lonelyplanet.com/pois/1501104 , https://www.holidify.com/places/zanzibar/the-rock-restaurant-zanzibar-sightseeing-1270329.html , https://www.nomadotravel.app/en/attractions/the-rock-restaurant
- Sunset cruises: https://www.expedia.com/things-to-do/sunset-cruise-at-nungwi.a48272180.activity-details

Adventure
- Quad bike: https://www.civitatis.com/en/zanzibar/quad-tour , https://www.tui.co.uk/things-to-do/zanzibar/zanzibar-quad-bike-tour-2-501066/
- Horse riding: https://www.expedia.com/things-to-do/zanzibar-private-horseback-riding.a47752410.activity-details , https://www.excursionmania.com/zanzibar-horse-riding-tour-nungwi-beach-sunset-rides-e5823
- Jet ski: https://theabroadguide.com/zanzibar-jet-ski-rental-at-nungwi-or-kendwa-beach/ , https://www.expedia.ie/things-to-do/kendwa-jet-ski-experience.a47671627.activity-details
- Scuba: https://www.nomadotravel.app/en/guides/zanzibar-diving-guide , https://travel.padi.com/dive-course/zanzibar/padi-discover-scuba-diving-16966
- Kitesurfing: https://www.ikointl.com/school/tanzania/paje/zanzibar-kite-paradise , https://www.ikointl.com/school/tanzania/paje/kite-centre-zanzibar
- Parasailing: https://www.headout.com/outdoor-activities/zanzibar-parasailing-e-56990/ , https://www.expedia.com/things-to-do/parasailing-experience-with-instructor.a4732756.activity-details

Most sources are reseller or operator listings, so their figures vary and may be out of date. Treat every fee and time above as something to check with suppliers, not as fact.
