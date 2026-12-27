import Link from "next/link";
import LanguageSwitcher from "@/components/ui/LanguageSwitcher";
import Logo from "@/components/ui/Logo";

/** The logo and the language switch, for a page outside the sections of the site. */
export default function PlainHeader() {
  return (
    <header className="p-6 flex items-center justify-between">
      <Link href="/" aria-label="TaskHub" className="flex items-center">
        <Logo size={32} />
      </Link>
      <LanguageSwitcher />
    </header>
  );
}
