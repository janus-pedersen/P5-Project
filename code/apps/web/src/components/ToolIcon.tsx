import type { ComponentType, SVGProps } from 'react';
import ImpactDriver from '~icons/iconoven/impact-driver';
import DrillCordless from '~icons/iconoven/drill-cordless';
import Hammer from '~icons/iconoven/hammer';
import CircularSaw from '~icons/iconoven/circular-saw';
import JigsawTool from '~icons/iconoven/jigsaw-tool';
import Chainsaw from '~icons/iconoven/chainsaw';
import HandSaw from '~icons/iconoven/hand-saw';
import AngleGrinder from '~icons/iconoven/angle-grinder';
import SawBlade from '~icons/iconoven/saw-blade';
import Crimper from '~icons/iconoven/crimper';
import WireStripper from '~icons/iconoven/wire-stripper';
import WireCutter from '~icons/iconoven/wire-cutter';
import BoltCutter from '~icons/iconoven/bolt-cutter';
import TileCutter from '~icons/iconoven/tile-cutter';
import Pipe from '~icons/iconoven/pipe';
import UtilityKnife from '~icons/iconoven/utility-knife';
import Scissors from '~icons/iconoven/scissors';
import TorqueWrench from '~icons/iconoven/torque-wrench';
import SocketWrench from '~icons/iconoven/socket-wrench';
import PipeWrench from '~icons/iconoven/pipe-wrench';
import Wrench from '~icons/iconoven/wrench';
import Screwdriver from '~icons/iconoven/screwdriver';
import Pliers from '~icons/iconoven/pliers';
import Clamp from '~icons/iconoven/clamp';
import Chisel from '~icons/iconoven/chisel';
import LaserLevel from '~icons/iconoven/laser-level';
import SpiritLevel from '~icons/iconoven/spirit-level';
import TapeMeasure from '~icons/iconoven/tape-measure';
import MeasuringWheel from '~icons/iconoven/measuring-wheel';
import Ruler from '~icons/iconoven/ruler';
import PressureGauge from '~icons/iconoven/pressure-gauge';
import Multimeter from '~icons/iconoven/multimeter';
import VoltageTester from '~icons/iconoven/voltage-tester';
import Hygrometer from '~icons/iconoven/hygrometer';
import Thermometer from '~icons/iconoven/thermometer';
import Camera from '~icons/iconoven/camera';
import HeatGun from '~icons/iconoven/heat-gun';
import SolderingIron from '~icons/iconoven/soldering-iron';
import WeldingTorch from '~icons/iconoven/welding-torch';
import GlueGun from '~icons/iconoven/glue-gun';
import ExtensionCord from '~icons/iconoven/extension-cord';
import Wire from '~icons/iconoven/wire';
import StudFinder from '~icons/iconoven/stud-finder';
import MetalDetector from '~icons/iconoven/metal-detector';
import PipeLeak from '~icons/iconoven/pipe-leak';
import AirCompressor from '~icons/iconoven/air-compressor';
import VacuumCleaner from '~icons/iconoven/vacuum-cleaner';
import Plunger from '~icons/iconoven/plunger';
import Sander from '~icons/iconoven/sander';
import HandPlane from '~icons/iconoven/hand-plane';
import RivetGun from '~icons/iconoven/rivet-gun';
import StapleGun from '~icons/iconoven/staple-gun';
import NailGun from '~icons/iconoven/nail-gun';
import PaintRoller from '~icons/iconoven/paint-roller';
import SprayPaint from '~icons/iconoven/spray-paint';
import Brush from '~icons/iconoven/brush';
import Trowel from '~icons/iconoven/trowel';
import Shovel from '~icons/iconoven/shovel';
import Pickaxe from '~icons/iconoven/pickaxe';
import Axe from '~icons/iconoven/axe';
import Ladder from '~icons/iconoven/ladder';
import Flashlight from '~icons/iconoven/flashlight';
import BatteryCharger from '~icons/iconoven/battery-charger';
import Toolbox from '~icons/iconoven/toolbox';
import WrenchScrewdriver from '~icons/iconoven/wrench-screwdriver';
import { toolKind, type ToolKind } from '../lib/toolKinds';
import { IconBox, type Tone } from './ui';

// Icons from IconOven (MIT), compiled into the bundle by unplugin-icons so nothing is fetched at runtime.
const ICONS: Record<ToolKind, ComponentType<SVGProps<SVGSVGElement>>> = {
    'impact-driver': ImpactDriver, 'drill-cordless': DrillCordless, hammer: Hammer, 'circular-saw': CircularSaw, 'jigsaw-tool': JigsawTool, chainsaw: Chainsaw,
    'hand-saw': HandSaw, 'angle-grinder': AngleGrinder, 'saw-blade': SawBlade, crimper: Crimper, 'wire-stripper': WireStripper, 'wire-cutter': WireCutter,
    'bolt-cutter': BoltCutter, 'tile-cutter': TileCutter, pipe: Pipe, 'utility-knife': UtilityKnife, scissors: Scissors, 'torque-wrench': TorqueWrench,
    'socket-wrench': SocketWrench, 'pipe-wrench': PipeWrench, wrench: Wrench, screwdriver: Screwdriver, pliers: Pliers, clamp: Clamp,
    chisel: Chisel, 'laser-level': LaserLevel, 'spirit-level': SpiritLevel, 'tape-measure': TapeMeasure, 'measuring-wheel': MeasuringWheel, ruler: Ruler,
    'pressure-gauge': PressureGauge, multimeter: Multimeter, 'voltage-tester': VoltageTester, hygrometer: Hygrometer, thermometer: Thermometer, camera: Camera,
    'heat-gun': HeatGun, 'soldering-iron': SolderingIron, 'welding-torch': WeldingTorch, 'glue-gun': GlueGun, 'extension-cord': ExtensionCord, wire: Wire,
    'stud-finder': StudFinder, 'metal-detector': MetalDetector, 'pipe-leak': PipeLeak, 'air-compressor': AirCompressor, 'vacuum-cleaner': VacuumCleaner, plunger: Plunger,
    sander: Sander, 'hand-plane': HandPlane, 'rivet-gun': RivetGun, 'staple-gun': StapleGun, 'nail-gun': NailGun, 'paint-roller': PaintRoller,
    'spray-paint': SprayPaint, brush: Brush, trowel: Trowel, shovel: Shovel, pickaxe: Pickaxe, axe: Axe,
    ladder: Ladder, flashlight: Flashlight, 'battery-charger': BatteryCharger, toolbox: Toolbox, 'wrench-screwdriver': WrenchScrewdriver
};

interface Props { name: string; description?: string | null; color?: Tone; size?: number }

// Neutral grey by default: green is kept for "in its van" and the main buttons.
export function ToolIcon({ name, description, color = 'gray', size = 40 }: Props) {
    const Icon = ICONS[toolKind(name, description)];
    return <IconBox variant="light" tone={color} size={size} className="rounded-lg"><Icon width={Math.round(size * 0.6)} height={Math.round(size * 0.6)} /></IconBox>;
}
