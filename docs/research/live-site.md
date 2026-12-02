# Live site research: wisetravelafrica.com

Retrieved 2026-12-03. Every fact below was found on the live site; the source URL is given for each section. Prices are in USD and come from the WooCommerce Store API (`/tix/wp-json/wc/store/v1/products`), which matches the prices on the category pages.

## 0. How the site is built

- The site has two WordPress installs:
  - **Root** `https://wisetravelafrica.com/` uses the Twenty Twenty-Four block theme and Slider Revolution. It holds the home page and a copy of the Cancellation & Refund Policy.
  - **`/tix/`** `https://wisetravelafrica.com/tix/` uses the Flatsome theme (flatsome-child) with WooCommerce. It holds the shop, about, contact, FAQ, stays, dining and other content.
- The server runs Mod_Security. It returns **HTTP 406** to plain `curl` requests. Requests with full browser headers (User-Agent, Accept, Accept-Language) return 200.
- All pages loaded once those headers were sent. **No page failed** except Instagram (see Socials).
- The footer says: "Technology and digital marketing services provided by Four Side Solutions FZC."

## 1. Identity

| Item | Value | Source |
|---|---|---|
| Official name | **Wise Travel Africa** (also shortened to "WTA" across the site). The name "WiseAfrica Travel & Tours" does **not** appear anywhere. | all pages; footer "© 2026 Wise Travel Africa. All rights reserved." |
| Site name / tagline | "Wise Travel Africa - Zanzibar Tours & Tanzania Safaris" (og:site_name). The footer heading reads "Zanzibar Tours & Tanzania Safaris". | https://wisetravelafrica.com/ , https://wisetravelafrica.com/cancellation-and-refund-policy/ |
| Secondary slogan | "Memories don't live like people do…travel wisely." | https://wisetravelafrica.com/tix/services/ |
| Sub-brand slogan | "Explore more. Carry less." (Bag-Free Zanzibar / Hanaia House) | https://wisetravelafrica.com/tix/bag-free-zanzibar/ |
| Home title / meta | "Zanzibar Travel, Transfers & Experiences \| Wise Travel Africa". Meta description: "Discover Zanzibar with Wise Travel Africa. Explore island tours, airport transfers, luggage storage, local dining and places to stay in Stone Town and beyond." | https://wisetravelafrica.com/ |
| Home intro copy | "Welcome to Wise Travel Africa, your gateway to unforgettable adventures in Tanzania and Zanzibar. We specialize in tailor-made safaris, beach escapes, and cultural experiences. Let us help you explore the best of Africa with expert guidance and exceptional service." | https://wisetravelafrica.com/ |
| Guides shown on home | "Meet Our Guides": Yohannes, Edna, Agnes | https://wisetravelafrica.com/ |
| Swahili greetings used in sliders | "Asante Sana", "Habari", "Karibu Sana" | https://wisetravelafrica.com/ |

### Logo

The logo is a lion head in a circle, drawn with tribal-style swirls in its mane. It comes in navy and gold.

- Main navy/gold logo with a transparent background, used in the /tix header and favicon:
  - https://wisetravelafrica.com/tix/wp-content/uploads/2026/11/Wise-Travel-Africa-Lion-Blue-Yellow-Transparent-800x800.png
  - Other sizes: `-280x280`, `-200x200`, `-100x100`
- Root site:
  - Favicon, navy/gold: https://wisetravelafrica.com/wp-content/uploads/2026/11/Lion-logo-candidate-7251-300x300.png (also `-100x100`)
  - White, 1024px, used on the home hero: https://wisetravelafrica.com/wp-content/uploads/2026/11/Lion-logo-candidate-7250.png
  - The alt text reads "Wise Travel Africa lion brand logo". The file names say "candidate", so the logo may not be final.

### Colours

- **Logo** (sampled from the PNG pixels): navy **#011656**, gold **#FCC301**.
- **Custom site CSS** (inline styles `wta-insider-style`, `wta-hanaia-welcome-style` and `wta-slider-card-mobile-*` on /tix and home):
  - navy #062A46, #052B43, #132C3D
  - gold #F7C457, #F3BD56, #FFDC89
  - teal #057D80, #0F6D71
