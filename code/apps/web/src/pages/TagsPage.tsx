import { useState } from 'react';
import { Plus, Search, Tag as TagIcon } from 'lucide-react';
import { Page } from '../components/Page';
import { Alert, Button, CloseButton, EmptyState, Spinner, TextField } from '../components/ui';
import { NameTagModal } from '../components/tags/NameTagModal';
import { NewTagsSection } from '../components/tags/NewTagsSection';
import { RegisterTagModal } from '../components/tags/RegisterTagModal';
import { RemoveTagModal } from '../components/tags/RemoveTagModal';
import { RenameToolModal } from '../components/tags/RenameToolModal';
import { TagList } from '../components/tags/TagList';
import { searchKey } from '../components/tags/tagHelpers';
import { useFleetData } from '../data/FleetData';
import { useTags } from '../hooks/useTags';
import type { Tag } from '../lib/tools';

type Dialog = { kind: 'register' } | { kind: 'name' | 'rename' | 'remove'; tag: Tag };

/** RFID tags: register tags, say which tool each is on, rename and remove them. */
export function TagsPage() {
    const { fleet, catalog } = useFleetData();
    const { tags, loading, error, refresh, refreshQuietly } = useTags();
    const [query, setQuery] = useState('');
    // The dialog stays set while it closes, so its closing animation still has content; the key gives each opening fresh form state.
    const [dialog, setDialog] = useState<Dialog | null>(null);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [dialogKey, setDialogKey] = useState(0);
    const open = (next: Dialog) => { setDialog(next); setDialogOpen(true); setDialogKey(key => key + 1); };
    const close = () => setDialogOpen(false);
    const changed = async () => { void catalog.refresh(); await refreshQuietly(); };

    const vans = fleet.devices.map(device => device.id).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    const search = searchKey(query);
    const matches = (tag: Tag) => !search || searchKey(tag.epc).includes(search) || (tag.tool != null && searchKey(tag.tool.name).includes(search));
    const newTags = tags.filter(tag => !tag.tool).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const namedTags = tags.filter(tag => tag.tool).sort((a, b) => (a.tool?.name ?? '').localeCompare(b.tool?.name ?? '', undefined, { numeric: true }));
    const shownNew = newTags.filter(matches);
    const shownNamed = namedTags.filter(matches);
    const firstLoad = loading && !tags.length;

    return <Page title="RFID tags" subtitle="Register new tags, say which tool each one is on, rename tools and remove old tags." hideSubtitleOnPhone
        actions={<Button leftSection={<Plus size={16} />} onClick={() => open({ kind: 'register' })}>Register tag</Button>}>
        {error && <Alert tone="red" role="alert" title="Something went wrong">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
                <span className="min-w-0">{error}</span>
                <Button size="xs" variant="outline" className="text-red-text" onClick={() => void refresh()} loading={loading}>Try again</Button>
            </div>
        </Alert>}
        {firstLoad && <div className="flex justify-center py-[60px] text-primary"><Spinner size={36} label="Loading tags" /></div>}
        {!firstLoad && !tags.length && !error && <EmptyState icon={<TagIcon size={24} />} title="No tags yet"
            action={<Button leftSection={<Plus size={16} />} onClick={() => open({ kind: 'register' })}>Register tag</Button>}>
            Register a tag to start tracking a tool. Tags a van's reader picks up also show up here by themselves.
        </EmptyState>}
        {!firstLoad && tags.length > 0 && <>
            <TextField className="max-w-[420px] max-md:max-w-none" aria-label="Search tags" placeholder="Search by tag code or tool name" leftSection={<Search size={16} />} value={query}
                onChange={event => setQuery(event.currentTarget.value)}
                rightSection={query && <CloseButton size="sm" aria-label="Clear search" onClick={() => setQuery('')} />} />
            {shownNew.length > 0 && <NewTagsSection tags={shownNew} onName={tag => open({ kind: 'name', tag })} onRemove={tag => open({ kind: 'remove', tag })} />}
            <section aria-labelledby="tags-named-title">
                <div className="mb-2 flex items-baseline justify-between gap-2.5">
                    <h2 id="tags-named-title" className="text-base font-semibold leading-snug text-strong">Tags on tools</h2>
                    <span className="text-xs text-dimmed tabular-nums">{search ? `${shownNamed.length} of ${namedTags.length}` : namedTags.length}</span>
                </div>
                {shownNamed.length
                    ? <TagList tags={shownNamed} onRename={tag => open({ kind: 'rename', tag })} onRemove={tag => open({ kind: 'remove', tag })} />
                    : search
                        ? <EmptyState icon={<Search size={24} />} title="No matches" action={<Button variant="outline" onClick={() => setQuery('')}>Clear search</Button>}>
                            <span className="[overflow-wrap:anywhere]">No tag on a tool matches “{query.trim()}”.</span>
                        </EmptyState>
                        : <EmptyState icon={<TagIcon size={24} />} title="No tags are on a tool yet">
                            {newTags.length ? 'Name the new tags above, or register one.' : 'Register a tag to put it on a tool.'}
                        </EmptyState>}
            </section>
        </>}

        {dialog?.kind === 'register' && <RegisterTagModal key={dialogKey} opened={dialogOpen} onClose={close} tags={tags} vans={vans} onChanged={changed} />}
        {dialog?.kind === 'name' && <NameTagModal key={dialogKey} opened={dialogOpen} onClose={close} tag={dialog.tag} tools={catalog.tools} vans={vans} onChanged={changed} />}
        {dialog?.kind === 'rename' && dialog.tag.tool && <RenameToolModal key={dialogKey} opened={dialogOpen} onClose={close} tool={dialog.tag.tool} onChanged={changed} />}
        {dialog?.kind === 'remove' && <RemoveTagModal key={dialogKey} opened={dialogOpen} onClose={close} tag={dialog.tag} onChanged={changed} />}
    </Page>;
}
