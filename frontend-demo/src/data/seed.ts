import type {
  Business,
  Category,
  DeliveryType,
  DemoState,
  Order,
  OrderChannel,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  Product,
} from "@/data/types";
import { daysAgoAt, minutesAgo } from "@/lib/date";
import { deliveryFeeFor } from "@/lib/orders";

export const DEMO_VERSION = 1;

const businesses: Business[] = [
  {
    slug: "la-fogata",
    name: "Pizzería La Fogata",
    shortName: "La Fogata",
    kind: "pizzeria",
    businessType: "Pizzería · Horno de leña",
    tagline: "Masa madre, leña de encino y el borde perfecto.",
    description:
      "Pizzas de fermentación lenta, entradas para compartir y postres de la casa. Cada pedido llega a la cocina con confirmación directa de la sucursal.",
    address: "Av. Álvaro Obregón 132, Roma Norte, CDMX",
    phone: "55 8421 3096",
    hours: "Mar–Dom · 13:00–23:00",
    closingNote: "Cocina abierta hasta las 22:30",
    open: true,
    prepBaseMinutes: 22,
    prepMinutesPerOrder: 4,
    deliveryFeeCents: 3500,
    freeDeliveryThresholdCents: 45000,
    deliveryEnabled: true,
    pickupEnabled: true,
    rating: 4.8,
    reviewCount: 312,
    monogram: "LF",
    highlights: ["Horno de leña", "Masa madre 48 h", "Opciones vegetarianas"],
    staff: {
      propietario: "Mariana Cortés",
      encargado: "Luis Beltrán",
      cajero: "Sofía Nava",
    },
    orderStart: 1001,
    menuLead: "Masa madre de fermentación lenta, horneada a 480 °C.",
  },
  {
    slug: "taqueria-la-brasa",
    name: "Taquería La Brasa",
    shortName: "La Brasa",
    kind: "taqueria",
    businessType: "Taquería · Fuego directo",
    tagline: "Tacos al carbón, salsas de la casa y tortillas hechas a mano.",
    description:
      "Una taquería de barrio con brasa encendida desde mediodía. Tacos, costillas y guisos para compartir, con opciones vegetarianas y salsa tatemada de la casa.",
    address: "Av. Insurgentes Sur 204, Del Valle, CDMX",
    phone: "55 7310 4482",
    hours: "Lun–Sáb · 12:00–00:30",
    closingNote: "Último pedido a las 00:00",
    open: true,
    prepBaseMinutes: 16,
    prepMinutesPerOrder: 3,
    deliveryFeeCents: 3000,
    freeDeliveryThresholdCents: 30000,
    deliveryEnabled: true,
    pickupEnabled: true,
    rating: 4.7,
    reviewCount: 488,
    monogram: "TB",
    highlights: ["Brasa de mezquite", "Tortillas hechas a mano", "Salsas de la casa"],
    staff: {
      propietario: "Julián Arellano",
      encargado: "Rocío Fuentes",
      cajero: "Emilio Cruz",
    },
    orderStart: 2101,
    menuLead: "Brasa de mezquite, tortillas de maíz nixtamalizado y salsas molidas en molcajete.",
  },
  {
    slug: "cafe-bruma",
    name: "Café Bruma",
    shortName: "Bruma",
    kind: "cafeteria",
    businessType: "Cafetería · Tueste de especialidad",
    tagline: "Café de origen, repostería de temporada y una barra para quedarse.",
    description:
      "Granos de Chiapas y Veracruz tostados cada semana. Una barra de espresso, filtrados y panadería de masa madre para empezar el día sin prisa.",
    address: "Calle Orizaba 45, Roma Norte, CDMX",
    phone: "55 6390 1184",
    hours: "Lun–Dom · 07:30–20:00",
    closingNote: "Cocina abierta hasta las 19:30",
    open: true,
    prepBaseMinutes: 9,
    prepMinutesPerOrder: 2,
    deliveryFeeCents: 2500,
    freeDeliveryThresholdCents: 25000,
    deliveryEnabled: true,
    pickupEnabled: true,
    rating: 4.9,
    reviewCount: 226,
    monogram: "CB",
    highlights: ["Tueste propio", "Panadería diaria", "Café de origen"],
    staff: {
      propietario: "Diana Pardo",
      encargado: "Iván Robles",
      cajero: "Paula Jiménez",
    },
    orderStart: 801,
    menuLead: "Tueste propio, métodos filtrados y panadería horneada cada mañana.",
  },
  {
    slug: "atelier-nube",
    name: "Atelier Nube",
    shortName: "Atelier Nube",
    kind: "boutique",
    businessType: "Boutique · Edición limitada",
    tagline: "Prendas de autor, telas naturales y cortes que se quedan.",
    description:
      "Una selección pequeña de prendas y accesorios hechos en talleres mexicanos. Lino, seda y alpaca en ediciones cortas, con atención personal por chat.",
    address: "Calle General Prim 18, Juárez, CDMX",
    phone: "55 4988 2071",
    hours: "Lun–Sáb · 11:00–20:00",
    closingNote: "Citas privadas con reservación",
    open: true,
    prepBaseMinutes: 12,
    prepMinutesPerOrder: 2,
    deliveryFeeCents: 4900,
    freeDeliveryThresholdCents: 150000,
    deliveryEnabled: true,
    pickupEnabled: true,
    rating: 4.8,
    reviewCount: 94,
    monogram: "AN",
    highlights: ["Hecho en México", "Telas naturales", "Ediciones cortas"],
    staff: {
      propietario: "Renata Vega",
      encargado: "Iker Salas",
      cajero: "Mara Domínguez",
    },
    orderStart: 301,
    menuLead: "Lino, seda y alpaca en piezas de temporada, confeccionadas en talleres mexicanos.",
  },
];

const categories: Category[] = [
  { id: "lf-clasicas", businessSlug: "la-fogata", name: "Pizzas clásicas", description: "Las recetas de siempre, con borde aireado y salsa de tomate San Marzano.", position: 1 },
  { id: "lf-especialidad", businessSlug: "la-fogata", name: "Pizzas de especialidad", description: "Combinaciones de la casa para salir de lo habitual.", position: 2 },
  { id: "lf-complementos", businessSlug: "la-fogata", name: "Entradas y complementos", description: "Para compartir antes de la pizza o acompañar la mesa.", position: 3 },
  { id: "lf-bebidas", businessSlug: "la-fogata", name: "Bebidas", description: "Frescas, locales y sin complicaciones.", position: 4 },
  { id: "lf-postres", businessSlug: "la-fogata", name: "Postres", description: "El cierre dulce de la casa.", position: 5 },

  { id: "tb-tacos", businessSlug: "taqueria-la-brasa", name: "Tacos al carbón", description: "Tortilla de maíz, brasa de mezquite y salsa al gusto.", position: 1 },
  { id: "tb-especialidades", businessSlug: "taqueria-la-brasa", name: "Especialidades", description: "Platillos que salen directo del carbón.", position: 2 },
  { id: "tb-compartir", businessSlug: "taqueria-la-brasa", name: "Para compartir", description: "Órdenes generosas para una mesa completa.", position: 3 },
  { id: "tb-bebidas", businessSlug: "taqueria-la-brasa", name: "Bebidas", description: "Aguas frescas y refrescos bien fríos.", position: 4 },
  { id: "tb-extras", businessSlug: "taqueria-la-brasa", name: "Salsas y extras", description: "Lo que hace la diferencia en cada taco.", position: 5 },

  { id: "cb-espresso", businessSlug: "cafe-bruma", name: "Espresso y filtrados", description: "Café de origen tostado en casa.", position: 1 },
  { id: "cb-casa", businessSlug: "cafe-bruma", name: "Bebidas de la casa", description: "Otras formas de tomar algo rico.", position: 2 },
  { id: "cb-panaderia", businessSlug: "cafe-bruma", name: "Panadería", description: "Horneado cada mañana, hasta agotar.", position: 3 },
  { id: "cb-reposteria", businessSlug: "cafe-bruma", name: "Repostería", description: "Pasteles y postres de temporada.", position: 4 },
  { id: "cb-llevar", businessSlug: "cafe-bruma", name: "Granos y para llevar", description: "Para seguir con el ritual en casa.", position: 5 },

  { id: "an-superiores", businessSlug: "atelier-nube", name: "Prendas superiores", description: "Camisas, blusas y capas de temporada.", position: 1 },
  { id: "an-vestidos", businessSlug: "atelier-nube", name: "Vestidos y conjuntos", description: "Piezas completas para una sola decisión.", position: 2 },
  { id: "an-inferiores", businessSlug: "atelier-nube", name: "Pantalones y faldas", description: "Cortes rectos, sastre y denim.", position: 3 },
  { id: "an-accesorios", businessSlug: "atelier-nube", name: "Accesorios", description: "El detalle que cierra el look.", position: 4 },
  { id: "an-cuidado", businessSlug: "atelier-nube", name: "Cuidado de prendas", description: "Para que cada pieza dure más.", position: 5 },
];

