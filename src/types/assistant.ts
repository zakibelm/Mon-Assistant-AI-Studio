export type TaskStatus =
  | 'idle'
  | 'listening'
  | 'transcribing'
  | 'analyzing'
  | 'confirming_sensitive'
  | 'executing'
  | 'completed'
  | 'failed'
  | 'stopped';

export type IntentKind = 'safe' | 'sensitive' | 'stop' | 'wake_only' | 'system';

export interface IntentResult {
  kind: IntentKind;
  command: string;
  matchedKeywords: string[];
  requiresPin: boolean;
  confidence: number;
  reason: string;
}

export interface ExecutionStep {
  id: string;
  time: string;
  type: 'tap' | 'swipe' | 'type' | 'key' | 'read' | 'wait' | 'decision';
  target?: string;
  coords?: [number, number];
  detail: string;
  status: 'pending' | 'running' | 'success' | 'failed';
  durationMs?: number;
}

export interface A11yNode {
  id: string;
  bounds: [number, number, number, number]; // [left, top, right, bottom]
  className: string;
  text?: string;
  contentDescription?: string;
  clickable: boolean;
  scrollable?: boolean;
  editable?: boolean;
  isHeading?: boolean;
  children?: A11yNode[];
}

export interface DeviceInfo {
  model: string;
  serial: string;
  androidVersion: string;
  apiLevel: number;
  resolution: string;
  density: number;
  battery: number;
  charging: boolean;
  a11yHelperRunning: boolean;
  helperVersionName: string;
  helperVersionCode: number;
  loopbackPort: number;
  sessionTokenActive: boolean;
  pingLatencyMs: number;
}

export interface AuditLogItem {
  id: string;
  timestamp: string;
  commandText: string;
  intent: IntentKind;
  status: 'allowed' | 'confirmed_by_pin' | 'rejected' | 'stopped' | 'failed';
  executedStepsCount: number;
  ipOrOrigin: string;
}

export interface WhisperModelSpec {
  id: string;
  name: string;
  params: string;
  werFr: number;
  werEn: number;
  werAr: number;
  speedMultiplier: number;
  vramMb: number;
  recommendedFor: string;
  isDefault?: boolean;
}
