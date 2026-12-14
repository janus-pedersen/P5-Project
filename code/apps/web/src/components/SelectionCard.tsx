import type { ReactNode } from 'react';
import { Card, CloseButton, cn, IconBox, Transition, type Tone } from './ui';

interface Props {
    mounted: boolean; icon?: ReactNode; color?: Tone; title: ReactNode; description: string; onClose: () => void; closeLabel?: string;
    /** Buttons on either side of the text, such as earlier and later. */
    before?: ReactNode; after?: ReactNode;
    className?: string;
}

/** Names what the map is showing, such as one tool's history or one trip, with a button to stop showing it. */
export function SelectionCard({ mounted, icon, color = 'primary', title, description, onClose, closeLabel = 'Stop showing', before, after, className }: Props) {
    return <Transition mounted={mounted} transition="slide-up" duration={180}>
        {style => <Card as="section" aria-label="Shown on the map" className={cn('w-[290px] max-w-full p-3 shadow-md', className)} style={style}>
            <div className={cn('flex flex-nowrap items-center gap-3', before && 'max-md:gap-1')}>
                {before}
                {icon && <IconBox variant="light" tone={color} size={34}>{icon}</IconBox>}
                <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{title}</div>
                    <p className="truncate text-xs text-dimmed">{description}</p>
                </div>
                {after}
                <CloseButton aria-label={closeLabel} onClick={onClose} />
            </div>
        </Card>}
    </Transition>;
}
