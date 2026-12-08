import { useCallback, useState } from 'react';

type Panel = 'tools' | 'fleet' | 'tags' | 'createTool' | 'createTag' | 'van' | null;
type TagOrigin = 'tools' | 'tags' | 'createTool';

/** Only one drawer is open at a time; tag registration returns to its origin. */
export function usePanelNavigation() {
    const [panel, setPanel] = useState<Panel>(null);
    const [tagOrigin, setTagOrigin] = useState<TagOrigin>('tags');
    const [vanId, setVanId] = useState<string | null>(null);
    const openVan = useCallback((id: string) => {
        setVanId(id);
        setPanel('van');
    }, []);
    function createTag(origin: TagOrigin) {
        setTagOrigin(origin);
        setPanel('createTag');
    }
    function closeTag() { setPanel(tagOrigin); }
    return { panel, setPanel, createTag, closeTag, vanId, openVan };
}
