import type { Health } from './deviceHealth';

/** What a van's name tag on the map shows. */
export interface VanState {
    driving: boolean; parked: boolean; offline: boolean;
    /** What is wrong with its sensors ("RFID reader missing"), or null. */
    fault: string | null;
    /** How many of its tools are missing. */
    missing: number;
}

/**
 * A van's state on the map, from its health (deviceHealth), its motion (vanMotion) at the time shown and its missing
 * tools at that time. The server only knows the health as of now, so offline and sensor faults show only while `live`;
 * replaying, a van is just driving or parked, as its GPS said then.
 */
export function vanState({ health, motion, missing, live }: { health: Health; motion: string | null; missing: number; live: boolean }): VanState {
    const offline = live && health.level === 'offline';
    return {
        driving: !offline && !!motion?.startsWith('Driving'),
        parked: !offline && motion === 'Parked',
        offline,
        fault: live && (health.level === 'error' || health.level === 'warning') ? health.label : null,
        missing
    };
}

/** The tag in words, for screen readers: "Van 3, driving, 2 tools missing". */
export function vanStateLabel(name: string, state: VanState): string {
    return [
        name,
        state.offline ? 'offline' : state.driving ? 'driving' : state.parked ? 'parked' : null,
        state.missing > 0 ? `${state.missing} ${state.missing === 1 ? 'tool' : 'tools'} missing` : null,
        state.fault && `sensor fault: ${state.fault}`
    ].filter(Boolean).join(', ');
}

/** How many of the missing tools belong to each van, so the tags always agree with the missing tools list. */
export function missingByVan(tools: { vanId: string }[]): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const { vanId } of tools) counts[vanId] = (counts[vanId] ?? 0) + 1;
    return counts;
}