- **WhatsApp / CTA greens:** #128C45, #1EAE55, #168944. The Bag-Free/taxi UI uses #247353 and #214D39.
- **Theme defaults (not brand colours):** Flatsome's `--fs-color-primary: #446084` and `--fs-color-secondary: #C05530` are unmodified theme defaults.
- Source: https://wisetravelafrica.com/tix/about-us/ and https://wisetravelafrica.com/ (inline CSS)

### Fonts

- **/tix (Flatsome custom-css):**
  - body, nav and headings: `Lato, sans-serif`
  - `.alt-font`: `"Dancing Script"`
  - Jost is also loaded from Google Fonts.
- **Root home:**
  - Inter (theme.json preset)
  - Google Fonts: Roboto, Urbanist (400/700/800) and Meow Script
  - Slider: ABeeZee
  - Some override blocks use Arial

There is no single consistent type system across the two installs.

## 2. Contact details

| Item | Value | Source |
|---|---|---|
| Phone (U.S. toll-free callback line, voicemail available) | **+1 888 359 1510**. The site says: "For callers in the United States and Canada. International travellers can reach us through WhatsApp or email." | https://wisetravelafrica.com/tix/contact-us/ |
| Main WhatsApp | +1 888 359 1510, `https://wa.me/18883591510` (pre-filled text: "Hi, I'm interested in your services") | home, contact |
| Main email | **buzz@wisetravelafrica.com** (header, footer, contact, FAQ) | home, contact |
| Other email | info@wisetravelafrica.com, listed on the About page and in the Cancellation Policy | https://wisetravelafrica.com/tix/about-us/ |
| Hanaia House / luggage | daybag@wisetravelafrica.com, WhatsApp **+255 776 266 056** | contact, FAQ, bag-free |
| Transport / taxi coordinator ("Eddie") | WhatsApp **+255 779 503 747** ("Message Eddie on WhatsApp") | https://wisetravelafrica.com/tix/bag-free-zanzibar/ |
| Location | "Location: Zanzibar & Arusha, Tanzania". The About page also says "Based in the heart of Tanzania". **No street address and no P.O. Box were found.** | https://wisetravelafrica.com/tix/about-us/ |
| Hanaia House (partner site in Stone Town) | Google Maps link: https://maps.app.goo.gl/opkfR6H7zLpKKp8X7 | bag-free |
| Office hours | **Not found.** Bag-Free time slots are listed in EAT (Zanzibar time). "Standard service bookings accepted daily". The Services page lists "24/7 Service". | bag-free, services |

Data issues on the live site:

- The Bag-Free form's privacy line shows the email as `daybag@wiseafricatravel.com`, with the words in the domain swapped. This looks like a typo.
- The two installs advertise different hotel discounts: the root banner says "Save 7%" and the /tix banner says "Save 10%".

## 3. Social links

- Instagram: https://www.instagram.com/wiseonetravels/ (@wiseonetravels). This is the only social profile the site links to.
  - The profile returned only Instagram's login shell, so no bio or follower data could be read.
- WhatsApp: https://wa.me/18883591510
- No Facebook, TikTok, YouTube channel, TripAdvisor listing, X or LinkedIn profile for the company is linked.
  - The YouTube embeds and the TripAdvisor link that do appear belong to third parties (a restaurant and video content).
  - The X links are share buttons only.

## 4. About us (summary)

Source: https://wisetravelafrica.com/tix/about-us/

- The company describes itself as **locally owned and operated**, "Based in the heart of Tanzania", with a passion for sharing East Africa.
- Examples of trips it crafts: Zanzibar beaches, Kilimanjaro summit treks, and the Serengeti Great Migration. It describes these as "personalized experiences designed to inspire, educate, and connect".
- **Why Choose Us:**
  - Local Expertise: the team is Tanzanian.
  - Tailor-Made Itineraries: from luxury escapes to adventurous safaris.
  - Responsible Tourism: community support and eco-friendly travel.
  - Trusted by Travelers Worldwide: guests from Europe, the Middle East, North America and beyond; "reliable service, fast communication".
- **What We Offer:**
  - Zanzibar Beach Holidays
  - Tanzania Wildlife Safaris
  - Kilimanjaro & Mount Meru Treks
  - Cultural & Historical Tours
  - Corporate & Group Travel
  - Honeymoon & Romantic Getaways
