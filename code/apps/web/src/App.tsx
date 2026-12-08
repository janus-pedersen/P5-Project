import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useComputedColorScheme } from '@mantine/core';
import type { MapRef } from 'react-map-gl/maplibre';
import { useSelection, type Selection } from './selection/SelectionContext';
import { FleetPanel } from './components/FleetPanel';
import { TagsPanel } from './components/TagsPanel';
import { TagCreationPanel } from './components/TagCreationPanel';
import { ToolCreationPanel } from './components/ToolCreationPanel';
import { FleetMap } from './components/FleetMap';
import { useDevices } from './hooks/useDevices';
import { TimelineControl } from './components/TimelineControl';
import { useTools } from './hooks/useTools';
import { toolMapPosition, type ToolEvent } from './lib/tools';
import { devicePositionAtTime } from './lib/routePlayback';
import { boundsForPositions } from './lib/mapBounds';
import { ToolsPanel } from './components/ToolsPanel';
import { VanPanel } from './components/VanPanel';
import { MapToolbar } from './components/MapToolbar';
import { SelectionCard } from './components/SelectionCard';
import { usePanelNavigation } from './hooks/usePanelNavigation';
import { useTimelinePlayback } from './hooks/useTimelinePlayback';
import type { GpsPoint } from './lib/devices';
import { DAY_MS, deviceSince, eventsSince, type TimeRange } from './lib/timeRange';

const AERIAL_KEY = 'map-aerial';
function readStoredAerial() {
    try { return localStorage.getItem(AERIAL_KEY) === '1'; } catch { return false; }
}
function storeAerial(on: boolean) {
    try { localStorage.setItem(AERIAL_KEY, on ? '1' : '0'); } catch { /* Private windows can block storage; the toggle still works. */ }
}
const RANGE_KEY = 'timeline-range';
function readStoredRange(): TimeRange {
    try { return localStorage.getItem(RANGE_KEY) === 'all' ? 'all' : 'day'; } catch { return 'day'; }
}
function storeRange(range: TimeRange) {
    try { localStorage.setItem(RANGE_KEY, range); } catch { /* The switch still works for this visit. */ }
}

/** The current time, moved on once a minute so the last-24-hours window slides without re-rendering every second. */
function useMinuteClock() {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 60_000);
        return () => window.clearInterval(timer);
    }, []);
    return now;
}