const products: Product[] = [
  // ── La Fogata · pizzas clásicas ──────────────────────────────
  {
    id: "lf-margarita", businessSlug: "la-fogata", categoryId: "lf-clasicas", name: "Margarita",
    description: "San Marzano, mozzarella fior di latte y albahaca fresca.",
    priceCents: 21900, unitLabel: "Pizza 32 cm",
    ingredients: ["Salsa de tomate San Marzano", "Mozzarella fior di latte", "Albahaca fresca", "Aceite de oliva"],
    tags: ["Favorito", "Vegetariano"], specs: ["Pizza 32 cm", "Masa madre 48 h"],
    available: true, trackStock: true, stock: 26, lowStockThreshold: 5, prepMinutes: 14, featured: true,
  },
  {
    id: "lf-pepperoni", businessSlug: "la-fogata", categoryId: "lf-clasicas", name: "Pepperoni de la casa",
    description: "Pepperoni curado, mozzarella y orégano al horno.",
    priceCents: 24900, unitLabel: "Pizza 32 cm",
    ingredients: ["Salsa de tomate", "Mozzarella", "Pepperoni curado", "Orégano"],
    tags: ["Favorito"], specs: ["Pizza 32 cm", "Masa madre 48 h"],
    available: true, trackStock: true, stock: 21, lowStockThreshold: 5, prepMinutes: 15, featured: true,
  },
  {
    id: "lf-cuatro-quesos", businessSlug: "la-fogata", categoryId: "lf-clasicas", name: "Cuatro quesos",
    description: "Mozzarella, gouda, parmesano y gorgonzola con un hilo de miel.",
    priceCents: 25900, unitLabel: "Pizza 32 cm",
    ingredients: ["Mozzarella", "Gouda", "Parmesano", "Gorgonzola", "Miel de agave"],
    tags: ["Vegetariano"], specs: ["Pizza 32 cm", "Masa madre 48 h"],
    available: true, trackStock: true, stock: 14, lowStockThreshold: 4, prepMinutes: 15, featured: false,
  },
  {
    id: "lf-napolitana", businessSlug: "la-fogata", categoryId: "lf-clasicas", name: "Napolitana",
    description: "Anchoas, alcaparras y aceitunas negras sobre tomate.",
    priceCents: 23900, unitLabel: "Pizza 32 cm",
    ingredients: ["Salsa de tomate", "Mozzarella", "Anchoas", "Alcaparras", "Aceitunas negras"],
    tags: [], specs: ["Pizza 32 cm", "Masa madre 48 h"],
    available: true, trackStock: true, stock: 11, lowStockThreshold: 4, prepMinutes: 15, featured: false,
  },
  {
    id: "lf-prosciutto", businessSlug: "la-fogata", categoryId: "lf-clasicas", name: "Prosciutto e rúcula",
    description: "Prosciutto, rúcula fresca, parmesano y unas gotas de limón.",
    priceCents: 27900, unitLabel: "Pizza 32 cm",
    ingredients: ["Mozzarella", "Prosciutto", "Rúcula", "Parmesano", "Limón amarillo"],
    tags: [], specs: ["Pizza 32 cm", "Masa madre 48 h"],
    available: true, trackStock: true, stock: 9, lowStockThreshold: 3, prepMinutes: 16, featured: false,
  },

  // ── La Fogata · especialidad ────────────────────────────────
  {
    id: "lf-la-fogata", businessSlug: "la-fogata", categoryId: "lf-especialidad", name: "La Fogata",
    description: "Salchicha italiana, chile morrón y cebolla caramelizada.",
    priceCents: 28900, unitLabel: "Pizza 32 cm",
    ingredients: ["Mozzarella", "Salchicha italiana", "Chile morrón", "Cebolla caramelizada", "Aceite de chile de árbol"],
    tags: ["Favorito", "Picante"], specs: ["Pizza 32 cm", "La firma de la casa"],
    available: true, trackStock: true, stock: 18, lowStockThreshold: 4, prepMinutes: 17, featured: true,
  },
  {
    id: "lf-pera-gorgonzola", businessSlug: "la-fogata", categoryId: "lf-especialidad", name: "Pera y gorgonzola",
    description: "Pera caramelizada, gorgonzola, nuez y romero fresco.",
    priceCents: 27900, unitLabel: "Pizza 32 cm",
    ingredients: ["Mozzarella", "Gorgonzola", "Pera caramelizada", "Nuez tostada", "Miel de abeja", "Romero"],
    tags: ["Vegetariano"], specs: ["Pizza 32 cm", "Dulce y salada"],
    available: true, trackStock: true, stock: 10, lowStockThreshold: 3, prepMinutes: 16, featured: true,
  },
  {
    id: "lf-funghi", businessSlug: "la-fogata", categoryId: "lf-especialidad", name: "Funghi silvestre",
    description: "Champiñones y portobello con un toque de trufa negra.",
    priceCents: 26900, unitLabel: "Pizza 32 cm",
    ingredients: ["Mozzarella", "Champiñones", "Portobello", "Trufa negra", "Tomillo"],
    tags: ["Vegetariano"], specs: ["Pizza 32 cm", "Masa madre 48 h"],
    available: true, trackStock: true, stock: 13, lowStockThreshold: 4, prepMinutes: 16, featured: false,
  },
  {
    id: "lf-hawaiana", businessSlug: "la-fogata", categoryId: "lf-especialidad", name: "Hawaiana de la casa",
    description: "Piña asada, jamón de pavo y un golpe de jalapeño.",
    priceCents: 24900, unitLabel: "Pizza 32 cm",
    ingredients: ["Mozzarella", "Piña asada", "Jamón de pavo", "Chile jalapeño"],
    tags: ["Picante"], specs: ["Pizza 32 cm", "Masa madre 48 h"],
    available: true, trackStock: true, stock: 16, lowStockThreshold: 4, prepMinutes: 15, featured: false,
  },
  {
    id: "lf-vegana", businessSlug: "la-fogata", categoryId: "lf-especialidad", name: "Vegana del huerto",
    description: "Mozzarella vegetal, calabacín, pimiento y pesto de albahaca.",
    priceCents: 25900, unitLabel: "Pizza 32 cm",
    ingredients: ["Mozzarella vegetal", "Calabacín", "Pimiento", "Cebolla morada", "Pesto de albahaca"],
    tags: ["Vegano", "Vegetariano"], specs: ["Pizza 32 cm", "Masa madre 48 h"],
    available: true, trackStock: true, stock: 8, lowStockThreshold: 3, prepMinutes: 16, featured: false,
  },

  // ── La Fogata · complementos ────────────────────────────────
  {
    id: "lf-pan-ajo", businessSlug: "la-fogata", categoryId: "lf-complementos", name: "Pan de ajo con parmesano",
    description: "Baguette tostada con mantequilla de ajo y perejil.",
    priceCents: 7900, unitLabel: "Orden",
    ingredients: ["Baguette", "Mantequilla de ajo", "Parmesano", "Perejil"],
    tags: ["Vegetariano"], specs: ["Para compartir", "6 rebanadas"],
    available: true, trackStock: true, stock: 34, lowStockThreshold: 8, prepMinutes: 8, featured: false,
  },
  {
    id: "lf-alitas", businessSlug: "la-fogata", categoryId: "lf-complementos", name: "Alitas glaseadas",
    description: "Ocho piezas con glaseado de chile y miel, aderezo ranch.",
    priceCents: 15900, unitLabel: "Orden 8 pzas",
    ingredients: ["Alitas de pollo", "Glaseado de chile y miel", "Aderezo ranch"],
    tags: ["Picante"], specs: ["8 piezas", "Para compartir"],
    available: true, trackStock: true, stock: 22, lowStockThreshold: 5, prepMinutes: 14, featured: false,
  },
  {
    id: "lf-ensalada", businessSlug: "la-fogata", categoryId: "lf-complementos", name: "Ensalada de la huerta",
    description: "Hojas verdes, jitomate cherry y aderezo de limón y mostaza.",
    priceCents: 13900, unitLabel: "Orden",
    ingredients: ["Hojas verdes", "Jitomate cherry", "Pepino", "Aderezo de limón y mostaza"],
    tags: ["Vegano", "Vegetariano"], specs: ["Para una persona", "Sin lácteos"],
    available: true, trackStock: true, stock: 17, lowStockThreshold: 4, prepMinutes: 7, featured: false,
  },
  {
    id: "lf-papas", businessSlug: "la-fogata", categoryId: "lf-complementos", name: "Papas rústicas",
    description: "Papas con romero, sal de mar y alioli de ajo.",
    priceCents: 8900, unitLabel: "Orden",
    ingredients: ["Papas", "Romero", "Sal de mar", "Alioli de ajo"],
    tags: ["Vegetariano"], specs: ["Para compartir", "Corte rústico"],
    available: true, trackStock: true, stock: 28, lowStockThreshold: 6, prepMinutes: 10, featured: false,
  },

  // ── La Fogata · bebidas ─────────────────────────────────────
  {
    id: "lf-limonada", businessSlug: "la-fogata", categoryId: "lf-bebidas", name: "Limonada de la casa",
    description: "Limón, hierbabuena y un endulzado ligero.",
    priceCents: 5500, unitLabel: "Vaso 16 oz",
    ingredients: ["Limón", "Hierbabuena", "Agua", "Azúcar"],
    tags: ["Vegano", "Vegetariano"], specs: ["16 oz", "Preparada al momento"],
    available: true, trackStock: true, stock: 48, lowStockThreshold: 10, prepMinutes: 3, featured: true,
  },
  {
    id: "lf-coca", businessSlug: "la-fogata", categoryId: "lf-bebidas", name: "Coca-Cola 355 ml",
    description: "Botella de vidrio, bien fría.",
    priceCents: 4200, unitLabel: "Botella 355 ml",
    ingredients: [], tags: [], specs: ["355 ml", "Botella de vidrio"],
    available: true, trackStock: true, stock: 60, lowStockThreshold: 12, prepMinutes: 1, featured: false,
  },
  {
    id: "lf-agua", businessSlug: "la-fogata", categoryId: "lf-bebidas", name: "Agua mineral 600 ml",
    description: "Agua mineral natural.",
    priceCents: 3500, unitLabel: "Botella 600 ml",
    ingredients: [], tags: [], specs: ["600 ml", "Sin gas"],
    available: true, trackStock: true, stock: 54, lowStockThreshold: 12, prepMinutes: 1, featured: false,
  },
  {
    id: "lf-cerveza", businessSlug: "la-fogata", categoryId: "lf-bebidas", name: "Cerveza artesanal",
    description: "Lager local de 355 ml, notas de pan tostado.",
    priceCents: 8900, unitLabel: "Botella 355 ml",
    ingredients: ["Malta", "Lúpulo", "Agua", "Levadura"],
    tags: [], specs: ["355 ml", "Lager local"],
    available: true, trackStock: true, stock: 24, lowStockThreshold: 6, prepMinutes: 1, featured: false,
  },

  // ── La Fogata · postres ─────────────────────────────────────
  {
    id: "lf-tiramisu", businessSlug: "la-fogata", categoryId: "lf-postres", name: "Tiramisú de la casa",
    description: "Mascarpone, espresso y cacao amargo.",
    priceCents: 9500, unitLabel: "Rebanada",
    ingredients: ["Mascarpone", "Café espresso", "Cacao", "Bizcocho"],
    tags: ["Vegetariano", "Favorito"], specs: ["Rebanada", "Hecho en casa"],
    available: true, trackStock: true, stock: 12, lowStockThreshold: 3, prepMinutes: 2, featured: true,
  },
  {
    id: "lf-panna-cotta", businessSlug: "la-fogata", categoryId: "lf-postres", name: "Panna cotta de vainilla",
    description: "Vainilla de Papantla y frutos rojos.",
    priceCents: 8500, unitLabel: "Pieza",
    ingredients: ["Crema", "Vainilla de Papantla", "Frutos rojos"],
    tags: ["Vegetariano"], specs: ["Pieza individual", "Hecho en casa"],
    available: true, trackStock: true, stock: 9, lowStockThreshold: 3, prepMinutes: 2, featured: false,
  },

  // ── Taquería La Brasa ───────────────────────────────────────
  {
    id: "tb-pastor", businessSlug: "taqueria-la-brasa", categoryId: "tb-tacos", name: "Taco al pastor",
    description: "Cerdo adobado al trompo, piña, cebolla y cilantro.",
    priceCents: 3800, unitLabel: "Taco",
    ingredients: ["Cerdo adobado", "Piña", "Cebolla", "Cilantro", "Tortilla de maíz"],
    tags: ["Favorito"], specs: ["Tortilla de maíz", "Salsa verde"],
    available: true, trackStock: true, stock: 140, lowStockThreshold: 24, prepMinutes: 4, featured: true,
  },
  {
    id: "tb-suadero", businessSlug: "taqueria-la-brasa", categoryId: "tb-tacos", name: "Taco de suadero",
    description: "Suadero confitado, cebolla y cilantro.",
    priceCents: 4200, unitLabel: "Taco",
    ingredients: ["Suadero", "Cebolla", "Cilantro", "Tortilla de maíz"],
    tags: [], specs: ["Tortilla de maíz", "Salsa tatemada"],
    available: true, trackStock: true, stock: 96, lowStockThreshold: 18, prepMinutes: 4, featured: false,
  },
  {
    id: "tb-bistec", businessSlug: "taqueria-la-brasa", categoryId: "tb-tacos", name: "Taco de bistec",
    description: "Bistec de res a la brasa con cebolla asada.",
    priceCents: 4500, unitLabel: "Taco",
    ingredients: ["Bistec de res", "Cebolla asada", "Cilantro", "Tortilla de maíz"],
    tags: [], specs: ["Tortilla de maíz", "Salsa roja"],
    available: true, trackStock: true, stock: 78, lowStockThreshold: 16, prepMinutes: 5, featured: false,
  },
  {
    id: "tb-chorizo", businessSlug: "taqueria-la-brasa", categoryId: "tb-tacos", name: "Taco de chorizo argentino",
    description: "Chorizo a la parrilla, chimichurri y cebolla morada.",
    priceCents: 4800, unitLabel: "Taco",
    ingredients: ["Chorizo argentino", "Chimichurri", "Cebolla morada", "Tortilla de maíz"],
    tags: ["Picante"], specs: ["Tortilla de maíz", "Chimichurri de la casa"],
    available: true, trackStock: true, stock: 62, lowStockThreshold: 14, prepMinutes: 5, featured: false,
  },
  {
    id: "tb-nopal", businessSlug: "taqueria-la-brasa", categoryId: "tb-tacos", name: "Taco de nopal asado",
    description: "Nopal a la brasa, cebolla y salsa de chile pasilla.",
    priceCents: 3600, unitLabel: "Taco",
    ingredients: ["Nopal", "Cebolla", "Cilantro", "Salsa de chile pasilla", "Tortilla de maíz"],
    tags: ["Vegano", "Vegetariano"], specs: ["Tortilla de maíz", "Opción sin lácteos"],
    available: true, trackStock: true, stock: 48, lowStockThreshold: 12, prepMinutes: 4, featured: false,
  },
  {
    id: "tb-gringa", businessSlug: "taqueria-la-brasa", categoryId: "tb-especialidades", name: "Gringa de pastor",
    description: "Tortilla de harina, queso y pastor con piña.",
    priceCents: 8900, unitLabel: "Pieza",
    ingredients: ["Tortilla de harina", "Queso", "Cerdo adobado", "Piña"],
    tags: ["Favorito"], specs: ["Tortilla de harina", "Hecha al momento"],
    available: true, trackStock: true, stock: 30, lowStockThreshold: 8, prepMinutes: 8, featured: true,
  },
  {
    id: "tb-quesadilla", businessSlug: "taqueria-la-brasa", categoryId: "tb-especialidades", name: "Quesadilla de flor de calabaza",
    description: "Flor de calabaza, queso Oaxaca y tortilla de maíz.",
    priceCents: 7500, unitLabel: "Pieza",
    ingredients: ["Flor de calabaza", "Queso Oaxaca", "Tortilla de maíz"],
    tags: ["Vegetariano"], specs: ["Tortilla de maíz", "Queso Oaxaca"],
    available: true, trackStock: true, stock: 24, lowStockThreshold: 6, prepMinutes: 8, featured: false,
  },
  {
    id: "tb-volcan", businessSlug: "taqueria-la-brasa", categoryId: "tb-especialidades", name: "Volcán de tuétano",
    description: "Tuétano asado, tortilla dorada y salsa macha.",
    priceCents: 9500, unitLabel: "Pieza",
    ingredients: ["Tuétano", "Tortilla de maíz", "Salsa macha", "Cebolla"],
    tags: ["Picante"], specs: ["Pieza individual", "Salsa macha de la casa"],
    available: true, trackStock: true, stock: 18, lowStockThreshold: 4, prepMinutes: 10, featured: false,
  },
  {
    id: "tb-costillas", businessSlug: "taqueria-la-brasa", categoryId: "tb-compartir", name: "Costillas al carbón",
    description: "Costillas de cerdo glaseadas, cebollitas y tortillas.",
    priceCents: 18900, unitLabel: "Orden 400 g",
    ingredients: ["Costillas de cerdo", "Glaseado de la casa", "Cebollitas", "Tortillas"],
    tags: ["Favorito"], specs: ["400 g", "Incluye 5 tortillas"],
    available: true, trackStock: true, stock: 12, lowStockThreshold: 3, prepMinutes: 18, featured: true,
  },
  {
    id: "tb-elote", businessSlug: "taqueria-la-brasa", categoryId: "tb-compartir", name: "Elote asado",
    description: "Elote entero al carbón con mayonesa, queso y chile.",
    priceCents: 6500, unitLabel: "Pieza",
    ingredients: ["Elote", "Mayonesa", "Queso cotija", "Chile en polvo", "Limón"],
    tags: ["Vegetariano", "Picante"], specs: ["Pieza entera", "Al carbón"],
    available: true, trackStock: true, stock: 26, lowStockThreshold: 6, prepMinutes: 8, featured: false,
  },
  {
    id: "tb-guacamole", businessSlug: "taqueria-la-brasa", categoryId: "tb-compartir", name: "Guacamole de la casa",
    description: "Aguacate, jitomate, cebolla y chile serrano.",
    priceCents: 9500, unitLabel: "Orden",
    ingredients: ["Aguacate", "Jitomate", "Cebolla", "Chile serrano", "Cilantro", "Limón"],
    tags: ["Vegano", "Vegetariano"], specs: ["Para compartir", "Con totopos"],
    available: true, trackStock: true, stock: 14, lowStockThreshold: 4, prepMinutes: 7, featured: false,
  },
  {
    id: "tb-horchata", businessSlug: "taqueria-la-brasa", categoryId: "tb-bebidas", name: "Agua de horchata",
    description: "Arroz, canela y un toque de vainilla.",
    priceCents: 4200, unitLabel: "Vaso 16 oz",
    ingredients: ["Arroz", "Canela", "Vainilla", "Leche"],
    tags: ["Vegetariano"], specs: ["16 oz", "Preparada en casa"],
    available: true, trackStock: true, stock: 40, lowStockThreshold: 10, prepMinutes: 2, featured: true,
  },
  {
    id: "tb-jamaica", businessSlug: "taqueria-la-brasa", categoryId: "tb-bebidas", name: "Agua de jamaica",
    description: "Flor de jamaica, limón y azúcar ligera.",
    priceCents: 4200, unitLabel: "Vaso 16 oz",
    ingredients: ["Flor de jamaica", "Limón", "Azúcar", "Agua"],
    tags: ["Vegano", "Vegetariano"], specs: ["16 oz", "Preparada en casa"],
    available: true, trackStock: true, stock: 42, lowStockThreshold: 10, prepMinutes: 2, featured: false,
  },
  {
    id: "tb-cola", businessSlug: "taqueria-la-brasa", categoryId: "tb-bebidas", name: "Refresco de cola",
    description: "Botella de 355 ml, bien fría.",
    priceCents: 3800, unitLabel: "Botella 355 ml",
    ingredients: [], tags: [], specs: ["355 ml", "Botella de vidrio"],
    available: true, trackStock: true, stock: 52, lowStockThreshold: 12, prepMinutes: 1, featured: false,
  },
  {
    id: "tb-cerveza", businessSlug: "taqueria-la-brasa", categoryId: "tb-bebidas", name: "Cerveza artesanal",
    description: "Lager local de 355 ml.",
    priceCents: 8500, unitLabel: "Botella 355 ml",
    ingredients: ["Malta", "Lúpulo", "Agua", "Levadura"],
    tags: [], specs: ["355 ml", "Lager local"],
    available: true, trackStock: true, stock: 18, lowStockThreshold: 6, prepMinutes: 1, featured: false,
  },
  {
    id: "tb-salsa", businessSlug: "taqueria-la-brasa", categoryId: "tb-extras", name: "Salsa tatemada 250 ml",
    description: "Chile de árbol, jitomate y ajo asados al carbón.",
    priceCents: 4500, unitLabel: "Frasco 250 ml",
    ingredients: ["Chile de árbol", "Jitomate", "Ajo", "Cebolla"],
    tags: ["Picante", "Vegano"], specs: ["250 ml", "Para llevar"],
    available: true, trackStock: true, stock: 32, lowStockThreshold: 8, prepMinutes: 2, featured: false,
  },
  {
    id: "tb-tortillas", businessSlug: "taqueria-la-brasa", categoryId: "tb-extras", name: "Tortillas hechas a mano",
    description: "Cinco piezas de maíz nixtamalizado.",
    priceCents: 3500, unitLabel: "Orden 5 pzas",
    ingredients: ["Maíz nixtamalizado", "Agua", "Cal"],
    tags: ["Vegano", "Vegetariano"], specs: ["5 piezas", "Hechas a mano"],
    available: true, trackStock: true, stock: 44, lowStockThreshold: 10, prepMinutes: 3, featured: false,
  },

  // ── Café Bruma ──────────────────────────────────────────────
  {
    id: "cb-espresso", businessSlug: "cafe-bruma", categoryId: "cb-espresso", name: "Espresso doble",
    description: "Doble shot de la mezcla de la casa, notas de cacao.",
    priceCents: 5500, unitLabel: "Taza 2 oz",
    ingredients: ["Café espresso"], tags: ["Vegano"], specs: ["Doble shot", "Mezcla de la casa"],
    available: true, trackStock: true, stock: 80, lowStockThreshold: 15, prepMinutes: 4, featured: false,
  },
  {
    id: "cb-americano", businessSlug: "cafe-bruma", categoryId: "cb-espresso", name: "Americano",
    description: "Espresso y agua caliente, sin más.",
    priceCents: 5800, unitLabel: "Taza 8 oz",
    ingredients: ["Café espresso", "Agua"], tags: ["Vegano"], specs: ["8 oz", "Mezcla de la casa"],
    available: true, trackStock: true, stock: 75, lowStockThreshold: 15, prepMinutes: 4, featured: false,
  },
  {
    id: "cb-flat-white", businessSlug: "cafe-bruma", categoryId: "cb-espresso", name: "Flat white",
    description: "Doble shot y leche microespumada.",
    priceCents: 7200, unitLabel: "Taza 6 oz",
    ingredients: ["Café espresso", "Leche"], tags: ["Vegetariano"], specs: ["6 oz", "Leche entera"],
    available: true, trackStock: true, stock: 60, lowStockThreshold: 12, prepMinutes: 5, featured: true,
  },
  {
    id: "cb-latte", businessSlug: "cafe-bruma", categoryId: "cb-espresso", name: "Latte de vainilla",
    description: "Espresso, leche y jarabe de vainilla de Papantla.",
    priceCents: 7800, unitLabel: "Taza 10 oz",
    ingredients: ["Café espresso", "Leche", "Vainilla de Papantla"], tags: ["Vegetariano"], specs: ["10 oz", "Vainilla natural"],
    available: true, trackStock: true, stock: 55, lowStockThreshold: 12, prepMinutes: 5, featured: false,
  },
  {
    id: "cb-cappuccino", businessSlug: "cafe-bruma", categoryId: "cb-espresso", name: "Cappuccino",
    description: "Espresso con leche vaporizada y espuma firme.",
    priceCents: 7000, unitLabel: "Taza 8 oz",
    ingredients: ["Café espresso", "Leche"], tags: ["Vegetariano"], specs: ["8 oz", "Leche entera"],
    available: true, trackStock: true, stock: 58, lowStockThreshold: 12, prepMinutes: 5, featured: false,
  },
  {
    id: "cb-coldbrew", businessSlug: "cafe-bruma", categoryId: "cb-espresso", name: "Cold brew 12 oz",
    description: "Extracción en frío de 18 horas, servido sobre hielo.",
    priceCents: 7500, unitLabel: "Vaso 12 oz",
    ingredients: ["Café de extracción en frío", "Agua"], tags: ["Vegano"], specs: ["12 oz", "18 h en frío"],
    available: true, trackStock: true, stock: 38, lowStockThreshold: 8, prepMinutes: 2, featured: true,
  },
  {
    id: "cb-matcha", businessSlug: "cafe-bruma", categoryId: "cb-casa", name: "Matcha latte",
    description: "Matcha ceremonial, leche y un toque de miel.",
    priceCents: 8200, unitLabel: "Taza 10 oz",
    ingredients: ["Matcha ceremonial", "Leche", "Miel"], tags: ["Vegetariano"], specs: ["10 oz", "Matcha ceremonial"],
    available: true, trackStock: true, stock: 26, lowStockThreshold: 6, prepMinutes: 6, featured: false,
  },
  {
    id: "cb-chocolate", businessSlug: "cafe-bruma", categoryId: "cb-casa", name: "Chocolate de agua",
    description: "Cacao de Tabasco, canela y piloncillo.",
    priceCents: 6500, unitLabel: "Taza 8 oz",
    ingredients: ["Cacao de Tabasco", "Canela", "Piloncillo", "Agua"], tags: ["Vegano"], specs: ["8 oz", "Receta de la casa"],
    available: true, trackStock: true, stock: 34, lowStockThreshold: 8, prepMinutes: 5, featured: false,
  },
  {
    id: "cb-croissant", businessSlug: "cafe-bruma", categoryId: "cb-panaderia", name: "Croissant de mantequilla",
    description: "Hojaldre de mantequilla, horneado cada mañana.",
    priceCents: 4800, unitLabel: "Pieza",
    ingredients: ["Harina", "Mantequilla", "Levadura", "Sal"], tags: ["Vegetariano"], specs: ["Horneado del día", "Mantequilla"],
    available: true, trackStock: true, stock: 24, lowStockThreshold: 5, prepMinutes: 2, featured: true,
  },
  {
    id: "cb-masa-madre", businessSlug: "cafe-bruma", categoryId: "cb-panaderia", name: "Pan de masa madre",
    description: "Rebanada gruesa de pan de masa madre tostado.",
    priceCents: 3500, unitLabel: "Rebanada",
    ingredients: ["Harina", "Agua", "Masa madre", "Sal"], tags: ["Vegano", "Vegetariano"], specs: ["Rebanada", "Fermentación 24 h"],
    available: true, trackStock: true, stock: 30, lowStockThreshold: 6, prepMinutes: 2, featured: false,
  },
  {
    id: "cb-concha", businessSlug: "cafe-bruma", categoryId: "cb-panaderia", name: "Concha de temporada",
    description: "Concha de vainilla con costra de cacao.",
    priceCents: 4200, unitLabel: "Pieza",
    ingredients: ["Harina", "Mantequilla", "Vanilla", "Cacao"], tags: ["Vegetariano"], specs: ["Horneada del día", "Receta de temporada"],
    available: true, trackStock: true, stock: 18, lowStockThreshold: 4, prepMinutes: 2, featured: false,
  },
  {
    id: "cb-rol", businessSlug: "cafe-bruma", categoryId: "cb-panaderia", name: "Rol de canela",
    description: "Masa brioche, canela y glaseado ligero.",
    priceCents: 5200, unitLabel: "Pieza",
    ingredients: ["Harina", "Mantequilla", "Canela", "Azúcar glass"], tags: ["Vegetariano"], specs: ["Pieza", "Horneado del día"],
    available: true, trackStock: true, stock: 16, lowStockThreshold: 4, prepMinutes: 2, featured: false,
  },
  {
    id: "cb-tarta-limon", businessSlug: "cafe-bruma", categoryId: "cb-reposteria", name: "Tarta de limón",
    description: "Curd de limón, merengue y base de galleta.",
    priceCents: 7800, unitLabel: "Rebanada",
    ingredients: ["Limón", "Huevo", "Mantequilla", "Galleta", "Merengue"], tags: ["Vegetariano"], specs: ["Rebanada", "Hecha en casa"],
    available: true, trackStock: true, stock: 10, lowStockThreshold: 3, prepMinutes: 2, featured: true,
  },
  {
    id: "cb-grano", businessSlug: "cafe-bruma", categoryId: "cb-llevar", name: "Café en grano Chiapas 250 g",
    description: "Tueste medio, notas de naranja y panela.",
    priceCents: 23500, unitLabel: "Bolsa 250 g",
    ingredients: [], tags: ["Vegano"], specs: ["250 g", "Tueste medio", "Chiapas"],
    available: true, trackStock: true, stock: 20, lowStockThreshold: 5, prepMinutes: 2, featured: false,
  },
  {
    id: "cb-coldbrew-1l", businessSlug: "cafe-bruma", categoryId: "cb-llevar", name: "Cold brew botella 1 L",
    description: "Para servir en casa, listo para acompañar el día.",
    priceCents: 14500, unitLabel: "Botella 1 L",
    ingredients: ["Café de extracción en frío", "Agua"], tags: ["Vegano"], specs: ["1 L", "Listo para servir"],
    available: true, trackStock: true, stock: 12, lowStockThreshold: 4, prepMinutes: 2, featured: false,
  },

  // ── Atelier Nube ────────────────────────────────────────────
  {
    id: "an-camisa-lino", businessSlug: "atelier-nube", categoryId: "an-superiores", name: "Camisa Lino Brisa",
    description: "Camisa oversize de lino, cuello abierto y botones de nácar.",
    priceCents: 89000, unitLabel: "Talla XS–L",
    ingredients: [], tags: ["Nuevo"], specs: ["Lino 100%", "Tallas XS–L", "Azul tinta", "Hecha en México"],
    available: true, trackStock: true, stock: 14, lowStockThreshold: 3, prepMinutes: 4, featured: true,
  },
  {
    id: "an-blusa-seda", businessSlug: "atelier-nube", categoryId: "an-superiores", name: "Blusa Seda Aurora",
    description: "Blusa de seda con manga fluida y caída ligera.",
    priceCents: 125000, unitLabel: "Talla XS–M",
    ingredients: [], tags: ["Edición limitada"], specs: ["Seda 100%", "Tallas XS–M", "Marfil", "Cuidado en seco"],
    available: true, trackStock: true, stock: 8, lowStockThreshold: 2, prepMinutes: 4, featured: false,
  },
  {
    id: "an-playera", businessSlug: "atelier-nube", categoryId: "an-superiores", name: "Camiseta Algodón Peinado",
    description: "Camiseta de corte recto en algodón orgánico suave.",
    priceCents: 49000, unitLabel: "Talla XS–XL",
    ingredients: [], tags: ["Básico"], specs: ["Algodón orgánico", "Tallas XS–XL", "Hueso", "Hecha en México"],
    available: true, trackStock: true, stock: 22, lowStockThreshold: 5, prepMinutes: 3, featured: false,
  },
  {
    id: "an-vestido-midi", businessSlug: "atelier-nube", categoryId: "an-vestidos", name: "Vestido Midi Nube",
    description: "Vestido midi de viscosa con pliegues suaves y cintura marcada.",
    priceCents: 169000, unitLabel: "Talla XS–L",
    ingredients: [], tags: ["Favorito"], specs: ["Viscosa", "Tallas XS–L", "Negro", "Corte midi"],
    available: true, trackStock: true, stock: 9, lowStockThreshold: 2, prepMinutes: 4, featured: true,
  },
  {
    id: "an-vestido-lino", businessSlug: "atelier-nube", categoryId: "an-vestidos", name: "Vestido Lino Puerto",
    description: "Vestido largo de lino con tirantes ajustables.",
    priceCents: 189000, unitLabel: "Talla S–L",
    ingredients: [], tags: ["Nuevo"], specs: ["Lino 100%", "Tallas S–L", "Terracota", "Forro de algodón"],
    available: true, trackStock: true, stock: 6, lowStockThreshold: 2, prepMinutes: 4, featured: false,
  },
  {
    id: "an-conjunto", businessSlug: "atelier-nube", categoryId: "an-vestidos", name: "Conjunto Cárdigan y Top",
    description: "Juego de punto fino en dos piezas, tono arena.",
    priceCents: 159000, unitLabel: "Talla XS–M",
    ingredients: [], tags: ["Edición limitada"], specs: ["Punto fino", "Tallas XS–M", "Arena", "Dos piezas"],
    available: true, trackStock: true, stock: 7, lowStockThreshold: 2, prepMinutes: 4, featured: false,
  },
  {
    id: "an-pantalon-sastre", businessSlug: "atelier-nube", categoryId: "an-inferiores", name: "Pantalón Sastre Bruma",
    description: "Pantalón de tiro alto con pinzas y caída recta.",
    priceCents: 119000, unitLabel: "Talla 26–34",
    ingredients: [], tags: ["Favorito"], specs: ["Mezcla de lana", "Tallas 26–34", "Grafito", "Corte sastre"],
    available: true, trackStock: true, stock: 11, lowStockThreshold: 3, prepMinutes: 3, featured: false,
  },
  {
    id: "an-falda-plisada", businessSlug: "atelier-nube", categoryId: "an-inferiores", name: "Falda Plisada Alba",
    description: "Falda plisada de largo medio con movimiento ligero.",
    priceCents: 95000, unitLabel: "Talla XS–L",
    ingredients: [], tags: [], specs: ["Poliéster reciclado", "Tallas XS–L", "Marfil", "Corte midi"],
    available: true, trackStock: true, stock: 10, lowStockThreshold: 3, prepMinutes: 3, featured: false,
  },
  {
    id: "an-denim", businessSlug: "atelier-nube", categoryId: "an-inferiores", name: "Pantalón Denim Recto",
    description: "Denim rígido de corte recto, tiro medio.",
    priceCents: 109000, unitLabel: "Talla 26–34",
    ingredients: [], tags: [], specs: ["Denim 100% algodón", "Tallas 26–34", "Índigo", "Corte recto"],
    available: true, trackStock: true, stock: 13, lowStockThreshold: 3, prepMinutes: 3, featured: false,
  },
  {
    id: "an-bolsa-piel", businessSlug: "atelier-nube", categoryId: "an-accesorios", name: "Bolsa de Piel Nube",
    description: "Bolsa estructurada de piel, asa corta y cierre magnético.",
    priceCents: 195000, unitLabel: "Pieza",
    ingredients: [], tags: ["Favorito", "Edición limitada"], specs: ["Piel vacuna", "35 × 25 cm", "Café", "Hecha en México"],
    available: true, trackStock: true, stock: 5, lowStockThreshold: 2, prepMinutes: 3, featured: true,
  },
  {
    id: "an-panuelo", businessSlug: "atelier-nube", categoryId: "an-accesorios", name: "Pañuelo de Seda",
    description: "Pañuelo cuadrado de seda con orilla enrollada a mano.",
    priceCents: 39000, unitLabel: "90 × 90 cm",
    ingredients: [], tags: [], specs: ["Seda 100%", "90 × 90 cm", "Rojo señal", "Orilla a mano"],
    available: true, trackStock: true, stock: 16, lowStockThreshold: 4, prepMinutes: 2, featured: false,
  },
  {
    id: "an-cinturon", businessSlug: "atelier-nube", categoryId: "an-accesorios", name: "Cinturón de Piel",
    description: "Cinturón de piel con hebilla de latón mate.",
    priceCents: 65000, unitLabel: "Talla 80–95 cm",
    ingredients: [], tags: [], specs: ["Piel vacuna", "Tallas 80–95 cm", "Negro", "Hebilla de latón"],
    available: true, trackStock: true, stock: 18, lowStockThreshold: 4, prepMinutes: 2, featured: false,
  },
  {
    id: "an-kit-lana", businessSlug: "atelier-nube", categoryId: "an-cuidado", name: "Kit de cuidado de lana",
    description: "Jabón neutro, cepillo de cerdas suaves y paño de lino.",
    priceCents: 27000, unitLabel: "Kit 3 piezas",
    ingredients: [], tags: ["Básico"], specs: ["3 piezas", "Jabón neutro", "Cepillo de cerdas suaves"],
    available: true, trackStock: true, stock: 20, lowStockThreshold: 4, prepMinutes: 2, featured: false,
  },
  {
    id: "an-bufanda-alpaca", businessSlug: "atelier-nube", categoryId: "an-accesorios", name: "Bufanda de Alpaca",
    description: "Bufanda tejida en telar, ligera y cálida.",
    priceCents: 78000, unitLabel: "180 × 35 cm",
    ingredients: [], tags: ["Edición limitada"], specs: ["Alpaca", "180 × 35 cm", "Camel", "Tejida en telar"],
    available: true, trackStock: true, stock: 7, lowStockThreshold: 2, prepMinutes: 2, featured: false,
  },
];

