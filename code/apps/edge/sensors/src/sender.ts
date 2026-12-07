import type { GpsReading, RfidReading } from './drivers/types';
import type { SensorStatus } from './status';

const MAX_WAITING = 100_000;

/** Sends the readings to the sync container, and keeps them in memory until that succeeds. */
export class Sender {
    private waiting: { uptime: number; reading: object }[] = [];
    private startTime?: number;
    private sending = false;

    constructor(private readonly url: string) {}

    /** Sets the time from the GPS. Without a signal, we count on from the last time we got. */
    setTime(time: Date): void {
        this.startTime = time.getTime() - performance.now();
    }

    add(type: 'GPS' | 'RFID', reading: GpsReading | RfidReading): void {
        this.waiting.push({ uptime: performance.now(), reading: { type, ...reading } });
    }

    /**
     * Called every second; a send that is still waiting for an answer is not overlapped, so the order stays right.
     * The status is sent also without readings or a GPS time, so sync knows the sensors are running.
     */
    async send(status?: SensorStatus): Promise<void> {
        if (this.sending) return;
        this.sending = true;
        try {
            await this.sendWaiting(status);
        } finally {
            this.sending = false;
        }
    }

    private async sendWaiting(status?: SensorStatus): Promise<void> {
        const batch = this.waiting.slice(-MAX_WAITING);
        const startTime = this.startTime;
        // The readings wait until the GPS has given the time
        const ready = startTime !== undefined && batch.length > 0;
        if (!ready && !status) {
            this.waiting = batch;
            return;
        }

        this.waiting = ready ? [] : batch;
        const readings = ready
            ? batch.map(({ uptime, reading }) => ({ ...reading, timestamp: new Date(startTime + uptime) }))
            : [];
        const now = startTime === undefined ? undefined : new Date(startTime + performance.now());
        try {
            const response = await fetch(this.url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ readings, status: status && { ...status, timestamp: now } }),
                signal: AbortSignal.timeout(5000)
            });
            if (!response.ok) throw new Error(`The sync container answered ${response.status}`);
        } catch (error) {
            console.error('Could not send the readings:', String(error));
            if (ready) this.waiting = [...batch, ...this.waiting];
        }
    }
}
