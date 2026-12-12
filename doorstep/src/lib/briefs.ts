// What a rep reads before walking in. Researched by web search on 12 December 2026 and written in our own
// words. Ratings and hours change, so the page shows the date and links every source. Contact details and
// hours are from OpenStreetMap. Nothing here says whether a restaurant is on Bilt: we could not check.
export const RESEARCHED = "12 December 2026";

export interface Brief {
  what: string;
  opener: string;
  /** A phrase inside `opener` to highlight. */
  key: string;
  ratings: { site: string; score: number; count: string }[];
  love: string[];
  careful: string[];
  angle: string[];
  when: string;
  hours: string;
  phone?: string;
  site: string;
  ask: string;
  gaps?: string;
  sources: [label: string, url: string][];
}

export const BRIEFS: Record<string, Brief> = {
  dravida: {
    what: "New South Asian diaspora restaurant from chef Aarthi Sampath, with a downstairs bar, Jam and Jaggery.",
    opener: "You opened this year and people already rate you highly. I'd like to put you in front of the neighbors who haven't found you yet.",
    key: "the neighbors who haven't found you yet",
    ratings: [{ site: "Resy", score: 4.7, count: "about 430" }, { site: "OpenTable", score: 4.7, count: "30" }],
    love: ["Oxtail bunny chow", "Trinidadian doubles and shrimp idlis", "A strong write-up in Edible Manhattan"],
    careful: ["One diner found the blue crab ramen curry too salty", "One found the roti only average"],
    angle: ["New in 2026: regulars are still being won", "Dinner only, so early weeknight tables are the thing to fill"],
    when: "Around 3:30pm, before the 4:30 opening",
    hours: "Tue–Sat 4:30–10:30pm, Sun 4:30–10pm, closed Mon",
    site: "https://dravidanyc.com/",
    ask: "Chef Aarthi Sampath or the manager",
    sources: [["Resy", "https://resy.com/cities/new-york-ny/venues/dravida"], ["OpenTable", "https://www.opentable.com/r/dravida-new-york"], ["EV Grieve", "https://evgrieve.com/2026/05/openings-dravida-on-1st-avenue.html"], ["Edible Manhattan", "https://ediblemanhattan.com/restaurants/best-indian-restaurant-manhattan-dravida/"]],
  },
  "kati-thai": {
    what: "Thai on East 14th Street with a late happy hour and a busy delivery trade. Curries and noodles run about $17–20.",
    opener: "Your delivery ratings are excellent. Let's get more of those people sitting down at your tables.",
    key: "sitting down at your tables",
    ratings: [{ site: "Uber Eats", score: 4.8, count: "700+" }, { site: "Yelp", score: 3.9, count: "about 310" }],
    love: ["Pad Thai and curry puffs", "Green curry that regulars call reliably thick", "Thai iced tea"],
    careful: ["Mixed views on the Massaman curry", "A few notes about service and a vegan miscommunication"],
    angle: ["Delivery scores beat dine-in scores: a counter or table offer pulls people in", "Open noon to late, with room for an off-peak reason to visit"],
    when: "Between 2:30 and 4:30pm",
    hours: "Mon–Sat noon–10:30pm, Sun 4–10:30pm",
    phone: "+1 212-533-2046",
    site: "https://katithai.com/",
    ask: "The owner or floor manager",
    sources: [["Yelp", "https://www.yelp.com/biz/kati-thai-cuisine-new-york"], ["Uber Eats", "https://www.ubereats.com/store/kati-thai-restaurant-gramercy/41x1rxwGTlKOktYBYcqK0A"], ["Restaurant site", "https://katithai.com/"]],
  },
  "sao-mai": {
    what: "Casual, small Vietnamese room on 1st Avenue, known for pho and good value.",
    opener: "Everyone talks about your pho and your prices. That is exactly what gets a neighbor to come back every week.",
    key: "come back every week",
    ratings: [],
    love: ["Saigon-style pho, including a vegan broth", "Summer rolls and spring rolls", "The off-menu banh xeo pancake"],
    careful: ["A few found the broth salty or the chicken weak", "Limited seating means waits"],
    angle: ["Value-driven regulars suit a repeat-visit reward", "Little seating: lead with off-peak visits, not more rush"],
    when: "Between 2:30 and 4:30pm",
    hours: "Daily 11am–10pm",
    phone: "+1 212-358-8880",
    site: "https://saomainyc.com/",
    ask: "The owner",
    gaps: "No star rating turned up in search.",
    sources: [["The Infatuation", "https://www.theinfatuation.com/new-york/reviews/sao-mai"], ["Tripadvisor", "https://www.tripadvisor.com/Restaurant_Review-g60763-d2490909-Reviews-or30-Sao_Mai_Vietnamese_Cuisine-New_York_City_New_York.html"]],
  },
  "kijitora-e14th": {
    what: "Japanese matcha and coffee cafe with onigiri and sandwiches. Small, mostly grab-and-go, no alcohol. Drinks about $3.50–9.",
    opener: "Your matcha lattes are a reason people walk over. I'd like to make you their morning habit.",
    key: "their morning habit",
    ratings: [],
    love: ["Mango and strawberry matcha lattes", "Onigiri under $4", "Pour-over, hojicha and cold brew"],
    careful: ["Some say the onigiri are light on filling", "Very little seating"],
    angle: ["Small, frequent tickets: points reward the daily visit", "A counter QR code needs no table service"],
    when: "Mid-morning lull or early afternoon",
    hours: "Not listed. Call or check in person",
    site: "https://www.kijitorabrooklyn.com",
    ask: "The shift lead, then the owner",
    gaps: "No ratings or confirmed hours. Sources are mostly guide sites.",
    sources: [["Corner", "https://www.corner.inc/place/655406"], ["Happy Hour NYC", "https://happy-hour.nyc/bars-restaurants/kijitora"]],
  },
  "five-stuy-cafe": {
    what: "Cafe on the Stuyvesant Oval itself, with a patio: pastries, coffee, smoothies and a kitchen menu.",
    opener: "You're in the middle of thousands of apartments. Let's give residents one more reason to choose you.",
    key: "one more reason to choose you",
    ratings: [{ site: "Restaurant Guru", score: 3.7, count: "419" }, { site: "Yelp", score: 2.8, count: "105" }],
    love: ["Pastries and coffee", "Smoothies", "The patio"],
    careful: ["Ratings are mixed: don't open with reviews", "Complaints about wrong orders and counter service", "Some delivery prices look high"],
    angle: ["Best location on this list for residents", "A reward gives a neutral or lapsed neighbor a reason to return"],
    when: "Between 2 and 4pm",
    hours: "Mon–Fri 7am–9pm, weekends 8am–9pm (other sites disagree)",
    phone: "+1 212-614-5843",
    site: "http://places.singleplatform.com/five-stuy-cafe/menu",
    ask: "The manager on duty",
    sources: [["Yelp", "https://www.yelp.com/biz/five-stuy-cafe-new-york"], ["Restaurant Guru", "https://restaurantguru.com/Five-Stuy-Cafe-New-York"], ["Yellow Pages", "https://www.yellowpages.com/new-york-ny/mip/five-stuy-cafe-527949241"]],
  },
  "tal-bagels": {
    what: "Bagel shop on 1st Avenue, open early to late afternoon. Known for lox, bialys and babka.",
    opener: "You have the morning rush. A reward is how you keep it yours when there's another bagel two blocks away.",
    key: "keep it yours",
    ratings: [{ site: "Restaurant Guru", score: 4.8, count: "301" }],
    love: ["Lox and Nova on bagels or bialys", "Everything bagel", "Chocolate babka"],
    careful: ["Some delivery orders were inconsistent", "Ordering can feel busy and confusing"],
    angle: ["High frequency, small tickets: ideal for habit-building", "Keep it fast: nothing that slows the line"],
    when: "After 1pm, never during the morning rush",
    hours: "Daily 6am–5pm",
    phone: "+1 212-753-9080",
    site: "https://www.talbagelsny.com",
    ask: "The owner or counter manager",
    gaps: "Several review pages mix in other Tal Bagels branches.",
    sources: [["Restaurant Guru", "https://restaurantguru.com/Tal-Bagels-New-York-3"], ["Restaurantji", "https://www.restaurantji.com/ny/new-york/tal-bagels-/"]],
  },
  franks: {
    what: "Long-standing neighborhood Italian with a pizza counter up front and a dining room in back.",
    opener: "Your back room is a neighborhood secret. Let's fill it on a Tuesday.",
    key: "fill it on a Tuesday",
    ratings: [{ site: "Tripadvisor", score: 4.3, count: "35" }, { site: "OpenTable", score: 3.9, count: "16" }, { site: "Yelp", score: 3.4, count: "213" }],
    love: ["The pizza", "Chicken Marsala and Francese", "The bread"],
    careful: ["Some complaints about slow service and higher prices", "Many reviews are several years old"],
    angle: ["Two businesses in one: counter and dining room", "Open all day, so quiet afternoons and weeknights are the target"],
    when: "Between 2:30 and 4:30pm",
    hours: "Daily 11:30am–10pm",
    phone: "+1 212-677-7140",
    site: "https://frankstrattoriaonfirst.com",
    ask: "The owner",
    sources: [["Yelp", "https://www.yelp.com/biz/franks-trattoria-new-york"], ["OpenTable", "https://www.opentable.com/r/franks-trattoria-new-york"], ["Tripadvisor", "https://www.tripadvisor.com/Restaurant_Review-g60763-d533219-Reviews-Frank_s_Trattoria-New_York_City_New_York.html"]],
  },
  hearth: {
    what: "Chef Marco Canora's East Village restaurant: Italian-leaning American cooking at $50 and over.",
    opener: "Your food scores are superb. Points give a guest who hesitates on price a reason to say yes.",
    key: "a reason to say yes",
    ratings: [{ site: "OpenTable", score: 4.5, count: "about 3,100" }, { site: "Tripadvisor", score: 4.2, count: "299" }, { site: "Yelp", score: 3.8, count: "about 880" }],
    love: ["Food and service", "Pizzoccheri and ribollita", "A long-established name"],
    careful: ["Value is its weakest score: never say discount", "Some call portions small for the price"],
    angle: ["A reward adds value without cutting a price", "Higher checks mean more points per visit for members"],
    when: "Between 3 and 4:30pm",
    hours: "Lunch daily from 11 or 11:30am to 3pm, dinner from 5pm",
    phone: "+1 646-602-1300",
    site: "https://www.restauranthearth.com",
    ask: "The general manager",
    sources: [["OpenTable", "https://www.opentable.com/r/hearth"], ["Yelp", "https://www.yelp.com/biz/hearth-new-york"], ["Tripadvisor", "https://www.tripadvisor.com/Restaurant_Review-g60763-d457149-Reviews-Hearth-New_York_City_New_York.html"]],
  },
  "motorino-pizza": {
    what: "Well-known Neapolitan pizzeria on East 12th Street. A Margherita is about $22.",
    opener: "People used to line up for you, and the pizza still earns it. Let's bring the neighbors back on weeknights.",
    key: "back on weeknights",
    ratings: [],
    love: ["The crust and the ingredients", "Brussels sprout pizza", "Tiramisu"],
    careful: ["Some report uneven pies", "Noise and crowding", "Don't bring up the old lines"],
    angle: ["Over 1,100 Yelp reviews: known, so the goal is repeat visits", "Opens at 4pm Monday to Thursday: early tables are open ground"],
    when: "Around 3:30pm Monday to Thursday",
    hours: "Mon–Thu 4–10:30pm, Fri–Sun noon–10:30pm",
    phone: "+1 212-777-2644",
    site: "https://www.motorinony.com/location/east-village/",
    ask: "The manager",
    gaps: "No current star rating turned up in search.",
    sources: [["Yelp", "https://www.yelp.com/biz/motorino-new-york-4"], ["Tripadvisor", "https://www.tripadvisor.com/Restaurant_Review-g60763-d1563785-Reviews-Motorino_Pizza-New_York_City_New_York.html"]],
  },
  langeletto: {
    what: "Italian on 2nd Avenue with handmade pasta and seafood, suited to special occasions.",
    opener: "Guests remember your service and your pasta. Let's turn a special-occasion visit into a monthly one.",
    key: "a monthly one",
    ratings: [{ site: "Restaurant Guru", score: 4.6, count: "370" }, { site: "Tripadvisor", score: 4.3, count: "4" }],
    love: ["Lobster ravioli and carbonara", "Lamb shank and seafood risotto", "Attentive service"],
    careful: ["Some found small plates small for the price", "Occasional slow dishes"],
    angle: ["Occasion dining: points give a reason to return sooner", "Weekday dinner only, so early seatings matter"],
    when: "Around 3:30pm on a weekday",
    hours: "Mon–Fri 4:30–10pm, weekends 11:30am–10pm",
    phone: "+1 212-253-9600",
    site: "https://langeletto.com",
    ask: "The owner or manager",
    sources: [["Restaurant Guru", "https://restaurantguru.com/LAngeletto-New-York"], ["DoorDash", "https://www.doordash.com/store/l'angeletto-new-york-1769965/"]],
  },
  "au-zaatar": {
    what: "Lively Lebanese spot on Avenue A, famous online for its tableside shawarma towers.",
    opener: "The city comes to you for the shawarma tower. I'd like the people next door to come just as often.",
    key: "the people next door",
    ratings: [{ site: "Yelp", score: 4.2, count: "about 1,900" }, { site: "OpenTable", score: 4.4, count: "not shown" }, { site: "Restaurantji", score: 4.4, count: "981" }],
    love: ["Shawarma and the grilled mix", "Labne, hummus and baba ghanoush", "Knafeh"],
    careful: ["Waits and service get split reviews", "Some find it a bit expensive"],
    angle: ["Already popular: pitch locals and off-peak hours, not reach", "Open lunch to late, seven days"],
    when: "Between 2:30 and 4:30pm",
    hours: "Daily 11am–11pm",
    phone: "+1 212-254-5660",
    site: "https://auzaatar.com",
    ask: "The general manager",
    sources: [["The Infatuation", "https://www.theinfatuation.com/new-york/reviews/au-zaatar"], ["Yelp", "https://www.yelp.com/biz/au-zaatar-new-york"], ["Restaurantji", "https://www.restaurantji.com/ny/new-york/au-zaatar-/"]],
  },
  johns: {
    what: "Red-sauce Italian that says it has served the East Village since 1908, with a separate vegan menu.",
    opener: "A century of regulars is rare. Let's help the newest neighbors become the next generation of them.",
    key: "the next generation",
    ratings: [{ site: "Restaurant Guru", score: 4.9, count: "4,316" }, { site: "Yelp", score: 3.9, count: "about 960" }],
    love: ["Tuscan ragu", "The vegan menu", "Old-school atmosphere"],
    careful: ["Minor notes on a short wine list", "Respect the history: don't pitch it as modernising"],
    angle: ["Heritage plus new residents: discovery without discounts", "Dinner only: early weeknight seats"],
    when: "Around 3pm, before the 4pm opening",
    hours: "Daily 4–10pm",
    phone: "+1 212-475-9531",
    site: "https://www.johnsof12thstreet.com/",
    ask: "The owner",
    gaps: "The 1908 date is the restaurant's own claim.",
    sources: [["Yelp", "https://www.yelp.com/biz/johns-of-12th-street-new-york-2"], ["Restaurant Guru", "https://restaurantguru.com/Johns-of-12th-Street-New-York"]],
  },
};