export function App() {
    const map = useRef<MapRef>(null);
    const dark = useComputedColorScheme('light') === 'dark';
    const { devices, loading, error, refresh } = useDevices();
    const catalog = useTools();
    const { selection, setSelection } = useSelection();
    const panels = usePanelNavigation();
    const [is3D, setIs3D] = useState(true);
    const [aerial, setAerial] = useState(() => readStoredAerial());
    const [sessionTags, setSessionTags] = useState<string[]>([]);
    const [range, setRange] = useState<TimeRange>(() => readStoredRange());
    const now = useMinuteClock();
    const rangeStart = range === 'day' ? now - DAY_MS : -Infinity;
    // What the map and timeline show: everything, or only the last 24 hours. Panels keep the full history.
    const mapDevices = useMemo(() => range === 'all' ? devices : devices.map(device => deviceSince(device, rangeStart)), [devices, range, rangeStart]);
    const mapEvents = useMemo(() => range === 'all' ? catalog.events : eventsSince(catalog.events, rangeStart), [catalog.events, range, rangeStart]);
    const timestamps = useMemo(() => [...new Set([...mapDevices.flatMap(device => device.points.map(point => point.timestamp)), ...Object.values(mapEvents).flatMap(events => events.map(event => event.timestamp))])].sort((a, b) => a - b), [mapDevices, mapEvents]);
    const playback = useTimelinePlayback(timestamps);
    const { time } = playback;
    // Replaying a moment that has just left the window: return to live rather than show an empty map.
    useEffect(() => {
        if (!playback.live && time < rangeStart) playback.goLive();
    }, [playback, time, rangeStart]);
    function changeRange(next: TimeRange) {
        setRange(next);
        storeRange(next);
    }
    const lastFitHistory = useRef('');
    // Only the first load and the refresh button move the camera; background updates leave it where the user put it.
    const fitPending = useRef(true);
    const lastFitSources = useRef<{ id: string; points: GpsPoint[] }[]>([]);
    const selectionFocus = useRef<{ selection: Selection; focused: boolean }>({ selection: null, focused: false });
    const visibleDevices = useMemo(() => devices.map(device => {
        const points = device.points.filter(point => point.timestamp <= time);
        // Matches are indexed by point, so they stay valid for the visible prefix.
        return points.length === device.points.length ? device : { ...device, points };
    }), [devices, time]);
    useEffect(() => {
        if (devices.length === lastFitSources.current.length && devices.every((device, index) => device.id === lastFitSources.current[index].id && device.points === lastFitSources.current[index].points)) return;
        lastFitSources.current = devices.map(device => ({ id: device.id, points: device.points }));
        const points = devices.flatMap(device => device.points);
        if (points.length && !selection && fitPending.current) {
            // Frame what the map shows, unless nothing falls inside the last 24 hours.
            const shown = points.filter(point => point.timestamp >= rangeStart);
            // Matching updates must not repeatedly move the camera after initial loading.
            const history = JSON.stringify(devices.map(device => [device.id, device.points.map(point => [point.timestamp, ...point.position])]));
            if (history === lastFitHistory.current) return;
            lastFitHistory.current = history;
            fitPending.current = false;
            const bounds = boundsForPositions((shown.length ? shown : points).map(point => point.position));
            if (bounds) map.current?.fitBounds(bounds, { padding: 120, maxZoom: 16, duration: 800 });
        }
    }, [devices]);
    const selectedTool = selection?.kind === 'tool' ? catalog.tools.find(tool => tool.id === selection.id) : selection?.kind === 'tag' ? catalog.tools.find(tool => tool.epc === selection.id) : undefined;
    const selectedEvents = selectedTool ? mapEvents[selectedTool.id] ?? [] : [];
    useEffect(() => {
        if (selectionFocus.current.selection !== selection) selectionFocus.current = { selection, focused: false };
        if (!selection || selectionFocus.current.focused) return;
        let position: [number, number] | undefined;
        if (selection.kind === 'vehicle') {
            const van = devices.find(device => device.id === selection.id);
            position = van && devicePositionAtTime(van, time);
        } else if (selectedTool) {
            position = toolMapPosition(catalog.events[selectedTool.id] ?? [], devices, time);
        }
        if (position && map.current) {
            selectionFocus.current.focused = true;
            map.current.flyTo({ center: position, zoom: 15, duration: 800 });
        }
    }, [selection, selectedTool, devices, catalog.events, time]);
    function selectEvent(event: ToolEvent) {
        playback.select(event.timestamp);
        if (event.position) map.current?.flyTo({ center: event.position, zoom: 16, duration: 800 });
    }
    function selectItem(item: Selection) {
        setSelection(item);
        let position: [number, number] | undefined;
        if (item?.kind === 'vehicle') {
            const van = devices.find(device => device.id === item.id);
            position = van && devicePositionAtTime(van, time);
        } else if (item?.kind === 'tool') {
            position = toolMapPosition(catalog.events[item.id] ?? [], devices, time);
        }
        if (position && map.current) {
            selectionFocus.current = { selection: item, focused: true };
            map.current.flyTo({ center: position, zoom: 15, duration: 800 });
        }
    }
    const { openVan } = panels;
    // Stable, so the 3D van layer is not rebuilt on every render.
    const openVanPanel = useCallback((id: string) => { setSelection({ kind: 'vehicle', id }); openVan(id); }, [setSelection, openVan]);
    // The van panel shows the selected van itself, so the map card would only repeat it.
    const vanPanelOpen = panels.panel === 'van' && selection?.kind === 'vehicle' && selection.id === panels.vanId;
    const closeVanPanel = () => {
        panels.setPanel(null);
        if (selection?.kind === 'vehicle') setSelection(null);
    };
    const refreshAll = () => { fitPending.current = true; void refresh(); void catalog.refresh(); };
    const vehiclePositions = mapDevices.flatMap(device => {
        const position = devicePositionAtTime(device, time);
        return position ? [position] : [];
    });
    const focusVehicles = () => {
        const bounds = boundsForPositions(vehiclePositions);
        if (bounds) map.current?.fitBounds(bounds, { padding: 120, maxZoom: 16, duration: 800 });
    };
    return <>
        <FleetMap
            ref={map} devices={mapDevices} time={time} dark={dark} aerial={aerial}
            toolId={selectedTool?.id} toolName={selectedTool?.name} toolEvents={selectedEvents}
            onPitchEnd={pitch => setIs3D(pitch > 1)} onVanClick={openVanPanel} panelVanId={vanPanelOpen ? panels.vanId : null}
        />
        <div className="map-controls">
            {/* A selected van is named by its card on the map, which has its own close button. */}
            <SelectionCard tools={catalog.tools} hidden={selection?.kind === 'vehicle'} />
            <MapToolbar
                loading={loading || catalog.loading} error={[error, catalog.error].filter(Boolean).join(' ')}
                hasVehicles={vehiclePositions.length > 0} is3D={is3D}
                aerial={aerial} onToggleAerial={() => {
                    const next = !aerial;
                    setAerial(next);
                    storeAerial(next);
                }}
                onTools={() => panels.setPanel('tools')} onFleet={() => panels.setPanel('fleet')} onTags={() => panels.setPanel('tags')}
                onRefresh={refreshAll} onFocusVehicles={focusVehicles}
                onZoomIn={() => map.current?.zoomIn()} onZoomOut={() => map.current?.zoomOut()}
                onToggleView={() => {
                    const next = !is3D;
                    setIs3D(next);
                    map.current?.easeTo({ pitch: next ? 60 : 0, duration: 500 });
                }}
            />
        </div>
        <FleetPanel
            opened={panels.panel === 'fleet'} onClose={() => panels.setPanel(null)}
            devices={visibleDevices} loading={loading} error={error}
            onTools={openVanPanel}
            onShow={id => { panels.setPanel(null); selectItem({ kind: 'vehicle', id }); }}
        />
        <VanPanel
            opened={panels.panel === 'van'} onClose={closeVanPanel} vanId={panels.vanId}
            tools={catalog.tools} events={catalog.events} failedIds={catalog.failedIds} time={time} loading={catalog.loading}
            onChanged={catalog.refresh}
        />
        <ToolsPanel
            opened={panels.panel === 'tools'} onClose={() => panels.setPanel(null)}
            tools={catalog.tools} events={catalog.events} failedIds={catalog.failedIds}
            devices={devices} time={time} loading={catalog.loading} error={catalog.error}
            onShow={(id, position) => {
                const item = { kind: 'tool' as const, id };
                selectionFocus.current = { selection: item, focused: true };
                setSelection(item);
                map.current?.flyTo({ center: position, zoom: 15, duration: 800 });
            }}
            onEvent={(id, event) => {
                const item = { kind: 'tool' as const, id };
                if (event.position) selectionFocus.current = { selection: item, focused: true };
                setSelection(item);
                selectEvent(event);
            }}
            onCreateTool={() => panels.setPanel('createTool')} onCreateTag={() => panels.createTag('tools')}
        />
        <TagsPanel
            opened={panels.panel === 'tags'} onClose={() => panels.setPanel(null)}
            tools={catalog.tools} sessionTags={sessionTags} onCreate={() => panels.createTag('tags')}
        />
        <ToolCreationPanel
            opened={panels.panel === 'createTool'} onClose={() => panels.setPanel('tools')}
            tools={catalog.tools} vanIds={devices.map(device => device.id)} sessionTags={sessionTags} onRegisterTag={() => panels.createTag('createTool')}
            onCreated={() => { panels.setPanel('tools'); void catalog.refresh(); }}
        />
        <TagCreationPanel
            opened={panels.panel === 'createTag'} onClose={panels.closeTag}
            onCreated={epc => { setSessionTags(tags => [...new Set([...tags, epc])]); panels.closeTag(); }}
        />
        <TimelineControl
            time={time} live={playback.live} timestamps={timestamps} playing={playback.playing} speed={playback.speed}
            range={range} onRange={changeRange}
            onSelect={playback.select} onLive={playback.goLive} onTogglePlayback={playback.togglePlayback} onSpeed={playback.setSpeed}
        />
    </>;
}
