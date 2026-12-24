import { createElement } from "react";
import { MdCategory } from "react-icons/md";
import iconMap from "@/lib/iconMap";

/** The picture with this name in `iconMap`, or a plain one when there is none. */
export default function NamedIcon({ name, className }: { name: string; className?: string }) {
  return createElement(iconMap[name] ?? MdCategory, { className });
}
