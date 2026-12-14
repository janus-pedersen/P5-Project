import { useFleetData } from '../../data/FleetData';
import { routeHref } from '../../router';
import { LoadError } from '../LoadError';
import { Page } from '../Page';
import { Alert, Spinner, TextLink } from '../ui';
import type { ReactNode } from 'react';

/** Shown in place of a van the site doesn't have: it is still loading, could not be loaded, or doesn't exist. */
export function VanNotFound({ vanId, back }: { vanId: string; back: ReactNode }) {
    const { fleet } = useFleetData();
    if (fleet.loading) return <Page back={back} title={vanId}><div className="flex justify-center py-8 text-primary-text"><Spinner size={36} label="Loading the van" /></div></Page>;
    return <Page back={back} title={vanId}>
        {fleet.error
            ? <LoadError title="Could not load the vans" message={fleet.error} loading={fleet.loading} onRetry={() => void fleet.refresh()} />
            : <Alert tone="gray" title="This van wasn’t found">
                There’s no van called “{vanId}”. It may have been renamed or removed. <TextLink href={routeHref({ page: 'fleet' })}>Go back to the fleet</TextLink>
            </Alert>}
    </Page>;
}
