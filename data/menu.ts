export type MenuCategoryId = "tacos" | "combos" | "antojitos" | "bebidas";

export interface MenuCategory {
  id: MenuCategoryId;
  name: string;
  subtitle: string;
  icon: string;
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
}

export const MENU_CATEGORIES: MenuCategory[] = [
  {
    id: "tacos",
    name: "Signature Tacos",
    subtitle: "Handmade pink & classic corn tortillas packed with bold street flavor.",
    icon: "/icons/pink-tacos-icon.webp",
  },
  {
    id: "combos",
    name: "Combos & Classics",
    subtitle: "Hearty burritos, golden quesadillas, loaded tortas, and royal burgers.",
    icon: "/icons/burritos-icon.webp",
  },
  {
    id: "antojitos",
    name: "Antojitos & Sides",
    subtitle: "Shareable street favorites from pink-drizzled fries to Mexican elote.",
    icon: "/icons/tortas-icon.webp",
  },
  {
    id: "bebidas",
    name: "Bebidas & Postres",
    subtitle: "Refreshing pink horchata, fruit aguas frescas, and homemade Mexican desserts.",
    icon: "/icons/quesadilla-icon.webp",
  },
];

export const MENU_ITEMS: MenuItem[] = [
  // TACOS
  {
    id: "pink-bistec-tacos",
    name: "Signature Pink Bistec Tacos",
    category: "tacos",
    price: 11.99,
    description:
      "Three grilled bistec tacos served on our famous handmade pink corn tortillas with fresh cilantro, diced onion, lime, and roasted chiles toreados.",
    image: "/products/tacos-cilantro-onion-bistec-pink-1.webp",
    badge: "Queen Favorite",
    featured: true,
    popular: true,
  },
  {
    id: "quesabirria-tacos",
    name: "Royal Quesabirria Trio",
    category: "tacos",
    price: 13.49,
    description:
      "Slow-braised beef birria crisped on the plancha with melted Oaxaca cheese, topped with onion and cilantro, paired with rich dipping consomé.",
    image: "/products/taco-birria.webp",
    badge: "Best Seller",
    featured: true,
    spicy: true,
    popular: true,
  },
  {
    id: "tres-tacos-bistec",
    name: "Tres Tacos de Bistec Clásicos",
    category: "tacos",
    price: 10.99,
    description:
      "Three classic street-style seared steak tacos with double warm corn tortillas, radishes, grilled scallions, and house salsa verde.",
    image: "/products/tres-tacos-bistec-taco-queen.webp",
  },
  {
    id: "pink-street-taco-platter",
    name: "Pink Taco Fiesta (4 pcs)",
    category: "tacos",
    price: 14.99,
    description:
      "Four vibrant pink-tortilla tacos with your choice of bistec, pollo asado, or pastor, garnished with cilantro, onion, and creamy avocado salsa.",
    image: "/products/tacos-cilantro-onion-bistec-pink-2.webp",
    badge: "House Special",
  },
  {
    id: "classic-taco-trio",
    name: "Los Tacos Famous Trio",
    category: "tacos",
    price: 11.49,
    description:
      "Our original recipe featuring tender shredded beef, queso fresco, crisp radishes, and bright cilantro on warm artisan tortillas.",
    image: "/products/tres-tacos.webp",
  },

  // COMBOS & CLASSICS
  {
    id: "bistec-burrito-combo",
    name: "Queen Bistec Burrito Combo",
    category: "combos",
    price: 14.49,
    description:
      "Oversized flour tortilla stuffed with grilled bistec, Mexican rice, charro beans, melted cheese, pico de gallo, and crema. Served with chips & salsa.",
    image: "/products/burrito-bistec-taco-queen.webp",
    badge: "Combo Deal",
    featured: true,
    popular: true,
  },
  {
    id: "chicken-quesadilla-combo",
    name: "Crispy Chicken Quesadilla",
    category: "combos",
    price: 12.99,
    description:
      "Golden toasted flour tortilla loaded with seasoned grilled chicken and a three-cheese blend, served with sour cream and fresh guacamole.",
    image: "/products/chicken-quesadillas.webp",
    featured: true,
  },
  {
    id: "la-reina-torta",
    name: "La Reina Torta Combo",
    category: "combos",
    price: 13.99,
    description:
      "Toasted telera roll stacked with seared steak, refried beans, avocado slices, queso fresco, lettuce, tomato, and pickled jalapeños.",
    image: "/products/tortas-taco-queen.webp",
    spicy: true,
    popular: true,
  },
  {
    id: "royal-steak-quesadilla",
    name: "Royal Steak Quesadilla",
    category: "combos",
    price: 13.49,
    description:
      "Savory bistec folded inside a crisp griddled tortilla with bubbling Chihuahua cheese and roasted salsa roja on the side.",
    image: "/products/quesadilla.webp",
  },
  {
    id: "queen-smash-burger",
    name: "Taco Queen Beef Burger Combo",
    category: "combos",
    price: 13.99,
    description:
      "Juicy grilled beef patty layered with melted cheddar, crisp lettuce, ripe tomato, and our smoky house sauce on a toasted brioche bun.",
    image: "/products/beef_burger.webp",
  },
  {
    id: "crispy-chicken-sandwich",
    name: "Royal Crispy Chicken Sandwich",
    category: "combos",
    price: 12.49,
    description:
      "Buttermilk-fried spiced chicken breast topped with tangy slaw, pickles, and signature pink chipotle mayo.",
    image: "/products/chicken-sadwich.webp",
  },

  // ANTOJITOS & SIDES
  {
    id: "signature-pink-fries",
    name: "Signature Pink Fries",
    category: "antojitos",
    price: 6.99,
    description:
      "Crispy crinkle-cut golden fries finished with our famous creamy beet-infused pink crema drizzle and a pinch of Tajín spice.",
    image: "/products/pink-fries.webp",
    badge: "Instagram Hit",
    featured: true,
    popular: true,
  },
  {
    id: "traditional-sopes",
    name: "Handmade Sopes (2 pcs)",
    category: "antojitos",
    price: 9.99,
    description:
      "Two thick griddled masa cakes topped with refried beans, seasoned meat, crisp shredded lettuce, queso fresco, and Mexican crema.",
    image: "/products/sopes.webp",
  },
  {
    id: "elote-en-vaso",
    name: "Elote en Vaso",
    category: "antojitos",
    price: 5.99,
    description:
      "Warm sweet roasted street corn layered with Mexican mayo, cotija cheese, fresh lime juice, and chili-lime seasoning.",
    image: "/products/corn.webp",
    spicy: true,
  },
  {
    id: "elote-entero",
    name: "Elote Entero on a Stick",
    category: "antojitos",
    price: 5.49,
    description:
      "Whole fire-roasted corn on the cob coated in creamy mayo, crumbled cotija cheese, lime, and chili powder.",
    image: "/products/corn-stick.webp",
  },

  // BEBIDAS & POSTRES
  {
    id: "pink-horchata",
    name: "Signature Pink Horchata",
    category: "bebidas",
    price: 5.49,
    description:
      "Our velvety house-made cinnamon rice milk infused with sweet strawberry notes, served ice-cold in our signature crown cup.",
    image: "/products/pink-horchata.webp",
    badge: "Must Try",
    featured: true,
    popular: true,
  },
  {
    id: "royal-berry-fresca",
    name: "Royal Berry Agua Fresca",
    category: "bebidas",
    price: 4.99,
    description:
      "Freshly blended mixed berries, hibiscus, and cane sugar over crushed ice for a bright, thirst-quenching finish.",
    image: "/products/berry-drink.webp",
  },
  {
    id: "strawberry-churros",
    name: "Strawberry Cream Churros",
    category: "bebidas",
    price: 7.49,
    description:
      "Warm cinnamon-sugar churros topped with fresh strawberries, whipped cream, and sweet strawberry glaze.",
    image: "/products/churro-strawberry.webp",
    badge: "Sweet Treat",
  },
  {
    id: "tres-leches",
    name: "Homemade Tres Leches Cake",
    category: "bebidas",
    price: 6.49,
    description:
      "Feather-light sponge cake soaked in three sweet milks and crowned with whipped vanilla cream and cinnamon.",
    image: "/products/tres-leches.webp",
  },
  {
    id: "chocoflan",
    name: "Impossible Chocoflan",
    category: "bebidas",
    price: 6.49,
    description:
      "Decadent chocolate cake baked beneath silky caramel vanilla flan, finished with warm cajeta drizzle.",
    image: "/products/chocoflan.webp",
  },
  {
    id: "arroz-con-leche",
    name: "Abuela's Arroz con Leche",
    category: "bebidas",
    price: 5.49,
    description:
      "Creamy slow-simmered Mexican rice pudding infused with Ceylon cinnamon, vanilla bean, and sweetened condensed milk.",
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
