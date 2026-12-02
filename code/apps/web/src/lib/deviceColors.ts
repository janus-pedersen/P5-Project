// Related greens keep the fleet palette cohesive while distinguishing routes.
const colors = ['#218443', '#167d6b', '#4b8425', '#25755a', '#568d43', '#167d45'];

export function deviceColor(id: string) {
    let hash = 0;
    for (const char of id) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
    return colors[hash % colors.length];
}