- The About page says: "We handle everything — from airport transfers and accommodations to permits and private guides."
- **Mission:** "To offer meaningful and memorable African travel experiences, built on trust, transparency, and local knowledge — while creating sustainable opportunities for our communities."
- The policy page calls the company "a comprehensive travel platform based in Tanzania". Its offerings include hotel bookings, restaurant reservations, transport, guided tours and curated experiences.
- Several product descriptions add a business-model note: tours are "Managed by Wise Travel Africa and fulfilled through a selected local travel partner". The Safari Blue product says WTA "allocates each booking to a travel agency within our local partner network".

## 5. Product categories and products

The category list comes from `/tix/wp-json/wc/store/v1/products/categories`, and the base URL is `https://wisetravelafrica.com/tix/product-category/`.

| Category | Slug | Count | Parent |
|---|---|---|---|
| National Parks | national-parks | 18 | — |
| Zanzibar Tours | zanzibar-tours | 29 | — |
| ↳ Menai Bay Ocean Experiences | zanzibar-tours/menai-bay-ocean-experiences | 6 | Zanzibar Tours |
| ↳ Nakupenda Sandbank Experiences | zanzibar-tours/nakupenda-sandbank-experiences | 6 | Zanzibar Tours |
| ↳ Prison Island Experiences | zanzibar-tours/prison-island-experiences | 6 | Zanzibar Tours |
| Luxury Hotel | luxury-hotel | 6 | — |
| Stays & Rooms | stays-rooms | 1 | — |
| Uncategorized | uncategorized | 1 | — |

Notes on the product data:

- There are 55 published products in total.
- One is a test item, "Pesapal Payment Test — $1" (no category). It should not be carried into the new site.
- All products are WooCommerce "simple" products, and all are in stock.
- Product URLs follow the pattern `https://wisetravelafrica.com/tix/product/<slug>/`.

### 5.1 National Parks (18)

Source: https://wisetravelafrica.com/tix/product-category/national-parks/

- The category page loaded and shows "Showing 1–10 of 18 results".
- No price unit is stated on these products.
- Most say flights are included; Rubondo says "Flights arranged separately".

| Product | Price (USD) | Slug | Highlights from the listing |
|---|---|---|---|
| Serengeti National Park | 590 | serengeti-national-park | Great Migration; round-trip flights; game drives and park fees included |
| Kilimanjaro National Park | 610 | kilimanjaro-national-park | Round-trip flights; nature walk or short hike option |
| Ngorongoro Crater (Ngorongoro Conservation Area) | 550 | ngorongoro-crater-ngorongoro-conservation-area | Flights; guided crater tour; Big Five |
| Gombe Stream National Park | 520 | gombe-stream-national-park | Flights; guided chimp trekking |
| Mahale Mountains National Park | 495 | mahale-mountains-national-park | Flights; chimpanzees, Lake Tanganyika |
| Mikumi National Park | 480 | mikumi-national-park | Flights; good for first-time visitors |
| Arusha National Park | 450 | arusha-national-park | Flights; canoe and walking safaris; Mt Meru views |
| Selous Game Reserve (Nyerere National Park) | 450 | selous-game-reserve-nyerere-national-park | Flights; boat and walking safaris |
| Ruaha National Park | 430 | ruaha-national-park | Flights; elephants and predators |
| Tarangire National Park | 430 | tarangire-national-park | Round-trip flights; full-day game drive |
| Lake Manyara National Park | 400 | lake-manyara-national-park | Flights; tree-climbing lions, flamingos |
| Katavi National Park | 365 | katavi-national-park | Flights; remote, high predator density |
| Nyerere National Park | 355 | nyerere-national-park | Flights; "Africa's largest wildlife sanctuary" |
| Udzungwa Mountains National Park | 350 | udzungwa-mountains-national-park | Flights; waterfalls, primates |
| Saadani National Park | 350 | saadani-national-park | Flights; "where the bush meets the beach" |
| Rubondo Island National Park | 320 | rubondo-island-national-park | **Flights arranged separately**; Lake Victoria, chimps, birding |
| Kitulo National Park | 295 | kitulo-national-park | Flights; "The Garden of God", wildflowers |
| Mkomazi National Park | 270 | mkomazi-national-park | Flights; Rhino Sanctuary |

### 5.2 Zanzibar Tours (29)

Source: https://wisetravelafrica.com/tix/product-category/zanzibar-tours/ (loaded OK).

Most day tours carry this booking notice: "Please book at least 2 hours before your tour start time (Zanzibar local time)."

**Stand-alone tours**

