/* One A4 sheet of the current case, printed or saved as PDF through the browser's own print dialog. */
import { lang } from '../i18n';
import { pick, dec } from '../clinic/kb';
import type { Case } from '../clinic/engine';
import type { Stage } from '../plan/raster';
import { paintAnnotated, paintMarking } from '../plan/plate';
import type { AnnoOpts } from '../plan/draw';
import { polyLen } from '../plan/geom';

export interface ReportInfo { typeLabel: string; patient: string; note: string; approxPct: number | null; edited: boolean }

const T = (en: string, id: string) => (lang() === 'id' ? id : en);
const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch] as string);
const num = (v: number, d = 1) => (lang() === 'id' ? v.toFixed(d).replace('.', ',') : v.toFixed(d));
const list = (items: string[]) => `<ul>${items.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>`;

function shot(st: Stage, paint: (ctx: CanvasRenderingContext2D) => void) {
  const q = document.createElement('canvas'); q.width = st.W; q.height = st.H;
  paint(q.getContext('2d')!);
  return q.toDataURL('image/jpeg', 0.92);
}

export function buildReport(c: Case, st: Stage, anno: AnnoOpts, info: ReportInfo): HTMLElement {
  const g = c.geo, cm = g.cmPerPx, t = c.tissue;
  const rows: [string, string][] = [
    [T('Length × width', 'Panjang × lebar'), `${num(g.shape.rectLong * cm)} × ${num(g.shape.rectShort * cm)} cm`],
    [T('Area', 'Luas'), `${num(c.areaCm2, c.areaCm2 < 10 ? 2 : 1)} cm²`],
    [T('Perimeter', 'Keliling'), `${num(polyLen(g.poly) * cm)} cm`],
    [T('Depth (estimate from colour, not measured)', 'Kedalaman (perkiraan dari warna, bukan diukur)'), `${num(c.depthEst.mm / 10)} cm (${num(c.depthEst.loMm / 10)}–${num(c.depthEst.hiMm / 10)})`],
    ...(c.tbsaPct != null ? [[T('Body surface', 'Luas tubuh'), `${num(c.tbsaPct, 2)}%`] as [string, string]] : []),
    [T('Tissue', 'Jaringan'), `${T('granulation', 'granulasi')} ${Math.round(t.granulation)}%, slough ${Math.round(t.slough)}%, ${T('necrosis', 'nekrosis')} ${Math.round(t.necrosis)}%, ${T('epithelium', 'epitel')} ${Math.round(t.epithelium)}%`],
  ];
  const alerts = c.sections.filter((s) => s.tone === 'alert').flatMap((s) => s.items.map(pick));
  const scale = `${pick(c.scaleNote)}${info.approxPct != null ? T(` Lengths may be off by about ${info.approxPct}%.`, ` Panjang bisa meleset sekitar ${info.approxPct}%.`) : ''}`;

  const el = document.createElement('div');
  el.id = 'printReport';
  el.innerHTML = `
    <header>
      <h1>${T('WoundScan wound report', 'Laporan luka WoundScan')}</h1>
      <p>${new Date().toLocaleString(lang() === 'id' ? 'id-ID' : 'en-GB', { dateStyle: 'long', timeStyle: 'short' })} · ${T('Patient code', 'Kode pasien')}: ${esc(info.patient || '-')}${info.note ? ` · ${esc(info.note)}` : ''}</p>
    </header>
    <p class="pr-dx"><strong>${esc(info.typeLabel)}</strong> · ${T('suggested by software, to be confirmed', 'saran perangkat lunak, perlu dikonfirmasi')}</p>
    <div class="pr-shots">
      <figure><img alt="" src="${shot(st, (x) => paintAnnotated(x, st, { ...anno, margin: undefined }, 1))}"><figcaption>${T('Outline and tissue', 'Kontur dan jaringan')}</figcaption></figure>
      <figure><img alt="" src="${shot(st, (x) => paintMarking(x, st, c, 1))}"><figcaption>${T('Draft marking', 'Rancangan penandaan')}</figcaption></figure>
    </div>
    <table>${rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table>
    <p class="pr-note">${esc(scale)}${info.edited ? ` ${T('Outline corrected by the user; tissue percentages follow the original outline.', 'Kontur dikoreksi pengguna; persentase jaringan mengikuti kontur semula.')}` : ''}</p>
    <h2>${T('Where to treat', 'Tempat penanganan')}: ${esc(pick(c.setting.label))}</h2>
    ${list(c.setting.why.map(pick))}
    ${alerts.length ? `<h2>${T('Warnings', 'Peringatan')}</h2>${list(alerts)}` : ''}
    <h2>${T('Draft plan', 'Rancangan rencana')}: ${esc(pick(c.plan.title))}</h2>
    <ol>${c.plan.steps.map((s) => `<li>${esc(dec(pick(s)))}</li>`).join('')}</ol>
    <footer>${T('Research prototype, not clinically validated. A photo cannot measure depth or rule out cancer. This sheet is not a diagnosis or an operative order.', 'Prototipe riset, belum divalidasi klinis. Foto tidak dapat mengukur kedalaman atau menyingkirkan keganasan. Lembar ini bukan diagnosis atau perintah operasi.')}
      <p>${T('Examining clinician', 'Dokter pemeriksa')}: ______________________</p></footer>`;
  return el;
}

export async function printReport(c: Case, st: Stage, anno: AnnoOpts, info: ReportInfo) {
  document.getElementById('printReport')?.remove();
  const el = buildReport(c, st, anno, info);
  document.body.appendChild(el);
  await Promise.all([...el.querySelectorAll('img')].map((i) => i.decode().catch(() => undefined)));
  window.print();
}
