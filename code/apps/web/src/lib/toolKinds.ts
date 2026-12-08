/** Picture used for a tool, guessed from its name and description. */
export type ToolKind =
    | 'saw' | 'cutter' | 'wrench' | 'screwdriver' | 'drill' | 'hammer' | 'measure' | 'pressure' | 'electrical'
    | 'moisture' | 'thermal' | 'camera' | 'heat' | 'cable' | 'detector' | 'pump' | 'sander' | 'fastener'
    | 'paint' | 'shovel' | 'axe' | 'light' | 'battery' | 'multitool' | 'other';

// First match wins, so more specific words come before general ones ("pipe cutter" before "pipe", "torque wrench" before "drill").
const RULES: [ToolKind, RegExp][] = [
    ['saw', /\b(saw|jigsaw|grinder)\b/],
    ['cutter', /\b(cutter|crimp\w*|scissors|shears|snips|stripper)\b/],
    ['wrench', /\b(wrench|spanner|socket)\b/],
    ['screwdriver', /\bscrewdriver\b/],
    ['drill', /\b(drill|driver|auger|sds)\b/],
    ['hammer', /\b(hammer|mallet)\b/],
    ['measure', /\b(level|laser|ruler|tape|measur\w*|square|distance)\b/],
    ['pressure', /\b(pressure|manometer)\b/],
    ['electrical', /\b(multimeter|clamp meter|voltage|volt|tester|circuit)\b/],
    ['moisture', /\b(moisture|humidity)\b/],
    ['thermal', /\b(thermal|thermometer|temperature)\b/],
    ['camera', /\b(camera|endoscope|borescope)\b/],
    ['heat', /\b(heat gun|solder\w*|torch|blowtorch|welder|welding)\b/],
    ['cable', /\b(cable|reel|extension|cord)\b/],
    ['detector', /\b(finder|detector|scanner|locator)\b/],
    ['pump', /\b(pump|vacuum|compressor|blower)\b/],
    ['sander', /\b(sander|planer|polisher)\b/],
    ['fastener', /\b(rivet|staple\w*|nail\w*|bolt)\b/],
    ['paint', /\b(paint\w*|brush|roller|spray)\b/],
    ['shovel', /\b(shovel|spade)\b/],
    ['axe', /\b(axe|hatchet)\b/],
    ['light', /\b(flashlight|torchlight|lamp|light)\b/],
    ['battery', /\b(battery|charger)\b/],
    ['multitool', /\b(multitool|multi-tool|oscillating)\b/]
];

export function toolKind(name: string, description?: string | null): ToolKind {
    // The name says most about what a tool is; only fall back to the description when the name is unknown.
    for (const text of [name, description ?? '']) {
        const lower = text.toLowerCase();
        const rule = RULES.find(([, pattern]) => pattern.test(lower));
        if (rule) return rule[0];
    }
    return 'other';
}