| Product | Price (USD) | Slug | Notes / inclusions from the listing |
|---|---|---|---|
| Scuba Diving Trips | 127 | scuba-diving-trips | Dive equipment, certified instructors, boat transfers, safety support |
| Deep Sea Fishing | 103 | deep-sea-fishing | "Contact WTA to confirm itinerary…" |
| Horseback Riding in Nungwi | 70 | horseback-riding-in-nungwi | Guide/instructor, safety gear, water |
| Jozani Forest Tour | 57 | jozani-forest-tour | Guided walk, Jozani Chwaka Bay NP entry fee, hotel pickup/drop-off |
| Mnemba Atoll Snorkeling | 52 | safari-blue-tour (the slug does not match the product name) | Boat transfer, snorkel gear, guide, refreshments and fruit |
| Kuza Cave Tour | 42 | kuza-cave-tour | Itinerary to be confirmed with WTA |
| Spice Farm Tour | 25 | spice-farm-tour | Guided walk, spice tasting, hotel pickup/drop-off |
| Baraka Natural Aquarium | 20 | baraka-natural-aquarium | Entrance fee only; green sea turtles |
| Stone Town Tour | 18 | stone-town-tour | Guide, walking tour, hotel pickup/drop-off, entry fees to main attractions. The product page says to "contact WTA for a confirmed child quote" |
| Local Market Tour | 18 | local-market-tour | Guide, market walk, hotel pickup/drop-off |
| Sunset Dhow Cruise | 18 | sunset-dhow-cruise-2 | Traditional dhow, refreshments, live local music |

**Menai Bay Ocean Experiences.** Prices are "per adult, indicative starting price". All start near Fumba.

| Product | Price | Duration | Slug |
|---|---|---|---|
| Safari Blue — Zanzibar Ocean Discovery (hub/full day) | 103 | — | safari-blue |
| Safari Blue — Zanzibar Seafood Island Lunch | 72 | 5–7 h | menai-coastal-table |
| Menai Kwale Shores — Zanzibar Sandbank & Island Escape | 62 | 5–6 h | menai-kwale-shores |
| Menai Hidden Lagoon — Zanzibar Mangrove Swimming | 58 | 4–5 h | menai-hidden-lagoon |
| Menai Reef Palette — Zanzibar Guided Snorkeling | 56 | 4–5 h | menai-reef-palette |
| Menai Dhow Trails — Zanzibar Traditional Sailing Excursion | 49 | 4–5 h | menai-dhow-trails |

**Nakupenda Sandbank Experiences.** Prices are "per adult, indicative starting price". All start in Stone Town.

| Product | Price | Duration | Slug |
|---|---|---|---|
| Nakupenda Private Horizon — Sandbank Boat Charter | 95 | 3–5 h | nakupenda-private-horizon |
| Nakupenda Full Circle — Zanzibar Sandbank Discovery (hub) | 51 | — | nakupenda-sandbank-tour-2 |
| Nakupenda Ocean Table — Sandbank Seafood Picnic | 49 | 4–5 h | nakupenda-ocean-table |
| Nakupenda Golden Lens — Sandbank Photo Cruise | 44 | 3–4 h | nakupenda-golden-lens |
| Nakupenda Coral Windows — Sandbank Snorkeling | 42 | 3–4 h | nakupenda-coral-windows |
| Nakupenda Tidal Blue — Sandbank Swimming | 35 | 2.5–4 h | nakupenda-tidal-blue-swim |

**Prison Island (Changuu) Experiences.** Prices are "per person" ("USD/adult" on the hub). All depart from Stone Town harbour.

| Product | Price | Duration | Slug |
|---|---|---|---|
| Changuu Complete Voyage — Prison Island Discovery Tour (hub) | 75 | — | prison-island-tour |
| Changuu Blue Edge Reef — Snorkeling Adventure | 59 | 3–4 h | changuu-blue-edge-reef |
| Changuu Wild Frames Trail — Wildlife Photo Walk | 49 | 2.5–3 h | changuu-wild-frames-trail |
| Changuu Sands & Swim — Beach Escape | 45 | 3 h | changuu-sands-and-swim |
| Changuu Time Capsule Walk — Heritage Tour | 45 | 2.5–3 h | changuu-time-capsule-walk |
| Changuu Giants & Stories — Tortoise Experience | 45 | 2.5–3 h | changuu-giants-and-stories |

### 5.3 Luxury Hotel (6)

