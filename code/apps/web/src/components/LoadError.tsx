import type { ReactNode } from 'react';
import { Alert, Button } from './ui';

/** An error that stopped something loading: the message on the left, "Try again" on the right. */
export function LoadError({ title = 'Something went wrong', message, loading, onRetry }: { title?: string; message: ReactNode; loading: boolean; onRetry: () => void }) {
    return <Alert tone="red" role="alert" title={title}>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
            <span className="min-w-0 flex-[1_1_12rem]">{message}</span>
            <Button size="xs" variant="outline" className="text-red-text" onClick={onRetry} loading={loading}>Try again</Button>
        </div>
    </Alert>;
}
