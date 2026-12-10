import type { ReactNode } from 'react';

interface Props {
    title: ReactNode;
    /** Facts under the title, such as a van's status. Not a sentence describing the page: the title and content do that. */
    subtitle?: ReactNode;
    /** Buttons on the right of the title, such as "Add tool". On phones they get a row of their own and share its width. */
    actions?: ReactNode;
    /** Shown above the title, such as a "Back to fleet" link. */
    back?: ReactNode;
    children?: ReactNode;
}

/** The frame every list page uses: title, subtitle and actions on one row, then the content, at a readable width. */
export function Page({ title, subtitle, actions, back, children }: Props) {
    return <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-5 px-8 pb-12 pt-8 max-md:gap-4 max-md:px-4 max-md:pb-8 max-md:pt-4">
        <div>
            {back}
            <div className="flex flex-wrap items-end justify-between gap-3">
                {/* Grows to the full row when the actions wrap below it, so a long title never squeezes them. */}
                <div className="min-w-0 flex-[1_1_16rem]">
                    <h1 className="m-0 text-2xl font-bold leading-tight text-strong [overflow-wrap:anywhere]">{title}</h1>
                    {subtitle && <div className="mt-1 text-sm text-dimmed">{subtitle}</div>}
                </div>
                {actions && <div className="flex flex-wrap items-center gap-2.5 max-md:w-full max-md:*:flex-1">{actions}</div>}
            </div>
        </div>
        {children}
    </div>;
}