- The site says: "Prices are approximate and may vary based on booking dates and availability."
- No unit is stated, but the prices are presumably nightly.

| Product | Price (USD) | Slug |
|---|---|---|
| Park Hyatt Zanzibar | 420 | park-hyatt-zanzibar |
| TUI BLUE Bahari Zanzibar | 258 | tui-blue-bahari-zanzibar |
| Melia Zanzibar | 230 | melia-zanzibar |
| Konokono Beach Resort and Isaraya Over Water Villa | 184 | konokono-beach-resort-and-isaraya-over-water-villa |
| LUX Marijani Zanzibar | 154 | lux-marijani-zanzibar |
| Fruit & Spice Wellness Resort Zanzibar | 130 | 5-fruit-spice-wellness-resort-zanzibar |

### 5.4 Stays & Rooms (1)

- **Hanaia House Room** — USD 42 (`hanaia-house-room`). The product page reads: "Nightly rates start at TZS 110,932 (approximately US$41.95)."
- A site-wide pop-up separately advertises "Book a room · $50/day".

## 6. Other services

**Bag-Free Zanzibar / Hanaia House** (Stone Town). Source: https://wisetravelafrica.com/tix/bag-free-zanzibar/

- **Luggage collection to Hanaia House, by zone.** The price includes the first 2 bags and same-day storage; extra bags cost the zone rate plus $3. Up to 30 bags can be booked online.

  | Zone | Price |
  |---|---|
  | Stone Town | $10 |
  | Airport area / Mbweni / Bububu | $15 |
  | Fumba / Chwaka / Uroa | $20 |
  | Kiwengwa / Pongwe / Bwejuu | $25 |
  | Paje / Jambiani / Matemwe | $30 |
  | Nungwi / Kendwa / Michamvi / distant Unguja | $35 |

- **Bags-only transfer between addresses on Unguja:** US$5–$15 per bag, one way.
- **Storage and rooms:**

  | Service | Price |
  |---|---|
  | Bag storage | $3/bag/day |
  | Shower & refresh | $10 |
  | Day room, 3 h | $25 |
  | Day room, 4 h | $30 |
  | Day room, 6 h | $40 |
  | Overnight | $50 ("current rate, subject to change") |

- **Dar es Salaam luggage delivery:** by quote only, with at least 48 h notice and no delivery-time guarantee.
- **Process:**
  1. The customer pays online.
  2. A reference is emailed.
  3. Staff photograph and label each bag.
  4. On collection, staff verify the customer's contact details and compare the bag photos.
- **Notes on the page:** "Airport transfers separate". "Standard service bookings accepted daily".

**Airport and ferry taxi transfers.** Source: the same page, reached through `?service=taxi#wta-choice-transfer`.

- The service is described as "Standard private car fares in USD". The coordinator is Eddie (WhatsApp +255 779 503 747).
- A fare is quoted instead of a fixed price when any of these apply: more than 4 passengers, more than 3 bags, a night trip (22:00–05:00), meet-and-assist, or a resident customer.
- The form pays by deposit plus balance, and the fare is calculated server-side.
- Published rates in USD:

  | Area | To airport | To / from ferry | Airport pickup |
  |---|---|---|---|
  | Stone Town | 15 | 10 | 20 |
  | Fumba | 35 | 35 | 45 |
  | Paje | 45 | 45 | 60 |
  | Jambiani | 50 | 50 | 75 |
  | Kiwengwa | 45 | 45 | 60 |
  | Matemwe | 45 | 45 | 70 |
  | Nungwi / Kendwa | 55 | 55 | 75 |
  | Mtoni / Kibweni | — | — | 25 |
  | Bububu | — | — | 30 |
  | H. Matata Mangrove | — | — | 40 |
  | Tunguu | — | — | 40 |
  | Manga Pwani / Sea Cliff | — | — | 50 |
  | Chwaka / Uroa | — | — | 50 |
  | Unguja Ukuu | — | — | 50 |
  | Jozani | — | — | 50 |
  | Mkokotoni | — | — | 60 |
  | Pongwe | — | — | 60 |
  | Pwani Mchangani | — | — | 65 |
  | Bwejuu | — | — | 65 |
  | Dongwe | — | — | 75 |
  | Kizimkazi | — | — | 75 |
  | Michamvi / Pingwe | — | — | 80 |
  | Makunduchi | — | — | 80 |
  | Chukwani | "Ask Eddie" | "Ask Eddie" | "Ask Eddie" |

  A dash means the cell shows "Ask Eddie" (no fixed published fare).

