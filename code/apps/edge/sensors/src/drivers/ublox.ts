/**
 * Settings for the u-blox NEO-6M, sent each time the GPS port opens (the module forgets them
 * when its backup battery runs flat, so we never rely on them being saved).
 * Field layouts and defaults are from the u-blox 6 Receiver Description and Protocol Specification.
 */

/** Below this speed the module holds its position still, so a parked van does not wander (default: off). */
const STATIC_HOLD_CM_PER_SECOND = 80;
/** Ignore satellites lower than this; their signals bounce off buildings on the way (default 5°). */
const MIN_ELEVATION_DEGREES = 10;
/** Fixes worse than this are marked invalid and skipped; the website ignores them anyway (default 100 m). */
const MAX_POSITION_ERROR_METRES = 50;
/** Fixes with satellites bunched together (PDOP above this) are marked invalid too (default 25). */
const MAX_PDOP = 10;
/**
 * The EGNOS correction satellites over Europe: PRN 121 and 136 are in service and 123 is being tested.
 * The module's own list is from 2012 and contains none of them. Data from a satellite in test mode is
 * ignored, so 123 is only used once it goes into service. Bit n of the mask is PRN 120 + n.
 */
const EGNOS_PRNS = [121, 123, 136];

/** A UBX message: header, class, id, little-endian length, payload and Fletcher checksum. */
export function ubx(messageClass: number, id: number, payload: number[]): Buffer {
    const body = [messageClass, id, payload.length & 0xff, payload.length >> 8, ...payload];
    let a = 0;
    let b = 0;
    for (const byte of body) {
        a = (a + byte) & 0xff;
        b = (b + a) & 0xff;
    }
    return Buffer.from([0xb5, 0x62, ...body, a, b]);
}

function littleEndian(value: number, bytes: number): number[] {
    return Array.from({ length: bytes }, (_, i) => Math.floor(value / 256 ** i) % 256);
}

/** CFG-NAV5: the automotive motion model, which satellites and fixes to trust, and static hold. */
function navigationSettings(): Buffer {
    const payload = new Array<number>(36).fill(0);
    payload[0] = 0x01 | 0x02 | 0x10 | 0x40; // apply: motion model, min elevation, position masks, static hold
    payload[2] = 4; // automotive
    payload[12] = MIN_ELEVATION_DEGREES;
    payload.splice(14, 2, ...littleEndian(MAX_PDOP * 10, 2)); // in tenths
    payload.splice(18, 2, ...littleEndian(MAX_POSITION_ERROR_METRES, 2));
    payload[22] = STATIC_HOLD_CM_PER_SECOND;
    return ubx(0x06, 0x24, payload);
}

/** CFG-SBAS: use only EGNOS, for ranging and corrections (integrity off, as by default). */
function correctionSettings(): Buffer {
    const scan = EGNOS_PRNS.reduce((mask, prn) => mask + 2 ** (prn - 120), 0);
    return ubx(0x06, 0x16, [0x01, 0x03, 3, 0, ...littleEndian(scan, 4)]);
}

/** CFG-MSG: also send GST, the module's own estimate of its position error in metres. */
function errorEstimates(): Buffer {
    return ubx(0x06, 0x01, [0xf0, 0x07, 1]);
}

export const UBLOX_SETTINGS = Buffer.concat([navigationSettings(), correctionSettings(), errorEstimates()]);
