export const ROBOT_EVENTS = [
  "arrived",
  "pallet_picked_up",
  "pallet_on_lift",
  "pallet_delivered",
  "mission_completed",
  "mission_failed",
] as const;

export type RobotEventType = (typeof ROBOT_EVENTS)[number];

export interface RobotAlarm {
  code: string;
  message: string;
  severity: "warn" | "error";
}

export interface RobotHeartbeatInput {
  robotId: string;
  battery?: number;
  charging?: boolean;
  location?: string;
  // undefined = alarms not reported; [] = no active alarms.
  alarms?: RobotAlarm[];
}

export interface RobotEventInput {
  messageId: string;
  robotId: string;
  event: RobotEventType;
  location: string | null;
  palletId: string | null;
  fleetTaskId: string | null;
  details: Record<string, unknown>;
}

// A robot's command to the scissor lift or shutter door.
export interface RobotCommandInput {
  messageId: string;
  robotId: string;
}

export interface RobotReply<T> {
  status: number;
  body: {
    messageId: string | null;
    resultCode: number;
    resultMessage: string;
    data?: T;
  };
}
