/**
 * Settings for the u-blox NEO-6M, sent each time the GPS port opens (the module forgets them
 * when its backup battery runs flat, so we never rely on them being saved).
 */

/** Below this speed the module holds its position still, so a parked van does not wander. */
const STATIC_HOLD_CM_PER_SECOND = 80;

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

/** CFG-NAV5: the automotive motion model, and hold the position while (almost) standing still. */
function navigationSettings(): Buffer {
    const payload = new Array<number>(36).fill(0);
    payload[0] = 0x01 | 0x40; // apply the motion model and the static hold threshold
    payload[2] = 4; // automotive
    payload[22] = STATIC_HOLD_CM_PER_SECOND;
    return ubx(0x06, 0x24, payload);
}

/** CFG-SBAS: use EGNOS (the European correction satellites) for ranging, corrections and integrity. */
function correctionSettings(): Buffer {
    return ubx(0x06, 0x16, [0x01, 0x07, 3, 0, 0, 0, 0, 0]);
}

/** CFG-MSG: also send GST, the module's own estimate of its position error in metres. */
function errorEstimates(): Buffer {
    return ubx(0x06, 0x01, [0xf0, 0x07, 1]);
}

export const UBLOX_SETTINGS = Buffer.concat([navigationSettings(), correctionSettings(), errorEstimates()]);
