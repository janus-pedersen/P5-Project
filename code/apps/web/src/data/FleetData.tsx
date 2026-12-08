import { createContext, useContext, type ReactNode } from 'react';
import { useDevices } from '../hooks/useDevices';
import { useTools } from '../hooks/useTools';

interface FleetData {
    /** Vans with their GPS history, firmware and health. Refreshed in the background. */
    fleet: ReturnType<typeof useDevices>;
    /** Company tools with every reading of their tags. Refreshed in the background. */
    catalog: ReturnType<typeof useTools>;
}

const FleetDataContext = createContext<FleetData | null>(null);

/** Loads vans and tools once for the whole site, so switching pages is instant and the map keeps its road matching. */
export function FleetDataProvider({ children }: { children: ReactNode }) {
    const fleet = useDevices();
    const catalog = useTools();
    return <FleetDataContext.Provider value={{ fleet, catalog }}>{children}</FleetDataContext.Provider>;
}

export function useFleetData(): FleetData {
    const context = useContext(FleetDataContext);
    if (!context) throw new Error('useFleetData must be used within a FleetDataProvider');
    return context;
}
