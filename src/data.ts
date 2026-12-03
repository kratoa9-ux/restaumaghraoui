import burger1 from "./assets/images/burger1.jpg";
import burger2 from "./assets/images/burger2.jpg";
import burger3 from "./assets/images/burger3.jpg";
import burger4 from "./assets/images/burger4.jpg";
import burger5 from "./assets/images/burger5.jpg";
import bogaCidreImg from "./assets/images/boga-cidre.webp";
import schweppesGrenadineImg from "./assets/images/schweppes-grenadine.jpg";
import schweppesAnanasImg from "./assets/images/schweppes-ananas.jpg";
import cocaColaImg from "./assets/images/coca-cola.jpg";
import friesImg from "./assets/images/fries.jpg";
import fantaOrangeImg from "./assets/images/fanta-orange.webp";
import fantaPommeImg from "./assets/images/fanta-pomme.webp";

export { friesImg };

export type Side = {
  id: number;
  name: string;
  tagline: string;
  desc: string;
  price: number;
  image: string;
  tag: string;
  glow: string;
  kcal: number;
};

export const sidesList: Side[] = [
  {
    id: 201,
    name: "Crispy Fries",
    tagline: "Golden, Seasoned & Irresistible 🍟",
    desc: "Hand-cut potatoes fried to a perfect golden crisp, seasoned with our secret spice blend. The ultimate side.",
    price: 3.5,
    image: friesImg,
    tag: "Bestseller",
    glow: "#f59e0b",
    kcal: 380,
  },
];

export type Burger = {
  id: number;
  name: string;
  tagline: string;
  desc: string;
  price: number;
  kcal: number;
  src: string;
  glow: string;
  tag: string;
};

export type Drink = {
  id: number;
  name: string;
  tagline: string;
  desc: string;
  price: number;
  image: string;
  tag: string;
  glow: string;
  volume: string;
};

export const burgers: Burger[] = [
  {
    id: 0,
    name: "Black Sesame Melt",
    tagline: "Molten cheddar. Double smash.",
    desc: "Squid-ink black sesame bun, two smashed beef patties and a river of molten yellow cheddar.",
    price: 13.9,
    kcal: 920,
    src: burger1,
    glow: "#ffb800",
    tag: "Bestseller",
  },
  {
    id: 1,
    name: "Garden Classic",
    tagline: "Crisp, fresh, legendary.",
    desc: "Toasted golden sesame bun, tomato, red onion, crunchy lettuce and a flame-grilled beef patty.",
    price: 10.5,
    kcal: 710,
    src: burger2,
    glow: "#ff5a36",
    tag: "Classic",
  },
  {
    id: 2,
    name: "Midnight Inferno",
    tagline: "Dark bun. Bright fire.",
    desc: "Charcoal bun drenched in spicy orange cheese sauce, stacked lettuce and two juicy patties.",
    price: 14.5,
    kcal: 980,
    src: burger3,
    glow: "#ff7a00",
    tag: "Spicy",
  },
  {
    id: 3,
    name: "Caramel Onion Smash",
    tagline: "Sweet, smoky, cheesy.",
    desc: "Slow-caramelised onions piled over a melted cheddar blanket on a glossy brioche bun.",
    price: 12.9,
    kcal: 860,
    src: burger4,
    glow: "#f5a623",
    tag: "Chef's pick",
  },
  {
    id: 4,
    name: "Black Bacon Royale",
    tagline: "The dark side of delicious.",
    desc: "Charcoal bun, crispy bacon, pickles, white cheese and a slice of aged cheddar.",
    price: 15.9,
    kcal: 1040,
    src: burger5,
    glow: "#e63946",
    tag: "New",
  },
];

export const gazouzList: Drink[] = [
  {
    id: 101,
    name: "Boga Cidre",
    tagline: "The Tunisian Legend 🇹🇳",
    desc: "The iconic carob sparkling soda, ice-cold with fine fizzy bubbles. Authentic Tunisian taste.",
    price: 2.5,
    image: bogaCidreImg,
    tag: "Tunisian Legend 🇹🇳",
    glow: "#d97706",
    volume: "24 cl",
  },
  {
    id: 102,
    name: "Schweppes Grenadine",
    tagline: "Sweet & Sparkling Pomegranate 🔴",
    desc: "Sparkling sweet grenadine with deep ruby notes, served frosty cold with ice.",
    price: 2.5,
    image: schweppesGrenadineImg,
    tag: "Grenadine",
    glow: "#e11d48",
    volume: "24 cl",
  },
  {
    id: 103,
    name: "Schweppes Ananas - Coco",
    tagline: "Tropical Pineapple & Coconut 🍍🥥",
    desc: "Exotic tropical blend of juicy golden pineapple and creamy coconut fizz.",
    price: 2.5,
    image: schweppesAnanasImg,
    tag: "Tropical",
    glow: "#eab308",
    volume: "24 cl",
  },
  {
    id: 104,
    name: "Coca-Cola Original",
    tagline: "Frosty Cold Classic 🥤",
    desc: "Original taste served ice-cold with a lemon wedge. The timeless international companion.",
    price: 2.5,
    image: cocaColaImg,
    tag: "Ice Cold",
    glow: "#ef4444",
    volume: "24 cl",
  },
  {
    id: 105,
    name: "Fanta Orange",
    tagline: "Juicy Orange Fizz 🍊",
    desc: "Vibrant burst of real orange flavour, sparkling with cheerful bubbles. Pure sunshine in a can.",
    price: 2.5,
    image: fantaOrangeImg,
    tag: "Orange",
    glow: "#f97316",
    volume: "24 cl",
  },
  {
    id: 106,
    name: "Fanta Pomme",
    tagline: "Crisp Apple Sparkle 🍏",
    desc: "Fresh green apple with a crisp sparkling fizz. Cool, refreshing and perfectly fruity.",
    price: 2.5,
    image: fantaPommeImg,
    tag: "Pomme",
    glow: "#22c55e",
    volume: "24 cl",
  },
];
