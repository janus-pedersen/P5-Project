/**
 * Settings for the u-blox NEO-6M, sent each time the GPS port opens (the module forgets them
 * when its backup battery runs flat, so we never rely on them being saved).
 * Field layouts and defaults are from the u-blox 6 Receiver Description and Protocol Specification.
 */

/** A UBX message: header, class, id, little-endian length, payload and Fletcher checksum. */
export function ubx(messageClass: number, id: number, payload: Buffer): Buffer {
    const message = Buffer.concat([Buffer.from([0xb5, 0x62, messageClass, id, 0, 0]), payload, Buffer.alloc(2)]);
    message.writeUInt16LE(payload.length, 4);
    let a = 0;
    let b = 0;
    for (const byte of message.subarray(2, -2)) {
        a = (a + byte) & 0xff;
        b = (b + a) & 0xff;
    }
    message.set([a, b], message.length - 2);
    return message;
}

/** CFG-NAV5: how the module moves, and which satellites and fixes it trusts. */
const navigation = Buffer.alloc(36);
navigation.writeUInt16LE(0x01 | 0x02 | 0x04 | 0x10 | 0x40, 0); // apply the fields set below
navigation[2] = 4; // a car (default: a hand-held device)
navigation[3] = 2; // only 3D fixes; a 2D fix sees too few satellites and guesses the altitude
navigation[12] = 10; // ignore satellites below 10°, whose signals bounce off buildings (default 5°)
navigation.writeUInt16LE(100, 14); // fixes with satellites bunched together (PDOP above 10.0) are invalid (default 25)
navigation.writeUInt16LE(50, 18); // fixes worse than 50 m are invalid; the website ignores them anyway (default 100 m)
// Static hold stays off: it froze the position below 0.8 m/s, so the last metres into a parking spot were lost.
// The sync container averages the fixes while parked instead.
navigation[22] = 0;

/**
 * CFG-SBAS: corrections from EGNOS only. PRN 121 and 136 are in service and 123 is being tested;
 * the module's own list is from 2012 and has none of them. Data from a satellite in test mode is
 * ignored, so 123 is used once it goes into service. Bit n of the mask is PRN 120 + n.
 */
const corrections = Buffer.from([0x01, 0x03, 3, 0, 0, 0, 0, 0]); // on; ranging and corrections; 3 channels
corrections.writeUInt32LE((1 << 1) | (1 << 3) | (1 << 16), 4);

/** CFG-MSG: also send GST, the module's own estimate of its position error in metres. */
const errorEstimates = Buffer.from([0xf0, 0x07, 1]);

export const UBLOX_SETTINGS = Buffer.concat([
    ubx(0x06, 0x24, navigation),
    ubx(0x06, 0x16, corrections),
    ubx(0x06, 0x01, errorEstimates)
]);
