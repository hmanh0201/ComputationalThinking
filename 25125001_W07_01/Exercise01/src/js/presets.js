/**
 * Curated travel samples, phrasebook scenarios, bulk test datasets,
 * and structured destination guides aligned with Lab 07 tutorial scenarios.
 */

export const QUICK_SAMPLES = [
  {
    label: "Vietnamese Review",
    src: "auto",
    dest: "en",
    text: "Khách sạn này rất tuyệt vời! Nhân viên thân thiện và vị trí gần biển.",
  },
  {
    label: "Japanese Inquiry",
    src: "auto",
    dest: "en",
    text: "空港からホテルまでの交通手段は？",
  },
  {
    label: "French Greeting",
    src: "fr",
    dest: "vi",
    text: "Bonjour, nous avons une réservation pour deux personnes ce soir.",
  },
  {
    label: "Dictionary Word",
    src: "en",
    dest: "vi",
    text: "hotel",
  },
];

export const MATRIX_DEFAULT_TARGETS = [
  { code: "vi", name: "Vietnamese", checked: true },
  { code: "ja", name: "Japanese", checked: true },
  { code: "ko", name: "Korean", checked: true },
  { code: "fr", name: "French", checked: true },
  { code: "es", name: "Spanish", checked: true },
  { code: "zh-CN", name: "Chinese (S)", checked: false },
  { code: "de", name: "German", checked: false },
  { code: "th", name: "Thai", checked: false },
];

export const PHRASEBOOK_CATEGORIES = [
  {
    id: "airport",
    label: "Airport & Transit",
    phrases: [
      "Where is the airport shuttle bus stop?",
      "Could you help me find my luggage carousel?",
      "How much is a taxi to the city center?",
    ],
  },
  {
    id: "hotel",
    label: "Hotel Check-in",
    phrases: [
      "Hello, I would like to check in under the name Minh Anh.",
      "Is breakfast included, and what is the Wi-Fi password?",
      "Can we leave our luggage here after check-out?",
    ],
  },
  {
    id: "dining",
    label: "Dining & Allergies",
    phrases: [
      "I have a peanut allergy. Does this dish contain nuts?",
      "Could we have an English menu and the bill, please?",
      "What is the most popular local specialty here?",
    ],
  },
  {
    id: "emergency",
    label: "Emergency & Health",
    phrases: [
      "Please call a doctor or take me to the nearest hospital.",
      "I lost my passport and need to contact my embassy.",
      "Where is the nearest 24-hour pharmacy?",
    ],
  },
  {
    id: "directions",
    label: "Directions & Tickets",
    phrases: [
      "Which subway line goes to the central museum?",
      "Two adult return tickets for the morning train, please.",
      "Could you mark this location on my map?",
    ],
  },
];

export const SAMPLE_HOTEL_REVIEWS = [
  "Khách sạn này rất tuyệt vời! Nhân viên thân thiện.",
  "Vị trí khách sạn thuận tiện, gần biển.",
  "Phòng sạch sẽ nhưng hơi nhỏ.",
  "The rooftop breakfast view was unforgettable and the staff spoke English well.",
  "素晴らしい立地ですが、夜は少し騒がしかったです。",
  "L'hôtel est très propre et proche du métro.",
];

export const SAMPLE_TRAVEL_INQUIRIES = [
  "Tôi muốn đặt phòng khách sạn ở Hà Nội",
  "I want to book a hotel in Hanoi",
  "¿Hay tours disponibles para mañana?",
  "空港からホテルまでの交通手段は？",
  "안녕하세요, 공항 픽업 서비스를 예약하고 싶습니다.",
];

export const DESTINATION_PRESETS = [
  {
    id: "hanoi",
    label: "Hanoi (Vietnam)",
    fields: {
      name: "Hanoi",
      description:
        "The capital city of Vietnam, known for its rich history, French-colonial architecture, and vibrant street food culture.",
      attractions:
        "Hoan Kiem Lake, Old Quarter, Temple of Literature, Ho Chi Minh Mausoleum",
      food_specialties: "Pho, Bun Cha, Banh Mi, Egg Coffee",
      best_time_to_visit: "October to April when the weather is cool and dry",
      travel_tips:
        "Carry small Vietnamese Dong bills for street stalls and explore the Old Quarter on foot during weekend walking-street hours.",
    },
  },
  {
    id: "hcmc",
    label: "Ho Chi Minh City",
    fields: {
      name: "Ho Chi Minh City",
      description:
        "Vietnam's dynamic southern metropolis blending historic boulevards, bustling markets, and modern riverside skylines.",
      attractions:
        "Ben Thanh Market, Notre-Dame Cathedral Basilica, War Remnants Museum, Nguyen Hue Walking Street",
      food_specialties: "Com Tam, Hu Tieu Nam Vang, Banh Xeo, Iced Milk Coffee",
      best_time_to_visit: "December to April during the sunny dry season",
      travel_tips:
        "Use reputable ride-hailing apps during afternoon tropical rain showers and stay hydrated.",
    },
  },
  {
    id: "kyoto",
    label: "Kyoto (Japan)",
    fields: {
      name: "Kyoto",
      description:
        "Japan's cultural heartland famous for centuries-old temples, wooden machiya townhouses, and tranquil bamboo groves.",
      attractions:
        "Fushimi Inari Shrine, Kiyomizu-dera, Arashiyama Bamboo Grove, Gion District",
      food_specialties: "Matcha Sweets, Kaiseki Dining, Yudofu, Nishiki Market Skewers",
      best_time_to_visit: "March to May for cherry blossoms and October to November for autumn foliage",
      travel_tips:
        "Visit major shrines before 8:00 AM to avoid crowds and use an IC card for local buses and trains.",
    },
  },
  {
    id: "paris",
    label: "Paris (France)",
    fields: {
      name: "Paris",
      description:
        "A global center of art, gastronomy, and iconic riverfront landmarks spanning the Seine.",
      attractions: "Louvre Museum, Eiffel Tower, Musée d'Orsay, Montmartre",
      food_specialties: "Croissants, Steak Frites, Macarons, Onion Soup",
      best_time_to_visit: "April to June or September to October for mild weather and shorter queues",
      travel_tips:
        "Book timed museum entry tickets weeks ahead and validate Metro passes properly.",
    },
  },
];
