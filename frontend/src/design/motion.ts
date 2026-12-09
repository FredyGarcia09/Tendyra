import type { Transition, Variants } from "motion/react";

/** Presets de motion: solo transform/opacity. `MotionConfig reducedMotion="user"` los neutraliza. */
export const easeOutExpo = [0.16, 1, 0.3, 1] as const;

export const spring: Transition = { type: "spring", stiffness: 380, damping: 32, mass: 0.8 };
export const fast: Transition = { duration: 0.18, ease: easeOutExpo };
export const slow: Transition = { duration: 0.45, ease: easeOutExpo };

export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: slow },
};

export const fade: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: fast },
};

export const scaleIn: Variants = {
  hidden: { opacity: 0, scale: 0.96 },
  show: { opacity: 1, scale: 1, transition: fast },
};

/** Contenedor de reveals escalonados. */
export const stagger: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06, delayChildren: 0.04 } },
};

export const slideRight: Variants = {
  hidden: { x: "100%" },
  show: { x: 0, transition: spring },
  exit: { x: "100%", transition: fast },
};

export const slideUp: Variants = {
  hidden: { y: "100%" },
  show: { y: 0, transition: spring },
  exit: { y: "100%", transition: fast },
};
