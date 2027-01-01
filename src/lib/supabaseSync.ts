import type { Json } from "./database.types";
import { runStrictRuntimeOnlineCall } from "./onlineRuntime";
import { getSupabaseClient } from "./supabaseClient";
import { reportSupabaseBackendError } from "./serverStatus";

export interface SyncDeviceInput {
  deviceId: string;
  deviceName: string;
  platform: string;
  clientVersion: string;
}

export interface SyncCommandInput {
  deviceId: string;
  commandId: string;
  commandType: string;
  schemaVersion: number;
  payload: Json;
}

export interface PullSyncEventsInput {
  deviceId: string;
  afterEventSeq?: string;
  limit?: number;
}

/** Registers a device under the currently authenticated Supabase user. */
export async function registerSyncDevice(input: SyncDeviceInput): Promise<Json> {
  return runStrictRuntimeOnlineCall({
    serviceId: "supabase_sync",
    onRemoteError: (error) => {
      reportSupabaseBackendError(error);
    },
    remoteCall: async () => {
      const { data, error } = await getSupabaseClient().rpc("bv_register_device", {
        p_device_id: input.deviceId,
        p_device_name: input.deviceName,
        p_platform: input.platform,
        p_client_version: input.clientVersion,
      });

      if (error) {
        throw error;
      }
      return data;
    },
  });
}

/** Sends one idempotent command to the existing server-side intake RPC. */
export async function enqueueSyncCommand(input: SyncCommandInput): Promise<Json> {
  if (!Number.isInteger(input.schemaVersion) || input.schemaVersion < 1) {
    throw new Error("Versi skema perintah harus berupa bilangan bulat positif.");
  }

  return runStrictRuntimeOnlineCall({
    serviceId: "supabase_sync",
    onRemoteError: (error) => {
      reportSupabaseBackendError(error);
    },
    remoteCall: async () => {
      const { data, error } = await getSupabaseClient().rpc("bv_enqueue_command", {
        p_device_id: input.deviceId,
        p_command_id: input.commandId,
        p_command_type: input.commandType,
        p_schema_version: input.schemaVersion,
        p_payload: input.payload,
      });

      if (error) {
        throw error;
      }
      return data;
    },
  });
}

/** Reads a bounded page of events; cursors remain strings to avoid int8 loss. */
export async function pullSyncEvents(input: PullSyncEventsInput): Promise<Json> {
  const limit = Math.max(1, Math.min(200, Math.trunc(input.limit ?? 100)));
  return runStrictRuntimeOnlineCall({
    serviceId: "supabase_sync",
    onRemoteError: (error) => {
      reportSupabaseBackendError(error);
    },
    remoteCall: async () => {
      const { data, error } = await getSupabaseClient().rpc("bv_pull_sync_events", {
        p_device_id: input.deviceId,
        p_after_event_seq: input.afterEventSeq ?? "0",
        p_limit: limit,
      });

      if (error) {
        throw error;
      }
      return data;
    },
  });
}

/** Acknowledges a server event cursor for the current user's registered device. */
export async function acknowledgeSyncEvents(
  deviceId: string,
  eventSeq: string
): Promise<Json> {
  return runStrictRuntimeOnlineCall({
    serviceId: "supabase_sync",
    onRemoteError: (error) => {
      reportSupabaseBackendError(error);
    },
    remoteCall: async () => {
      const { data, error } = await getSupabaseClient().rpc("bv_ack_sync_events", {
        p_device_id: deviceId,
        p_event_seq: eventSeq,
      });

      if (error) {
        throw error;
      }
      return data;
    },
  });
}
