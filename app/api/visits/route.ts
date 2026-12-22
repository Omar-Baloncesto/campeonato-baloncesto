import { connected, readState, rpc } from '../../lib/torneo-db';
import { NextResponse } from 'next/server';
import { recordVisit, readVisitRows } from '../../lib/sheets';
import { verifyToken } from '../../lib/admin-auth';

export const dynamic = 'force-dynamic';

function todayISO(): string {
  return new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Bogota'}).format(new Date());
}

export async function POST(request: Request) {
  const ua = (request.headers.get('user-agent') || '').slice(0, 200);
  const ref = (request.headers.get('referer') || '').slice(0, 200);
  const date = todayISO();

  if (connected) {
    await rpc('visita',{dia:date,navegador:ua,procedencia:ref.split(/[?#]/)[0]});
    return NextResponse.json({success:true});
  }
  const result = await recordVisit(date, ua, ref);
  if (!result.ok) {
    return NextResponse.json({ success: false, error: result.error }, { status: 200 });
  }
  return NextResponse.json({ success: true });
}

export async function GET(request: Request) {
  const auth = request.headers.get('authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!await verifyToken(token)) {
    return NextResponse.json({ success: false, error: 'unauthorized' }, { status: 401 });
  }

  const rows = connected ? (await readState('Visitas')).sections[0].rows : await readVisitRows();
  const dataRows = rows.length > 0 && rows[0][0]?.toLowerCase().includes('timestamp')
    ? rows.slice(1)
    : rows;

  const byDay: Record<string, number> = {};
  let firstDate = '';
  for (const r of dataRows) {
    const date = (r[1] || '').trim();
    if (!date) continue;
    byDay[date] = (byDay[date] || 0) + 1;
    if (!firstDate || date < firstDate) firstDate = date;
  }

  const extra = connected ? await rpc<Record<string,number>>('conteo',{}) : {};
  for (const [day,count] of Object.entries(extra)) {
    byDay[day]=(byDay[day]||0)+count;
    if (!firstDate || day<firstDate) firstDate=day;
  }
  const today = todayISO();

  return NextResponse.json({
    success: true,
    today: byDay[today] || 0,
    total: Object.values(byDay).reduce((a,b)=>a+b,0),
    byDay,
    firstDate,
  });
}
