export type MenuCategoryId =
  | "tacos"
  | "combos"
  | "sides"
  | "drinks"
  | "desserts";

export interface MenuCategory {
  id: MenuCategoryId;
  name: string;
  subtitle: string;
  icon: string;
}

export interface MenuItemOption {
  label: string;
  price: number;
}

export interface MenuItem {
  id: string;
  name: string;
  category: MenuCategoryId;
  price: number;
  description: string;
  image: string;
  badge?: string;
  featured?: boolean;
  spicy?: boolean;
  popular?: boolean;
  optionGroupLabel?: string;
  options?: MenuItemOption[];
}

export const MENU_CATEGORIES: MenuCategory[] = [
  {
    id: "tacos",
    name: "Tacos",
    subtitle:
      "Handmade pink tortillas and crispy mini birria crafted fresh to order.",
    icon: "/icons/pink-tacos-icon.webp",
  },
  {
    id: "combos",
    name: "Tortas, Burritos & More",
    subtitle:
      "Loaded tortas, pink burritos, melted quesadillas, burgers, and sandwiches.",
    icon: "/icons/burritos-icon.webp",
  },
  {
    id: "sides",
    name: "Antojitos & Sides",
    subtitle:
      "Freshly made sopes, pink mayo fries, corn in a cup, and corn on the cob.",
    icon: "/icons/tortas-icon.webp",
  },
  {
    id: "drinks",
    name: "Drinks",
    subtitle: "Signature Pink Drink and fruity Pink Lemonade served ice-cold.",
    icon: "/icons/icon-tacoqueen.webp",
  },
  {
    id: "desserts",
    name: "Desserts",
    subtitle: "Warm strawberry churros and homemade Mexican classics — all $5.",
    icon: "/icons/quesadilla-icon.webp",
  },
];

