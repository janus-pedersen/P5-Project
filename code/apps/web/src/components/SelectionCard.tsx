import type { ReactNode } from 'react';
import { Card, CloseButton, IconBox, Transition, type Tone } from './ui';

interface Props { mounted: boolean; icon: ReactNode; color?: Tone; title: string; description: string; onClose: () => void }

/** Names what the map is showing, such as one tool's history, with a button to stop showing it. */
export function SelectionCard({ mounted, icon, color = 'primary', title, description, onClose }: Props) {
    return <Transition mounted={mounted} transition="slide-up" duration={180}>
        {style => <Card as="section" aria-label="Shown on the map" className="w-[290px] max-w-full p-3 shadow-md" style={style}>
            <div className="flex flex-nowrap items-center gap-3">
                <IconBox variant="light" tone={color} size={34}>{icon}</IconBox>
                <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{title}</p>
                    <p className="truncate text-xs text-dimmed">{description}</p>
                </div>
                <CloseButton aria-label="Stop showing" onClick={onClose} />
            </div>
        </Card>}
    </Transition>;
}
