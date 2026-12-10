import type { ComponentProps } from 'react';
import { cn } from './cn';

const LINK = 'cursor-pointer text-primary-text underline-offset-2 hover:underline';

/** A link in the app's green. Inherits the font size, so put it inside text or give it a `text-*` class. */
export function TextLink({ className, ...props }: ComponentProps<'a'>) {
    return <a {...props} className={cn(LINK, className)} />;
}

/** A button that looks like a link, for actions such as "Show all". */
export function LinkButton({ className, type = 'button', ...props }: ComponentProps<'button'>) {
    return <button type={type} {...props} className={cn(LINK, 'inline border-0 bg-transparent p-0 text-left font-[inherit]', className)} />;
}