/** Bilt and neighborhood facts, the same for every visit. */
export const FACTS: { big: string; text: string; source: [string, string] }[] = [
  { big: "1–3×", text: "bonus points per dollar a member earns when paying with a linked card at a participating restaurant.", source: ["The Points Guy", "https://thepointsguy.com/credit-cards/bilt-dining"] },
  { big: "20,000+", text: "restaurants reported to be in Bilt Dining.", source: ["The Points Guy", "https://thepointsguy.com/credit-cards/bilt-dining"] },
  { big: "11,200+", text: "apartments in Stuyvesant Town and Peter Cooper Village, next door.", source: ["StuyTown", "https://www.stuytown.com/llms.txt"] },
];

export const OBJECTIONS: [question: string, answer: string][] = [
  ["Do I need new hardware?", "Bilt describes its merchant software as connecting to the systems you already use for sales and reservations. Confirm yours is supported."],
  ["Do I have to discount?", "Trade press reports that restaurants aren't asked to redeem points, and choose when to award them."],
  ["What does it cost?", "Bilt lists $495 a month for Neighborhood OS; the $1,500 setup fee is waived through December 31, 2026. We found no published per-order rate, so don't quote one."],
  ["Are my neighbors Bilt members?", "Don't claim it. Blackstone is a Bilt partner and has owned StuyTown, but we could not confirm residents there earn Bilt points."],
];

export const OBJECTION_SOURCES: [string, string][] = [
  ["Restaurant Business", "https://www.restaurantbusinessonline.com/technology/bilt-wants-solve-loyalty-problem-independent-restaurants"],
  ["Restaurant Technology News", "https://restauranttechnologynews.com/2026/03/bilt-doubles-down-on-dining-with-new-orchestration-platform-aimed-at-unifying-the-guest-experience/"],
  ["The Real Deal", "https://therealdeal.com/new-york/2024/02/26/blackstone-ends-rent-stabilization-fight-at-stuy-town/"],
];
