"use client";

import { useReducedMotion } from "framer-motion";
import Marquee from "react-fast-marquee";

const BRANDS = [
  "DATASTREAM",
  "CLOUDCORE",
  "NOVUS AI",
  "VECTOR LABS",
  "METRIC",
  "SYNAPSE",
  "ORBIT",
];

export default function MarqueeBrands() {
  const still = useReducedMotion();
  const items = [...BRANDS, ...BRANDS, ...BRANDS];
  return (
    <Marquee
      play={!still}
      gradient={false}
      speed={50}
      pauseOnHover
      className="grayscale opacity-80"
    >
      {items.map((name, i) => (
        <span
          key={i}
          lang="en"
          className="font-black text-xl tracking-tighter text-primary mx-10"
        >
          {name}
        </span>
      ))}
    </Marquee>
  );
}