export const MENU_ITEMS: MenuItem[] = [
  // TACOS
  {
    id: "3-tacos",
    name: "3 Tacos",
    category: "tacos",
    price: 10.0,
    description:
      "Tender meat topped with fresh cilantro and diced onions, served in freshly made pink tortillas.",
    image: "/products/tres-tacos.webp",
    badge: "Queen Favorite",
    featured: true,
    popular: true,
    optionGroupLabel: "Choose Meat",
    options: [
      { label: "Chicken", price: 10.0 },
      { label: "Pastor", price: 10.0 },
      { label: "Bistek", price: 10.0 },
      { label: "Tripa", price: 11.0 },
      { label: "Barbacoa", price: 11.0 },
      { label: "Birria", price: 11.0 },
    ],
  },
  {
    id: "4-mini-birria",
    name: "4 Mini Birria",
    category: "tacos",
    price: 15.0,
    description: "Beef chunk roast with mozzarella cheese.",
    image: "/products/taco-birria.webp",
    badge: "Best Seller",
    featured: true,
    popular: true,
  },

  // TORTAS, BURRITOS, QUESADILLAS, BURGERS & SANDWICHES
  {
    id: "tortas",
    name: "Tortas",
    category: "combos",
    price: 11.0,
    description:
      "A Mexican sandwich with seasoned meat, shredded lettuce, sour cream, mozzarella cheese, avocado and tomatoes.",
    image: "/products/torta.webp",
    featured: true,
    popular: true,
    optionGroupLabel: "Choose Meat",
    options: [
      { label: "Chicken", price: 11.0 },
      { label: "Pork", price: 11.0 },
      { label: "Beef", price: 11.0 },
      { label: "Tripa", price: 12.0 },
      { label: "Barbacoa", price: 12.0 },
      { label: "Birria", price: 12.0 },
    ],
  },
  {
    id: "burritos",
    name: "Burritos",
    category: "combos",
    price: 11.0,
    description:
      "Grilled flour tortilla filled with seasoned meat, shredded lettuce, sour cream, mozzarella cheese, avocado and tomatoes.",
    image: "/products/burrito.webp",
    badge: "Popular",
    featured: true,
    popular: true,
    optionGroupLabel: "Choose Meat",
    options: [
      { label: "Chicken", price: 11.0 },
      { label: "Pastor", price: 11.0 },
      { label: "Bistek", price: 11.0 },
      { label: "Tripa", price: 12.0 },
      { label: "Barbacoa", price: 12.0 },
      { label: "Birria", price: 12.0 },
    ],
  },
  {
    id: "quesadillas",
    name: "Quesadillas",
    category: "combos",
    price: 11.0,
    description:
      "Grilled tortilla filled with seasoned meat, melted mozzarella cheese, served with a side of creamy dipping sauce.",
    image: "/products/quesadilla.webp",
    featured: true,
    popular: true,
    optionGroupLabel: "Choose Meat",
    options: [
      { label: "Chicken", price: 11.0 },
      { label: "Pastor", price: 11.0 },
      { label: "Bistek", price: 11.0 },
      { label: "Tripa", price: 12.0 },
      { label: "Barbacoa", price: 12.0 },
      { label: "Birria", price: 12.0 },
    ],
  },
  {
    id: "beef-burger",
    name: "Beef Burger",
    category: "combos",
    price: 10.0,
    description:
      "Delicious beef burger with mayonnaise, pineapple and cheese.",
    image: "/products/beef_burger.webp",
  },
  {
    id: "grilled-chicken-sandwich",
    name: "Grilled Chicken Sandwich",
    category: "combos",
    price: 10.0,
    description:
      "Delicious grilled chicken breast with pepperjack cheese, lettuce, chipotle sauce and avocado.",
    image: "/products/chicken-sadwich.webp",
  },

  // ANTOJITOS & SIDES
  {
    id: "sopes",
    name: "Sopes",
    category: "sides",
    price: 9.0,
    description:
      "Freshly made thick corn masa base with meat, cheese of your taste, sour cream, lettuce, avocado and tomato.",
    image: "/products/sopes.webp",
    featured: true,
  },
  {
    id: "french-fries",
    name: "French Fries",
    category: "sides",
    price: 5.0,
    description: "With pink mayonnaise. You can add meat.",
    image: "/products/pink-fries.webp",
    popular: true,
  },
  {
    id: "corn-in-a-cup",
    name: "Corn In A Cup",
    category: "sides",
    price: 5.0,
    description: "With pink mayonnaise, cotija cheese, and Tajín to taste.",
    image: "/products/corn.webp",
  },
  {
    id: "corn-on-the-cob",
    name: "Corn On The Cob",
    category: "sides",
    price: 5.0,
    description:
      "Covered in pink mayonnaise, cotija cheese, and Tajín seasoning.",
    image: "/products/corn-stick.webp",
  },

  // DRINKS
  {
    id: "pink-drink",
    name: "Pink Drink",
    category: "drinks",
    price: 5.0,
    description:
      "Our signature chilled pink drink served in a Taco Queen crown cup.",
    image: "/products/pink-horchata.webp",
    badge: "Must Try",
    popular: true,
  },
  {
    id: "pink-lemonade",
    name: "Pink Lemonade",
    category: "drinks",
    price: 5.0,
    description: "Topped with blueberry and passion fruit.",
    image: "/products/berry-drink.webp",
  },

  // DESSERTS
  {
    id: "churro",
    name: "Churro",
    category: "desserts",
    price: 5.0,
    description: "With strawberry jam.",
    image: "/products/churro-strawberry.webp",
    badge: "Sweet Treat",
  },
  {
    id: "tres-leches",
    name: "Tres Leches",
    category: "desserts",
    price: 5.0,
    description:
      "Feather-light sponge cake soaked in three sweet milks and crowned with whipped vanilla cream.",
    image: "/products/tres-leches.webp",
  },
  {
    id: "chocoflan",
    name: "Chocoflan",
    category: "desserts",
    price: 5.0,
    description:
      "Decadent chocolate cake baked beneath silky caramel vanilla flan.",
    image: "/products/chocoflan.webp",
  },
  {
    id: "arroz-con-leche",
    name: "Arroz con Leche",
    category: "desserts",
    price: 5.0,
    description:
      "Creamy slow-simmered Mexican rice pudding infused with cinnamon and vanilla.",
    image: "/products/arroz-con-leche.webp",
  },
];

export function formatPrice(price: number): string {
  return `$${price.toFixed(2)}`;
}

export function getFeaturedMenuItems(): MenuItem[] {
  return MENU_ITEMS.filter((item) => item.featured);
}

export function getMenuItemsByCategory(categoryId: MenuCategoryId): MenuItem[] {
  return MENU_ITEMS.filter((item) => item.category === categoryId);
}
