import type { Map as MaplibreMap } from 'maplibre-gl';
import { POI_ICON } from './mapStyle';
import { RAW_GPS_COLORS, type RawGpsOffset } from './rawGps.ts';

// Glyph outlines from lucide (ISC licence), the icon set used everywhere else in the app.
const glyphs: Record<string, string[]> = {
    fuel: ['M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 4 0v-6.998a2 2 0 0 0-.59-1.42L18 5', 'M14 21V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v16', 'M2 21h13', 'M3 9h11'],
    plugZap: ['M6.3 20.3a2.4 2.4 0 0 0 3.4 0L12 18l-6-6-2.3 2.3a2.4 2.4 0 0 0 0 3.4Z', 'm2 22 3-3', 'M7.5 13.5 10 11', 'M10.5 16.5 13 14', 'm18 3-4 4h6l-4 4'],
    hammer: ['m15 12-9.373 9.373a1 1 0 0 1-3.001-3L12 9', 'm18 15 4-4', 'm21.5 11.5-1.914-1.914A2 2 0 0 1 19 8.172v-.344a2 2 0 0 0-.586-1.414l-1.657-1.657A6 6 0 0 0 12.516 3H9l1.243 1.243A6 6 0 0 1 12 8.485V10l2 2h1.172a2 2 0 0 1 1.414.586L18.5 14.5']
};

// Round badges with a white glyph, like Google and Apple Maps. Category colours avoid green,
// which the van routes use. Parking is the familiar blue square with a P.
const badges: Record<string, { color: string; glyph?: string[]; square?: boolean }> = {
    [POI_ICON.fuel]: { color: '#5867c0', glyph: glyphs.fuel },
    [POI_ICON.charging]: { color: '#1a8db5', glyph: glyphs.plugZap },
    [POI_ICON.merchant]: { color: '#d4782c', glyph: glyphs.hammer },
    [POI_ICON.parking]: { color: '#3f78d1', square: true }
};

const SIZE = 22; // CSS pixels for the badge itself
const PAD = 3; // room for the soft shadow
const RATIO = 2;

function drawBadge({ color, glyph, square }: (typeof badges)[string]): ImageData | undefined {
    const full = (SIZE + PAD * 2) * RATIO;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = full;
    const g = canvas.getContext('2d');
    if (!g) return undefined;
    g.scale(RATIO, RATIO);
    const centre = PAD + SIZE / 2;
    const shape = () => {
        g.beginPath();
        if (square) g.roundRect(PAD + 1, PAD + 1, SIZE - 2, SIZE - 2, 5);
        else g.arc(centre, centre, SIZE / 2 - 1, 0, Math.PI * 2);
    };
    g.shadowColor = 'rgba(0, 0, 0, 0.3)';
    g.shadowBlur = 3;
    g.shadowOffsetY = 1;
    shape();
    g.fillStyle = '#ffffff';
    g.fill();
    g.shadowColor = 'transparent';
    g.beginPath();
    if (square) g.roundRect(PAD + 2.5, PAD + 2.5, SIZE - 5, SIZE - 5, 3.5);
    else g.arc(centre, centre, SIZE / 2 - 2.5, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
    g.strokeStyle = g.fillStyle = '#ffffff';
    if (glyph) {
        // Lucide glyphs are drawn on a 24 px grid with a 2 px stroke.
        const glyphSize = 12;
        g.save();
        g.translate(centre - glyphSize / 2, centre - glyphSize / 2);
        g.scale(glyphSize / 24, glyphSize / 24);
        g.lineWidth = 2.4;
        g.lineCap = g.lineJoin = 'round';
        for (const d of glyph) g.stroke(new Path2D(d));
        g.restore();
    } else {
        g.font = `700 13px system-ui, sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('P', centre, centre + 0.5);
    }
    return g.getImageData(0, 0, full, full);
}

/** The raw GPS arrow image for a colour band and theme: `raw-gps-arrow-<offset>-<light|dark>`. */
export const RAW_GPS_ARROW = 'raw-gps-arrow-';
const ARROW_SIZE = 24; // CSS pixels; the dot sits in the middle so the image centres on the fix

/** A dot with a small arrowhead in front of it, pointing up (north); the map turns it to the heading. */
function drawArrow(color: string, outline: string): ImageData | undefined {
    const full = ARROW_SIZE * RATIO;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = full;
    const g = canvas.getContext('2d');
    if (!g) return undefined;
    g.scale(RATIO, RATIO);
    const c = ARROW_SIZE / 2;
    const shape = new Path2D();
    shape.arc(c, c, 4.5, 0, Math.PI * 2);
    shape.moveTo(c, 1.5);
    shape.lineTo(c + 4.5, c - 3);
    shape.lineTo(c - 4.5, c - 3);
    shape.closePath();
    g.lineJoin = 'round';
    g.lineWidth = 3;
    g.strokeStyle = outline;
    g.stroke(shape);
    g.fillStyle = color;
    g.fill(shape);
    return g.getImageData(0, 0, full, full);
}

/** Supplies our POI badges and raw GPS arrows whenever the map asks for one, including after theme switches. */
export function registerPoiIcons(map: MaplibreMap) {
    map.setMissingStyleImageResolver(id => {
        if (id.startsWith(RAW_GPS_ARROW)) {
            const [offset, theme] = id.slice(RAW_GPS_ARROW.length).split('-') as [RawGpsOffset, string];
            const color = RAW_GPS_COLORS[offset];
            if (!color || map.hasImage(id)) return;
            const image = drawArrow(color, theme === 'dark' ? '#17212b' : '#ffffff');
            if (image) map.addImage(id, image, { pixelRatio: RATIO });
            return;
        }
        const badge = badges[id];
        if (!badge || map.hasImage(id)) return;
        const image = drawBadge(badge);
        if (image) map.addImage(id, image, { pixelRatio: RATIO });
    });
}
