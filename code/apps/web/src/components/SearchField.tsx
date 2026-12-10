import { Search } from 'lucide-react';
import { CloseButton, cn, TextField } from './ui';

interface Props { label: string; placeholder: string; value: string; onChange: (value: string) => void; className?: string }

/** The search box above a list, with a button that empties it. */
export function SearchField({ label, placeholder, value, onChange, className }: Props) {
    return <TextField className={cn('max-w-[420px] max-md:max-w-none', className)} aria-label={label} placeholder={placeholder} leftSection={<Search size={16} />}
        value={value} onChange={event => onChange(event.currentTarget.value)}
        rightSection={value && <CloseButton size="sm" aria-label="Clear search" onClick={() => onChange('')} />} />;
}
