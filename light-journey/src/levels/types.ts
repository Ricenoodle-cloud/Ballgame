export type Position = [number, number, number];
export type Edge = [string, string];
interface MechanismBase { id: string; initial: number }
export interface Bridge extends MechanismBase {
  type: 'bridge';
  node: string;
  states: { angle: number; edges: Edge[] }[];
}
export interface Lift extends MechanismBase {
  type: 'lift';
  node: string;
  states: { height: number; edges: Edge[] }[];
}
export interface LightPlate extends MechanismBase {
  type: 'light';
  plate: string;
  states: [{ edges: Edge[] }, { edges: [Edge] }];
}
export type Mechanism = Bridge | Lift | LightPlate | OpticalDevice | MovingPlatform;
export interface Level {
  name: string;
  poem: string;
  nodes: Record<string, Position>;
  edges: Edge[];
  mechanisms: Mechanism[];
  start: string;
  goal: string;
  chapter?: 'prism' | 'stars';
  hint?: string;
  crystal?: string;
  optics?: Optics;
  finale?: true;
}

export type LightColor = 'white' | 'gold' | 'blue' | 'violet';
export interface BeamRoute {
  to: string;
  from?: string;
  accepts?: LightColor;
  color?: LightColor;
}
export interface OpticalDevice extends MechanismBase {
  type: 'mirror' | 'prism' | 'filter';
  node: string;
  label: string;
  states: { label: string; edges: Edge[]; rays: BeamRoute[] }[];
}
export interface MovingPlatform extends MechanismBase {
  type: 'platform';
  node: string;
  label: string;
  seconds: number;
  returnAfter?: number;
  states: { dock: string; edges: Edge[] }[];
}
export interface Optics {
  sources: { id: string; node: string; to: string; color: LightColor }[];
  receivers: { id: string; node: string; color: LightColor }[];
  gates: { edge: Edge; all: string[]; atDock?: { platform: string; dock: string } }[];
}
