import { useState } from 'react';
import { ChevronDown, CircleCheck, Truck } from 'lucide-react';
import { fullWhen, relativeWhen, shortWhen } from '../../lib/format';
import { PHONE_QUERY } from '../../hooks/useMediaQuery';
import { Badge, Card, cn, Spinner } from '../ui';
import type { LostTool } from './lostTools';
import { LostPin } from './LostToolMarkers';

// Read once when the card first shows and on a click, so a plain function does; the same split as usePhone.
const isPhone = () => window.matchMedia(PHONE_QUERY).matches;

interface Props { tools: LostTool[]; loading: boolean; live: boolean; time: number; openId: string | null; onShow: (tool: LostTool) => void }

/** Icon, title and count shared by the floating card and the menu version. Spans, because it also sits inside a button. */
function Heading({ tools, loading }: Pick<Props, 'tools' | 'loading'>) {
    const checking = loading && !tools.length;
    return <span className="flex flex-nowrap items-center gap-2">
        {tools.length ? <LostPin size={16} /> : <CircleCheck size={17} className="flex-none text-green-text" aria-hidden="true" />}
        <span className="flex-1 whitespace-nowrap text-sm font-semibold">Missing tools</span>
        <Badge size="sm" tone={tools.length ? 'red' : 'gray'} variant={tools.length ? 'filled' : 'light'}>{checking ? '…' : tools.length}</Badge>
    </span>;
}

/** The list of missing tools and the map key. `docked` is the menu version, which has its own side padding. */
function Body({ tools, loading, live, time, openId, onShow, docked }: Props & { docked?: boolean }) {
    const checking = loading && !tools.length;
    return <>
        {!live && <p className="px-3 pb-1 text-xs text-dimmed">As of {shortWhen(time)}</p>}
        {checking
            ? <div className="flex items-center gap-2 px-3 py-2.5"><Spinner size={14} className="text-primary" /><span className="text-sm text-dimmed">Checking tools…</span></div>
            : tools.length
                ? <ul className={cn('m-0 min-h-0 list-none overflow-y-auto py-0', docked ? 'px-0' : 'px-1')}>{tools.map(tool => <li key={tool.id}>
                    <button type="button" aria-current={openId === tool.id || undefined} onClick={() => onShow(tool)}
                        className="block w-full rounded px-2 py-1.5 text-left hover:bg-hover focus-visible:-outline-offset-2 [&[aria-current]]:bg-hover">
                        <span className="block truncate text-sm font-medium">{tool.name}</span>
                        {/* The van first and the time on the right, so a long van name is cut short rather than the time. Live, the time counts up ("12 min ago"); replaying, it is a clock time. */}
                        <span className="flex flex-nowrap items-baseline gap-2 text-xs text-dimmed" title={`Taken out of ${tool.vanId} · ${fullWhen(tool.at)}`}>
                            <span className="min-w-0 flex-1 truncate">{tool.vanId}</span>
                            <span className="flex-none whitespace-nowrap tabular-nums">{live ? relativeWhen(tool.at, time) : shortWhen(tool.at)}</span>
                        </span>
                    </button>
                </li>)}</ul>
                : <div className="flex flex-nowrap items-center gap-2 px-3 py-2.5"><CircleCheck size={16} className="flex-none text-green-text" aria-hidden="true" /><span className="text-sm">No missing tools</span></div>}
        <div role="group" aria-label="Map key" className={cn('mt-1.5 flex flex-none flex-wrap items-center gap-4 border-t border-line py-2', docked ? 'px-1.5' : 'px-3')}>
            {/* Same green as the van routes. */}
            <span className="flex flex-nowrap items-center gap-1.5"><span className="grid size-[17px] place-items-center rounded-full border-[1.5px] border-white bg-[#218443] text-white shadow-[0_1px_2px_#0005]" aria-hidden="true"><Truck size={11} /></span><span className="text-xs text-dimmed">Van</span></span>
            <span className="flex flex-nowrap items-center gap-1.5"><LostPin size={13} /><span className="text-xs text-dimmed">Missing tool</span></span>
        </div>
    </>;
}

/** Floating list of tools taken out of a van and not seen in one since, with the map legend underneath. Used on phones. */
export function MissingToolsCard({ className, ...props }: Props & { className?: string }) {
    // On a phone the list would cover most of the map, so it starts folded up as a small button.
    const [open, setOpen] = useState(() => !isPhone());
    return <Card as="section" aria-label="Missing tools" className={cn('flex max-h-full max-w-full flex-col overflow-hidden shadow-md', open && 'w-[min(300px,100%)]', className)}>
        <button type="button" className="block w-full py-2 pl-3 pr-2.5 text-left hover:bg-hover focus-visible:-outline-offset-2" onClick={() => setOpen(value => !value)} aria-expanded={open} aria-controls="missing-tools-body">
            <span className="flex flex-nowrap items-center justify-between gap-2">
                <Heading {...props} />
                <ChevronDown size={16} className={cn('flex-none text-dimmed transition-transform duration-150 motion-reduce:transition-none', open && 'rotate-180')} aria-hidden="true" />
            </span>
        </button>
        {open && <div id="missing-tools-body" className="flex min-h-0 flex-col border-t border-line pt-1.5">
            <Body {...props} onShow={tool => { props.onShow(tool); if (isPhone()) setOpen(false); }} />
        </div>}
    </Card>;
}

/** The same list docked in the left menu, filling the space under the page links. */
export function MissingToolsPanel(props: Props) {
    return <section className="mt-3 flex min-h-0 flex-1 flex-col border-t border-line" aria-label="Missing tools">
        <div className="px-1.5 pb-1.5 pt-3"><Heading {...props} /></div>
        <div className="flex min-h-0 flex-1 flex-col"><Body {...props} docked /></div>
    </section>;
}
