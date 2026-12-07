import z from 'zod';
import { RFIDTagDataSchema } from './data';

export const PacketSchema = z.object({
    type: z.string(),
    timestamp: z.iso.datetime(),
    counter: z.number().nonnegative()
});

/** A GPS position and optional measurements. */
export const GpsPositionSchema = z.object({
    coordinates: z.object({
        latitude: z.number().min(-90).max(90),
        longitude: z.number().min(-180).max(180)
    }),
    accuracy: z.number().nonnegative().optional(), // metres
    heading: z.number().min(0).lt(360).optional(), // degrees clockwise from north
    speed: z.number().nonnegative().optional() // metres per second
});

/** A position with the time at which the GPS fix was measured. */
export const GpsFixSchema = GpsPositionSchema.extend({
    timestamp: z.iso.datetime()
});

/**
 * Update the location of an edge device
 */
export const GpsUpdatePacketSchema = PacketSchema.extend({
    type: z.literal('GPS_UPDATE'),
    ...GpsPositionSchema.shape
});

/**
 * Used for generic system error messages on the edge device
 */
export const ErrorMessagePacketSchema = PacketSchema.extend({
    type: z.literal('ERROR_MESSAGE'),
    message: z.string()
});

/**
 * Used for sending changes in rfid tag presence
 */
export const RFIDTagEventPacketSchema = PacketSchema.extend({
    type: z.literal('RFID_TAG_EVENT'),
    tag: RFIDTagDataSchema,
    event: z.enum(['ADDED', 'REMOVED']),
    gps: GpsFixSchema
});

/**
 * At regular intervals, a snapshot is stored as a baseline for all upcoming events.
 */
export const RFIDTagSnapshotSchema = PacketSchema.extend({
    type: z.literal('RFID_TAG_SNAPSHOT'),
    tags: z.array(RFIDTagDataSchema)
});

/** What the GPS is doing: a fix, messages without a fix (no signal), or no messages at all. */
export const GpsStateSchema = z.enum(['OK', 'NO_FIX', 'NO_DATA']);
/** Whether the RFID reader is plugged in. */
export const RfidStateSchema = z.enum(['OK', 'DISCONNECTED']);

/** The software and sensors of an edge device. */
export const DeviceStatusSchema = z.object({
    /** The version (git commit) of the sync container, which sends the packets. */
    firmware: z.string(),
    /** Null when the sensors container has not answered for a while. */
    sensors: z
        .object({
            firmware: z.string(),
            gps: GpsStateSchema,
            rfid: RfidStateSchema
        })
        .nullable(),
    /** Packets waiting on the device to be uploaded. */
    unsent: z.number().int().nonnegative(),
    /** Seconds since the device was turned on. */
    uptime: z.number().nonnegative()
});

/**
 * Sent when the status changes, and every 15 minutes, so the server also knows the device is online.
 */
export const DeviceStatusPacketSchema = PacketSchema.extend({
    type: z.literal('DEVICE_STATUS'),
    ...DeviceStatusSchema.shape
});

export const PacketSchemas = z.union([
    GpsUpdatePacketSchema,
    RFIDTagEventPacketSchema,
    RFIDTagSnapshotSchema,
    ErrorMessagePacketSchema,
    DeviceStatusPacketSchema
]);

export const PayloadSchema = z.object({
    packets: z.array(PacketSchemas)
});
