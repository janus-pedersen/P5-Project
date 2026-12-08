import { ThemeIcon, type MantineColor } from '@mantine/core';
import {
    Axe, BatteryCharging, Cable, Camera, Disc3, Drill, Droplet, Eraser, Flame, Flashlight, Gauge, Hammer, Nut, PaintRoller,
    Ruler, ScanSearch, Scissors, Screwdriver, Settings2, Shovel, ThermometerSun, Wind, Wrench, Zap, type LucideIcon
} from 'lucide-react';
import { toolKind, type ToolKind } from '../lib/toolKinds';

const ICONS: Record<ToolKind, LucideIcon> = {
    saw: Disc3, cutter: Scissors, wrench: Wrench, screwdriver: Screwdriver, drill: Drill, hammer: Hammer, measure: Ruler,
    pressure: Gauge, electrical: Zap, moisture: Droplet, thermal: ThermometerSun, camera: Camera, heat: Flame, cable: Cable,
    detector: ScanSearch, pump: Wind, sander: Eraser, fastener: Nut, paint: PaintRoller, shovel: Shovel, axe: Axe,
    light: Flashlight, battery: BatteryCharging, multitool: Settings2, other: Wrench
};

interface Props { name: string; description?: string | null; color?: MantineColor; size?: number }

export function ToolIcon({ name, description, color, size = 40 }: Props) {
    const Icon = ICONS[toolKind(name, description)];
    return <ThemeIcon variant="light" color={color} size={size} radius="md" aria-hidden><Icon size={Math.round(size * 0.5)} /></ThemeIcon>;
}