**Services list.** Source: https://wisetravelafrica.com/tix/services/

- Services: Zanzibar & Africa Tours, Hotel Reservation, Car Pick up & Drop off, Travel Guides, Tour guides & Tour operating, Air Ticketing.
- Marketing line on the page: "First Class Flights / 5-Star Accommodations / Latest Model Vehicles / 80 Tour Beach Destinations / 24/7 Service Handpicked Hotels".
- **Car hire / self-drive rental is not offered anywhere.** Only "Car Pick up & Drop off" and taxi transfers are listed.

**Kilimanjaro**

- About lists "Kilimanjaro & Mount Meru Treks".
- The only Kilimanjaro product is "Kilimanjaro National Park" at $610 (nature walk or short hike plus flights).
- **No summit-trek product, route list or trek pricing was found.**

**Stays (editorial listings, no prices).** Sources: https://wisetravelafrica.com/tix/stays/ and its sub-pages.

- **Luxury Villas:** Tulia, Kilindi, Ycona, The Z Hotel, Aiyana, The Residence, RoRi, Jua Retreat, Essque Zalu, Zanzibar White Sand
- **Boutique:** The Neela, Upendo House, Fundu Lagoon, Emerson on Hurumzi, Park Hyatt
- **Safari Lodges:** Chem Chem, Singita Faru Faru, andBeyond Ngorongoro Crater, Mwiba, Four Seasons, Greystoke Mahale
- **Other pages:** Beach Resorts; Hostels & Backpackers; Stays by Region
- **Discount:** "Save 7%/10% on hotel rooms… Ask Wise Travel Africa for your discounted room rate."

**Other content and editorial pages**

- **Dining guide "Taste Zanzibar":** https://wisetravelafrica.com/tix/taste-zanzibar-dining-culinary-experiences/. Its categories are Cultural Dining, Iconic & Fine Dining, 24-Hour & Late Night, Street Food & Local Favorites, Rooftops & Sunset Dining, Beach Clubs & Brunch, Vegetarian & Vegan, and Cooking Classes & Spices.
- **"Explore Zanzibar" hub and "Top 100 Things to Do":** https://wisetravelafrica.com/tix/ and https://wisetravelafrica.com/tix/zanzibar-top-100-things-to-do/
- **Events:** Kendwa Rocks Full Moon Party 2026, a Zanzibar Events & Nightlife calendar, and "Just Opened This Week" restaurants
- **Other pages:** "Places Near Me" (`/tix/near-me/`); "WTA Insider" free newsletter/membership (`/tix/wta-insider/`); "Beyond" (members-only); "Share Your Zanzibar Photos"
- **Topic guides:** water adventures, culture & food, wildlife, adventure activities, beaches, day-trip combinations
- **Booking and account pages:** Book a Tour (`/tix/book-a-tour/`), Track your order (`/tix/track-order/`), My account

## 7. Booking, payment and cancellation policies

### Cancellation & Refund Policy

Sources:

- https://wisetravelafrica.com/cancellation-and-refund-policy/
- https://wisetravelafrica.com/tix/my-account-2/cancellation-and-refund-policy/

The two pages have identical text. The policy is titled "SALE AND REFUND POLICY" and its stated effective date is 5/5/24.

- **Scope:** all products and services, including hotels, restaurant reservations, transport, guided tours and curated experiences.
- **Deposit:** a minimum **30% deposit** secures most bookings. Some third-party services require full upfront payment, as shown at checkout.
- **Final payment:** due **14 days before the service date** unless stated otherwise.
- **Accepted payment methods:** credit/debit cards, M-Pesa, bank transfers and PayPal.
- **Cancellation refunds:**

  | When the booking is cancelled | Refund |
  |---|---|
  | 30 or more days before | Full refund minus a 10% processing fee |
  | 15–29 days before | 50% |
  | 14 days or less before | No refund unless noted otherwise |

- **Hotels, flights and third parties:** partner policies apply and are disclosed at booking. Non-refundable items are marked.
- **No-shows:** no refund.
- **If WTA or a partner cancels:** the customer gets a full refund or a reschedule.
- **Modifications:** must be requested at least **7 days** before the service date and may incur fees.
- **Refund timing:** within **7–14 business days**. Transaction and currency-conversion fees are non-refundable.
- **Governing law:** United Republic of Tanzania.
- **Contact named in the policy:** info@wisetravelafrica.com, +1 888 359 1510.

