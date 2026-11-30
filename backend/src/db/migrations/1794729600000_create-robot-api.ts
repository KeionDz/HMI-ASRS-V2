import type { MigrationBuilder } from "node-pg-migrate";

export async function up(pgm: MigrationBuilder): Promise<void> {
  // Where the robot last reported itself (fleet map point name).
  pgm.addColumns("agv_state", {
    location: { type: "text" },
  });

  // One row per robot command message, so a resent message is answered with
  // the stored reply instead of being applied twice. Heartbeats and status
  // reads are not stored here: they are naturally idempotent and frequent.
  pgm.createTable("robot_messages", {
    message_id: { type: "text", primaryKey: true },
    robot_id: { type: "text", notNull: true },
    route: { type: "text", notNull: true },
    request_hash: { type: "text", notNull: true },
    status_code: { type: "integer" },
    response: { type: "jsonb" },
    received_at: {
      type: "timestamptz",
      notNull: true,
      default: pgm.func("CURRENT_TIMESTAMP"),
    },
  });
  pgm.createIndex("robot_messages", "received_at");

  pgm.createTable("robot_events", {
    id: { type: "serial", primaryKey: true },
    message_id: { type: "text", notNull: true, unique: true },
    robot_id: {
      type: "text",
      notNull: true,
      references: "agv_state",
      onDelete: "CASCADE",
    },
    event: { type: "text", notNull: true },
    location: { type: "text" },
    pallet_id: { type: "varchar(50)" },
    fleet_task_id: { type: "text" },
    details: { type: "jsonb", notNull: true, default: "{}" },
    received_at: {
      type: "timestamptz",
      notNull: true,
      default: pgm.func("CURRENT_TIMESTAMP"),
    },
  });
  pgm.addConstraint("robot_events", "robot_events_event_check", {
    check:
      "event IN ('arrived', 'pallet_picked_up', 'pallet_on_lift', " +
      "'pallet_delivered', 'mission_completed', 'mission_failed')",
  });
  pgm.createIndex("robot_events", ["robot_id", "received_at"]);
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.dropTable("robot_events");
  pgm.dropTable("robot_messages");
  pgm.dropColumns("agv_state", ["location"]);
}
