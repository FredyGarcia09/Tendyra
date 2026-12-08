# Sistema visual — "Noir Signal"

Concepto: lujo editorial + urgencia de ticket de cocina. Rojo señal sobre negros y grises. Solo modo oscuro activo; `light` (dominancia de blancos/hueso) definido en tokens pero sin toggle.

## Paleta
ink: 950 `#070708` · 900 `#0E0E10` · 800 `#16161A` · 700 `#1F1F24`
graphite: 600 `#2C2C33` · 500 `#4A4A55` · 400 `#7A7A86` · 300 `#A8A8B3` · 200 `#D4D4DA` · 100 `#ECECEF` · bone-50 `#F7F6F3`
signal (rojo): 400 `#FF3B4E` · 500 `#E5172F` · 600 `#C10F25` · 700 `#8F0B1C`

Tokens semánticos (`@theme` + `[data-theme=dark|light]`): `bg, surface, surface-2, fg, muted, line, accent, accent-strong`. Los componentes usan **solo** tokens.

## Tipografía (Fontsource, self-hosted)
Display **Instrument Serif** (itálicas como acento) · cuerpo **Hanken Grotesk** variable · precios/cifras **JetBrains Mono** variable, tabular.

## Firmas visuales
Grano sutil, hairlines/retícula, “línea de señal” roja entre secciones, marquesina de giros (Ropa · Comida · Ferretería · Café…), spotlight que sigue el cursor en tarjetas, tickets con borde perforado, animación de “ticket impreso” al cobrar, item que vuela al carrito, contadores que ruedan, reveals escalonados, View Transitions entre rutas.

## Anti-clichés (prohibido)
Gradientes morado/azul, glassmorphism genérico, ✨/robots para la IA, Inter/Poppins, blobs. La IA es el **Concierge**: forma de onda/señal roja.

## Rendimiento y accesibilidad
Animar solo `transform`/`opacity`; respetar `prefers-reduced-motion`; rutas lazy; JS inicial < 200 KB gz; contraste AA; foco visible; táctil ≥ 44px; mobile-first (POS usable en teléfono/tablet).
