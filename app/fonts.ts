import { Dela_Gothic_One, M_PLUS_Rounded_1c } from "next/font/google";

export const display = Dela_Gothic_One({
  weight: "400",
  preload: false,
  display: "swap",
  variable: "--font-display",
});

export const body = M_PLUS_Rounded_1c({
  weight: ["500", "800"],
  preload: false,
  display: "swap",
  variable: "--font-body",
});