interface SeedOrderItem {
  productId: string;
  quantity: number;
  notes?: string;
}

interface SeedOrderSpec {
  number: number;
  channel: OrderChannel;
  status: OrderStatus;
  deliveryType: DeliveryType;
  customerName: string;
  customerPhone: string;
  address?: string;
  notes?: string;
  items: SeedOrderItem[];
  createdAt: string;
  paymentMethod?: PaymentMethod;
  stockApplied?: boolean;
}

function plusMinutes(iso: string, minutes: number): string {
  return new Date(new Date(iso).getTime() + minutes * 60_000).toISOString();
}

function makeSeedOrder(business: Business, spec: SeedOrderSpec): Order {
  const orderProducts = products.filter((product) => product.businessSlug === business.slug);
  const items: OrderItem[] = spec.items.flatMap((line) => {
    const product = orderProducts.find((candidate) => candidate.id === line.productId);
    if (!product) return [];
    return [
      {
        productId: product.id,
        name: product.name,
        quantity: line.quantity,
        unitPriceCents: product.priceCents,
        ...(line.notes ? { notes: line.notes } : {}),
      },
    ];
  });

  const subtotalCents = items.reduce(
    (sum, item) => sum + item.unitPriceCents * item.quantity,
    0,
  );
  const deliveryFeeCents = deliveryFeeFor(business, subtotalCents, spec.deliveryType);
  const base = business.prepBaseMinutes + 4;

  return {
    id: `order-${business.slug}-${spec.number}`,
    number: spec.number,
    businessSlug: business.slug,
    channel: spec.channel,
    status: spec.status,
    deliveryType: spec.deliveryType,
    customerName: spec.customerName,
    customerPhone: spec.customerPhone,
    ...(spec.address ? { address: spec.address } : {}),
    ...(spec.notes ? { notes: spec.notes } : {}),
    items,
    subtotalCents,
    deliveryFeeCents,
    totalCents: subtotalCents + deliveryFeeCents,
    createdAt: spec.createdAt,
    ...(spec.status !== "pendiente" && spec.status !== "cancelada"
      ? { approvedAt: plusMinutes(spec.createdAt, 5) }
      : {}),
    ...(spec.status === "lista" || spec.status === "entregada"
      ? { readyAt: plusMinutes(spec.createdAt, 30) }
      : {}),
    ...(spec.status === "entregada" ? { completedAt: plusMinutes(spec.createdAt, 48) } : {}),
    ...(spec.status === "cancelada" ? { cancelledAt: plusMinutes(spec.createdAt, 15) } : {}),
    estimatedMinutes: base,
    stockApplied: spec.stockApplied ?? (spec.status !== "pendiente" && spec.status !== "cancelada"),
    ...(spec.paymentMethod ? { paymentMethod: spec.paymentMethod } : {}),
  };
}

