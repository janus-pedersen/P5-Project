import type { GpsReading, RfidReading } from './drivers/types';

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

    /** Called every second; a send that is still waiting for an answer is not overlapped, so the order stays right. */
    async send(): Promise<void> {
        if (this.sending) return;
        this.sending = true;
        try {
            await this.sendWaiting();
        } finally {
            this.sending = false;
        }
    }

    private async sendWaiting(): Promise<void> {
        const batch = this.waiting.slice(-MAX_WAITING);
        const startTime = this.startTime;
        if (startTime === undefined || batch.length === 0) {
            this.waiting = batch;
            return;
        }

        this.waiting = [];
        const readings = batch.map(({ uptime, reading }) => ({
            ...reading,
            timestamp: new Date(startTime + uptime)
        }));
        try {
            const response = await fetch(this.url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ readings }),
                signal: AbortSignal.timeout(5000)
            });
            if (!response.ok) throw new Error(`The sync container answered ${response.status}`);
        } catch (error) {
            console.error('Could not send the readings:', String(error));
            this.waiting = [...batch, ...this.waiting];
        }
    }
}
