import Image from "next/image";
import Link from "next/link";
import Logo from "@/public/logo.svg";

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-3xl px-6 py-10">
      <nav className="mb-10 flex items-center justify-between text-sm">
        <Link href="/" className="flex items-center gap-2.5">
          <Image src={Logo} alt="" width={28} height={28} className="size-7" />
          <span className="text-base font-semibold tracking-tight">
            Live Voice
          </span>
        </Link>
        <div className="flex gap-5 text-muted-foreground">
          <Link href="/terms" className="hover:text-foreground">
            Terms
          </Link>
          <Link href="/privacy" className="hover:text-foreground">
            Privacy
          </Link>
        </div>
      </nav>
      {children}
    </div>
  );
}
