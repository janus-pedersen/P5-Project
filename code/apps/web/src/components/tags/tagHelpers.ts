import { useState } from 'react';
import { RFIDTagDataSchema } from '@rfidtool/contract';
import { api } from '../../lib/api';

/** Put a registered tag on a tool that has no tag yet. */
export async function linkTag(toolId: string, epc: string): Promise<void> {
    const response = await api.tool.link.$put({ json: { toolId, epc } });
    if (!response.ok) throw new Error(`Could not put the tag on the tool (HTTP ${response.status}).`);
}

/** Checks a typed tag code. Spaces are dropped because codes are often printed in groups of four. */
export function checkTagCode(value: string): { code: string; error?: undefined } | { code?: undefined; error: string } {
    const compact = value.replace(/\s+/g, '');
    if (!compact) return { error: 'Enter the tag code.' };
    const result = RFIDTagDataSchema.shape.epc.safeParse(compact);
    if (!result.success) return { error: 'A tag code has only the digits 0–9 and the letters A–F, in groups of four (for example E200 3412 0123 4567).' };
    return { code: result.data };
}

/** Lowercase with spaces removed, so "e200 34" finds "E20034…". */
export const searchKey = (value: string) => value.toLowerCase().replace(/\s+/g, '');

/** Runs a save, keeping track of whether it is running and of the error to show in the dialog. */
export function useSaving() {
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    async function run(action: () => Promise<void>): Promise<boolean> {
        setSaving(true); setError('');
        try { await action(); return true; }
        catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong. Try again.'); return false; }
        finally { setSaving(false); }
    }
    return { saving, error, setError, run };
}
