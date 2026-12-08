/**
 * Picture used for a tool, guessed from its name and description.
 * Each kind is the name of an icon in the IconOven set (https://iconoven.com/icons, MIT), drawn by ToolIcon.
 */
export const TOOL_KINDS = [
    'impact-driver', 'drill-cordless', 'hammer', 'circular-saw', 'jigsaw-tool', 'chainsaw', 'hand-saw', 'angle-grinder', 'saw-blade',
    'crimper', 'wire-stripper', 'wire-cutter', 'bolt-cutter', 'tile-cutter', 'pipe', 'utility-knife', 'scissors',
    'torque-wrench', 'socket-wrench', 'pipe-wrench', 'wrench', 'screwdriver', 'pliers', 'clamp', 'chisel',
    'laser-level', 'spirit-level', 'tape-measure', 'measuring-wheel', 'ruler',
    'pressure-gauge', 'multimeter', 'voltage-tester', 'hygrometer', 'thermometer', 'camera',
    'heat-gun', 'soldering-iron', 'welding-torch', 'glue-gun', 'extension-cord', 'wire',
    'stud-finder', 'metal-detector', 'pipe-leak', 'air-compressor', 'vacuum-cleaner', 'plunger',
    'sander', 'hand-plane', 'rivet-gun', 'staple-gun', 'nail-gun', 'paint-roller', 'spray-paint', 'brush', 'trowel',
    'shovel', 'pickaxe', 'axe', 'ladder', 'flashlight', 'battery-charger', 'toolbox', 'wrench-screwdriver'
] as const;

export type ToolKind = (typeof TOOL_KINDS)[number];

// First match wins, so specific words come before general ones ("pipe cutter" before "cutter", "torque wrench" before "wrench").
const RULES: [ToolKind, RegExp][] = [
    ['impact-driver', /\bimpact driver\b/],
    ['torque-wrench', /\btorque wrench\b/],
    ['socket-wrench', /\b(impact wrench|socket wrench|ratchet)\b/],
    ['pipe-wrench', /\bpipe wrench\b/],
    ['pipe', /\bpipe cutter\b/],
    ['air-compressor', /\b(vacuum pump|compressor|pump)\b/],
    ['pipe-leak', /\bleak\b/],
    ['drill-cordless', /\b(drill|driver|sds|rotary hammer)\b/],
    ['hammer', /\b(hammer|mallet|sledge\w*)\b/],
    ['circular-saw', /\bcircular saw\b/],
    ['jigsaw-tool', /\bjigsaw\b/],
    ['chainsaw', /\bchainsaw\b/],
    ['angle-grinder', /\bgrinder\b/],
    ['saw-blade', /\b(oscillating|multi-?tool)\b/],
    ['hand-saw', /\b(saw|hacksaw)\b/],
    ['crimper', /\bcrimp\w*\b/],
    ['wire-stripper', /\bstripper\b/],
    ['wire-cutter', /\b(wire cutter|side cutter|snips)\b/],
    ['bolt-cutter', /\bbolt cutter\b/],
    ['tile-cutter', /\btile\b/],
    ['utility-knife', /\b(knife|box cutter|cutter)\b/],
    ['scissors', /\b(scissors|shears)\b/],
    ['wrench', /\b(wrench|spanner)\b/],
    ['screwdriver', /\bscrewdriver\b/],
    ['pliers', /\bpliers\b/],
    ['clamp', /\bclamp\b(?! meter)/],
    ['chisel', /\bchisel\b/],
    ['laser-level', /\blaser\b/],
    ['spirit-level', /\blevel\b/],
    ['tape-measure', /\btape measure|measuring tape\b/],
    ['measuring-wheel', /\b(measuring wheel|distance)\b/],
    ['ruler', /\b(ruler|square|measur\w*)\b/],
    ['pressure-gauge', /\b(pressure|manometer|gauge)\b/],
    ['multimeter', /\b(multimeter|clamp meter)\b/],
    ['voltage-tester', /\b(voltage|volt|tester)\b/],
    ['hygrometer', /\b(moisture|humidity|hygrometer)\b/],
    ['thermometer', /\b(thermal|thermometer|temperature)\b/],
    ['camera', /\b(camera|endoscope|borescope)\b/],
    ['heat-gun', /\bheat gun\b/],
    ['soldering-iron', /\bsolder\w*\b/],
    ['welding-torch', /\b(weld\w*|blowtorch|torch)\b/],
    ['glue-gun', /\bglue\b/],
    ['extension-cord', /\b(reel|extension|cord)\b/],
    ['wire', /\bcable\b/],
    ['stud-finder', /\b(stud|wall scanner|cable detector)\b/],
    ['metal-detector', /\b(detector|locator|finder)\b/],
    ['vacuum-cleaner', /\bvacuum\b/],
    ['plunger', /\b(auger|plunger|drain)\b/],
    ['sander', /\b(sander|polisher)\b/],
    ['hand-plane', /\bplaner?\b/],
    ['rivet-gun', /\brivet\w*\b/],
    ['staple-gun', /\bstaple\w*\b/],
    ['nail-gun', /\bnail\w*\b/],
    ['spray-paint', /\bspray\b/],
    ['paint-roller', /\b(paint\w*|roller)\b/],
    ['brush', /\bbrush\b/],
    ['trowel', /\btrowel\b/],
    ['shovel', /\b(shovel|spade)\b/],
    ['pickaxe', /\bpickaxe\b/],
    ['axe', /\b(axe|hatchet)\b/],
    ['ladder', /\bladder\b/],
    ['flashlight', /\b(flashlight|lamp|light)\b/],
    ['battery-charger', /\b(battery|charger)\b/],
    ['toolbox', /\b(toolbox|tool kit|toolkit|kit)\b/]
];

export function toolKind(name: string, description?: string | null): ToolKind {
    // The name says most about what a tool is; only fall back to the description when the name is unknown.
    for (const text of [name, description ?? '']) {
        const lower = text.toLowerCase();
        const rule = RULES.find(([, pattern]) => pattern.test(lower));
        if (rule) return rule[0];
    }
    return 'wrench-screwdriver';
}
