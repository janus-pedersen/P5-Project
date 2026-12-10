import { useState } from 'react';
import { Plus, Search, Tag as TagIcon } from 'lucide-react';
import { Page } from '../components/Page';
import { Alert, Button, Card, CloseButton, IconBox, Spinner, TextField } from '../components/ui';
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

    return <Page title="RFID tags" subtitle="Register new tags, say which tool each one is on, rename tools and remove old tags."
        actions={<Button leftSection={<Plus size={16} />} onClick={() => open({ kind: 'register' })}>Register tag</Button>}>
        {error && <Alert tone="red" role="alert" title="Something went wrong">
            <div className="flex flex-col items-start gap-2.5">
                <p>{error}</p>
                <Button size="xs" variant="light" tone="red" onClick={() => void refresh()} loading={loading}>Try again</Button>
            </div>
        </Alert>}
        {firstLoad && <div className="flex justify-center py-[60px] text-primary"><Spinner size={36} label="Loading tags" /></div>}
        {!firstLoad && !tags.length && !error && <EmptyState onRegister={() => open({ kind: 'register' })} />}
        {!firstLoad && tags.length > 0 && <>
            <TextField aria-label="Search tags" placeholder="Search by tag code or tool name" leftSection={<Search size={16} />} value={query}
                onChange={event => setQuery(event.currentTarget.value)}
                rightSection={query && <CloseButton size="sm" aria-label="Clear search" onClick={() => setQuery('')} />} />
            {shownNew.length > 0 && <NewTagsSection tags={shownNew} onName={tag => open({ kind: 'name', tag })} onRemove={tag => open({ kind: 'remove', tag })} />}
            <section aria-labelledby="tags-named-title">
                <div className="mb-2.5 flex items-center justify-between gap-2.5">
                    <h2 id="tags-named-title" className="text-lg font-bold leading-snug">Tags on tools</h2>
                    <span className="text-sm text-dimmed">{search ? `${shownNamed.length} of ${namedTags.length}` : namedTags.length}</span>
                </div>
                {shownNamed.length
                    ? <TagList tags={shownNamed} onRename={tag => open({ kind: 'rename', tag })} onRemove={tag => open({ kind: 'remove', tag })} />
                    : <Card className="p-5 text-center text-sm text-dimmed [overflow-wrap:anywhere]">
                        {search ? `No tags on tools match "${query.trim()}".` : newTags.length ? 'No tags are on a tool yet. Name the new tags above, or register one.' : 'No tags are on a tool yet.'}
                    </Card>}
            </section>
        </>}

        {dialog?.kind === 'register' && <RegisterTagModal key={dialogKey} opened={dialogOpen} onClose={close} tags={tags} vans={vans} onChanged={changed} />}
        {dialog?.kind === 'name' && <NameTagModal key={dialogKey} opened={dialogOpen} onClose={close} tag={dialog.tag} tools={catalog.tools} vans={vans} onChanged={changed} />}
        {dialog?.kind === 'rename' && dialog.tag.tool && <RenameToolModal key={dialogKey} opened={dialogOpen} onClose={close} tool={dialog.tag.tool} onChanged={changed} />}
        {dialog?.kind === 'remove' && <RemoveTagModal key={dialogKey} opened={dialogOpen} onClose={close} tag={dialog.tag} onChanged={changed} />}
    </Page>;
}

function EmptyState({ onRegister }: { onRegister: () => void }) {
    return <Card className="flex flex-col items-center gap-3 p-8 text-center max-md:px-5">
        <IconBox size={48} variant="light" round><TagIcon size={24} /></IconBox>
        <h2 className="text-lg font-bold leading-snug">No tags yet</h2>
        <p className="max-w-[420px] text-sm text-dimmed">Register a tag to start tracking a tool. Tags a van's reader picks up also show up here by themselves.</p>
        <Button leftSection={<Plus size={16} />} onClick={onRegister}>Register tag</Button>
    </Card>;
}
