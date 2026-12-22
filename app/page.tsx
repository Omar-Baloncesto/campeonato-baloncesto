'use client';
import {fetchSheet} from './lib/consulta';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image, { type StaticImageData } from 'next/image';
import miamiHeatPhoto from '../public/teams/miami-heat.jpg';
import brooklynNetsPhoto from '../public/teams/brooklyn-nets.jpg';
import bostonCelticsPhoto from '../public/teams/boston-celtics.jpg';
import oklahomaCityThunderPhoto from '../public/teams/oklahoma-city-thunder.jpg';
import losAngelesLakersPhoto from '../public/teams/los-angeles-lakers.jpg';
import torontoRaptorsPhoto from '../public/teams/toronto-raptors.jpg';
import { TEAMS, firstHexInRow, getTeamPhotoUrl } from './lib/constants';
import LoadingState, { ErrorState } from './components/LoadingState';
import DataFreshness from './components/DataFreshness';
import ExportButton from './components/ExportButton';
import ChampionHero from './components/ChampionHero';
import { buildFilename } from './lib/export';
import { exportEquiposPdf } from './lib/export-pdf';

// Static imports give Next/Image the intrinsic width/height so we get no
// layout shift while the optimized version is loading.
const TEAM_PHOTOS: Record<string, StaticImageData> = {
  '1': miamiHeatPhoto,
  '2': brooklynNetsPhoto,
  '3': bostonCelticsPhoto,
  '4': oklahomaCityThunderPhoto,
  '5': losAngelesLakersPhoto,
  '6': torontoRaptorsPhoto,
};

interface Equipo {
  id: string;
  nombre: string;
  hexColor: string;
}

interface TeamStats {
  nombre: string;
  pj: number;
  pg: number;
  pp: number;
  puntosAnotados: number;
  puntosRecibidos: number;
  diferencia: number;
  puntos: number;
  puesto: string;
}

