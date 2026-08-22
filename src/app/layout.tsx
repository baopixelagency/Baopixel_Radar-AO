import type { Metadata } from 'next';
import Link from 'next/link';
import { Archivo } from 'next/font/google';
import './globals.css';

// Une seule famille variable : l'axe de largeur donne aux titres leur présence,
// et les chiffres tabulaires tiennent les colonnes de montants alignées.
const archivo = Archivo({
  subsets: ['latin'],
  axes: ['wdth'],
  variable: '--font-archivo',
});

export const metadata: Metadata = {
  title: 'BaoPixel — Radar Appels d’offres',
  description: 'Veille et pipeline des appels d’offres adressables par BaoPixel.',
};

const NAV = [
  { href: '/', label: 'Radar' },
  { href: '/pipeline', label: 'Pipeline' },
  { href: '/prospection', label: 'Prospection' },
  { href: '/ajouter', label: 'Ajouter' },
  { href: '/sources', label: 'Sources' },
];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body className={`${archivo.variable} min-h-screen`}>
        <header className="sticky top-0 z-20 border-b border-line bg-card/90 backdrop-blur">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
            <Link href="/" className="font-display text-lg font-extrabold tracking-tight">
              <span className="text-violet">Bao</span>
              <span className="text-orange">Pixel</span>
              <span className="ml-2 font-sans text-sm font-medium text-gris">Radar AO</span>
            </Link>
            <nav className="flex items-center gap-1 text-sm">
              {NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="rounded-lg px-3 py-1.5 font-medium text-gris transition hover:bg-violet-l hover:text-violet"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
      </body>
    </html>
  );
}
