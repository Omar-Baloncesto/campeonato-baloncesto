import Image from 'next/image';
import campeonPhoto from '../../public/campeon-2026.webp';

/**
 * Hero block for the tournament champion, shown at the top of the home page
 * on web and mobile. Uses a static import so Next/Image gets intrinsic
 * dimensions and there's no layout shift while the optimized image loads.
 */
export default function ChampionHero() {
  return (
    <section
      aria-label="Campeón del torneo"
      className="relative overflow-hidden border-b border-gold/30 bg-black"
    >
      <div className="relative w-full">
        <Image
          src={campeonPhoto}
          alt="Olympiacos, campeón del Campeonato Baloncesto Cúcuta · Segundo Semestre 2026"
          priority
          placeholder="blur"
          sizes="100vw"
          className="w-full h-[280px] sm:h-[380px] md:h-[460px] object-cover object-top"
        />
        {/* Dark overlay that keeps the text readable without hiding the trophy. */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/40" />
        {/* Gold corner accents. */}
        <div className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-gold/20" />

        <div className="absolute inset-x-0 bottom-0 px-5 md:px-8 pb-5 md:pb-7">
          <div className="flex items-end justify-between gap-4 flex-wrap">
            <div className="min-w-0">
              <div className="flex items-center gap-2 mb-2">
                <span className="text-[10px] md:text-[11px] font-bold tracking-[0.25em] text-gold uppercase">
                  Campeón · Segundo Semestre 2026
                </span>
                <span className="h-px flex-1 min-w-[20px] bg-gradient-to-r from-gold/70 to-transparent" />
              </div>
              <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)]">
                <span className="gradient-text">OLYMPIACOS</span>
              </h1>
              <p className="mt-1 text-xs md:text-sm text-white/80 drop-shadow">
                Campeón del Campeonato de Baloncesto · Cúcuta
              </p>
            </div>
            <div
              className="shrink-0 flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/50 backdrop-blur-sm border border-gold/40"
              aria-hidden="true"
            >
              <span className="text-xl md:text-2xl">🏆</span>
              <span className="text-[11px] md:text-xs font-bold tracking-wider text-gold uppercase">
                2026
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