function buildOrders(): Order[] {
  const now = new Date();
  const laFogata = businesses[0];
  const taqueria = businesses[1];
  const cafe = businesses[2];
  const atelier = businesses[3];
  if (!laFogata || !taqueria || !cafe || !atelier) return [];

  const orders: Order[] = [];

  // ── Pizzería La Fogata ────────────────────────────────────────
  orders.push(
    makeSeedOrder(laFogata, {
      number: 1039, channel: "mostrador", status: "entregada", deliveryType: "recoger",
      customerName: "Cliente en mostrador", customerPhone: "",
      items: [
        { productId: "lf-hawaiana", quantity: 1 },
        { productId: "lf-papas", quantity: 1 },
        { productId: "lf-coca", quantity: 2 },
      ],
      createdAt: minutesAgo(265, now), paymentMethod: "efectivo",
    }),
    makeSeedOrder(laFogata, {
      number: 1040, channel: "catalogo", status: "entregada", deliveryType: "recoger",
      customerName: "Carlos Mendoza", customerPhone: "55 8812 4470",
      items: [
        { productId: "lf-margarita", quantity: 1 },
        { productId: "lf-alitas", quantity: 1 },
        { productId: "lf-limonada", quantity: 1 },
      ],
      createdAt: minutesAgo(198, now), paymentMethod: "tarjeta",
    }),
    makeSeedOrder(laFogata, {
      number: 1041, channel: "catalogo", status: "entregada", deliveryType: "domicilio",
      customerName: "Andrea Solís", customerPhone: "55 9034 7712",
      address: "Calle Córdoba 27, int. 3, Roma Norte",
      items: [
        { productId: "lf-pera-gorgonzola", quantity: 1 },
        { productId: "lf-ensalada", quantity: 1 },
        { productId: "lf-agua", quantity: 1 },
      ],
      createdAt: minutesAgo(128, now), paymentMethod: "tarjeta",
    }),
    makeSeedOrder(laFogata, {
      number: 1042, channel: "whatsapp", status: "lista", deliveryType: "domicilio",
      customerName: "Valeria Ortiz", customerPhone: "55 7124 8860",
      address: "Calle Jalapa 14, Depto. 2, Roma Sur",
      items: [
        { productId: "lf-funghi", quantity: 2 },
        { productId: "lf-tiramisu", quantity: 1 },
      ],
      createdAt: minutesAgo(48, now), paymentMethod: "efectivo",
    }),
    makeSeedOrder(laFogata, {
      number: 1043, channel: "concierge", status: "en_preparacion", deliveryType: "recoger",
      customerName: "Diego Ramírez", customerPhone: "55 9087 2143",
      items: [
        { productId: "lf-la-fogata", quantity: 1 },
        { productId: "lf-pan-ajo", quantity: 1 },
        { productId: "lf-limonada", quantity: 2 },
      ],
      createdAt: minutesAgo(28, now), paymentMethod: "tarjeta",
    }),
    makeSeedOrder(laFogata, {
      number: 1044, channel: "catalogo", status: "pendiente", deliveryType: "domicilio",
      customerName: "Mariana López", customerPhone: "55 1234 9078",
      address: "Calle Colima 88, int. 4, Roma Norte",
      notes: "Sin cebolla en la de pepperoni. Timbre dos veces.",
      items: [
        { productId: "lf-pepperoni", quantity: 1 },
        { productId: "lf-margarita", quantity: 1 },
        { productId: "lf-alitas", quantity: 1 },
        { productId: "lf-coca", quantity: 2 },
      ],
      createdAt: minutesAgo(12, now),
    }),
    makeSeedOrder(laFogata, {
      number: 1038, channel: "catalogo", status: "entregada", deliveryType: "domicilio",
      customerName: "Regina Castro", customerPhone: "55 7412 0098",
      address: "Av. Amsterdam 240, Condesa",
      items: [
        { productId: "lf-cuatro-quesos", quantity: 1 },
        { productId: "lf-panna-cotta", quantity: 1 },
        { productId: "lf-agua", quantity: 1 },
      ],
      createdAt: daysAgoAt(1, 21, 10, now), paymentMethod: "tarjeta",
    }),
    makeSeedOrder(laFogata, {
      number: 1035, channel: "concierge", status: "entregada", deliveryType: "recoger",
      customerName: "Emilio Nava", customerPhone: "55 6680 3124",
      items: [
        { productId: "lf-napolitana", quantity: 2 },
        { productId: "lf-cerveza", quantity: 2 },
      ],
      createdAt: daysAgoAt(3, 20, 30, now), paymentMethod: "efectivo",
    }),
    makeSeedOrder(laFogata, {
      number: 1031, channel: "catalogo", status: "entregada", deliveryType: "domicilio",
      customerName: "Sofía Herrera", customerPhone: "55 8129 5570",
      address: "Calle Tonalá 51, Roma Norte",
      items: [
        { productId: "lf-vegana", quantity: 1 },
        { productId: "lf-papas", quantity: 1 },
        { productId: "lf-limonada", quantity: 2 },
      ],
      createdAt: daysAgoAt(6, 14, 20, now), paymentMethod: "tarjeta",
    }),
    makeSeedOrder(laFogata, {
      number: 1024, channel: "whatsapp", status: "entregada", deliveryType: "recoger",
      customerName: "Diego Ramírez", customerPhone: "55 9087 2143",
      items: [
        { productId: "lf-la-fogata", quantity: 1 },
        { productId: "lf-tiramisu", quantity: 1 },
      ],
      createdAt: daysAgoAt(12, 19, 40, now), paymentMethod: "efectivo",
    }),
    makeSeedOrder(laFogata, {
      number: 1016, channel: "catalogo", status: "entregada", deliveryType: "domicilio",
      customerName: "Ana Belén Ríos", customerPhone: "55 5590 1128",
      address: "Calle Durango 180, Roma Norte",
      items: [
        { productId: "lf-margarita", quantity: 2 },
        { productId: "lf-alitas", quantity: 1 },
        { productId: "lf-coca", quantity: 2 },
      ],
      createdAt: daysAgoAt(21, 13, 15, now), paymentMethod: "tarjeta",
    }),
    makeSeedOrder(laFogata, {
      number: 1008, channel: "catalogo", status: "entregada", deliveryType: "recoger",
      customerName: "Luis Beltrán", customerPhone: "55 3241 6789",
      items: [
        { productId: "lf-prosciutto", quantity: 1 },
        { productId: "lf-ensalada", quantity: 1 },
        { productId: "lf-cerveza", quantity: 1 },
      ],
      createdAt: daysAgoAt(27, 20, 5, now), paymentMethod: "tarjeta",
    }),
  );

  // ── Taquería La Brasa ─────────────────────────────────────────
  orders.push(
    makeSeedOrder(taqueria, {
      number: 2138, channel: "mostrador", status: "entregada", deliveryType: "recoger",
      customerName: "Cliente en mostrador", customerPhone: "",
      items: [
        { productId: "tb-pastor", quantity: 4 },
        { productId: "tb-suadero", quantity: 2 },
        { productId: "tb-horchata", quantity: 2 },
      ],
      createdAt: minutesAgo(172, now), paymentMethod: "efectivo",
    }),
    makeSeedOrder(taqueria, {
      number: 2139, channel: "catalogo", status: "entregada", deliveryType: "domicilio",
      customerName: "Fernanda Ruiz", customerPhone: "55 6712 4410",
      address: "Av. División del Norte 902, Del Valle",
      items: [
        { productId: "tb-bistec", quantity: 3 },
        { productId: "tb-guacamole", quantity: 1 },
        { productId: "tb-jamaica", quantity: 2 },
      ],
      createdAt: minutesAgo(96, now), paymentMethod: "tarjeta",
    }),
    makeSeedOrder(taqueria, {
      number: 2140, channel: "concierge", status: "en_preparacion", deliveryType: "domicilio",
      customerName: "Iván Torres", customerPhone: "55 8901 2244",
      address: "Calle Adolfo Prieto 41, Del Valle",
      notes: "Salsa aparte, por favor.",
      items: [
        { productId: "tb-pastor", quantity: 6 },
        { productId: "tb-quesadilla", quantity: 2 },
        { productId: "tb-horchata", quantity: 2 },
      ],
      createdAt: minutesAgo(25, now), paymentMethod: "efectivo",
    }),
    makeSeedOrder(taqueria, {
      number: 2141, channel: "catalogo", status: "pendiente", deliveryType: "recoger",
      customerName: "Paola Méndez", customerPhone: "55 4470 8123",
      notes: "Todo para llevar, con dos salsas extra.",
      items: [
        { productId: "tb-costillas", quantity: 1 },
        { productId: "tb-tortillas", quantity: 2 },
        { productId: "tb-salsa", quantity: 1 },
        { productId: "tb-cola", quantity: 2 },
      ],
      createdAt: minutesAgo(9, now),
    }),
    makeSeedOrder(taqueria, {
      number: 2135, channel: "catalogo", status: "entregada", deliveryType: "domicilio",
      customerName: "Tomás Iriarte", customerPhone: "55 2390 7712",
      address: "Calle Piña 12, Del Valle",
      items: [
        { productId: "tb-pastor", quantity: 8 },
        { productId: "tb-guacamole", quantity: 1 },
        { productId: "tb-horchata", quantity: 3 },
      ],
      createdAt: daysAgoAt(2, 22, 10, now), paymentMethod: "tarjeta",
    }),
    makeSeedOrder(taqueria, {
      number: 2128, channel: "whatsapp", status: "entregada", deliveryType: "recoger",
      customerName: "Rocío Fuentes", customerPhone: "55 7120 9080",
      items: [
        { productId: "tb-costillas", quantity: 1 },
        { productId: "tb-elote", quantity: 2 },
        { productId: "tb-cerveza", quantity: 2 },
      ],
      createdAt: daysAgoAt(8, 19, 45, now), paymentMethod: "efectivo",
    }),
    makeSeedOrder(taqueria, {
      number: 2119, channel: "catalogo", status: "entregada", deliveryType: "domicilio",
      customerName: "Daniela Rojo", customerPhone: "55 6110 4521",
      address: "Av. Universidad 301, Coyoacán",
      items: [
        { productId: "tb-bistec", quantity: 5 },
        { productId: "tb-nopal", quantity: 2 },
        { productId: "tb-jamaica", quantity: 2 },
      ],
      createdAt: daysAgoAt(19, 14, 30, now), paymentMethod: "tarjeta",
    }),
  );

  // ── Café Bruma ────────────────────────────────────────────────
  orders.push(
    makeSeedOrder(cafe, {
      number: 868, channel: "mostrador", status: "entregada", deliveryType: "recoger",
      customerName: "Cliente en mostrador", customerPhone: "",
      items: [
        { productId: "cb-flat-white", quantity: 1 },
        { productId: "cb-croissant", quantity: 2 },
      ],
      createdAt: minutesAgo(155, now), paymentMethod: "tarjeta",
    }),
    makeSeedOrder(cafe, {
      number: 869, channel: "catalogo", status: "entregada", deliveryType: "recoger",
      customerName: "Renata Ponce", customerPhone: "55 8934 1102",
      items: [
        { productId: "cb-coldbrew", quantity: 1 },
        { productId: "cb-tarta-limon", quantity: 1 },
      ],
      createdAt: minutesAgo(52, now), paymentMethod: "efectivo",
    }),
    makeSeedOrder(cafe, {
      number: 870, channel: "concierge", status: "en_preparacion", deliveryType: "domicilio",
      customerName: "Santiago León", customerPhone: "55 7712 0634",
      address: "Calle Tonalá 77, Roma Norte",
      notes: "Un latte sin azúcar y el otro normal.",
      items: [
        { productId: "cb-latte", quantity: 2 },
        { productId: "cb-rol", quantity: 1 },
        { productId: "cb-americano", quantity: 1 },
      ],
      createdAt: minutesAgo(18, now), paymentMethod: "tarjeta",
    }),
    makeSeedOrder(cafe, {
      number: 871, channel: "catalogo", status: "pendiente", deliveryType: "recoger",
      customerName: "Camila Ríos", customerPhone: "55 6122 8904",
      items: [
        { productId: "cb-matcha", quantity: 1 },
        { productId: "cb-concha", quantity: 1 },
      ],
      createdAt: minutesAgo(6, now),
    }),
    makeSeedOrder(cafe, {
      number: 865, channel: "catalogo", status: "entregada", deliveryType: "domicilio",
      customerName: "Jorge Lozano", customerPhone: "55 3412 9087",
      address: "Calle Orizaba 120, Roma Norte",
      items: [
        { productId: "cb-grano", quantity: 1 },
        { productId: "cb-croissant", quantity: 2 },
        { productId: "cb-flat-white", quantity: 1 },
      ],
      createdAt: daysAgoAt(1, 9, 20, now), paymentMethod: "tarjeta",
    }),
    makeSeedOrder(cafe, {
      number: 860, channel: "catalogo", status: "entregada", deliveryType: "recoger",
      customerName: "Mariana Ledesma", customerPhone: "55 8210 4432",
      items: [
        { productId: "cb-coldbrew-1l", quantity: 1 },
        { productId: "cb-tarta-limon", quantity: 2 },
      ],
      createdAt: daysAgoAt(4, 17, 40, now), paymentMethod: "efectivo",
    }),
    makeSeedOrder(cafe, {
      number: 852, channel: "whatsapp", status: "entregada", deliveryType: "domicilio",
      customerName: "Pablo Mena", customerPhone: "55 9012 7745",
      address: "Calle Colima 40, Roma Norte",
      items: [
        { productId: "cb-matcha", quantity: 2 },
        { productId: "cb-masa-madre", quantity: 2 },
      ],
      createdAt: daysAgoAt(11, 10, 15, now), paymentMethod: "tarjeta",
    }),
    makeSeedOrder(cafe, {
      number: 843, channel: "catalogo", status: "entregada", deliveryType: "recoger",
      customerName: "Lucía Bermúdez", customerPhone: "55 5640 2201",
      items: [
        { productId: "cb-cappuccino", quantity: 2 },
        { productId: "cb-concha", quantity: 2 },
        { productId: "cb-grano", quantity: 1 },
      ],
      createdAt: daysAgoAt(22, 8, 50, now), paymentMethod: "efectivo",
    }),
  );

  // ── Atelier Nube ──────────────────────────────────────────────
  orders.push(
    makeSeedOrder(atelier, {
      number: 409, channel: "catalogo", status: "entregada", deliveryType: "recoger",
      customerName: "Regina Alba", customerPhone: "55 7102 3367",
      items: [
        { productId: "an-camisa-lino", quantity: 1 },
        { productId: "an-panuelo", quantity: 1 },
      ],
      createdAt: minutesAgo(290, now), paymentMethod: "tarjeta",
    }),
    makeSeedOrder(atelier, {
      number: 410, channel: "catalogo", status: "entregada", deliveryType: "domicilio",
      customerName: "Paula Iturbe", customerPhone: "55 4380 9012",
      address: "Calle Havre 22, Juárez",
      items: [
        { productId: "an-vestido-midi", quantity: 1 },
        { productId: "an-bolsa-piel", quantity: 1 },
      ],
      createdAt: minutesAgo(118, now), paymentMethod: "tarjeta",
    }),
    makeSeedOrder(atelier, {
      number: 411, channel: "concierge", status: "en_preparacion", deliveryType: "domicilio",
      customerName: "Ximena Sáenz", customerPhone: "55 8810 7724",
      address: "Calle Génova 14, Juárez",
      notes: "Envolver para regalo, por favor.",
      items: [
        { productId: "an-vestido-lino", quantity: 1 },
        { productId: "an-cinturon", quantity: 1 },
      ],
      createdAt: minutesAgo(42, now), paymentMethod: "tarjeta",
    }),
    makeSeedOrder(atelier, {
      number: 412, channel: "catalogo", status: "pendiente", deliveryType: "recoger",
      customerName: "Alejandra Rivas", customerPhone: "55 3321 8890",
      notes: "¿Podrían envolverlo para regalo? Paso por él a las 18:00.",
      items: [
        { productId: "an-conjunto", quantity: 1 },
        { productId: "an-falda-plisada", quantity: 1 },
      ],
      createdAt: minutesAgo(20, now),
    }),
    makeSeedOrder(atelier, {
      number: 405, channel: "catalogo", status: "entregada", deliveryType: "domicilio",
      customerName: "Sofía Villalobos", customerPhone: "55 7711 2203",
      address: "Calle Roma 45, Juárez",
      items: [
        { productId: "an-blusa-seda", quantity: 1 },
        { productId: "an-bufanda-alpaca", quantity: 1 },
      ],
      createdAt: daysAgoAt(2, 18, 20, now), paymentMethod: "tarjeta",
    }),
    makeSeedOrder(atelier, {
      number: 398, channel: "whatsapp", status: "entregada", deliveryType: "recoger",
      customerName: "Valeria Vega", customerPhone: "55 6621 7720",
      items: [
        { productId: "an-pantalon-sastre", quantity: 1 },
        { productId: "an-playera", quantity: 2 },
        { productId: "an-kit-lana", quantity: 1 },
      ],
      createdAt: daysAgoAt(9, 13, 10, now), paymentMethod: "efectivo",
    }),
    makeSeedOrder(atelier, {
      number: 387, channel: "catalogo", status: "entregada", deliveryType: "domicilio",
      customerName: "Renata Galindo", customerPhone: "55 8021 6644",
      address: "Calle Versalles 9, Juárez",
      items: [
        { productId: "an-denim", quantity: 1 },
        { productId: "an-panuelo", quantity: 1 },
        { productId: "an-bolsa-piel", quantity: 1 },
      ],
      createdAt: daysAgoAt(24, 16, 45, now), paymentMethod: "tarjeta",
    }),
  );

  return orders;
}

export function createDemoState(): DemoState {
  return {
    version: DEMO_VERSION,
    seededAt: new Date().toISOString(),
    businesses,
    categories,
    products,
    orders: buildOrders(),
    carts: {},
    chats: {},
    session: null,
  };
}
