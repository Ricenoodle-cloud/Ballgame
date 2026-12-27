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
export type Mechanism = Bridge | Lift | LightPlate;
export interface Level {
  name: string;
  poem: string;
  nodes: Record<string, Position>;
  edges: Edge[];
  mechanisms: Mechanism[];
  start: string;
  goal: string;
}
