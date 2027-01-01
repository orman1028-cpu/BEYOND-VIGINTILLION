
create index if not exists sync_commands_device_fk_idx
  on bv_private.sync_commands (user_id, device_id);

create index if not exists save_snapshot_manifests_user_device_idx
  on bv_private.save_snapshot_manifests (user_id, device_id);

create index if not exists save_snapshot_manifests_user_created_idx
  on bv_private.save_snapshot_manifests (user_id, created_at desc);