export default function Dashboard() {
  const [equipos, setEquipos] = useState<Equipo[]>([]);
  const [calendar,setCalendar]=useState({count:0,days:0,champion:'',original:false});
  const [totalJugadores, setTotalJugadores] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [statsMap, setStatsMap] = useState<Record<string, TeamStats>>({});
  const [topScorers, setTopScorers] = useState<Record<string, { nombre: string; puntos: number }>>({});
  const [expandedTeam, setExpandedTeam] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const fetchData = useCallback(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const { signal } = controller;

    setLoading(true);
    setError(false);

    Promise.all([
      fetchSheet('/api/sheets?sheet=EQUIPOS', { signal }).then(r => r.json()),
      fetchSheet('/api/sheets?sheet=JUGADORES', { signal }).then(r => r.json()),
      fetchSheet('/api/sheets?sheet=TablaPosiciones', { signal }).then(r => r.json()),
      fetchSheet('/api/sheets?sheet=PuntosJugadores', { signal }).then(r => r.json()),
      fetchSheet('/api/sheets?sheet=FIXTURE',{signal}).then(r=>r.json()),
    ])
      .then(([eqData, jugData, posData, ptsData,fixture]) => {
        if (signal.aborted) return;
        const teamNames: Record<string, string> = {};
        if (eqData.success && Array.isArray(eqData.data) && eqData.data.length > 1) {
          const rows = eqData.data.slice(1).filter((r: string[]) => r[1]);
          setEquipos(rows.map((r: string[]) => ({
            id: r[0], nombre: r[1], hexColor: firstHexInRow(r) || '#888888',
          })));
          rows.forEach((r: string[]) => { teamNames[r[0]] = r[1]; });
        }
        // Build player->team map from JUGADORES
        const playerTeam: Record<string, string> = {};
        if (jugData.success && Array.isArray(jugData.data) && jugData.data.length > 1) {
          const jugRows = jugData.data.slice(1).filter((r: string[]) => r[1]);
          setTotalJugadores(jugRows.length);
          jugRows.forEach((r: string[]) => {
            if (r[1] && r[2]) {
              playerTeam[r[1].trim()] = teamNames[r[2]] || '';
            }
          });
        }
        if (posData.success && Array.isArray(posData.data) && posData.data.length > 1) {
          const pos=posData.data;
          const final=/PLAY/i.test(pos[0]?.[11])?21:12;
          const a=pos[final]||[],b=pos[final+1]||[];
          const matches:string[][]=(fixture.data||[]).slice(1).filter((r:string[])=>r[0]);
          setCalendar({count:matches.length,days:new Set(matches.map(m=>m[1])).size,
            champion:+a[17]>+b[17]?a[11]:+b[17]>+a[17]?b[11]:'',
            original:matches[0]?.[5]==='8/08/2026'||matches[0]?.[5]==='08/08/2026'});
          const map: Record<string, TeamStats> = {};
          posData.data.slice(1).filter((r: string[]) => r[0]).forEach((r: string[]) => {
            map[r[0]] = {
              nombre: r[0],
              pj: Number(r[1]) || 0,
              pg: Number(r[2]) || 0,
              pp: Number(r[3]) || 0,
              puntosAnotados: Number(r[4]) || 0,
              puntosRecibidos: Number(r[5]) || 0,
              diferencia: Number(r[6]) || 0,
              puntos: Number(r[7]) || 0,
              puesto: r[8] || '',
            };
          });
          setStatsMap(map);
        }
        // Find top scorer per team
        if (ptsData.success && Array.isArray(ptsData.data) && ptsData.data.length > 1) {
          const scorers: Record<string, { nombre: string; puntos: number }> = {};
          ptsData.data.slice(1)
            .filter((r: string[]) => r[7] && r[7] !== 'NOMBRE JUGADOR')
            .forEach((r: string[]) => {
              const playerName = r[7].trim();
              const pts = parseFloat(r[8]) || 0;
              const teamName = playerTeam[playerName];
              if (teamName && (!scorers[teamName] || pts > scorers[teamName].puntos)) {
                scorers[teamName] = { nombre: playerName, puntos: pts };
              }
            });
          setTopScorers(scorers);
        }
        if (!eqData.success && !jugData.success) setError(true);
        else setLastUpdated(new Date());
        setLoading(false);
      })
      .catch((err) => {
        if (err?.name === 'AbortError' || signal.aborted) return;
        setError(true);
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    const initial=window.setTimeout(fetchData,0);
    return () => { clearTimeout(initial);abortRef.current?.abort(); };
  }, [fetchData]);

  // Color desde la hoja EQUIPOS. El blanco se muestra BLANCO con borde gris
  // (ver el borde en el punto); para el PDF se usa gris claro por visibilidad.
  const safeColor = (hex: string) =>
    (hex || '').toUpperCase() === '#FFFFFF' ? '#CCCCCC' : hex || '#888888';
  const badgeColor = (eq: Equipo) => eq.hexColor || '#888888';
  const isWhiteHex = (hex: string) => (hex || '').toUpperCase() === '#FFFFFF';

  const stats = useMemo(() => ([
    { value: loading?'…':String(equipos.length), label: 'Equipos', icon: '🏀' },
    { value: loading?'…':String(calendar.count), label: 'Partidos de liga', icon: '🗓' },
    { value: loading ? '...' : String(totalJugadores), label: 'Jugadores', icon: '👥' },
    { value: loading?'…':String(calendar.days), label: 'Jornadas', icon: '🏆' },
  ]), [loading, totalJugadores,calendar,equipos.length]);

  const equiposConStats = useMemo(() => equipos.map((eq, idx) => {
    const st = statsMap[eq.nombre];
    const pj = st?.pj || 1;
    return {
      eq,
      idx,
      st,
      ppgOff: st ? (st.puntosAnotados / pj).toFixed(1) : '—',
      ppgDef: st ? (st.puntosRecibidos / pj).toFixed(1) : '—',
      ratio: st && st.puntosRecibidos > 0
        ? (st.puntosAnotados / st.puntosRecibidos).toFixed(2)
        : '—',
      winPct: st ? ((st.pg / pj) * 100).toFixed(0) : '—',
    };
  }), [equipos, statsMap]);

  const handleExportPdf = useCallback(async (destination: 'download' | 'whatsapp' | 'share') => {
    await exportEquiposPdf({
      title: 'Campeonato de Baloncesto · Cúcuta',
      subtitle: 'Equipos participantes',
      filename: buildFilename('equipos'),
      destination,
      rows: equiposConStats.map(({ eq, st, ppgOff, ppgDef, ratio, winPct }) => ({
        nombre: eq.nombre,
        photoSrc: calendar.original?(getTeamPhotoUrl(eq.id)??TEAMS[eq.id]?.photo??null):null,
        color: safeColor(eq.hexColor),
        puesto: st?.puesto,
        puntos: st?.puntos,
        pj: st?.pj,
        pg: st?.pg,
        pp: st?.pp,
        puntosAnotados: st?.puntosAnotados,
        puntosRecibidos: st?.puntosRecibidos,
        diferencia: st?.diferencia,
        ppgOff,
        ppgDef,
        ratio,
        winPct,
        topScorer: topScorers[eq.nombre] ?? null,
      })),
    });
  }, [equiposConStats, topScorers,calendar.original]);

  return (
    <div className="animate-fade-in">
      {calendar.champion&&(calendar.original&&calendar.champion==='OLYMPIACOS'?<ChampionHero />:
        <div className="p-6 text-center bg-bg-secondary"><span className="uppercase tracking-widest text-gold">Campeón</span>
        <h2 className="text-3xl font-bold">{calendar.champion}</h2></div>)}
      {/* Stats bar with icons */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-bg-darkest border-b border-border-light">
        {stats.map((s, i) => (
          <div
            key={s.label}
            className="bg-bg-secondary px-4 py-4 md:px-5 md:py-5 text-center group hover:bg-bg-card transition-colors relative overflow-hidden"
          >
            {/* Subtle gradient accent */}
            <div className="absolute inset-0 bg-gradient-to-b from-gold/[0.02] to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            <div className="relative">
              <div className="text-lg mb-1 opacity-60">{s.icon}</div>
              <div className="text-2xl md:text-3xl font-bold gradient-text count-up" style={{ animationDelay: `${i * 100}ms` }}>
                {s.value}
              </div>
              <div className="text-[11px] text-text-muted uppercase tracking-wider mt-1">{s.label}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Team cards */}
      <section className="p-4 md:p-6" aria-label="Equipos participantes">
        <div className="glass-card rounded-xl p-4 md:p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-sm text-text-muted uppercase tracking-widest flex items-center gap-2">
              <span className="w-1 h-4 bg-gold rounded-full" />
              Equipos participantes
            </h2>
            <div className="flex items-center gap-3">
              <ExportButton
                onExportPdf={handleExportPdf}
                disabled={loading || error || equipos.length === 0}
              />
              <DataFreshness lastUpdated={lastUpdated} onRefresh={fetchData} loading={loading} />
            </div>
          </div>

          {loading ? (
            <LoadingState message="Cargando equipos..." />
          ) : error ? (
            <ErrorState
              message="No se pudieron cargar los equipos. Verifica tu conexión a internet."
              onRetry={fetchData}
            />
          ) : (
            <div id="equipos-export-root" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 items-start gap-4 stagger-children">
              {equiposConStats.map(({ eq, idx, st, ppgOff, ppgDef, ratio, winPct }) => {
                const color = badgeColor(eq);
                // Preferimos la foto de Drive (torneo actual); si no hay, la
                // imagen estática incluida en el proyecto.
                const drivePhoto = calendar.original?getTeamPhotoUrl(eq.id):null;
                const photo = calendar.original?TEAM_PHOTOS[eq.id]:null;
                const isExpanded = expandedTeam === eq.nombre;
                const scorer = topScorers[eq.nombre];

                return (
                  <div
                    key={eq.id}
                    className="bg-bg-card rounded-xl border border-border-light glow-hover cursor-pointer group"
                    onClick={() => setExpandedTeam(prev => prev === eq.nombre ? null : eq.nombre)}
                  >
                    {drivePhoto ? (
                      <div className="relative w-full">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={drivePhoto}
                          alt={`Foto del equipo ${eq.nombre}`}
                          loading={idx < 3 ? 'eager' : 'lazy'}
                          className="w-full h-auto block rounded-t-xl"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent rounded-t-xl" />
                      </div>
                    ) : photo ? (
                      <div className="relative w-full">
                        <Image
                          src={photo}
                          alt={`Foto del equipo ${eq.nombre}`}
                          className="w-full h-auto block rounded-t-xl"
                          sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                          priority={idx < 3}
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent rounded-t-xl" />
                      </div>
                    ) : null}
                    <div className="p-4 flex items-center gap-3">
                      <div
                        className="w-3 h-8 rounded-full shrink-0"
                        style={{
                          background: color,
                          border: isWhiteHex(color) ? '1px solid #B0B0B0' : 'none',
                          boxShadow: `0 0 8px ${color}40`,
                        }}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold group-hover:text-text-primary transition-colors">{eq.nombre}</div>
                        <div className="text-[11px] text-text-muted mt-0.5">Cúcuta</div>
                      </div>
                      <svg
                        className={`w-4 h-4 text-text-muted transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}
                        fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                      </svg>
                    </div>

                    {/* Expandable stats */}
                    <div className={`expand-content ${isExpanded ? 'open' : ''}`}>
                      <div>
                        {st ? (
                          <div className="px-4 pb-4 border-t border-border-subtle">
                            {/* Puesto + Pts */}
                            <div className="flex items-center justify-between py-3 border-b border-border-subtle">
                              <span className="text-[11px] text-text-muted uppercase tracking-wider">Puesto</span>
                              <span className="text-lg font-bold gradient-text">{st.puesto}°</span>
                            </div>
                            <div className="flex items-center justify-between py-3 border-b border-border-subtle">
                              <span className="text-[11px] text-text-muted uppercase tracking-wider">Puntos</span>
                              <span className="text-lg font-bold text-gold">{st.puntos}</span>
                            </div>
                            <div className="grid grid-cols-3 gap-2 py-3 border-b border-border-subtle">
                              <div className="text-center">
                                <div className="text-[10px] text-text-muted uppercase">PJ</div>
                                <div className="text-sm font-bold text-text-primary">{st.pj}</div>
                              </div>
                              <div className="text-center">
                                <div className="text-[10px] text-text-muted uppercase">PG</div>
                                <div className="text-sm font-bold text-positive">{st.pg}</div>
                              </div>
                              <div className="text-center">
                                <div className="text-[10px] text-text-muted uppercase">PP</div>
                                <div className="text-sm font-bold text-negative">{st.pp}</div>
                              </div>
                            </div>
                            <div className="grid grid-cols-3 gap-2 py-3 border-b border-border-subtle">
                              <div className="text-center">
                                <div className="text-[10px] text-text-muted uppercase">P. Ano.</div>
                                <div className="text-sm font-bold text-text-primary">{st.puntosAnotados}</div>
                              </div>
                              <div className="text-center">
                                <div className="text-[10px] text-text-muted uppercase">P. Rec.</div>
                                <div className="text-sm font-bold text-text-primary">{st.puntosRecibidos}</div>
                              </div>
                              <div className="text-center">
                                <div className="text-[10px] text-text-muted uppercase">Dif.</div>
                                <div className={`text-sm font-bold ${st.diferencia >= 0 ? 'text-positive' : 'text-negative'}`}>
                                  {st.diferencia > 0 ? '+' : ''}{st.diferencia}
                                </div>
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-3 pt-3">
                              <div className="text-center p-2 rounded-lg bg-bg-secondary border border-border-subtle">
                                <div className="text-[10px] text-text-muted uppercase tracking-wider mb-1">Prom. Pts/Part.</div>
                                <div className="text-lg font-bold text-positive">{ppgOff}</div>
                              </div>
                              <div className="text-center p-2 rounded-lg bg-bg-secondary border border-border-subtle">
                                <div className="text-[10px] text-text-muted uppercase tracking-wider mb-1">Prom. Pts Rec./Part.</div>
                                <div className="text-lg font-bold text-negative">{ppgDef}</div>
                              </div>
                              <div className="text-center p-2 rounded-lg bg-bg-secondary border border-border-subtle">
                                <div className="text-[10px] text-text-muted uppercase tracking-wider mb-1">Ratio PF/PC</div>
                                <div className="text-lg font-bold text-gold">{ratio}</div>
                              </div>
                              <div className="text-center p-2 rounded-lg bg-bg-secondary border border-border-subtle">
                                <div className="text-[10px] text-text-muted uppercase tracking-wider mb-1">% Victorias</div>
                                <div className="text-lg font-bold text-text-primary">{winPct}%</div>
                              </div>
                            </div>
                            {/* Top scorer */}
                            {scorer && (
                              <div className="flex items-center justify-between pt-3 mt-3 border-t border-border-subtle">
                                <div>
                                  <div className="text-[10px] text-text-muted uppercase tracking-wider">Máx. Anotador</div>
                                  <div className="text-sm font-medium text-text-primary mt-0.5">{scorer.nombre}</div>
                                </div>
                                <div className="text-right">
                                  <div className="text-lg font-bold gradient-text">{scorer.puntos}</div>
                                  <div className="text-[10px] text-text-muted">pts</div>
                                </div>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="px-4 py-6 text-center text-text-muted text-xs">
                            Sin estadísticas disponibles
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