### Payments as shown on the site

Sources: site footer, product pages, and https://wisetravelafrica.com/tix/faq/

- The footer reads: "Local payments: M-Pesa and mobile money through Pesapal. Cards accepted; Google Pay and Link shown when eligible."
- Footer badges: Visa, PayPal, Stripe, MasterCard, Cash On Delivery.
- **Gateways seen:** Pesapal and Stripe (Link, Google Pay).

### FAQ points

Source: https://wisetravelafrica.com/tix/faq/

- **How to book:** use the booking or enquiry option on the chosen page. Enquiry-only services need an availability check and confirmation from the team.
- **Custom itineraries and private tours:** customers send their dates, group size, interests, locations and budget, and the team confirms a quote.
- **Inclusions:** vary by listing. Flights and airport transfers are included only when expressly stated.
- **"Coming Soon" properties:** cannot be booked.
- **Deposit and pay-later:** depend on the service, and the customer follows the terms shown for that booking.
- **Changes:** customers contact support with their booking reference and review the policy. Partner terms can differ.
- **Before travel:** the FAQ points to the official Tanzania Immigration and eVisa pages and to the Zanzibar inbound insurance portal.

### Other booking rules

- Most day tours must be booked at least **2 hours before** the start time, in Zanzibar local time.
- Children: contact WTA for a confirmed child quote before paying (Stone Town Tour page).
- Menai Bay and Nakupenda prices are "indicative starting prices". They are reconfirmed with the local operator, with tides, mandatory fees and availability taken into account.

## 8. Navigation structure

### Root home: https://wisetravelafrica.com/

The header and slide-out menu contain:

- EXPLORE ZANZIBAR
  - Top 100 Zanzibar Experiences
- TOURS
  - National Parks
  - Safari Blue
  - Prison Island Tour
  - Stone Town Tour
  - Jozani Forest Tour
  - Spice Farm Tour
  - Nakupenda Sandbank Tour
  - Sunset Dhow Cruise
  - Bag Free Zanzibar
- STAYS
  - Luxury Villas
  - Boutique Hotels
  - Luxury Safari Lodges
  - Beach Resorts
  - Hostels & Backpackers
  - Hanaia House Day Rooms
- DINING
- ABOUT US
- FAQ
- CONTACT (shown with the email, phone and "Chat With Us on WhatsApp")

The policy page on the root install uses a simpler header: Explore Zanzibar · Tours · Stays · Dining · About Us · Contact, plus Search and Cart. Its footer "Information" links are About Us, FAQ, Contact, and Cancellation & Refund Policy.

### /tix (Flatsome) header

Source: for example https://wisetravelafrica.com/tix/about-us/

- HOME
- EXPLORE ZANZIBAR
  - Top 100 Zanzibar Experiences
- TOURS
  - PARK TOURS: all 17 parks listed individually
  - Nakupenda Full Circle
  - Bag Free Zanzibar
- STAYS
  - Luxury Villas (10 named)
  - Boutique Hotels (5)
  - Safari Lodges (6)
  - Hanaia House Day Rooms
- DINING (8 categories)
- ABOUT US
- FAQ
- NEAR ME
- CONTACT
- Cart

### Shared elements on /tix

- Top announcement bar: "Save 10% on Zanzibar hotel rooms · Hanaia House — Day-Use Rooms & Bag Drop-Off/Pickup | View Details".
- Shop search filter: All / Luxury Hotel / National Parks / Stays & Rooms / Uncategorized / Zanzibar Tours.
- WTA Insider newsletter block.
- Footer: Get In Touch, the payment note, Instagram, and HOME · NEAR ME · CONTACT.
- A floating "CALL US ON WHATSAPP" button.
- A Hanaia House promotional pop-up.

## 9. Not found / gaps

- Street address or P.O. Box (only "Zanzibar & Arusha, Tanzania").
- Office or business hours.
- Company registration or TALA licence number.
- Social profiles other than Instagram. The Instagram page content could not be read without login.
- Kilimanjaro trek routes and prices. There are also no multi-day safari itineraries; the park products list only a single price each with no duration.
- Self-drive car hire.
- A consistent brand colour or type system across the two WordPress installs.
