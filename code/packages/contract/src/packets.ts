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

export const PacketSchemas = z.union([
    GpsUpdatePacketSchema,
    RFIDTagEventPacketSchema,
    RFIDTagSnapshotSchema,
    ErrorMessagePacketSchema
]);

export const PayloadSchema = z.object({
    packets: z.array(PacketSchemas)
});
