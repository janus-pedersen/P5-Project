// Clearly different hues, so you can tell at a glance which van drove where. No red: that marks missing tools.
export const VAN_COLORS = ['#2f9e44', '#3b82f6', '#f08c00', '#9b5de5', '#15aabf', '#e64980'];

/** A colour per van. Handed out in name order, so vans only share a colour once there are more vans than colours. */
export function deviceColors(ids: string[]): Map<string, string> {
    return new Map([...new Set(ids)].sort().map((id, index) => [id, VAN_COLORS[index % VAN_COLORS.length]]));
}
