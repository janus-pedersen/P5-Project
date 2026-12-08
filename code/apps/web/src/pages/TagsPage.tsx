import { useState } from 'react';
import { Alert, Button, Center, CloseButton, Group, Loader, Paper, Stack, Text, TextInput, ThemeIcon, Title } from '@mantine/core';
import { Plus, Search, Tag as TagIcon } from 'lucide-react';
import { Page } from '../components/Page';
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
import './TagsPage.css';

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
        {error && <Alert color="red" role="alert" title="Something went wrong">
            <Stack gap="xs" align="flex-start">
                <Text size="sm">{error}</Text>
                <Button size="xs" variant="light" color="red" onClick={() => void refresh()} loading={loading}>Try again</Button>
            </Stack>
        </Alert>}
        {firstLoad && <Center py={60}><Loader aria-label="Loading tags" /></Center>}
        {!firstLoad && !tags.length && !error && <EmptyState onRegister={() => open({ kind: 'register' })} />}
        {!firstLoad && tags.length > 0 && <>
            <TextInput aria-label="Search tags" placeholder="Search by tag code or tool name" leftSection={<Search size={16} />} value={query}
                onChange={event => setQuery(event.currentTarget.value)} className="tags-search"
                rightSection={query && <CloseButton size="sm" aria-label="Clear search" onClick={() => setQuery('')} />} />
            {shownNew.length > 0 && <NewTagsSection tags={shownNew} onName={tag => open({ kind: 'name', tag })} onRemove={tag => open({ kind: 'remove', tag })} />}
            <section aria-labelledby="tags-named-title">
                <Group justify="space-between" mb="xs" gap="xs">
                    <Title order={2} size="h4" id="tags-named-title">Tags on tools</Title>
                    <Text size="sm" c="dimmed">{search ? `${shownNamed.length} of ${namedTags.length}` : namedTags.length}</Text>
                </Group>
                {shownNamed.length
                    ? <TagList tags={shownNamed} onRename={tag => open({ kind: 'rename', tag })} onRemove={tag => open({ kind: 'remove', tag })} />
                    : <Paper withBorder radius="md" p="lg"><Text size="sm" c="dimmed" ta="center">
                        {search ? `No tags on tools match "${query.trim()}".` : newTags.length ? 'No tags are on a tool yet. Name the new tags above, or register one.' : 'No tags are on a tool yet.'}
                    </Text></Paper>}
            </section>
        </>}

        {dialog?.kind === 'register' && <RegisterTagModal key={dialogKey} opened={dialogOpen} onClose={close} tags={tags} vans={vans} onChanged={changed} />}
        {dialog?.kind === 'name' && <NameTagModal key={dialogKey} opened={dialogOpen} onClose={close} tag={dialog.tag} tools={catalog.tools} vans={vans} onChanged={changed} />}
        {dialog?.kind === 'rename' && dialog.tag.tool && <RenameToolModal key={dialogKey} opened={dialogOpen} onClose={close} tool={dialog.tag.tool} onChanged={changed} />}
        {dialog?.kind === 'remove' && <RemoveTagModal key={dialogKey} opened={dialogOpen} onClose={close} tag={dialog.tag} onChanged={changed} />}
    </Page>;
}

function EmptyState({ onRegister }: { onRegister: () => void }) {
    return <Paper withBorder radius="md" p="xl">
        <Stack align="center" gap="sm" ta="center">
            <ThemeIcon size={48} radius="xl" variant="light" aria-hidden><TagIcon size={24} /></ThemeIcon>
            <Title order={2} size="h4">No tags yet</Title>
            <Text size="sm" c="dimmed" maw={420}>Register a tag to start tracking a tool. Tags a van's reader picks up also show up here by themselves.</Text>
            <Button leftSection={<Plus size={16} />} onClick={onRegister}>Register tag</Button>
        </Stack>
    </Paper>;
}
